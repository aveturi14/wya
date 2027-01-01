#!/usr/bin/env python3
"""delete_my_account (#55, #41), on throwaway accounts. Never run it with a seed account.

    python3 -I supabase/tests/delete_account.py     (wya-dev; reads .env)
    scripts/test-db.sh runs it on the local stack (WYA_SUPABASE_URL, WYA_SUPABASE_ANON_KEY)
"""
import datetime, json, os, pathlib, secrets, sys, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
env = dict(l.split("=", 1) for l in (ROOT / ".env").read_text().splitlines() if "=" in l and not l.startswith("#"))
URL = os.environ.get("WYA_SUPABASE_URL") or env["EXPO_PUBLIC_SUPABASE_URL"].strip('"')
KEY = os.environ.get("WYA_SUPABASE_ANON_KEY") or env["EXPO_PUBLIC_SUPABASE_ANON_KEY"].strip('"')
assert "gvfcjxldokhodgnmmqar" in URL or URL.startswith(("http://127.0.0.1", "http://localhost")), "only runs against wya-dev or a local stack"
failed = []


def call(path, body=None, token=None, method=None, prefer=None):
    req = urllib.request.Request(URL + path, None if body is None else json.dumps(body).encode(),
                                 {"apikey": KEY, "Authorization": f"Bearer {token or KEY}", "Content-Type": "application/json",
                                  **({"Prefer": prefer} if prefer else {})},
                                 method=method)
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, json.loads(r.read() or "null")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    ok or failed.append(name)


def signup(name):
    email, password = f"delete-{secrets.token_hex(4)}@wya.test", secrets.token_urlsafe(18)
    status, body = call("/auth/v1/signup", {"email": email, "password": password, "data": {"full_name": name}})
    assert status == 200, (status, body)
    return email, password, body["access_token"], body["user"]["id"]


def rpc(fn, args, token):
    return call(f"/rest/v1/rpc/{fn}", args, token)


def delete_me(token):
    return call("/functions/v1/delete-account", {}, token)


email, password, token, uid = signup("Temp Person")
_, _, friend, friend_id = signup("Temp Friend")

status, body = rpc("delete_my_account", {}, None)
check("logged-out visitors can't call it", status in (401, 403, 404), (status, body))
status, body = delete_me(None)
check("...nor the function", status == 401, (status, body))

# The friend hosts; Temp Person joins and the friend splits a bill with them
status, event = call("/rest/v1/events?select=id", {"title": "delete test", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": friend_id},
                     friend, prefer="return=representation")
assert status == 201, (status, event)
event = event[0]["id"]
_, code = rpc("get_invite_code", {"p_event_id": event}, friend)
status, body = rpc("accept_invite", {"p_code": code}, token)
assert status == 200, (status, body, code)
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{uid}", {"status": "yes"}, token, method="PATCH")
rpc("set_payid", {"p_value": f"{friend_id[:8]}@wya.test"}, friend)  # asking to be paid needs one (#47)
status, split = rpc("create_split", {"p_event_id": event, "p_description": "Lunch", "p_total_cents": 2000,
                                     "p_shares": {friend_id: 1000, uid: 1000}}, friend)
assert status == 200, (status, split)
# The friend also runs a collection with a link, and Temp Person asks to join it (#221)
deadline = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=2)).isoformat()
status, collection = rpc("create_standalone_collection", {"p_title": "delete test", "p_per_person_cents": 1000,
                                                          "p_min_people": 2, "p_deadline": deadline}, friend)
assert status == 200, (status, collection)
_, link = rpc("set_collection_link", {"p_collection_id": collection}, friend)
status, body = rpc("request_to_join", {"p_code": link}, token)
assert status == 200, (status, body)
waiting = f"/rest/v1/collection_requests?collection_id=eq.{collection}&user_id=eq.{uid}&select=status"
status, rows = call(waiting, token=friend)
check("the organiser sees the waiting request", rows == [{"status": "requested"}], (status, rows))

_, debts = call(f"/rest/v1/obligations?split_id=eq.{split}&select=id", token=token)
debt = {"p_obligation_id": debts[0]["id"]}

status, body = delete_me(token)
check("refused while they owe money", status == 400 and "has_debts" in str(body), (status, body))
rpc("claim_paid", debt, token)
status, body = delete_me(token)
check("...still refused while the payment is unconfirmed", status == 400 and "has_debts" in str(body), (status, body))
rpc("confirm_received", debt, friend)

# Reports and hidden people (#561)
for who, other in ((token, friend_id), (friend, uid)):
    status, body = rpc("hide_person", {"p_user": other}, who)
    assert status in (200, 204), (status, body)
status, body = rpc("report_item", {"p_kind": "person", "p_target": friend_id, "p_event": event, "p_type": "spam"}, token)
assert status in (200, 204), (status, body)

status, mine = rpc("export_my_data", {}, token)
check("export has their email, RSVP and debt", status == 200 and mine["email"] == email and len(mine["rsvps"]) == 1
      and len(mine["debts"]) == 1, (status, mine))

more = ["collections_organised", "collection_requests", "poll_votes", "slot_votes", "circles", "host_mutes", "bills_paid_for", "receipts_scanned"]
check("export also covers collections, votes, circles, mutes, bills and receipts", all(k in mine for k in more), [k for k in more if k not in mine])
check("export has who they hid and what they reported", [r["hidden_id"] for r in mine["hidden_people"]] == [friend_id]
      and [r["target_id"] for r in mine["reports_made"]] == [friend_id], mine)

rpc("set_payid", {"p_value": f"{uid[:8]}@wya.test"}, token)
status, mine_open = rpc("create_standalone_collection", {"p_title": "temp", "p_per_person_cents": 1000,
                                                         "p_min_people": 2, "p_deadline": deadline}, token)
assert status == 200, (status, mine_open)
status, body = delete_me(token)
check("refused while organising an open collection", status == 400 and "has_open_collections" in str(body), (status, body))
status, body = rpc("cancel_collection", {"p_id": mine_open}, token)
assert status in (200, 204), (status, body)

status, body = call("/rest/v1/events", {"title": "temp", "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x", "host_id": uid}, token)
assert status == 201, (status, body)
status, body = delete_me(token)
check("refused while hosting an upcoming event", status == 400 and "has_upcoming_events" in str(body), (status, body))
call(f"/rest/v1/events?host_id=eq.{uid}", token=token, method="DELETE")

# An open event has no set time, so it counts as upcoming even after its earliest candidate time (#308, ACC-E32)
open_event = {"title": "temp open", "date": "2020-01-01T00:00:00Z", "kind": "open", "venue_name": "x", "address": "x"}
status, body = call("/rest/v1/events", {**open_event, "host_id": uid}, token)
assert status == 201, (status, body)
status, body = rpc("delete_my_account", {}, token)
check("refused while hosting an open event whose earliest time has passed", status == 400 and "has_upcoming_events" in str(body), (status, body))
if status != 400:
    sys.exit("the account is gone, so the rest can't run")
call(f"/rest/v1/events?host_id=eq.{uid}", token=token, method="DELETE")
status, rows = call("/rest/v1/events?select=id", {**open_event, "host_id": friend_id}, friend, prefer="return=representation")
assert status == 201, (status, rows)
friend_open = rows[0]["id"]
_, code = rpc("get_invite_code", {"p_event_id": friend_open}, friend)
status, body = rpc("accept_invite", {"p_code": code}, token)
assert status == 200, (status, body)

status, body = delete_me(token)
check("deletes the account", status == 200, (status, body))
status, hidden_rows = rpc("get_hidden_people", {}, friend)
check("...who leaves other people's hidden lists, with a report made", status == 200 and hidden_rows == [], (status, hidden_rows))
status, rows = call(f"/rest/v1/rsvps?event_id=eq.{friend_open}&user_id=eq.{uid}&select=status", token=friend)
check("their answer to an event with no set time is gone", status == 200 and rows == [], (status, rows))
# Auth must still read the deleted user: an 'infinity' ban made this 500 and the app's sign-out hang (#311)
status, body = call("/auth/v1/logout?scope=global", {}, token)
check("signing out afterwards doesn't break Auth", status < 500, (status, body))
status, rows = call(f"/rest/v1/profiles?id=eq.{uid}&select=full_name,avatar_url", token=token)
check("the profile reads Deleted user", rows == [{"full_name": "Deleted user", "avatar_url": None}], (status, rows))
status, body = call("/auth/v1/token?grant_type=password", {"email": email, "password": password})
check("the old sign-in no longer works", status == 400, (status, body))
status, rows = call(f"/rest/v1/obligations?split_id=eq.{split}&select=status,amount_cents,confirmed_at", token=friend)
check("the friend still has the payment history", status == 200 and len(rows) == 1 and rows[0]["status"] == "paid"
      and rows[0]["amount_cents"] == 1000 and rows[0]["confirmed_at"], (status, rows))
status, rows = call(f"/rest/v1/obligation_events?obligation_id=eq.{debt['p_obligation_id']}&select=event&order=created_at", token=friend)
check("...and its history (reported, confirmed) outlives the deleted account", status == 200
      and [r["event"] for r in rows] == ["reported", "confirmed"], (status, rows))

status, rows = call(waiting, token=friend)
check("their waiting collection request is gone", status == 200 and rows == [], (status, rows))

# A refund request keeps the person collecting; saying no lets both go (#553)
_, _, collector, _ = signup("Temp Collector")
_, _, asker, asker_id = signup("Temp Asker")
rpc("set_payid", {"p_value": f"{asker_id[:8]}@wya.test"}, collector)
status, booked = rpc("create_standalone_collection", {"p_title": "refund test", "p_per_person_cents": 1000,
                                                      "p_min_people": 1, "p_deadline": deadline}, collector)
assert status == 200, (status, booked)
_, link = rpc("set_collection_link", {"p_collection_id": booked}, collector)
assert rpc("request_to_join", {"p_code": link}, asker)[0] == 200
status, body = rpc("approve_request", {"p_collection_id": booked, "p_user_id": asker_id}, collector)
assert status in (200, 204), (status, body)
_, rows = call(f"/rest/v1/obligations?collection_id=eq.{booked}&select=id", token=asker)
share = {"p_obligation_id": rows[0]["id"]}
for fn, args, who in (("claim_paid", share, asker), ("confirm_received", share, collector),
                      ("mark_booked", {"p_id": booked}, collector), ("leave_collection", {"p_id": booked}, asker)):
    status, body = rpc(fn, args, who)
    assert status in (200, 204), (fn, status, body)
status, body = delete_me(collector)
check("refused while someone waits for a refund", status == 400 and "refunds_due" in str(body), (status, body))
status, body = rpc("refuse_refund", share, collector)
assert status in (200, 204), (status, body)
status, body = delete_me(asker)
check("someone who was told no can delete their account", status == 200, (status, body))
status, body = delete_me(collector)
check("...and so can the person who said no", status == 200, (status, body))

# Clean up: remove the temp events (the collection goes with its hidden event) and the friend
_, hidden = call(f"/rest/v1/collections?id=eq.{collection}&select=event_id", token=friend)
call(f"/rest/v1/events?id=eq.{hidden[0]['event_id']}", token=friend, method="DELETE")
call(f"/rest/v1/events?id=eq.{event}", token=friend, method="DELETE")
call(f"/rest/v1/events?id=eq.{friend_open}", token=friend, method="DELETE")
delete_me(friend)

sys.exit(1 if failed else 0)
