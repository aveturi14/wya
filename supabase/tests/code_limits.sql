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

  -- the browser can't call it
  assert not has_function_privilege('anon', 'public.take_code_slot(text)', 'execute'), 'anon can call take_code_slot';
  assert not has_function_privilege('authenticated', 'public.take_code_slot(text)', 'execute'), 'signed-in users can call take_code_slot';
  assert has_function_privilege('service_role', 'public.take_code_slot(text)', 'execute'), 'the Edge Function can not call take_code_slot';
  raise notice 'PASS code limits';
end $$;
rollback;
