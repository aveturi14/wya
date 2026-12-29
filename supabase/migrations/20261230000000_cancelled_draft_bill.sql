-- Others see a cancelled bill only if it had been sent (#496). A draft was the payer's alone,
-- but cancelling it showed its row, lines and get_receipt() to everyone on the event's bills.
-- Bills cancelled before this migration don't say whether they were sent, so they go back to
-- the payer. Safe to re-run.

alter table public.receipts add column if not exists sent_at timestamptz;
update public.receipts set sent_at = updated_at where sent_at is null and status in ('claiming', 'locked');

create or replace function private.stamp_receipt_sent()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.sent_at := coalesce(new.sent_at, now());
  return new;
end;
$$;
revoke execute on function private.stamp_receipt_sent() from public, anon, authenticated;

drop trigger if exists receipts_stamp_sent on public.receipts;
create trigger receipts_stamp_sent before update of status on public.receipts
  for each row when (new.status = 'claiming') execute function private.stamp_receipt_sent();

create or replace function private.can_see_receipt(p_receipt_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.receipts r
    where r.id = p_receipt_id
      and (r.payer_id = (select auth.uid())
           or (r.sent_at is not null and private.is_going(r.event_id, (select auth.uid()))))
  );
$$;

notify pgrst, 'reload schema';
