-- check_pledge_event has done nothing since the wallet cash-out migration (#50).
--
-- Safe to re-run.

drop trigger if exists on_event_check_pledge on public.events;
drop function if exists private.check_pledge_event();
