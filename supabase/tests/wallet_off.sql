-- #38: on a database built from the migrations alone, no wallet money can be made, moved or spent.
-- Run by scripts/test-db.sh before the seed turns test mode on. Needs a throwaway database
-- (never changes wallet_config). Rolls back; raises on the first failure.
begin;
update private.pledge_config set enabled = true where id;  -- or the debt below is silently dropped
do $$
declare
  v_host uuid := gen_random_uuid();
  v_guest uuid := gen_random_uuid();
  v_event uuid; v_debt uuid; v_call text; v_want text; v_hint text; v_state text;
begin
  assert (select not test_mode from private.wallet_config where id), 'test mode is on after the migrations alone';

  -- @wya.test, so reset_test_wallet can only be refused because test mode is off
  insert into auth.users (id, email) values (v_host, 'off-host@wya.test'), (v_guest, 'off-guest@wya.test');
  insert into public.events (host_id, title, date, venue_name, address)
  values (v_host, 'wallet off', now() + interval '3 days', 'x', 'x') returning id into v_event;
  insert into public.obligations (event_id, guest_id, host_id, amount_cents, reason, kind)
  values (v_event, v_guest, v_host, 500, 'no_show', 'pledge') returning id into v_debt;
  -- Money left over from when test mode was on
  insert into public.wallets (user_id, balance_cents) values (v_guest, 10000)
  on conflict (user_id) do update set balance_cents = excluded.balance_cents;

  perform set_config('request.jwt.claims', json_build_object('sub', v_guest, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_guest::text, true);

  for v_call, v_want in values
    ('select public.test_topup(500, gen_random_uuid())', 'topup_unavailable'),
    ('select public.test_cashout(500, gen_random_uuid())', 'cashout_unavailable'),
    ('select public.reset_test_wallet()', '42501'),
    (format('select public.pay_from_wallet(%L, 500)', v_debt), 'wallet_off')
  loop
    begin
      execute v_call;
      v_hint := 'not refused'; v_state := 'not refused';
    exception when others then
      get stacked diagnostics v_hint = pg_exception_hint, v_state = returned_sqlstate;
    end;
    assert v_want in (v_hint, v_state), format('%s: wanted %s, got %s / %s', v_call, v_want, v_state, v_hint);
  end loop;

  assert (select status from public.obligations where id = v_debt) = 'owed', 'the debt was settled';
  assert (select balance_cents from public.wallets where user_id = v_guest) = 10000, 'the balance moved';
  raise notice 'PASS wallet off';
end $$;
rollback;
