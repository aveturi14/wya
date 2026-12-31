-- #538: file and chat limits. Run by scripts/test-db.sh after the seed. Rows go straight into
-- storage.objects as a signed-in person, so the real policies decide. Rolls back.
begin;
-- Deleting storage rows in SQL is blocked unless this is set
set local storage.allow_delete_query = 'true';

create function pg_temp.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

-- True when the policies let the signed-in person add this file
create function pg_temp.can_store(p_bucket text, p_name text) returns boolean language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name) values (p_bucket, p_name);
  return true;
exception when insufficient_privilege then
  return false;
end $$;

-- Files already there, added by the superuser so no policy runs
create function pg_temp.fill(p_bucket text, p_folder text, p_count int) returns void language sql as $$
  insert into storage.objects (bucket_id, name) select p_bucket, p_folder || '/full-' || i from generate_series(1, p_count) i
$$;

do $$
declare
  me constant uuid := '22222222-2222-2222-2222-222222222222';     -- guest, going to the seed event
  other constant uuid := '11111111-1111-1111-1111-111111111111';  -- host
  ev constant text := '33333333-3333-3333-3333-333333333333';
  v_case record;
  v_hint text;
  v_id uuid;
  v_n int;
begin
  delete from storage.objects where name like '%' || me || '%' or name like '%' || other || '%';
  update public.events set date = now() - interval '1 hour' where id = ev::uuid;  -- the album is open

  for v_case in select * from (values
    ('avatars', me::text, 20), ('event-images', 'covers/' || me, 300), ('event-images', 'venues/' || me, 300),
    ('event-images', 'chat/' || me, 300), ('receipts', ev || '/' || me, 300), ('album', ev || '/' || me, 62)
  ) as c(bucket, folder, cap) loop
    perform pg_temp.fill(v_case.bucket, v_case.folder, v_case.cap - 1);
    perform pg_temp.act_as(me);
    set local role authenticated;
    assert pg_temp.can_store(v_case.bucket, v_case.folder || '/last'), v_case.folder || ': refused below the cap';
    assert not pg_temp.can_store(v_case.bucket, v_case.folder || '/over'), v_case.folder || ': allowed over the cap';
    delete from storage.objects where bucket_id = v_case.bucket and name = v_case.folder || '/last';
    assert pg_temp.can_store(v_case.bucket, v_case.folder || '/again'), v_case.folder || ': refused after a delete';
    reset role;
    -- Someone who is over a cap can still see and delete
    perform pg_temp.fill(v_case.bucket, v_case.folder || '/more', 2);
    set local role authenticated;
    delete from storage.objects where bucket_id = v_case.bucket and name like v_case.folder || '/%';
    get diagnostics v_n = row_count;
    assert v_n = v_case.cap + 2, v_case.folder || ': could not see and delete everything, got ' || v_n;
    reset role;
  end loop;

  -- One person's files don't use another's room, and a move counts where it lands
  perform pg_temp.fill('avatars', me::text, 20);
  perform pg_temp.fill('event-images', 'covers/' || me, 300);
  perform pg_temp.fill('event-images', 'venues/' || me, 1);
  perform pg_temp.act_as(other);
  set local role authenticated;
  assert pg_temp.can_store('avatars', other || '/mine'), 'another person''s avatars filled mine';
  perform pg_temp.act_as(me);
  begin
    update storage.objects set name = 'covers/' || me || '/moved' where bucket_id = 'event-images' and name = 'venues/' || me || '/full-1';
    assert false, 'a file was moved into a full folder';
  exception when insufficient_privilege then null;
  end;
  begin
    update storage.objects set name = 'elsewhere/' || me || '/x' where bucket_id = 'event-images' and name = 'venues/' || me || '/full-1';
    assert false, 'a file was moved into an unknown folder';
  exception when insufficient_privilege then null;
  end;
  -- Replacing at the cap is not adding
  update storage.objects set metadata = '{}' where bucket_id = 'avatars' and name = me || '/full-1';
  get diagnostics v_n = row_count;
  assert v_n = 1, 'could not replace a file at the cap';
  reset role;

  -- The album also caps each event, whoever uploaded
  delete from storage.objects where bucket_id = 'album' and name like ev || '/%';
  perform pg_temp.fill('album', ev || '/' || gen_random_uuid(), 601);
  set local role authenticated;
  assert pg_temp.can_store('album', ev || '/' || me || '/a'), 'refused below the event cap';
  assert not pg_temp.can_store('album', ev || '/' || me || '/b'), 'allowed over the event cap';
  reset role;

  -- Chat: a row from before the limit can still change
  alter table public.chat_messages disable trigger chat_message_limits;
  insert into public.chat_messages (event_id, user_id, content) values (ev::uuid, me, repeat('a', 5000)) returning id into v_id;
  alter table public.chat_messages enable trigger chat_message_limits;
  update public.chat_messages set content = repeat('b', 5000) where id = v_id;

  delete from private.rate_limits where key like 'chat:%';
  set local role authenticated;
  insert into public.chat_messages (event_id, user_id, content) values (ev::uuid, me, repeat('a', 4000));
  begin
    insert into public.chat_messages (event_id, user_id, content) values (ev::uuid, me, repeat('a', 4001));
    assert false, 'a 4,001 character message was allowed';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    assert v_hint = 'too_long', 'wrong refusal: ' || coalesce(v_hint, 'none');
  end;
  for i in 2..30 loop
    insert into public.chat_messages (event_id, user_id, content) values (ev::uuid, me, 'hello');
  end loop;
  begin
    insert into public.chat_messages (event_id, user_id, content) values (ev::uuid, me, 'one more');
    assert false, 'the 31st message in a minute was allowed';
  exception when sqlstate 'P0001' then
    get stacked diagnostics v_hint = pg_exception_hint;
    assert v_hint = 'rate_limited', 'wrong refusal: ' || coalesce(v_hint, 'none');
  end;
  perform pg_temp.act_as(other);
  insert into public.chat_messages (event_id, user_id, content) values (ev::uuid, other, 'mine still sends');
  reset role;
  -- Cards aren't counted
  perform private.post_message(ev::uuid, me, 'poll', repeat('a', 5000), '{}');
  raise notice 'PASS fair use limits';
end $$;
rollback;
