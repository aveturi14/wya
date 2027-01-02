#!/usr/bin/env python3
"""The email queue (#187, part of #100): one email per reminder, pause, resume, stop, opt-out,
one per report to the team (#566), and none to reserved test domains.

Local stack only (scripts/test-db.sh runs it): it needs the service key to call claim_emails, and that key
must never be pointed at wya-dev. Nothing is sent; claim_emails is what the sender will call.

    WYA_SUPABASE_URL=… WYA_SUPABASE_ANON_KEY=… WYA_SUPABASE_SERVICE_KEY=… python3 -I supabase/tests/email_queue.py
"""
import datetime, json, os, secrets, subprocess, sys, urllib.error, urllib.request

URL = os.environ.get("WYA_SUPABASE_URL", "")
KEY = os.environ.get("WYA_SUPABASE_ANON_KEY", "")
SERVICE = os.environ.get("WYA_SUPABASE_SERVICE_KEY", "")
DB = os.environ.get("SUPABASE_DB_URL", "")
if not (URL.startswith(("http://127.0.0.1", "http://localhost")) and KEY and SERVICE and ("@127.0.0.1" in DB or "@localhost" in DB)):
    sys.exit("Local stack only: set SUPABASE_DB_URL, WYA_SUPABASE_URL (localhost), WYA_SUPABASE_ANON_KEY and WYA_SUPABASE_SERVICE_KEY. Use scripts/test-db.sh.")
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


def psql(sql):
    return subprocess.run(["psql", DB, "-XAtq", "-v", "ON_ERROR_STOP=1", "-c", sql], capture_output=True, text=True, check=True).stdout.strip()


def signup(name, tag):
    # not a reserved test domain (claim_emails skips those); .internal is never public, and nothing is sent here
    email = f"emailq-{name}-{tag}@queue.wya.internal"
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
COLUMNS = {"outbox_id", "to_email", "type", "event_title", "actor_name", "event_id", "obligation_id", "collection_id", "obligation_kind",
           "report_id", "report_kind", "report_type", "serious", "about_host", "moved_to", "moved_from", "place_changed", "answer"}
check("it carries only the address, type, event title, the other person's name, ids for the link and a move's two dates",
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

# Reserved test domains are skipped, never handed out (#566) -----------------------------------------------
SKIPPED = ["a@wya.test", "b@mail.example", "c@nowhere.invalid", "d@app.localhost", "e@example.com", "f@sub.example.org", "g@EXAMPLE.NET"]
KEPT = ["h@queue.wya.internal", "i@notexample.com", "j@latest.dev"]
people = {f"{tag}{address}": None for address in SKIPPED + KEPT}
for address in people:
    # straight into auth: some of these the sign-up API refuses
    people[address] = psql("insert into auth.users (id, instance_id, aud, role, email) values (gen_random_uuid(), "
                           f"'00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '{address}') returning id")
    notify(people[address], "event_cancelled")
rows = claim()
check("reminders to reserved test domains are never handed out", sorted(r["to_email"].lower() for r in rows) == sorted(f"{tag}{a}".lower() for a in KEPT), rows)
ids_of = ",".join(f"'{people[tag + a]}'" for a in SKIPPED)
check("...they're marked skipped, so nothing waits or counts as failing",
      psql(f"select count(*) filter (where skipped_at is not null and attempts = 0) from private.email_outbox where user_id in ({ids_of})") == str(len(SKIPPED)))

# A new date (#581) ------------------------------------------------------------------------------------------
def move(**changes):
    status, body = rpc("update_event", {"p_event_id": event, "p_event": changes,
                                        "p_link": {"expires_at": None, "max_uses": None, "requires_approval": False}}, payer)
    assert status in (200, 204), (status, body)


def moved(rows):
    return [(r["to_email"], r["moved_to"], r["moved_from"], r["place_changed"], r["answer"]) for r in rows if r["type"] == "event_updated"]


psql(f"update private.email_outbox set claimed_at = now() - interval '2 hours' where claimed_at is not null and user_id in ('{jo_id}', '{kim_id}', '{mo_id}')")
psql(f"update private.email_outbox set skipped_at = now() where sent_at is null and user_id in ('{jo_id}', '{kim_id}', '{mo_id}')")
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{kim_id}", {"status": "no"}, kim, method="PATCH")
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{mo_id}", {"status": "maybe"}, mo, method="PATCH")
claim()
move(date="2099-02-12T08:00:00Z", time_zone="Australia/Sydney")
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{jo_id}", {"status": "yes"}, jo, method="PATCH")  # Jo answers in between, Mo doesn't
move(date="2099-07-20T09:30:00Z", venue_name="y", time_zone="Australia/Sydney")
rows = claim()
NOW, WAS, FIRST = "Mon 20 Jul, 7:30 PM", "Thu 12 Feb, 7:00 PM", "Thu 1 Jan, 11:00 AM"  # summer time in February, not in July
check("two moves send one email: the new date, the one each person answered for, as the host sees them, and their answer",
      sorted(moved(rows)) == sorted([(jo_email, NOW, WAS, True, "yes"), (mo_email, NOW, FIRST, True, "maybe")]), rows)
check("someone who can't go gets no email", kinds(rows, kim_email) == [], rows)
move(date="2099-07-21T09:30:00Z")
check("without a time zone the email gives no date", sorted(moved(claim())) == sorted([(jo_email, None, None, False, "yes"), (mo_email, None, None, False, "maybe")]))

move(date="2099-07-22T09:30:00Z", time_zone="Australia/Sydney")
call(f"/rest/v1/rsvps?event_id=eq.{event}&user_id=eq.{jo_id}", {"status": "yes"}, jo, method="PATCH")
check("someone who has answered the new date isn't emailed about it", moved(claim()) == [(mo_email, "Wed 22 Jul, 7:30 PM", FIRST, False, "maybe")])

for odd in ("294276-12-31T20:00:00Z", "infinity"):  # a date that can't be written out mustn't stop everyone's emails
    psql(f"update private.email_outbox set claimed_at = now() - interval '2 hours' where claimed_at is not null and user_id in ('{jo_id}', '{mo_id}')")
    move(date=odd, time_zone="Pacific/Kiritimati")
    status, rows = rpc("claim_emails", {"p_limit": 50}, key=SERVICE)
    check(f"the queue still works after a date of {odd}", status == 200 and any(r["to_email"] == jo_email and r["type"] == "event_updated" for r in rows), (status, rows))

# Auth can't list users made by hand like this, so they don't outlive the check
psql("delete from auth.users where id in (%s)" % ",".join(f"'{i}'" for i in people.values()))

# One email to the team per report (#566) --------------------------------------------------------------
def report_rows():
    status, rows = rpc("claim_emails", {"p_limit": 50}, key=SERVICE)
    assert status == 200, (status, rows)
    return [r for r in rows if r["type"] == "report" and r["report_id"] in ours]


def report(kind, target, type_, who):
    status, body = rpc("report_item", {"p_kind": kind, "p_target": target, "p_event": event, "p_type": type_, "p_note": "private note"}, who)
    return status, body


rpc("set_email_reminders", {"p_on": False}, jo)  # neither the reporter's nor anyone's opt-out matters
status, body = report("person", payer_id, "hate", jo)
assert status in (200, 204), (status, body)
status, body = report("person", payer_id, "spam", jo)
check("a second report of the same thing is refused", status >= 400 and "already_reported" in str(body), (status, body))
ours = [psql(f"select id from public.reports where event_id = '{event}'")]
check("...and one report queues one email", psql(f"select count(*) from private.email_outbox where report_id = '{ours[0]}'") == "1")
got = report_rows()
check("it is handed to the sender", len(got) == 1, got)
check("...with the kind, type and flags, and no address, words or names",
      got and {k: v for k, v in got[0].items() if k != "outbox_id" and v is not None} ==
      {"type": "report", "report_id": ours[0], "report_kind": "person", "report_type": "hate", "serious": True, "about_host": True}, got)
check("running the job again sends no second one", report_rows() == [], "second run")

# Four more at once: the 3 an hour cap is for people, not the team
for who, target in ((jo, kim_id), (jo, mo_id), (kim, jo_id), (kim, payer_id)):
    status, body = report("person", target, "other", who)
    assert status in (200, 204), (status, body)
ours = psql(f"select id from public.reports where event_id = '{event}'").split()
got = report_rows()
check("the hourly cap doesn't hold reports back", len(got) == 4 and not any(r["serious"] for r in got), got)
psql(f"delete from public.reports where event_id = '{event}'")

sys.exit(1 if failed else 0)
