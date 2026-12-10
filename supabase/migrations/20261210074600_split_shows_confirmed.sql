-- #233: the split card hides "Didn't get it" once a payment is confirmed, so get_split says so.
-- Safe to re-run. Same as 20261019000100_wallet.sql plus the last column.
drop function if exists public.get_split(uuid);
create function public.get_split(p_split_id uuid)
returns table (user_id uuid, name text, share_cents int, status text, is_payer boolean, obligation_id uuid,
               description text, total_cents int, split_status text, paid_via text, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  with s as (
    select sb.* from public.split_bills sb
    where sb.id = p_split_id
      and (sb.payer_id = (select auth.uid())
           or exists (select 1 from public.obligations o where o.split_id = sb.id and o.guest_id = (select auth.uid())))
  )
  select s.payer_id, p.full_name, s.payer_share_cents, 'payer', true, null::uuid, s.description, s.total_cents, s.status, null::text, false
  from s left join public.profiles p on p.id = s.payer_id
  union all
  select o.guest_id, p.full_name, o.amount_cents, o.status, false,
         case when o.guest_id = (select auth.uid()) then o.id end,
         s.description, s.total_cents, s.status, o.paid_via, o.confirmed_at is not null
  from s
  join public.obligations o on o.split_id = s.id
  left join public.profiles p on p.id = o.guest_id;
$$;
revoke execute on function public.get_split(uuid) from public, anon;
grant execute on function public.get_split(uuid) to authenticated;

notify pgrst, 'reload schema';
