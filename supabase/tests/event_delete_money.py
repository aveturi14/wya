#!/usr/bin/env python3
"""An event with money on it can't be deleted (#186, part of #98 and #41), and removing a guest keeps their money (#98).

Local stack only (scripts/test-db.sh runs it). The host here is not a @wya.test account, because the
database lets test accounts delete events with debts (the suites' clean-up relies on it).

    WYA_SUPABASE_URL=… WYA_SUPABASE_ANON_KEY=… python3 -I supabase/tests/event_delete_money.py
"""
import json, os, pathlib, secrets, sys, urllib.error, urllib.request, uuid
from datetime import datetime, timedelta, timezone

URL = os.environ.get("WYA_SUPABASE_URL", "")
KEY = os.environ.get("WYA_SUPABASE_ANON_KEY", "")
if not (URL.startswith(("http://127.0.0.1", "http://localhost")) and KEY):
    sys.exit("Local stack only: set WYA_SUPABASE_URL (localhost) and WYA_SUPABASE_ANON_KEY. Use scripts/test-db.sh.")
failed = []


def call(path, body=None, token=None, method=None, prefer=None, key=KEY):
    req = urllib.request.Request(URL + path, None if body is None else json.dumps(body).encode(),
                                 {"apikey": key, "Authorization": f"Bearer {token or key}", "Content-Type": "application/json",
                                  **({"Prefer": prefer} if prefer else {})}, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or "null")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    ok or failed.append(name)


def rpc(fn, args, token):
    return call(f"/rest/v1/rpc/{fn}", args, token)


def signup(name, tag):
    status, body = call("/auth/v1/signup", {"email": f"keep-{name}-{tag}@example.com", "password": secrets.token_urlsafe(18),
                                            "data": {"full_name": name.title()}})
    assert status == 200, (status, body)
    return body["access_token"], body["user"]["id"]


tag = secrets.token_hex(4)
host, host_id = signup("host", tag)
jo, jo_id = signup("jo", tag)
rpc("set_payid", {"p_value": f"{tag}@wya.test"}, host)


def make_event(title, owner_token=host, owner_id=host_id):
    status, ev = call("/rest/v1/events?select=id", {"title": title, "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": owner_id},
                      owner_token, prefer="return=representation")
    assert status == 201, (status, ev)
    event = ev[0]["id"]
    _, code = rpc("get_invite_code", {"p_event_id": event}, owner_token)
    assert rpc("accept_invite", {"p_code": code}, jo)[0] == 200
    call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{jo_id}", {"status": "yes"}, jo, method="PATCH")
    return event


def split(event):
    status, sid = rpc("create_split", {"p_event_id": event, "p_description": "Dinner", "p_total_cents": 2000,
                                       "p_shares": {host_id: 1000, jo_id: 1000}}, host)
    assert status == 200, (status, sid)
    _, debts = call(f"/rest/v1/obligations?split_id=eq.{sid}&guest_id=eq.{jo_id}&select=id", token=jo)
    return sid, debts[0]["id"]


def delete(event):
    # No return=representation: events has no table-wide select (the address column is hidden)
    return call(f"/rest/v1/events?id=eq.{event}", token=host, method="DELETE")


def exists(event):
    _, rows = call(f"/rest/v1/events?id=eq.{event}&select=id", token=host)
    return bool(rows)


# Outstanding debt -----------------------------------------------------------------------------------------
e1 = make_event(f"keep-{tag}-1")
sid, debt = split(e1)
status, body = delete(e1)
check("an event with an outstanding debt can't be deleted", status >= 400 and "has_money" in str(body), (status, body))
check("...and it is still there", exists(e1))

# Reported, then confirmed ----------------------------------------------------------------------------------
rpc("claim_paid", {"p_obligation_id": debt}, jo)
status, body = delete(e1)
check("a reported payment keeps the event too", status >= 400 and "has_money" in str(body), (status, body))
rpc("confirm_received", {"p_obligation_id": debt}, host)
status, body = delete(e1)
check("a confirmed payment keeps the event", status >= 400 and "has_money" in str(body), (status, body))
_, mine = call(f"/rest/v1/obligations?id=eq.{debt}&select=status,confirmed_at", token=jo)
_, history = call(f"/rest/v1/obligation_events?obligation_id=eq.{debt}&select=event&order=created_at", token=jo)
check("...so Jo still has the debt and its history",
      mine and mine[0]["status"] == "paid" and mine[0]["confirmed_at"] and [h["event"] for h in history] == ["reported", "confirmed"], (mine, history))

# Removing a guest leaves their money alone (#98) -------------------------------------------------------------
def sees_event(event, token):
    _, rows = call(f"/rest/v1/events?id=eq.{event}&select=id", token=token)
    return bool(rows)


def record(debt, token):
    """The debt and its history, as this person sees them."""
    _, rows = call(f"/rest/v1/obligations?id=eq.{debt}&select=status,amount_cents,confirmed_at", token=token)
    _, events = call(f"/rest/v1/obligation_events?obligation_id=eq.{debt}&select=event,actor_id&order=created_at", token=token)
    return rows, events


e_owed = make_event(f"keep-{tag}-removed")
_, owed = split(e_owed)
before = {(d, t): record(d, t) for d in (debt, owed) for t in (jo, host)}
for event in (e1, e_owed):
    status, body = rpc("remove_guest", {"p_event_id": event, "p_user_id": jo_id}, host)
    check("the host removes Jo, who loses the event", status == 200 and not sees_event(event, jo), (status, body))
check("a removed guest's confirmed payment and its history stay, for both of them",
      len(before[debt, jo][1]) == 2 and all(record(debt, t) == before[debt, t] for t in (jo, host)), (before, record(debt, jo), record(debt, host)))
check("...and what they still owe stays owed", before[owed, jo][0][0]["status"] == "owed" and all(record(owed, t) == before[owed, t] for t in (jo, host)),
      (before, record(owed, jo), record(owed, host)))
rpc("claim_paid", {"p_obligation_id": owed}, jo)
rpc("confirm_received", {"p_obligation_id": owed}, host)
rows, events = record(owed, jo)
check("...they can still pay it, and the host can still confirm",
      rows[0]["status"] == "paid" and rows[0]["confirmed_at"] and [e["event"] for e in events] == ["reported", "confirmed"], (rows, events))
status, body = delete(e1)
check("...and the event still can't be deleted", status >= 400 and "has_money" in str(body), (status, body))

# Nothing owed, or everything waived -----------------------------------------------------------------------------
e2 = make_event(f"keep-{tag}-2")
status, body = delete(e2)
check("an event with no money can be deleted", status in (200, 204) and not exists(e2), (status, body))
e3 = make_event(f"keep-{tag}-3")
sid3, _ = split(e3)
status, body = rpc("cancel_split", {"p_split_id": sid3}, host)
assert status in (200, 204), (status, body)
status, body = delete(e3)
check("...and so can one whose only bill was cancelled", status in (200, 204) and not exists(e3), (status, body))

# A payment that was ever disputed keeps its event for good (#543, part of #98) --------------------------------
def block(event, token=host):
    return rpc("event_delete_block", {"p_event_id": event}, token)[1]


def kept(event, debt, token, events):
    """The delete is refused both ways, and the history is still there."""
    direct, direct_body = delete(event)
    via_rpc, rpc_body = rpc("delete_event", {"p_event_id": event}, host)
    _, rows = call(f"/rest/v1/obligation_events?obligation_id=eq.{debt}&select=event&order=created_at", token=token)
    return (all(s >= 400 and "has_money" in str(b) for s, b in ((direct, direct_body), (via_rpc, rpc_body)))
            and exists(event) and [r["event"] for r in rows or []] == events), (direct, direct_body, via_rpc, rpc_body, rows)


e_dis = make_event(f"keep-{tag}-disputed")
sid_dis, disputed = split(e_dis)
rpc("claim_paid", {"p_obligation_id": disputed}, jo)
assert rpc("dispute_payment", {"p_obligation_id": disputed}, host)[0] in (200, 204)
assert rpc("cancel_split", {"p_split_id": sid_dis}, host)[0] in (200, 204)
ok, detail = kept(e_dis, disputed, jo, ["reported", "disputed"])
check("a disputed payment keeps the event after the bill is cancelled", ok, detail)
check("...and the app is told why", block(e_dis) == "disputed", block(e_dis))
check("...only the host is told", block(e_dis, jo) is None and rpc("event_delete_block", {"p_event_id": e_dis}, None)[0] >= 400)


def collection(event):
    status, cid = rpc("create_collection", {"p_event_id": event, "p_title": "Tickets", "p_per_person_cents": 1000,
                                            "p_min_people": 2, "p_deadline": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()}, host)
    assert status == 200, (status, cid)
    assert rpc("join_collection", {"p_id": cid}, jo)[0] == 200
    _, rows = call(f"/rest/v1/obligations?collection_id=eq.{cid}&guest_id=eq.{jo_id}&select=id", token=jo)
    return cid, rows[0]["id"]


e_col = make_event(f"keep-{tag}-disputed-collection")
cid, share = collection(e_col)
rpc("claim_paid", {"p_obligation_id": share}, jo)
assert rpc("dispute_payment", {"p_obligation_id": share}, host)[0] in (200, 204)
assert rpc("cancel_collection", {"p_id": cid}, host)[0] in (200, 204)
ok, detail = kept(e_col, share, jo, ["reported", "disputed"])
check("a disputed share keeps the event after the collection is cancelled", ok, detail)

e_again = make_event(f"keep-{tag}-disputed-then-paid")
cid, share = collection(e_again)
rpc("claim_paid", {"p_obligation_id": share}, jo)
rpc("dispute_payment", {"p_obligation_id": share}, host)
rpc("claim_paid", {"p_obligation_id": share}, jo)
assert rpc("confirm_received", {"p_obligation_id": share}, host)[0] in (200, 204)
assert rpc("cancel_collection", {"p_id": cid}, host)[0] in (200, 204)
assert rpc("mark_refunded", {"p_obligation_id": share}, host)[0] in (200, 204)
ok, detail = kept(e_again, share, jo, ["reported", "disputed", "reported", "confirmed", "refunded"])
check("disputed, then paid, cancelled and refunded: the event stays", ok, detail)
check("...because of the dispute", block(e_again) == "disputed", block(e_again))

# A debt between two guests: the host can't read it, but is still told before the confirm
pat, pat_id = signup("pat", tag)
e_guests = make_event(f"keep-{tag}-between-guests")
assert rpc("accept_invite", {"p_code": rpc("get_invite_code", {"p_event_id": e_guests}, host)[1]}, pat)[0] == 200
call(f"/rest/v1/rsvps?event_id=eq.{e_guests}&user_id=eq.{pat_id}", {"status": "yes"}, pat, method="PATCH")
rpc("set_payid", {"p_value": f"pat-{tag}@wya.test"}, pat)
status, sid_guests = rpc("create_split", {"p_event_id": e_guests, "p_description": "Taxi", "p_total_cents": 2000,
                                          "p_shares": {pat_id: 1000, jo_id: 1000}}, pat)
assert status == 200, (status, sid_guests)
check("the host is told about money between two guests", block(e_guests) == "money", block(e_guests))
_, rows = call(f"/rest/v1/obligations?split_id=eq.{sid_guests}&guest_id=eq.{jo_id}&select=id", token=jo)
rpc("claim_paid", {"p_obligation_id": rows[0]["id"]}, jo)
rpc("dispute_payment", {"p_obligation_id": rows[0]["id"]}, pat)
assert rpc("cancel_split", {"p_split_id": sid_guests}, pat)[0] in (200, 204)
check("...and about a dispute between them", block(e_guests) == "disputed", block(e_guests))

# Reported but never disputed: cancelling leaves the report standing, as before, and the reason is the money
e_rep = make_event(f"keep-{tag}-reported")
sid_rep, reported = split(e_rep)
rpc("claim_paid", {"p_obligation_id": reported}, jo)
assert rpc("cancel_split", {"p_split_id": sid_rep}, host)[0] in (200, 204)
check("a report that was never disputed isn't called a dispute", block(e_rep) == "money", block(e_rep))

# Deleting an account never deletes events, so dispute history doesn't get it stuck
leaver, leaver_id = signup("leaver", tag)
old_host, old_host_id = signup("oldhost", tag)
rpc("set_payid", {"p_value": f"old-{tag}@wya.test"}, old_host)
e_old = make_event(f"keep-{tag}-old", old_host, old_host_id)
assert rpc("accept_invite", {"p_code": rpc("get_invite_code", {"p_event_id": e_old}, old_host)[1]}, leaver)[0] == 200
call(f"/rest/v1/rsvps?event_id=eq.{e_old}&user_id=eq.{leaver_id}", {"status": "yes"}, leaver, method="PATCH")
status, sid_old = rpc("create_split", {"p_event_id": e_old, "p_description": "Dinner", "p_total_cents": 2000,
                                       "p_shares": {old_host_id: 1000, leaver_id: 1000}}, old_host)
assert status == 200, (status, sid_old)
_, rows = call(f"/rest/v1/obligations?split_id=eq.{sid_old}&guest_id=eq.{leaver_id}&select=id", token=leaver)
old_debt = rows[0]["id"]
rpc("claim_paid", {"p_obligation_id": old_debt}, leaver)
rpc("dispute_payment", {"p_obligation_id": old_debt}, old_host)
assert rpc("cancel_split", {"p_split_id": sid_old}, old_host)[0] in (200, 204)
call(f"/rest/v1/events?id=eq.{e_old}", {"date": "2000-01-01T00:00:00Z"}, old_host, method="PATCH")
status, body = rpc("delete_my_account", {}, leaver)
check("a guest with dispute history can delete their account", status in (200, 204), (status, body))
_, rows = call(f"/rest/v1/obligation_events?obligation_id=eq.{old_debt}&select=event", token=old_host)
check("...and the history stays", len(rows) == 2, rows)
status, body = rpc("delete_my_account", {}, old_host)
check("a host with dispute history can delete their account", status in (200, 204), (status, body))

# Delete first, then clean guest-uploaded files (#231) --------------------------------------------------------
def photo(event):
    pid = str(uuid.uuid4())
    paths = [f"{event}/{jo_id}/{pid}.jpg", f"{event}/{jo_id}/{pid}_thumb.jpg"]
    jpeg = (pathlib.Path(__file__).parent / "fixtures/tiny.jpg").read_bytes()
    for path in paths:
        req = urllib.request.Request(URL + f"/storage/v1/object/album/{path}", jpeg,
                                     {"apikey": KEY, "Authorization": f"Bearer {jo}", "Content-Type": "image/jpeg"}, method="POST")
        with urllib.request.urlopen(req) as response:
            assert response.status == 200
    status, body = rpc("add_photo", {"p_event_id": event, "p_photo_id": pid, "p_width": 8, "p_height": 8}, jo)
    assert status == 200, (status, body)
    return paths


def sign(path, token):
    return call(f"/storage/v1/object/sign/album/{path}", {"expiresIn": 60}, token)[0]


e4 = make_event(f"keep-{tag}-photos")
paths = photo(e4)
_, no_money = call(f"/rest/v1/obligations?event_id=eq.{e4}&select=id", token=host)
assert no_money == []
sid4, _ = split(e4)  # Money appears after the screen's preflight count.
status, body = rpc("delete_event", {"p_event_id": e4}, host)
check("a delete racing with money is refused", status >= 400 and "has_money" in str(body), (status, body))
check("a refused delete preserves guest album files", all(sign(path, jo) == 200 for path in paths))
check("a refused delete preserves the event", exists(e4))
status, body = rpc("delete_event", {"p_event_id": e4}, jo)
check("a guest cannot delete the event", status == 403, (status, body))
status, body = rpc("delete_event", {"p_event_id": e4}, None)
check("a signed-out caller cannot delete the event", status >= 400, (status, body))
assert rpc("cancel_split", {"p_split_id": sid4}, host)[0] in (200, 204)
status, body = rpc("delete_event", {"p_event_id": e4}, host)
check("delete returns album paths only after the event is gone", status == 200 and sorted(body) == sorted(paths) and not exists(e4), (status, body))
check("the former host can still access files for cleanup", all(sign(path, host) == 200 for path in paths))
other, other_id = signup("other", tag)
check("unrelated people cannot read deleted album files", all(sign(path, other) >= 400 for path in paths))
status, body = call("/storage/v1/object/album", {"prefixes": paths}, other, method="DELETE")
check("unrelated people cannot remove deleted album files", all(sign(path, host) == 200 for path in paths), (status, body))
status, body = call("/rest/v1/events?select=id", {"id": e4, "title": "Reused id", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": other_id}, other, prefer="return=representation")
check("a deleted event identifier stays reserved on direct insert", status == 400 and "no longer available" in str(body), (status, body))
status, body = rpc("create_event", {"p_event": {"id": e4, "title": "Reserved id", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x"}}, other)
check("a deleted event identifier stays reserved through create_event", status == 400 and "no longer available" in str(body), (status, body))
status, replacement = call("/rest/v1/events?select=id", {"title": "New identifier", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": other_id}, other, prefer="return=representation")
assert status == 201, (status, replacement)
status, body = call(f"/rest/v1/events?id=eq.{replacement[0]['id']}", {"id": e4}, other, method="PATCH")
check("a deleted event identifier stays reserved on identifier updates", status == 400 and "no longer available" in str(body), (status, body))
check("deleted album access stays limited to its former host", all(sign(path, other) >= 400 and sign(path, host) == 200 for path in paths))
status, body = call("/storage/v1/object/album", {"prefixes": paths}, host, method="DELETE")
check("the former host removes guest files after the event is deleted", status == 200 and all(sign(path, jo) >= 400 for path in paths), (status, body))
status, body = rpc("delete_event", {"p_event_id": e4}, host)
check("repeating a delete refuses instead of claiming success", status == 403, (status, body))


e5 = make_event(f"keep-{tag}-empty-album")
status, body = rpc("delete_event", {"p_event_id": e5}, host)
check("an event without registered photos deletes with an empty file list", status == 200 and body == [], (status, body))
status, body = call("/rest/v1/events?select=id", {"id": e5, "title": "Reserved empty id", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": other_id}, other, prefer="return=representation")
check("a deleted event identifier stays reserved without registered photos", status == 400 and "no longer available" in str(body), (status, body))

# Legacy clients delete directly, and a lost cleanup leaves guest files behind.
legacy = make_event(f"keep-{tag}-legacy-delete")
legacy_paths = photo(legacy)
status, body = delete(legacy)
check("a legacy direct delete removes the event", status in (200, 204) and not exists(legacy), (status, body))
check("the former host can clean guest files after a direct delete", all(sign(path, host) == 200 for path in legacy_paths))
status, body = call("/rest/v1/events?select=id", {"id": legacy, "title": "Reused legacy id", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": other_id}, other, prefer="return=representation")
check("a directly deleted identifier cannot be reused", status == 400 and "no longer available" in str(body), (status, body))
check("attempted identifier reuse grants no access to leftover guest files", all(sign(path, other) >= 400 and sign(path, jo) == 200 for path in legacy_paths))
status, body = call("/storage/v1/object/album", {"prefixes": legacy_paths}, host, method="DELETE")
check("the former host cleans a directly deleted album", status == 200 and all(sign(path, jo) >= 400 for path in legacy_paths), (status, body))

service = os.environ.get("WYA_SUPABASE_SERVICE_KEY")
if service:
    retiring, retiring_id = signup("retiring", tag)
    e6 = make_event(f"keep-{tag}-retiring", retiring, retiring_id)
    retained = photo(e6)
    status, body = rpc("delete_event", {"p_event_id": e6}, retiring)
    check("delete a throwaway host's event before account removal", status == 200 and sorted(body) == sorted(retained), (status, body))
    # Also cover auth's direct cascade while a hosted event still exists.
    status, created = call("/rest/v1/events?select=id", {"title": f"keep-{tag}-account-cascade", "date": "2099-01-01T00:00:00Z", "address": "x", "host_id": retiring_id}, retiring, prefer="return=representation")
    assert status == 201, (status, created)
    cascaded = created[0]["id"]
    # Model a disconnected app: the deleted album's files have not yet been cleaned up.
    status, body = call(f"/auth/v1/admin/users/{retiring_id}", method="DELETE", key=service)
    check("remove the throwaway auth identity on the local stack", status == 200, (status, body))
    status, body = call("/rest/v1/events?select=id", {"id": cascaded, "title": "Reserved after auth cascade", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": other_id}, other, prefer="return=representation")
    check("auth-user cascade also reserves the deleted event identifier", status == 400 and "no longer available" in str(body), (status, body))
    status, body = call("/rest/v1/events?select=id", {"id": e6, "title": "Reserved after account removal", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": other_id}, other, prefer="return=representation")
    check("a deleted identifier stays reserved after its former host account is removed", status == 400 and "no longer available" in str(body), (status, body))
    check("account removal grants nobody else access to the deleted album", all(sign(path, jo) == 200 and sign(path, other) >= 400 for path in retained))
    check("account removal ends former-host cleanup authority", all(sign(path, retiring) >= 400 for path in retained))
    call("/storage/v1/object/album", {"prefixes": retained}, jo, method="DELETE")
else:
    print("SKIP former-host account-removal fixture: needs local WYA_SUPABASE_SERVICE_KEY")

sys.exit(1 if failed else 0)
