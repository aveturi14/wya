#!/usr/bin/env python3
"""create_event, update_event and create_bill are all or nothing (#44).

    python3 -I supabase/tests/atomic_create.py     (wya-dev only; needs WYA_TEST_PASSWORD)
"""
import os, pathlib, sys, uuid

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent / "phase8"))
import _harness as H  # noqa: E402

h = H.Harness()
h.password = os.environ["WYA_TEST_PASSWORD"]
host, guest = h.login(H.HOST), h.login(H.GUEST)
failed = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    ok or failed.append(name)


def rows(eid):
    return h.get("events", host, f"id=eq.{eid}&select=title,kind,theme,allow_guest_invites")[1]


eid = str(uuid.uuid4())
event = {"id": eid, "title": H.TEMP_PREFIX + "atomic", "date": h.iso(72), "address": H.TEMP_ADDRESS,
         "contact_numbers": ["0400 000 000"], "venue_images": []}
try:
    status, body = h.rpc("create_event", {"p_event": {**event, "kind": "open"}, "p_slots": [{"starts_at": h.iso(-5)}]}, host)
    check("a bad time fails the whole create", status >= 400 and rows(eid) == [], (status, body, rows(eid)))
    status, body = h.rpc("create_event", {"p_event": event, "p_link": {"max_uses": -1, "requires_approval": False}}, host)
    check("...so does a bad invite limit", status >= 400 and rows(eid) == [], (status, body))

    status, body = h.rpc("create_event", {"p_event": event, "p_link": {"max_uses": 5, "requires_approval": True}}, host)
    check("creates the event", status == 200 and body == eid, (status, body))
    h.temp_events.append((eid, H.HOST))
    check("columns not sent keep their defaults", rows(eid)[0]["allow_guest_invites"] is True and rows(eid)[0]["theme"], rows(eid))
    status, body = h.rpc("create_event", {"p_event": event}, host)
    check("a retry returns the same event", status == 200 and body == eid and len(rows(eid)) == 1, (status, body))
    status, body = h.rpc("create_event", {"p_event": event}, guest)
    check("someone else can't claim that id", status >= 400, (status, body))
    status, body = h.rpc("create_event", {"p_event": {**event, "id": str(uuid.uuid4()), "host_id": H.IDS[H.HOST]}}, None)
    check("logged-out visitors can't call it", status in (401, 403, 404), (status, body))

    link = {"max_uses": 5, "requires_approval": True}
    status, body = h.rpc("update_event", {"p_event_id": eid, "p_event": {"title": "changed", "notes": "n"},
                                          "p_link": {**link, "max_uses": -1}}, host)
    check("a failed edit changes nothing", status >= 400 and rows(eid)[0]["title"] == event["title"], (status, body, rows(eid)))
    status, body = h.rpc("update_event", {"p_event_id": eid, "p_event": {"title": "changed", "notes": "n"}, "p_link": link}, guest)
    check("only the host can edit", status >= 400 and rows(eid)[0]["title"] == event["title"], (status, body))
    status, body = h.rpc("update_event", {"p_event_id": eid, "p_event": {"title": H.TEMP_PREFIX + "edited", "notes": "n"}, "p_link": link}, host)
    check("the host's edit saves", status in (200, 204) and rows(eid)[0]["title"].endswith("edited"), (status, body))

    def drafts():
        return h.get("receipts", host, f"event_id=eq.{eid}&select=id")[1]

    bill = {"p_event_id": eid, "p_total_cents": 2400, "p_description": "Pizza"}
    status, body = h.rpc("create_bill", {**bill, "p_items": [{"name": "Pizza", "amount_cents": 2400, "kind": "nonsense"}]}, host)
    check("a bad line leaves no empty draft", status >= 400 and drafts() == [], (status, body, drafts()))
    good = {**bill, "p_items": [{"name": "Pizza", "quantity": 1, "amount_cents": 2400, "kind": "item"}]}
    status, first = h.rpc("create_bill", good, host)
    check("creates the bill", status == 200 and len(drafts()) == 1, (status, first))
    status, again = h.rpc("create_bill", good, host)
    check("a retry reuses the draft", again == first and len(drafts()) == 1, (status, again, drafts()))

    # Every field the event form sends (src/components/EventForm.tsx), through both functions
    full = {"title": H.TEMP_PREFIX + "full form", "description": None, "date": h.iso(48), "end_date": h.iso(50), "kind": "fixed",
            "venue_name": "v", "address": H.TEMP_ADDRESS, "dress_code": None, "notes": "n", "cover_image": None,
            "venue_images": ["https://example.com/a.jpg"], "contact_numbers": ["0400 000 000"], "allow_guest_invites": False,
            "max_guests": 8, "theme": "ocean", "poster_line": "p", "stickers": ["BYO"], "deposit_mode": "none",
            "deposit_cents": 500, "cutoff_hours": 24}
    fid = str(uuid.uuid4())
    status, body = h.rpc("create_event", {"p_event": {**full, "id": fid}}, host)
    check("the whole form creates", status == 200, (status, body))
    h.temp_events.append((fid, H.HOST))
    status, body = h.rpc("update_event", {"p_event_id": fid, "p_event": {**full, "stickers": []}, "p_link": link}, host)
    _, got = h.get("events", host, f"id=eq.{fid}&select=stickers,venue_images,max_guests,theme")
    check("...and saves", status in (200, 204) and got[0] == {"stickers": [], "venue_images": full["venue_images"],
                                                         "max_guests": 8, "theme": "ocean"}, (status, body, got))
finally:
    h.cleanup()
sys.exit(1 if failed else 0)
