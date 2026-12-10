-- #231: delete the event before touching its files. Safe to re-run.
-- The former host keeps storage permission after the event and photo rows are gone.
-- Every deleted id stays reserved: the app picks event ids, and album paths start with one.
create table if not exists private.deleted_event_albums (
  event_id uuid primary key,
  -- Account removal ends cleanup authority but keeps the reservation.
  host_id uuid references auth.users on delete set null
);
alter table private.deleted_event_albums enable row level security;
revoke all on private.deleted_event_albums from public, anon, authenticated;

create or replace function private.can_clean_deleted_album(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.deleted_event_albums d
                 where d.event_id = p_event_id and d.host_id = (select auth.uid()))
    and not exists (select 1 from public.events e where e.id = p_event_id);
$$;
revoke all on function private.can_clean_deleted_album(uuid) from public, anon;
grant execute on function private.can_clean_deleted_album(uuid) to authenticated;

drop policy if exists "Album: former host can clean deleted event" on storage.objects;
create policy "Album: former host can clean deleted event" on storage.objects for select to authenticated
  using (bucket_id = 'album' and private.can_clean_deleted_album(private.album_event(name)));
drop policy if exists "Album: former host can delete deleted event" on storage.objects;
create policy "Album: former host can delete deleted event" on storage.objects for delete to authenticated
  using (bucket_id = 'album' and private.can_clean_deleted_album(private.album_event(name)));

-- Refuse reserved ids on insert or id change. Lock the event row/index before the advisory
-- lock on every path, so a waiting insert can't hold the lock a direct delete needs to finish.
create or replace function private.keep_deleted_event_ids_reserved()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_when = 'AFTER' then
    perform pg_advisory_xact_lock(hashtext('event-id:' || new.id));
  end if;
  if exists (select 1 from private.deleted_event_albums d where d.event_id = new.id) then
    raise exception 'This event identifier is no longer available. Create a new event.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.keep_deleted_event_ids_reserved() from public, anon, authenticated;
-- Reject existing reservations before FK checks, then recheck after an in-flight delete.
drop trigger if exists events_keep_deleted_ids_reserved on public.events;
create trigger events_keep_deleted_ids_reserved before insert or update of id on public.events
  for each row execute function private.keep_deleted_event_ids_reserved();
drop trigger if exists events_recheck_deleted_ids_reserved on public.events;
create trigger events_recheck_deleted_ids_reserved after insert or update of id on public.events
  for each row execute function private.keep_deleted_event_ids_reserved();

-- Every delete reserves its id: the RPC, older clients deleting directly, and auth-user cascades.
create or replace function private.reserve_deleted_event_id()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_host uuid;
begin
  perform pg_advisory_xact_lock(hashtext('event-id:' || old.id));
  -- An auth-user cascade has already removed the parent; keep only the identifier.
  select id into v_host from auth.users where id = old.host_id;
  insert into private.deleted_event_albums (event_id, host_id) values (old.id, v_host)
  on conflict (event_id) do nothing;
  return old;
end;
$$;
revoke all on function private.reserve_deleted_event_id() from public, anon, authenticated;
drop trigger if exists events_reserve_deleted_id on public.events;
create trigger events_reserve_deleted_id after delete on public.events
  for each row execute function private.reserve_deleted_event_id();

create or replace function public.delete_event(p_event_id uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v_host uuid;
  v_files text[];
begin
  select host_id into v_host from public.events where id = p_event_id for update;
  if v_host is null or (select auth.uid()) is null or v_host <> (select auth.uid()) then
    raise exception 'Only the host can delete this event' using errcode = '42501';
  end if;
  select coalesce(array_agg(f.path), '{}'::text[]) into v_files
  from public.photos p cross join lateral unnest(array[p.path, p.thumb_path]) f(path)
  where p.event_id = p_event_id;
  -- The money trigger can refuse this, and the reservation shares the transaction.
  delete from public.events where id = p_event_id;
  return v_files;
end;
$$;
revoke all on function public.delete_event(uuid) from public, anon;
grant execute on function public.delete_event(uuid) to authenticated;
notify pgrst, 'reload schema';
