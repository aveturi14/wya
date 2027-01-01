-- Someone who said Can't go isn't on the event's bills (#518, SYS-E15). They aren't asked
-- to claim one, and can't see it, claim from it or start one. Home, Money, the bill page,
-- its photo and every claim go through these functions. People who haven't answered are
-- still on the bills.
-- Two exceptions, so nobody gets stuck:
--   * whoever paid stays on the event's bills until theirs is cancelled, so they can finish it
--   * whoever owes on a locked bill can still open that one
-- Safe to re-run.

create or replace function private.is_going(p_event_id uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  -- "On this event's bills": the host, or any guest who isn't waiting to be let in, marked absent or out
  select p_uid is not null and (
    exists (select 1 from public.events e where e.id = p_event_id and e.host_id = p_uid)
    or exists (
      select 1 from public.rsvps r
      where r.event_id = p_event_id and r.user_id = p_uid and r.status <> 'requested' and r.attended is not false
        and (r.status <> 'no' or exists (select 1 from public.receipts b
                                         where b.event_id = p_event_id and b.payer_id = p_uid and b.status <> 'cancelled'))
    )
  );
$$;

create or replace function private.bill_people(p_event_id uuid)
returns table (uid uuid) language sql stable security definer set search_path = '' as $$
  select e.host_id from public.events e where e.id = p_event_id
  union
  select r.user_id from public.rsvps r
  where r.event_id = p_event_id and private.is_going(p_event_id, r.user_id);
$$;
revoke execute on function private.bill_people(uuid) from public, anon, authenticated;

create or replace function private.can_see_receipt(p_receipt_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.receipts r
    where r.id = p_receipt_id
      and (r.payer_id = (select auth.uid())
           or (r.sent_at is not null and private.is_going(r.event_id, (select auth.uid())))
           or exists (select 1 from public.obligations o
                      where o.split_id = r.split_id and o.guest_id = (select auth.uid())))
  );
$$;

-- Ticks left by people who already said Can't go: they can't confirm them any more, which
-- would block the bill (the same clean-up as 20261229000300_bill_lock_absent.sql)
select private.drop_gone_claimers(event_id) from (select distinct event_id from public.receipts where status = 'claiming') r;
