-- Declined guests and phone numbers (access matrix, #102).
--
-- "Can't go" keeps the event and who's going (so they can change their mind) but not the address or
-- the album. Nobody reads another person's phone number; you read your own through get_my_phone().
--
-- Safe to re-run.

create or replace function private.can_view_photos(p_event_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_event_host(p_event_id) or exists (
    select 1 from public.rsvps where event_id = p_event_id and user_id = (select auth.uid())
      and status not in ('requested', 'no')
  );
$$;

create or replace function public.get_event_addresses(p_event_ids uuid[])
returns table (event_id uuid, address text) language sql stable security definer set search_path = '' as $$
  select e.id, e.address from public.events e
  where e.id = any(p_event_ids) and (
    e.host_id = (select auth.uid())
    or exists (
      select 1 from public.rsvps r
      where r.event_id = e.id and r.user_id = (select auth.uid()) and r.status not in ('requested', 'no')
        and (e.deposit_mode <> 'pledge' or r.status in ('yes', 'maybe'))
    )
  );
$$;

-- Column grants: a table-wide select would include phone
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, avatar_url, created_at) on public.profiles to anon, authenticated;

create or replace function public.get_my_phone()
returns text language sql stable security definer set search_path = '' as $$
  select phone from public.profiles where id = (select auth.uid());
$$;
revoke execute on function public.get_my_phone() from public, anon;
grant execute on function public.get_my_phone() to authenticated;
