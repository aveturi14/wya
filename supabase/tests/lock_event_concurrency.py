"""#230: a lock request must check time after waiting for a concurrent edit. Local only."""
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


def send(connection, query):
    connection.stdin.write(query + '\n')
    connection.stdin.flush()


def line(connection):
    assert select.select([connection.stdout], [], [], 15)[0], 'database connection did not respond'
    return connection.stdout.readline().strip()


event, slot = str(uuid.uuid4()), str(uuid.uuid4())
host = '11111111-1111-1111-1111-111111111111'
name = 'lock-event-' + event
blocker = worker = None
try:
    sql(f"insert into public.events(id,host_id,title,date,address,kind) values ('{event}','{host}','Lock race',now()+interval '1 day','Test','open'); "
        f"insert into public.event_slots(id,event_id,starts_at) values ('{slot}','{event}',clock_timestamp()+interval '10 seconds'); "
        f"insert into public.rsvps(event_id,user_id,status) values ('{event}','22222222-2222-2222-2222-222222222222','invited')")
    blocker = subprocess.Popen(['psql', url, '-XAtq', '-v', 'ON_ERROR_STOP=1'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    send(blocker, f"begin; select id from public.events where id='{event}' for update;")
    assert line(blocker) == event, 'concurrent edit did not acquire the event lock'
    worker = subprocess.Popen(['psql', url, '-XAtq', '-v', 'ON_ERROR_STOP=1'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    send(worker, f"set application_name='{name}'; set statement_timeout='20s'; set request.jwt.claim.sub='{host}'; select public.lock_event('{event}','{slot}');")
    deadline = time.monotonic() + 8
    while sql(f"select count(*) from pg_stat_activity where application_name='{name}' and wait_event_type='Lock' and cardinality(pg_blocking_pids(pid))>0") != '1':
        assert worker.poll() is None and time.monotonic() < deadline, 'lock request never waited for the edit'
        time.sleep(0.02)
    assert sql(f"select starts_at>clock_timestamp() from public.event_slots where id='{slot}'") == 't', 'candidate expired before the race was established'
    # Wait for the database clock, then assert expiry before releasing the concurrent edit.
    sql(f"select pg_sleep(greatest(extract(epoch from (starts_at-clock_timestamp())),0)) from public.event_slots where id='{slot}'")
    assert sql(f"select starts_at<=clock_timestamp() from public.event_slots where id='{slot}'") == 't'
    send(blocker, 'commit;\n\\q')
    blocker.communicate(timeout=10)
    send(worker, '\\q')
    output, errors = worker.communicate(timeout=15)
    assert worker.returncode != 0 and 'That time has passed. Choose a future time.' in errors, (output, errors)
    assert sql(f"select kind='open' and date>clock_timestamp() from public.events where id='{event}'") == 't', 'refusal changed the event'
    assert sql(f"select count(*) from public.notifications where event_id='{event}' and type='event_locked'") == '0', 'refusal notified guests'
    print('PASS lock_event refuses a candidate that expires while waiting for an edit')
finally:
    for connection in (worker, blocker):
        if connection and connection.poll() is None:
            connection.kill()
            connection.communicate()
    sql(f"delete from public.events where id='{event}'")
