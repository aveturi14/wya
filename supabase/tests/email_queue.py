#!/usr/bin/env python3
"""The email queue (#187, part of #100): one email per reminder, pause, resume, stop, opt-out.

Local stack only (scripts/test-db.sh runs it): it needs the service key to call claim_emails, and that key
must never be pointed at wya-dev. Nothing is sent; claim_emails is what the sender will call.

    WYA_SUPABASE_URL=… WYA_SUPABASE_ANON_KEY=… WYA_SUPABASE_SERVICE_KEY=… python3 -I supabase/tests/email_queue.py
"""
import datetime, json, os, secrets, sys, urllib.error, urllib.request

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


def rpc(fn, args, token=None, key=KEY):
    return call(f"/rest/v1/rpc/{fn}", args, token, key=key)


def signup(name, tag):
    email = f"emailq-{name}-{tag}@wya.test"
    status, body = call("/auth/v1/signup", {"email": email, "password": secrets.token_urlsafe(18), "data": {"full_name": name.title()}})
    assert status == 200, (status, body)
    return email, body["access_token"], body["user"]["id"]


tag = secrets.token_hex(4)
title = f"emailq-{tag}"
payer_email, payer, payer_id = signup("payer", tag)
jo_email, jo, jo_id = signup("jo", tag)

status, event = call("/rest/v1/events?select=id", {"title": title, "date": "2099-01-01T00:00:00Z", "venue_name": "x", "address": "secret street 1", "host_id": payer_id},
                     payer, prefer="return=representation")
assert status == 201, (status, event)
event = event[0]["id"]
_, code = rpc("get_invite_code", {"p_event_id": event}, payer)
status, body = rpc("accept_invite", {"p_code": code}, jo)
assert status == 200, (status, body)
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{jo_id}", {"status": "yes"}, jo, method="PATCH")
rpc("set_payid", {"p_value": f"{tag}@wya.test"}, payer)


def claim():
    """What the sender does, and only for this test's event."""
    status, rows = rpc("claim_emails", {"p_limit": 50}, key=SERVICE)
    assert status == 200, (status, rows)
    return [r for r in rows if r["event_title"] == title]


def split(label):
    status, sid = rpc("create_split", {"p_event_id": event, "p_description": label, "p_total_cents": 2000,
                                       "p_shares": {payer_id: 1000, jo_id: 1000}}, payer)
    assert status == 200, (status, sid)
    _, debts = call(f"/rest/v1/obligations?split_id=eq.{sid}&guest_id=eq.{jo_id}&select=id", token=jo)
    return sid, {"p_obligation_id": debts[0]["id"]}


def kinds(rows, who):
    return sorted(r["type"] for r in rows if r["to_email"] == who)


# Who can ask for the queue ---------------------------------------------------------------------
status, body = rpc("claim_emails", {"p_limit": 5}, jo)
check("a signed-in person can't claim emails", status in (401, 403, 404), (status, body))
status, body = rpc("claim_emails", {"p_limit": 5})
check("a signed-out visitor can't either", status in (401, 403, 404), (status, body))
status, body = rpc("mark_email", {"p_id": "00000000-0000-0000-0000-000000000000"}, jo)
check("nor mark one as sent", status in (401, 403, 404), (status, body))

# A reminder is claimed once ---------------------------------------------------------------------
sid, debt = split("Dinner")
first = claim()
check("Jo gets one 'you owe' email", kinds(first, jo_email) == ["split_owed"], first)
COLUMNS = {"outbox_id", "to_email", "type", "event_title", "actor_name", "event_id", "obligation_id", "collection_id", "obligation_kind"}
check("it carries only the address, type, event title, the other person's name and ids for the link",
      all(set(r) == COLUMNS for r in first) and "secret street" not in json.dumps(first), first)


def ids(rows, type_):
    return [(r["event_id"], r["obligation_id"], r["collection_id"], r["obligation_kind"]) for r in rows if r["type"] == type_]


check("'you owe' carries the event and the debt", ids(first, "split_owed") == [(event, debt["p_obligation_id"], None, "split")], first)
check("running the job again sends nothing more", claim() == [], "second run returned rows")

# A report pauses the debtor and gives the recipient a task ----------------------------------------
rpc("claim_paid", debt, jo)
rows = claim()
check("Jo's report gives the payer one task to confirm", kinds(rows, payer_email) == ["payment_claimed"], rows)
check("...with the event and the debt", ids(rows, "payment_claimed") == [(event, debt["p_obligation_id"], None, "split")], rows)
check("...and Jo gets no reminder while it waits", kinds(rows, jo_email) == [], rows)
check("...and a second run is empty", claim() == [], "second run returned rows")

# Not received resumes it ---------------------------------------------------------------------------
rpc("dispute_payment", debt, payer)
rows = claim()
check("'not received' tells Jo it is outstanding again", kinds(rows, jo_email) == ["payment_disputed"], rows)
check("...with the event and the debt", ids(rows, "payment_disputed") == [(event, debt["p_obligation_id"], None, "split")], rows)

# Confirmed stops it --------------------------------------------------------------------------------
rpc("claim_paid", debt, jo)
rpc("confirm_received", debt, payer)
check("a report that was confirmed before the email went out sends nothing", claim() == [], "rows after confirm")

# Cancelled stops it --------------------------------------------------------------------------------
sid2, _ = split("Taxi")
status, body = rpc("cancel_split", {"p_split_id": sid2}, payer)
assert status in (200, 204), (status, body)
check("a bill that was cancelled before the email went out sends nothing", claim() == [], "rows after cancel")

# Opt-out ----------------------------------------------------------------------------------------------
check("emails are on by default", rpc("get_email_reminders", {}, jo)[1] is True)
rpc("set_email_reminders", {"p_on": False}, jo)
check("Jo can turn them off", rpc("get_email_reminders", {}, jo)[1] is False)
split("Drinks")
check("nothing is queued for someone who opted out", claim() == [], "rows after opt-out")
rpc("set_email_reminders", {"p_on": True}, jo)

# The other kinds, and the ids each one carries ------------------------------------------------------------
def notify(user_id, type_, event_id=None, **data):
    """An Activity item as the database's own jobs write them, so the trigger queues it."""
    status, body = call("/rest/v1/notifications", {"user_id": user_id, "type": type_, "event_id": event_id,
                                                  "data": {"title": title, **data}}, key=SERVICE)
    assert status == 201, (status, body)


kim_email, kim, kim_id = signup("kim", tag)
status, body = rpc("accept_invite", {"p_code": code}, kim)
assert status == 200, (status, body)
notify(kim_id, "rsvp_reminder", event)
notify(kim_id, "event_updated", event, changes=["time"])
notify(kim_id, "event_cancelled")
notify(kim_id, "event_cancelled")
rows = claim()
check("a person still gets at most 3 an hour", kinds(rows, kim_email) == ["event_cancelled", "event_updated", "rsvp_reminder"], rows)
check("...and the fourth waits", claim() == [], "a second run returned rows")
check("an RSVP reminder carries the event", ids(rows, "rsvp_reminder") == [(event, None, None, None)], rows)
check("so does a change of time", ids(rows, "event_updated") == [(event, None, None, None)], rows)
check("a cancellation has no event to carry", ids(rows, "event_cancelled") == [(None, None, None, None)], rows)

mo_email, mo, mo_id = signup("mo", tag)
status, body = rpc("accept_invite", {"p_code": code}, mo)
assert status == 200, (status, body)
status, pot = rpc("create_collection", {"p_event_id": event, "p_title": "Tickets", "p_per_person_cents": 1000, "p_min_people": 1,
                                        "p_deadline": "%sZ" % (datetime.datetime.utcnow() + datetime.timedelta(days=7)).isoformat()}, payer)
assert status == 200, (status, pot)
status, share = rpc("join_collection", {"p_id": pot}, mo)
assert status == 200, (status, share)
_, shares = call(f"/rest/v1/obligations?collection_id=eq.{pot}&guest_id=eq.{mo_id}&select=id", token=mo)
share = shares[0]["id"]
claim()  # the collection starting isn't emailed; clear anything else
notify(mo_id, "collect_reminder", event, collection_id=pot)
rows = claim()
check("a collection reminder carries the collection", ids(rows, "collect_reminder") == [(event, None, pot, None)], rows)
status, body = rpc("claim_paid", {"p_obligation_id": share}, mo)
assert status in (200, 204), (status, body)
rows = claim()
check("a collection payment to confirm carries the collection and the share",
      ids(rows, "collect_paid") == [(event, share, pot, "collect")], rows)

# A refund that was refused (#553) ----------------------------------------------------------------------
rpc("leave_collection", {"p_id": pot}, mo)
status, body = rpc("refuse_refund", {"p_obligation_id": share}, payer)
assert status in (200, 204), (status, body)
rows = claim()
check("a refused refund is emailed to the person who asked", kinds(rows, mo_email) == ["collect_refund_refused"], rows)
check("...with the collection and the share", ids(rows, "collect_refund_refused") == [(event, share, pot, None)], rows)
notify(mo_id, "collect_refund_refused", event, collection_id=pot, obligation_id=share)
rpc("mark_refunded", {"p_obligation_id": share}, payer)
check("...but not once it's been refunded after all", claim() == [], "rows after the refund")

sys.exit(1 if failed else 0)
