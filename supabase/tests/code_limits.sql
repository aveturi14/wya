-- #96: sign-in code limits. Run by scripts/test-db.sh on the throwaway database. Rolls back;
-- raises on the first failure.
begin;
do $$
declare
  v_hint text;
  v_n int;
begin
  -- 5 per inbox per hour, and +tags and capitals share the inbox
  perform public.take_code_slot('Limit.Test@example.com');
  perform public.take_code_slot('limit.test+a@example.com');
  perform public.take_code_slot('limit.test+b@example.com');
  perform public.take_code_slot('LIMIT.TEST@example.com');
  perform public.take_code_slot('limit.test+c@example.com');
  begin
    perform public.take_code_slot('limit.test+d@example.com');
    assert false, 'the 6th code for one inbox was allowed';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    assert v_hint = 'rate_limited', 'wrong refusal: ' || coalesce(v_hint, 'none');
  end;
  perform public.take_code_slot('someone.else@example.com');  -- other inboxes are unaffected
  -- an hour later the inbox can ask again (now() is fixed here, so move its window back instead)
  update private.rate_limits set window_start = window_start - interval '1 hour' where key = 'code:' || md5('limit.test@example.com');
  perform public.take_code_slot('limit.test@example.com');

  -- not an email address
  begin
    perform public.take_code_slot('not an email');
    assert false, 'a bad address was allowed';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    assert v_hint = 'bad_email', 'wrong refusal: ' || coalesce(v_hint, 'none');
  end;

  -- 500 a day for everyone
  select hits into v_n from private.rate_limits where key = 'code:all' order by window_start desc limit 1;
  for i in 1..(500 - v_n) loop
    perform public.take_code_slot('bulk' || i || '@example.com');
  end loop;
  begin
    perform public.take_code_slot('one.more@example.com');
    assert false, 'the 501st code of the day was allowed';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    assert v_hint = 'rate_limited', 'wrong refusal: ' || coalesce(v_hint, 'none');
  end;

  -- and the next day, codes flow again
  update private.rate_limits set window_start = window_start - interval '1 day' where key = 'code:all';
  perform public.take_code_slot('one.more@example.com');

  -- #541: one sign-in email per counted code; used once, shared by +tags, gone after a minute
  update private.rate_limits set window_start = window_start - interval '1 day';
  delete from private.code_slots;
  perform public.take_code_slot('slot@example.com');
  perform public.allow_auth_email(array['Slot+a@example.com'], true);
  for i in 1..2 loop
    begin
      perform public.allow_auth_email(array['slot@example.com'], true);
      assert false, 'a sign-in email went without a counted code';
    exception when sqlstate 'P0001' then
      get stacked diagnostics v_hint = pg_exception_hint;
      assert v_hint = 'no_slot', 'wrong refusal: ' || coalesce(v_hint, 'none');
    end;
    perform public.take_code_slot('slot@example.com');
    update private.code_slots set expires_at = now() - interval '1 second';  -- the second time round it is too old
  end loop;

  -- other emails count against the same limits, and a refusal counts neither address
  for i in 1..5 loop
    perform public.allow_auth_email(array['full@example.com'], false);
  end loop;
  begin
    perform public.allow_auth_email(array['fresh@example.com', 'full@example.com'], false);
    assert false, 'the 6th email for one inbox was allowed';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    assert v_hint = 'rate_limited', 'wrong refusal: ' || coalesce(v_hint, 'none');
  end;
  assert not exists (select 1 from private.rate_limits where key = 'code:' || md5('fresh@example.com')), 'a refused email was counted';
  assert not has_function_privilege('anon', 'public.allow_auth_email(text[], boolean)', 'execute'), 'anon can call allow_auth_email';
  assert not has_function_privilege('authenticated', 'public.allow_auth_email(text[], boolean)', 'execute'), 'signed-in users can call allow_auth_email';
  assert has_function_privilege('service_role', 'public.allow_auth_email(text[], boolean)', 'execute'), 'the hook can not call allow_auth_email';

  -- the browser can't call it
  assert not has_function_privilege('anon', 'public.take_code_slot(text)', 'execute'), 'anon can call take_code_slot';
  assert not has_function_privilege('authenticated', 'public.take_code_slot(text)', 'execute'), 'signed-in users can call take_code_slot';
  assert has_function_privilege('service_role', 'public.take_code_slot(text)', 'execute'), 'the Edge Function can not call take_code_slot';
  raise notice 'PASS code limits';
end $$;
rollback;
