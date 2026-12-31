#!/usr/bin/env python3
"""The email timer (#531, part of #100): the cron job, and private.call_send_emails.

Local stack only (scripts/test-db.sh runs it): it needs psql as the database owner. Everything that adds a
Vault entry or a request happens in a transaction that is rolled back, and pg_net only sends after a commit,
so nothing is left behind and nothing is ever requested.

    SUPABASE_DB_URL=… WYA_SUPABASE_URL=… WYA_SUPABASE_ANON_KEY=… python3 -I supabase/tests/email_timer.py
"""
import os, subprocess, sys, urllib.error, urllib.request

DB = os.environ.get("SUPABASE_DB_URL", "")
URL = os.environ.get("WYA_SUPABASE_URL", "")
KEY = os.environ.get("WYA_SUPABASE_ANON_KEY", "")
if not (("@127.0.0.1" in DB or "@localhost" in DB) and URL.startswith(("http://127.0.0.1", "http://localhost")) and KEY):
    sys.exit("Local stack only. Use scripts/test-db.sh.")
MIGRATION = os.path.join(os.path.dirname(__file__), "..", "migrations", "20261231000100_email_timer.sql")
failed = []


def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {detail}"))
    ok or failed.append(name)


def psql(sql=None, file=None):
    r = subprocess.run(["psql", DB, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", *(["-f", file] if file else ["-f", "-"])],
                       input=sql, capture_output=True, text=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip()


# The job ---------------------------------------------------------------------------------------------
for _ in range(2):
    status, _, err = psql(file=MIGRATION)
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
rollback;
""")
assert status == 0, err
got = dict(line.split("|", 1) for line in out.splitlines() if "|" in line)
check("without the Vault entries it does nothing and doesn't fail", got.get("no entries") == "0" and got.get("no secret") == "0" and got.get("empty secret") == "0", got)
check("with a waiting email it queues exactly one request", got.get("waiting") == "1", got)
check("...to that address, with the secret header and no service key", got.get("request") == f"POST|{TEST_URL}|test-cron-secret|150000|f", got)
check("an email claimed a moment ago makes no request", got.get("just claimed") == "0", got)
check("with nothing waiting it makes none", got.get("nothing waiting") == "0", got)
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

sys.exit(1 if failed else 0)
