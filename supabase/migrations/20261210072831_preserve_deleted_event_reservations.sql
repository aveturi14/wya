-- #231: identifier reservations outlive the former host; cleanup authority does not. Safe to re-run.
alter table private.deleted_event_albums alter column host_id drop not null;
alter table private.deleted_event_albums drop constraint if exists deleted_event_albums_host_id_fkey;
alter table private.deleted_event_albums add constraint deleted_event_albums_host_id_fkey
  foreign key (host_id) references auth.users on delete set null;
