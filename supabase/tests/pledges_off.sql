-- #98: with the switch off, no fine can be created, nothing blocks and no event stores a pledge.
-- Runs in a transaction and rolls back. Raises on the first failure.
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/pledges_off.sql
begin;
update private.pledge_config set enabled = false where id;
do $$
declare
  v_event uuid; v_host uuid; v_guest uuid; v_before int; v_mode text;
begin
  select id into v_host from auth.users where email = 'host@wya.test';
  select id into v_guest from auth.users where email = 'guest@wya.test';
  insert into public.events (host_id, title, date, venue_name, address, deposit_mode)
  values (v_host, 'pledges off', now() + interval '3 days', 'x', 'x', 'pledge') returning id, deposit_mode into v_event, v_mode;
  assert v_mode = 'none', 'a new event kept its pledge';

  select count(*) into v_before from public.obligations where event_id = v_event;
  insert into public.obligations (event_id, guest_id, host_id, amount_cents, reason, kind, reference)
  values (v_event, v_guest, v_host, 500, 'no_show', 'pledge', 'WYA-OFF000');
  assert (select count(*) from public.obligations where event_id = v_event) = v_before, 'a fine was created';
  assert not private.has_open_debt(v_guest, v_host), 'an old debt still blocks';
  raise notice 'PASS pledges off';
end $$;
rollback;
