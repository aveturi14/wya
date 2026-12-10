"""8.7 Open events: candidate times, availability, best slot, lock in."""

import os
from urllib.parse import urlparse

ID = "8.7"
TITLE = "Open events: availability, best slot, lock in"
MIGRATION = "open_events"
FUNCTION = None
DECISIONS = ["OPEN-1", "OPEN-2", "OPEN-3"]
MANUAL = "manual_checklist.md §8.7 (Find a time flow, the grid, Lock it in)"


def run(h):
    host, guest, joiner, stranger = h.login(h.HOST), h.login(h.GUEST), h.login(h.JOINER), h.login(h.STRANGER)
    gary = h.id(h.GUEST)

    event, code = h.make_event("open dinner", 96, extra={"kind": "open"})
    if not h.check("host can create an open event", event, h.last_error):
        return
    _, rows = h.get("events", host, f"id=eq.{event}&select=kind")
    h.check("kind is readable (column grant + EVENT_COLUMNS)", rows and rows[0]["kind"] == "open", rows)
    bad, _ = h.make_event("open pledge", 96, mode="pledge", extra={"kind": "open"})
    h.check("an open event can't carry a pledge", bad is None, bad, assumes="OPEN-3")
    h.join(code, h.GUEST, h.JOINER)

    slots = [{"starts_at": h.iso(96)}, {"starts_at": h.iso(120)}, {"starts_at": h.iso(144), "label": "Sunday lunch"}]
    status, body = h.rpc("add_slots", {"p_event_id": event, "p_slots": slots}, guest)
    h.check("guests can't add candidate times", h.refused(status, body), (status, body), assumes="OPEN-1")
    status, ids = h.rpc("add_slots", {"p_event_id": event, "p_slots": [{"starts_at": h.iso(-5)}, {"starts_at": h.iso(100)}]}, host)
    h.check("times in the past are refused", h.refused(status, ids), (status, ids))
    status, ids = h.rpc("add_slots", {"p_event_id": event, "p_slots": slots}, host)
    if not h.check("the host adds three candidate times", status == 200 and isinstance(ids, list) and len(ids) == 3, (status, ids)):
        return
    a, b, c = ids

    status, body = h.rpc("get_slot_summary", {"p_event_id": event}, stranger)
    h.check("strangers can't see the times", h.refused(status, body) or body == [], (status, body))

    h.rpc("set_availability", {"p_event_id": event, "p_answers": {a: "yes", b: "yes"}}, guest)
    status, body = h.rpc("set_availability", {"p_event_id": event, "p_answers": {b: "yes", c: "maybe"}}, joiner)
    h.check("invited guests can answer", status in (200, 204), (status, body))
    _, summary = h.rpc("get_slot_summary", {"p_event_id": event}, guest)
    rank = {r["slot_id"]: r["rank"] for r in summary} if isinstance(summary, list) else {}
    h.check("the slot most people can make ranks first", rank.get(b) == 1 and rank.get(a) == 2 and rank.get(c) == 3, summary)

    h.rpc("set_availability", {"p_event_id": event, "p_answers": {a: "no", b: "yes"}}, guest)
    _, summary = h.rpc("get_slot_summary", {"p_event_id": event}, guest)
    by_id = {r["slot_id"]: r for r in summary} if isinstance(summary, list) else {}
    h.check("changing an answer replaces it", by_id and by_id[a]["yes"] == 0 and by_id[a]["no"] == 1
            and by_id[c]["rank"] == 2 and by_id[a]["rank"] == 3, summary)

    other, _ = h.make_event("open other", 96, extra={"kind": "open"})
    _, other_ids = h.rpc("add_slots", {"p_event_id": other, "p_slots": slots[:2]}, host)
    if isinstance(other_ids, list) and other_ids:
        status, body = h.rpc("set_availability", {"p_event_id": event, "p_answers": {other_ids[0]: "yes"}}, guest)
        h.check("you can't answer for another event's times", h.refused(status, body), (status, body))

    status, body = h.rpc("lock_event", {"p_event_id": event, "p_slot_id": b}, guest)
    h.check("guests can't lock the time", h.refused(status, body), (status, body))

    # Age an existing candidate without waiting days; privileged fixtures stay local.
    service_key = os.environ.get("WYA_SUPABASE_SERVICE_KEY")
    if urlparse(h.url).hostname in ("localhost", "127.0.0.1") and service_key:
        status, body = h.patch("event_slots", f"id=eq.{a}", {"starts_at": h.iso(-1)}, service_key)
        if h.check("age a candidate time on the local stack", status == 200 and bool(body), (status, body)):
            before = h.notifications(h.JOINER, "event_locked", event)
            status, body = h.rpc("lock_event", {"p_event_id": event, "p_slot_id": a}, host)
            h.check("a time that has passed cannot be locked",
                    h.refused(status, body) and body.get("message") == "That time has passed. Choose a future time.", (status, body))
            _, rows = h.get("events", host, f"id=eq.{event}&select=kind,date")
            h.check("refusing a past time leaves the plan open and its date unchanged",
                    rows and rows[0]["kind"] == "open" and h.parse_time(rows[0]["date"]) == h.parse_time(slots[0]["starts_at"]), rows)
            h.check("refusing a past time sends no lock notification",
                    h.notifications(h.JOINER, "event_locked", event) == before)
    else:
        h.record("skipped", "locking an elapsed candidate", "needs the local stack and WYA_SUPABASE_SERVICE_KEY")

    status, body = h.rpc("lock_event", {"p_event_id": event, "p_slot_id": b}, host)
    h.check("the host locks the best time", status in (200, 204), (status, body))
    _, rows = h.get("events", host, f"id=eq.{event}&select=kind,date")
    h.check("the event becomes fixed at that time",
            rows and rows[0]["kind"] == "fixed" and h.parse_time(rows[0]["date"]) == h.parse_time(slots[1]["starts_at"]), rows)
    h.check("everyone is told it's on", h.notifications(h.JOINER, "event_locked", event) >= 1)
    _, rows = h.get("rsvps", guest, f"event_id=eq.{event}&user_id=eq.{gary}&select=status")
    h.check("saying yes to a time didn't make Gary Going", rows and rows[0]["status"] == "invited", rows, assumes="OPEN-2")
    status, body = h.rpc("set_availability", {"p_event_id": event, "p_answers": {a: "yes"}}, guest)
    h.check("answers are closed once locked", h.refused(status, body), (status, body))


    # A different time may work for someone who declined (#235).
    declined, declined_code = h.make_event("declined time voter", 96, extra={"kind": "open", "allow_guest_invites": True})
    if not h.check("create a plan for a declined time voter", declined, h.last_error):
        return
    h.join(declined_code, h.GUEST)
    status, candidate_ids = h.rpc("add_slots", {"p_event_id": declined, "p_slots": slots[:2]}, host)
    if not h.check("offer times to a declined guest", status == 200 and isinstance(candidate_ids, list) and len(candidate_ids) == 2, (status, candidate_ids)):
        return
    status, body = h.rsvp(declined, h.GUEST, "no")
    h.check("Gary declines before marking a time", status == 200 and body and body[0]["status"] == "no", (status, body))
    status, body = h.rpc("set_availability", {"p_event_id": declined, "p_answers": {candidate_ids[0]: "yes"}}, guest)
    h.check("a declined guest can still mark a time", status in (200, 204), (status, body))
    _, summary = h.rpc("get_slot_summary", {"p_event_id": declined}, host)
    chosen = next((r for r in summary if r["slot_id"] == candidate_ids[0]), {}) if isinstance(summary, list) else {}
    h.check("the declined guest's time vote is recorded", chosen.get("yes") == 1 and any(a["user_id"] == gary and a["answer"] == "yes" for a in chosen.get("answers", [])), summary)
    _, rows = h.get("rsvps", guest, f"event_id=eq.{declined}&user_id=eq.{gary}&select=status")
    h.check("marking a time does not change a declined RSVP", rows and rows[0]["status"] == "no", rows)
    status, body = h.rpc("get_event_addresses", {"p_event_ids": [declined]}, guest)
    h.check("a declined time voter still cannot see the address", status == 200 and body == [], (status, body))
    status, body = h.rpc("get_album", {"p_event_id": declined}, guest)
    h.check("a declined time voter still cannot see photos", h.refused(status, body), (status, body))
    status, body = h.rpc("get_invite_code", {"p_event_id": declined}, guest)
    h.check("a declined time voter still cannot share the invite link", status == 200 and body is None, (status, body))
    status, body = h.rpc("create_personal_invite", {"p_event_id": declined}, guest)
    h.check("a declined time voter still cannot make a personal invite", h.refused(status, body), (status, body))
