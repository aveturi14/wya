-- #231: keep deleted identifiers reserved while album cleanup is pending. Safe to re-run.
-- Serialize creation with deletion so an in-flight insert also sees the reservation after commit.
create or replace function private.keep_deleted_event_ids_reserved()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('event-id:' || new.id));
  if exists (select 1 from private.deleted_event_albums d where d.event_id = new.id) then
    raise exception 'This event identifier is no longer available. Create a new event.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.keep_deleted_event_ids_reserved() from public, anon, authenticated;
drop trigger if exists events_keep_deleted_ids_reserved on public.events;
create trigger events_keep_deleted_ids_reserved before insert or update of id on public.events
  for each row execute function private.keep_deleted_event_ids_reserved();

create or replace function public.delete_event(p_event_id uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare
  v_host uuid;
  v_files text[];
begin
  perform pg_advisory_xact_lock(hashtext('event-id:' || p_event_id));
  select host_id into v_host from public.events where id = p_event_id for update;
  if v_host is null or (select auth.uid()) is null or v_host <> (select auth.uid()) then
    raise exception 'Only the host can delete this event' using errcode = '42501';
  end if;
  select coalesce(array_agg(f.path), '{}'::text[]) into v_files
  from public.photos p cross join lateral unnest(array[p.path, p.thumb_path]) f(path)
  where p.event_id = p_event_id;
  -- The money trigger can refuse this; the whole transaction then rolls back.
  delete from public.events where id = p_event_id;
  insert into private.deleted_event_albums (event_id, host_id) values (p_event_id, v_host)
  on conflict (event_id) do update set host_id = excluded.host_id;
  return v_files;
end;
$$;
revoke all on function public.delete_event(uuid) from public, anon;
grant execute on function public.delete_event(uuid) to authenticated;
notify pgrst, 'reload schema';
