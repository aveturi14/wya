-- #231: delete the event before touching its files. Safe to re-run.
-- The former host needs storage permission after the event and photo rows are gone.
create table if not exists private.deleted_event_albums (
  event_id uuid primary key,
  host_id uuid not null references auth.users on delete cascade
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
  -- The money trigger can refuse this; the whole transaction then rolls back.
  delete from public.events where id = p_event_id;
  if cardinality(v_files) > 0 then
    insert into private.deleted_event_albums (event_id, host_id) values (p_event_id, v_host)
    on conflict (event_id) do update set host_id = excluded.host_id;
  end if;
  return v_files;
end;
$$;
revoke all on function public.delete_event(uuid) from public, anon;
grant execute on function public.delete_event(uuid) to authenticated;
notify pgrst, 'reload schema';
