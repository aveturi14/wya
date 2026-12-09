-- Payment history (issue #40): every payment report, confirmation and "not received" is kept.
--
-- obligations only holds the latest state, so a report that was disputed and then paid again
-- left no trace. A trigger writes one row per change, so every path (claim_paid, confirm_received,
-- dispute_payment) is covered without touching those functions. Rows are never edited or deleted
-- by people; they go when the debt goes. Refunds and corrections are #98 / #93.
--
-- Safe to re-run.

create table if not exists public.obligation_events (
  id uuid primary key default gen_random_uuid(),
  obligation_id uuid not null references public.obligations on delete cascade,
  event text not null check (event in ('reported', 'confirmed', 'disputed')),
  actor_id uuid,                 -- who did it (null for the service role)
  paid_via text,
  amount_cents int not null,
  created_at timestamptz not null default now()
);
create index if not exists obligation_events_obligation_idx on public.obligation_events (obligation_id, created_at);
alter table public.obligation_events enable row level security;

-- Same people who can see the debt can see its history
drop policy if exists "Guest and host see their payment history" on public.obligation_events;
create policy "Guest and host see their payment history" on public.obligation_events for select to authenticated
  using (exists (
    select 1 from public.obligations o
    where o.id = obligation_id and (o.guest_id = (select auth.uid()) or o.host_id = (select auth.uid()))
  ));
revoke all on public.obligation_events from anon, authenticated;
grant select on public.obligation_events to authenticated;

create or replace function private.log_obligation_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_event text;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    v_event := 'reported';
  elsif new.status = 'paid' and new.confirmed_at is not null and old.confirmed_at is null then
    v_event := 'confirmed';
  elsif new.status = 'disputed' and old.status = 'paid' then
    v_event := 'disputed';
  else
    return new;
  end if;
  insert into public.obligation_events (obligation_id, event, actor_id, paid_via, amount_cents)
  values (new.id, v_event, (select auth.uid()), new.paid_via, new.amount_cents);
  return new;
end;
$$;
revoke execute on function private.log_obligation_event() from public, anon, authenticated;

drop trigger if exists obligation_event_log on public.obligations;
create trigger obligation_event_log after update on public.obligations
  for each row execute function private.log_obligation_event();
