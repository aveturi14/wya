-- No new no-show fines or pledge-based RSVP blocks in the beta (#98).
--
-- A switch, like the wallet's test mode: off by default, so a database built from the migrations
-- alone has no fines. wya-dev turns it on in seed.sql so the legacy pledge tests still run.
-- Existing debts are left as they are; they just stop blocking.
--
-- Safe to re-run.

create table if not exists private.pledge_config (id boolean primary key default true check (id), enabled boolean not null default false);
insert into private.pledge_config (id) values (true) on conflict do nothing;

create or replace function private.pledges_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from private.pledge_config where id), false);
$$;

create or replace function private.has_open_debt(p_guest uuid, p_host uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.pledges_on() and exists (
    select 1 from public.obligations
    where guest_id = p_guest and host_id = p_host and kind = 'pledge'
      and status in ('owed', 'excuse_pending', 'disputed')
  );
$$;

-- One gate for every place that creates a fine (late cancel, "Who came?", anything added later)
create or replace function private.skip_pledge_debt()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'pledge' and not private.pledges_on() then return null; end if;
  return new;
end;
$$;
drop trigger if exists skip_pledge_debt on public.obligations;
create trigger skip_pledge_debt before insert on public.obligations
  for each row execute procedure private.skip_pledge_debt();

-- Older app builds can still ask for a pledge event: store it as a normal one
create or replace function private.no_pledge_events()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deposit_mode = 'pledge' and not private.pledges_on()
     and (tg_op = 'INSERT' or old.deposit_mode is distinct from 'pledge') then
    new.deposit_mode := 'none';
  end if;
  return new;
end;
$$;
-- "a_" so it runs before the other event triggers that read deposit_mode
drop trigger if exists a_no_pledge_events on public.events;
create trigger a_no_pledge_events before insert or update on public.events
  for each row execute procedure private.no_pledge_events();
