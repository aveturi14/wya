"""#233: a stale waiver must not overwrite recipient confirmation. Local only."""
import os
import select
import subprocess
import time
import uuid
from urllib.parse import urlparse

url = os.environ.get('SUPABASE_DB_URL', '')
if urlparse(url).hostname not in ('localhost', '127.0.0.1'):
    raise SystemExit('Refusing to run outside the local test database')


def sql(query):
    return subprocess.check_output(['psql', url, '-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', query], text=True).strip()


def connect():
    return subprocess.Popen(['psql', url, '-XAtq', '-v', 'ON_ERROR_STOP=1'],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def send(connection, query):
    connection.stdin.write(query + '\n')
    connection.stdin.flush()


def line(connection):
    assert select.select([connection.stdout], [], [], 15)[0], 'database connection did not respond'
    return connection.stdout.readline().strip()


event, split, debt = (str(uuid.uuid4()) for _ in range(3))
host, guest = '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222'
name = 'waive-payment-' + debt
snapshot = (f"select jsonb_build_object('debt',to_jsonb(o),'history',"
            f"(select jsonb_agg(to_jsonb(h) order by h.created_at,h.id) from public.obligation_events h where h.obligation_id=o.id)) "
            f"from public.obligations o where o.id='{debt}'")
blocker = worker = None
created_payid = False
try:
    created_payid = bool(sql(f"insert into public.payment_methods(user_id,provider,value) values ('{host}','payid','waiver-race@wya.test') on conflict do nothing returning user_id"))
    sql(f"insert into public.events(id,host_id,title,date,address) values ('{event}','{host}','Waiver race',now()+interval '1 day','Test'); "
        f"insert into public.split_bills(id,event_id,payer_id,description,total_cents) values ('{split}','{event}','{host}','Dinner',1000); "
        f"insert into public.obligations(id,event_id,guest_id,host_id,amount_cents,reason,kind,split_id) "
        f"values ('{debt}','{event}','{guest}','{host}',1000,'shared_cost','split','{split}')")
    blocker = connect()
    send(blocker, f"begin; set role authenticated; set request.jwt.claim.sub='{guest}'; "
                  f"do $$begin perform public.claim_paid('{debt}'); end$$; select 'claimed';")
    assert line(blocker) == 'claimed', 'payment report did not acquire the debt lock'
    worker = connect()
    send(worker, f"set application_name='{name}'; set statement_timeout='20s'; set role authenticated; "
                 f"set request.jwt.claim.sub='{host}'; select public.waive_obligation('{debt}');\n\\q")
    deadline = time.monotonic() + 8
    while sql(f"select count(*) from pg_stat_activity where application_name='{name}' and wait_event_type='Lock' and cardinality(pg_blocking_pids(pid))>0") != '1':
        assert worker.poll() is None and time.monotonic() < deadline, 'waiver never waited for the payment'
        time.sleep(0.02)
    send(blocker, f"set request.jwt.claim.sub='{host}'; do $$begin perform public.confirm_received('{debt}'); end$$; {snapshot};")
    confirmed = line(blocker)
    send(blocker, 'commit;\n\\q')
    blocker.communicate(timeout=10)
    assert blocker.returncode == 0, 'payment confirmation failed'
    output, errors = worker.communicate(timeout=15)
    after = sql(snapshot)
    assert worker.returncode != 0 and 'This is already settled' in errors, (output, errors, after)
    assert after == confirmed, 'a refused waiver changed the confirmed debt or its payment history'
    assert sql(f"select status='paid' and confirmed_at is not null from public.obligations where id='{debt}'") == 't'
    print('PASS a stale waiver refuses after confirmation and preserves the complete debt and history')
finally:
    for connection in (worker, blocker):
        if connection and connection.poll() is None:
            connection.kill()
            connection.communicate()
    sql(f"delete from public.events where id='{event}'")
    if created_payid:
        sql(f"delete from public.payment_methods where user_id='{host}' and provider='payid'")
