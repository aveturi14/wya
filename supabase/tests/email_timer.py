#!/usr/bin/env python3
"""The email timer and health check (#531, #534, part of #100): the cron job, private.call_send_emails and private.email_health.

Local stack only (scripts/test-db.sh runs it): it needs psql as the database owner. Everything that adds a
Vault entry or a request happens in a transaction that is rolled back, and pg_net only sends after a commit,
so nothing is left behind and nothing is ever requested.

    SUPABASE_DB_URL=… WYA_SUPABASE_URL=… WYA_SUPABASE_ANON_KEY=… python3 -I supabase/tests/email_timer.py
"""
import json, os, subprocess, sys, urllib.error, urllib.request

DB = os.environ.get("SUPABASE_DB_URL", "")
URL = os.environ.get("WYA_SUPABASE_URL", "")
KEY = os.environ.get("WYA_SUPABASE_ANON_KEY", "")
if not (("@127.0.0.1" in DB or "@localhost" in DB) and URL.startswith(("http://127.0.0.1", "http://localhost")) and KEY):
    sys.exit("Local stack only. Use scripts/test-db.sh.")
MIGRATIONS = [os.path.join(os.path.dirname(__file__), "..", "migrations", m)
              for m in ("20261231000100_email_timer.sql", "20270101000100_email_health.sql", "20270103000400_report_emails.sql")]
failed = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    ok or failed.append(name)


def psql(sql=None, file=None):
    r = subprocess.run(["psql", DB, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", *(["-f", file] if file else ["-f", "-"])],
                       input=sql, capture_output=True, text=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip()


# A report, which queues the team's email (#566)
REPORT = """insert into public.reports (reporter_id, kind, target_id, event_id, reported_id, type, reported_is_host)
values (gen_random_uuid(), 'person', gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'spam', false);"""

# The job ---------------------------------------------------------------------------------------------
for migration in MIGRATIONS * 2:  # in order: each later one redefines functions from before it
    status, _, err = psql(file=migration)
    assert status == 0, err
_, jobs, _ = psql("select schedule, command from cron.job where jobname = 'wya-send-emails'")
check("one job every 10 minutes, after the migration ran again", jobs == "*/10 * * * *|select private.call_send_emails()", jobs)

# What it does ----------------------------------------------------------------------------------------
TEST_URL = "http://127.0.0.1:9/send-emails"  # the discard port: nothing listens
# One waiting email, on a clean queue and request list. `call` runs the function and prints how many requests it made.
status, out, err = psql(f"""
begin;
delete from vault.secrets where name in ('send_emails_url', 'send_emails_secret');
update private.email_outbox set skipped_at = now() where sent_at is null and skipped_at is null;
delete from net.http_request_queue;
insert into auth.users (id, instance_id, aud, role, email)
values ('99999999-0000-4000-8000-000000000531', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'timer@wya.test');
insert into public.notifications (user_id, type, data) values ('99999999-0000-4000-8000-000000000531', 'event_cancelled', '{{"title":"Picnic"}}');

select private.call_send_emails();
select 'no entries', count(*) from net.http_request_queue;
select vault.create_secret('{TEST_URL}', 'send_emails_url') is not null;
select private.call_send_emails();
select 'no secret', count(*) from net.http_request_queue;
select vault.create_secret('', 'send_emails_secret') is not null;
select private.call_send_emails();
select 'empty secret', count(*) from net.http_request_queue;
select vault.update_secret(id, 'test-cron-secret') from vault.secrets where name = 'send_emails_secret';
select private.call_send_emails();
select 'waiting', count(*) from net.http_request_queue;
select 'request', method, url, headers->>'x-wya-webhook-secret', timeout_milliseconds, headers ? 'Authorization' from net.http_request_queue;
delete from net.http_request_queue;
update private.email_outbox set claimed_at = now() where sent_at is null and skipped_at is null;
select private.call_send_emails();
select 'just claimed', count(*) from net.http_request_queue;
update private.email_outbox set claimed_at = null, sent_at = now() where sent_at is null and skipped_at is null;
select private.call_send_emails();
select 'nothing waiting', count(*) from net.http_request_queue;
{REPORT}
select private.call_send_emails();
select 'only a report', count(*) from net.http_request_queue;
rollback;
""")
assert status == 0, err
got = dict(line.split("|", 1) for line in out.splitlines() if "|" in line)
check("without the Vault entries it does nothing and doesn't fail", got.get("no entries") == "0" and got.get("no secret") == "0" and got.get("empty secret") == "0", got)
check("with a waiting email it queues exactly one request", got.get("waiting") == "1", got)
check("...to that address, with the secret header and no service key", got.get("request") == f"POST|{TEST_URL}|test-cron-secret|150000|f", got)
check("an email claimed a moment ago makes no request", got.get("just claimed") == "0", got)
check("with nothing waiting it makes none", got.get("nothing waiting") == "0", got)
check("a report on its own is enough for a request (#566)", got.get("only a report") == "1", got)
_, left, _ = psql("select count(*) from vault.secrets where name like 'send_emails%'")
check("no test entry is left behind", left == "0", left)

# Who can ---------------------------------------------------------------------------------------------
for role in ("anon", "authenticated", "service_role"):
    status, _, err = psql(f"set role {role}; select private.call_send_emails();")
    check(f"{role} can't run it", status != 0 and "permission denied" in err, err)
for role in ("anon", "authenticated"):
    status, _, err = psql(f"set role {role}; select * from vault.decrypted_secrets;")
    check(f"{role} can't read the Vault", status != 0 and "permission denied" in err, err)
# The database itself lets them read pg_net's tables (see the migration), so the API must not
for table in ("http_request_queue", "_http_response"):
    req = urllib.request.Request(f"{URL}/rest/v1/{table}", headers={"apikey": KEY, "Accept-Profile": "net"})
    try:
        with urllib.request.urlopen(req) as r:
            status, body = r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        status, body = e.code, e.read().decode()
    check(f"the API doesn't expose net.{table}", status >= 400 and "PGRST106" in body, (status, body))

# Health ------------------------------------------------------------------------------------------------
USER = "99999999-0000-4000-8000-000000000534"
SETTINGS = f"select vault.create_secret('{TEST_URL}', 'send_emails_url'), vault.create_secret('private-secret', 'send_emails_secret');"


def mail(state="", age="0 minutes"):
    """One queued email, then `state` set on its outbox row."""
    return f"""
with n as (insert into public.notifications (user_id, type, data)
           values ('{USER}', 'event_cancelled', '{{"title":"Private title","actor_name":"Private name"}}') returning id)
select id as n from n \\gset
update private.email_outbox set created_at = now() - interval '{age}'{", " + state if state else ""} where notification_id = :'n';
"""


def answer(code, body="{}", ident=1):
    code = "null" if code is None else code
    return f"""insert into private.email_timer_requests (request_id) values ({ident});
insert into net._http_response (id, status_code, content, created) values ({ident}, {code}, '{body}', now() - interval '{100 - ident} seconds');
"""


def health(*steps, settings=True):
    """email_health() after `steps`, on an empty queue, inside a transaction that is rolled back."""
    status, out, err = psql(f"""
begin;
delete from vault.secrets where name in ('send_emails_url', 'send_emails_secret');
delete from private.email_outbox;
delete from private.email_timer_requests;
delete from net._http_response;
delete from cron.job_run_details;
insert into auth.users (id, instance_id, aud, role, email)
values ('{USER}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'health@wya.test');
{SETTINGS if settings else ""}
{"".join(steps)}
select 'health', private.email_health();
rollback;
""")
    assert status == 0, err
    return json.loads(out.split("health|", 1)[1])


def verdict(name, want, *steps, **kw):
    got = health(*steps, **kw)
    check(f"{want}: {name}", got["verdict"] == want, got)
    return got


FAILED = "attempts = 1, claimed_at = now() - interval '5 minutes', last_error = 'send_failed EAUTH 535'"
SENT = "attempts = 1, claimed_at = now() - interval '2 minutes', sent_at = now() - interval '1 minute'"
quiet = verdict("an empty queue", "ok")
check("...with nothing counted", (quiet["waiting_now"], quiet["sent_24h"], quiet["failed_24h"], quiet["failures_7d"],
                                  quiet["timer_answers_recent"], quiet["oldest_waiting_minutes"]) == (0, 0, 0, {}, {}, None), quiet)
verdict("no Vault settings, even with old mail waiting", "off", mail(age="2 days"), settings=False)
verdict("the sender says sending is off, with old mail waiting", "off", mail(age="2 days"), answer(503, '{"error":"sending_off"}'))
verdict("an email just queued", "ok", mail())
verdict("mail that went, after an earlier failure", "ok", mail(FAILED), mail(SENT), answer(200))
capped = verdict("someone over the hourly cap", "ok",
        *[mail("attempts = 1, claimed_at = now() - interval '30 minutes', sent_at = now() - interval '30 minutes'") for _ in range(3)],
        mail(age="2 days"))
check("...their held-back email isn't counted as waiting now", capped["waiting_now"] == 0, capped)
for code in (401, 404, 500, None):
    verdict(f"the latest answer is {code}", "failing", answer(200, ident=1), answer(code, ident=2))
verdict("a 503 that isn't the off switch", "failing", answer(503, '{"code":"BOOT_ERROR"}'))
verdict("the job's last run failed", "failing",
        "insert into cron.job_run_details (runid, jobid, status, start_time) select 999999, jobid, 'failed', now() from cron.job where jobname = 'wya-send-emails';\n")
got = verdict("an email failed and nothing has gone since", "failing", mail(FAILED), answer(200))
check("...counted and grouped by its code", (got["failed_24h"], got["waiting_for_retry"], got["failures_7d"]) == (1, 1, {"send_failed EAUTH 535": 1}), got)
verdict("old mail and nothing picked up", "stuck", mail(age="2 hours"))
got = verdict("an old report email nothing has picked up", "stuck", REPORT,
              "update private.email_outbox set created_at = now() - interval '2 hours';\n")
check("...counted as waiting", got["waiting_now"] == 1, got)
got = health(mail(age="2 hours"), mail("attempts = 5, claimed_at = now() - interval '1 hour', last_error = 'private@wya.test refused'"),
             mail(SENT), answer(200))
check("totals: waiting, age, given up, sent", (got["waiting_now"], got["oldest_waiting_minutes"], got["given_up"], got["sent_24h"]) == (1, 120, 1, 1), got)
check("an unexpected error text is only counted as 'other'", got["failures_7d"] == {"other": 1}, got)
text = json.dumps(got)
check("nothing private comes out", not any(x in text for x in ("@", "Private", "private", USER, TEST_URL)), text)

# the timer's answers are the only ones counted, and it notes its own requests
got = health("insert into net._http_response (id, status_code, content, created) values (7, 401, 'x', now());\n")
check("someone else's pg_net answer is left out", got["timer_answers_recent"] == {} and got["verdict"] == "ok", got)
status, out, err = psql(f"""
begin;
delete from vault.secrets where name in ('send_emails_url', 'send_emails_secret');
delete from private.email_timer_requests;
delete from net.http_request_queue;
{SETTINGS}
insert into auth.users (id, instance_id, aud, role, email)
values ('{USER}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'health@wya.test');
{mail()}
select private.call_send_emails();
select 'noted', count(*) from private.email_timer_requests r join net.http_request_queue q on q.id = r.request_id;
rollback;
""")
assert status == 0, err
check("the timer notes the id of its request", "noted|1" in out, out)

state = "select (select count(*) || ':' || coalesce(sum(attempts), 0) || ':' || count(sent_at) || ':' || count(skipped_at) from private.email_outbox), (select count(*) from private.email_timer_requests)"
_, before, _ = psql(state)
status, _, err = psql("select private.email_health();")
_, after, _ = psql(state)
_, volatility, _ = psql("select provolatile from pg_proc where oid = 'private.email_health()'::regprocedure")
check("it changes nothing, and is declared so (stable functions can't write)", status == 0 and before == after and volatility == "s", (err, before, after, volatility))
for role in ("anon", "authenticated", "service_role"):
    status, _, err = psql(f"set role {role}; select private.email_health();")
    check(f"{role} can't run the health check", status != 0 and "permission denied" in err, err)
    status, _, err = psql(f"set role {role}; select * from private.email_timer_requests;")
    check(f"{role} can't read the request ids", status != 0 and "permission denied" in err, err)

sys.exit(1 if failed else 0)
