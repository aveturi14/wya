#!/usr/bin/env python3
"""A code-only guest (no password) end to end (#96): gets paid by PayID, exports, deletes, can't come back.

Local stack only (scripts/test-db.sh runs it). It needs the service key to mint a sign-in code
without an inbox, and that key must never be pointed at wya-dev.

    WYA_SUPABASE_URL=… WYA_SUPABASE_ANON_KEY=… WYA_SUPABASE_SERVICE_KEY=… python3 -I supabase/tests/code_only_account.py
"""
import json, os, secrets, sys, urllib.error, urllib.request, uuid

URL = os.environ.get("WYA_SUPABASE_URL", "")
KEY = os.environ.get("WYA_SUPABASE_ANON_KEY", "")
SERVICE = os.environ.get("WYA_SUPABASE_SERVICE_KEY", "")
if not (URL.startswith(("http://127.0.0.1", "http://localhost")) and KEY and SERVICE):
    sys.exit("Local stack only: set WYA_SUPABASE_URL (localhost), WYA_SUPABASE_ANON_KEY and WYA_SUPABASE_SERVICE_KEY. Use scripts/test-db.sh.")
failed = []


def call(path, body=None, token=None, method=None, key=KEY, prefer=None):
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


def sign_in_with_code(email, name):
    """What the guest does: ask for a code, type it in. Here the code comes from the admin API, not an inbox."""
    status, link = call("/auth/v1/admin/generate_link", {"type": "magiclink", "email": email, "data": {"full_name": name}}, key=SERVICE)
    assert status == 200, (status, link)
    status, session = call("/auth/v1/verify", {"type": "email", "email": email, "token": link["email_otp"]})
    assert status == 200, (status, session)
    return session


tag = secrets.token_hex(4)
email = f"code-only-{tag}@wya.test"
session = sign_in_with_code(email, "Code Guest")
token, uid = session["access_token"], session["user"]["id"]
check("a code is enough to sign in", bool(token))
status, body = call("/auth/v1/token?grant_type=password", {"email": email, "password": "anything-at-all"})
check("...and there is no password to guess", status == 400, (status, body))

pw = secrets.token_urlsafe(18)
status, friend = call("/auth/v1/signup", {"email": f"code-friend-{tag}@wya.test", "password": pw, "data": {"full_name": "Pat Payer"}})
assert status == 200, (status, friend)
friend_token, friend_id = friend["access_token"], friend["user"]["id"]

# A phone is optional, including after clearing it in Profile (#237).
status, phone = rpc("get_my_phone", {}, token)
check("a code account starts without a phone", status == 200 and phone is None, (status, phone))
status, body = call(f"/rest/v1/profiles?id=eq.{uid}", {"phone": "+61400000000"}, token, method="PATCH")
check("a phone can be saved optionally", status == 204, (status, body))
status, body = call(f"/rest/v1/profiles?id=eq.{uid}", {"phone": None}, token, method="PATCH")
check("the optional phone can be cleared", status == 204, (status, body))
status, phone = rpc("get_my_phone", {}, token)
check("the cleared phone stays empty", status == 200 and phone is None, (status, phone))

# The code guest hosts, sets a PayID, and splits a bill they paid for
status, body = rpc("set_payid", {"p_value": f"{tag}@wya.test"}, token)
check("a code account can set a PayID", status in (200, 204), (status, body))
status, event = rpc("create_event", {"p_event": {"id": str(uuid.uuid4()), "title": "code-only test",
    "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "x"}}, token)
check("a code account without a phone can host", status == 200 and isinstance(event, str), (status, event))
assert status == 200, (status, event)
_, code = rpc("get_invite_code", {"p_event_id": event}, token)
status, body = rpc("accept_invite", {"p_code": code}, friend_token)
assert status == 200, (status, body)
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{friend_id}", {"status": "yes"}, friend_token, method="PATCH")
status, split = rpc("create_split", {"p_event_id": event, "p_description": "Dinner", "p_total_cents": 4000,
                                     "p_shares": {uid: 2000, friend_id: 2000}}, token)
check("a code account can ask to be paid", status == 200, (status, split))
_, debts = call(f"/rest/v1/obligations?split_id=eq.{split}&select=id", token=friend_token)
debt = {"p_obligation_id": debts[0]["id"]}
rpc("claim_paid", debt, friend_token)
status, body = rpc("confirm_received", debt, token)
check("...and confirm the money arrived", status in (200, 204), (status, body))

status, mine = rpc("export_my_data", {}, token)
check("their export has the email, the event and the payment", status == 200 and mine["email"] == email
      and len(mine["events_hosted"]) == 1 and len(mine["debts"]) == 1, (status, mine))

status, body = rpc("delete_my_account", {}, token)
check("refused while hosting an upcoming event", status == 400 and "has_upcoming_events" in str(body), (status, body))
# The event ends (not deleted: that would take the bill with it, and the friend's payment history)
call(f"/rest/v1/events?id=eq.{event}", {"date": "2000-01-01T00:00:00Z"}, token, method="PATCH")
status, body = rpc("delete_my_account", {}, token)
check("deletes the account", status in (200, 204), (status, body))

status, rows = call(f"/rest/v1/profiles?id=eq.{uid}&select=full_name,avatar_url", token=friend_token)
check("the profile reads Deleted user", rows == [{"full_name": "Deleted user", "avatar_url": None}], (status, rows))
status, body = call("/auth/v1/token?grant_type=refresh_token", {"refresh_token": session["refresh_token"]})
check("the old session can't be refreshed", status >= 400, (status, body))
status, rows = call(f"/rest/v1/obligations?split_id=eq.{split}&select=status,amount_cents,confirmed_at", token=friend_token)
check("the friend still has the payment history", status == 200 and len(rows) == 1 and rows[0]["status"] == "paid" and rows[0]["confirmed_at"], (status, rows))

# The same address, a new code: a fresh account, nothing carried over
again = sign_in_with_code(email, "Code Guest")
check("the same address starts a new account", again["user"]["id"] != uid, again["user"]["id"])
status, rows = call(f"/rest/v1/events?host_id=eq.{uid}&select=id", token=again["access_token"])
check("...that can't see the old one's data", rows == [], (status, rows))

rpc("delete_my_account", {}, again["access_token"])
rpc("delete_my_account", {}, friend_token)
sys.exit(1 if failed else 0)
