-- Demo accounts for App Review (#150). scripts/demo-accounts.mjs makes them with the service key.
-- A demo account and a real one can never share an event or a collection. Both kinds of
-- membership go through rsvps, collection_requests or obligations (accept_invite, invite_people,
-- approve_action, approve_join, request_to_join, join_collection, approve_request), so triggers
-- on those three cover every path. Demo accounts are never emailed.
--
-- Safe to re-run.

-- Not granted for select, so the API can't read it
alter table public.profiles add column if not exists is_demo boolean not null default false;

-- A table-wide grant would include is_demo: list the columns people may write instead
revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, full_name, avatar_url, phone), update (full_name, avatar_url, phone) on public.profiles to authenticated;

create or replace function private.is_demo(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_demo from public.profiles p where p.id = p_user), false);
$$;

create or replace function private.keep_demo_apart()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_one uuid;
  v_other uuid;
begin
  if tg_table_name = 'rsvps' then
    v_one := new.user_id;
    select e.host_id into v_other from public.events e where e.id = new.event_id;
  elsif tg_table_name = 'collection_requests' then
    v_one := new.user_id;
    select c.organiser_id into v_other from public.collections c where c.id = new.collection_id;
  else
    v_one := new.guest_id;
    v_other := new.host_id;
  end if;
  if private.is_demo(v_one) <> private.is_demo(v_other) then
    raise exception 'This isn''t open to your account' using errcode = 'P0001', hint = 'not_for_account';
  end if;
  return new;
end;
$$;
revoke execute on function private.is_demo(uuid), private.keep_demo_apart() from public, anon, authenticated;

drop trigger if exists keep_demo_apart on public.rsvps;
create trigger keep_demo_apart before insert or update of user_id, event_id on public.rsvps
  for each row execute function private.keep_demo_apart();
drop trigger if exists keep_demo_apart on public.collection_requests;
create trigger keep_demo_apart before insert or update of user_id, collection_id on public.collection_requests
  for each row execute function private.keep_demo_apart();
drop trigger if exists keep_demo_apart on public.obligations;
create trigger keep_demo_apart before insert or update of guest_id, host_id on public.obligations
  for each row execute function private.keep_demo_apart();

-- As in 20261209000400_email_queue.sql, plus: nothing is queued for a demo account
create or replace function private.enqueue_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.email_type(new.type)
     and coalesce((select p.email_reminders and not p.is_demo from public.profiles p where p.id = new.user_id), false) then
    insert into private.email_outbox (notification_id, user_id) values (new.id, new.user_id)
    on conflict (notification_id) do nothing;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
