-- ROLE-D11 (#497): a host's contact numbers are hidden from people who declined, the same as `address`.
-- Nobody selects the column; get_event_contacts() hands it to whoever get_event_addresses() lets in,
-- so the rule lives in one place. Writes (create_event, update_event) are unchanged.
-- Web builds that still ask for the column fail with 42501: deploy the app first.
--
-- Safe to re-run.

revoke select (contact_numbers) on public.events from anon, authenticated;

create or replace function public.get_event_contacts(p_event_ids uuid[])
returns table (event_id uuid, contact_numbers text[]) language sql stable security definer set search_path = '' as $$
  select e.id, e.contact_numbers from public.events e
  where e.id in (select a.event_id from public.get_event_addresses(p_event_ids) a);
$$;

revoke execute on function public.get_event_contacts(uuid[]) from public, anon;
grant execute on function public.get_event_contacts(uuid[]) to authenticated;
