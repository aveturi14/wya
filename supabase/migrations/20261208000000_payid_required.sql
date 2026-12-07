-- Anyone asking to be paid needs a PayID first (#47): sending or splitting a bill. Drafting one
-- doesn't. Collections already check this themselves. Triggers, so every function that does these is covered.
--
-- Safe to re-run.

create or replace function private.require_payid()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_who uuid := (to_jsonb(new)->>tg_argv[0])::uuid;
begin
  if not exists (select 1 from public.payment_methods where user_id = v_who and provider = 'payid') then
    raise exception 'Add your PayID so people can pay you' using errcode = 'P0001', hint = 'payid_required';
  end if;
  return new;
end;
$$;

drop trigger if exists require_payid on public.split_bills;
create trigger require_payid before insert on public.split_bills
  for each row execute procedure private.require_payid('payer_id');

drop trigger if exists require_payid on public.receipts;
create trigger require_payid before update of status on public.receipts
  for each row when (old.status = 'draft' and new.status = 'claiming')
  execute procedure private.require_payid('payer_id');
