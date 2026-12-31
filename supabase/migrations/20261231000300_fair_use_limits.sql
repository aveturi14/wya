-- #538: fair-use limits on stored files and chat messages. Safe to re-run.

------------------------------------------------------------------------------
-- Files. Per person: 20 avatars; 300 each of covers, venue photos, chat pictures and receipts.
-- Album: 30 photos per person per event and 300 per event, two files each, plus one spare pair so
-- add_photo can still say which of its limits was reached.
------------------------------------------------------------------------------
-- Files under a folder. A range on (bucket_id, name) collate "C" is answered from an index
-- ('0' is the character after '/').
create or replace function private.files_under(p_bucket text, p_folder text)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects
  where bucket_id = p_bucket and name collate "C" >= p_folder || '/' and name collate "C" < p_folder || '0';
$$;
revoke execute on function private.files_under(text, text) from public, anon, authenticated;

-- Whether the caller may store a file of this name. Storage checks the policy before it writes,
-- so uploads sent at the same moment can go a little over; that is accepted.
create or replace function private.has_file_room(p_bucket text, p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid text := (select auth.uid())::text;
  v_top text := split_part(p_name, '/', 1);  -- the folder kind, or the event for album and receipts
begin
  -- Replacing a file adds none, and an upsert is checked against the insert policy too
  if exists (select 1 from storage.objects where bucket_id = p_bucket and name = p_name) then
    return true;
  end if;
  case p_bucket
    when 'avatars' then
      return private.files_under(p_bucket, v_uid) < 20;
    when 'event-images' then
      return v_top in ('covers', 'venues', 'chat') and private.files_under(p_bucket, v_top || '/' || v_uid) < 300;
    when 'album' then
      return private.files_under(p_bucket, v_top || '/' || v_uid) < 62 and private.files_under(p_bucket, v_top) < 602;
    when 'receipts' then
      -- shortcut: the person's folder sits under each event, so this reads the whole bucket
      -- (one photo per bill); keep a per-person count if the bucket grows large.
      return (select count(*) from storage.objects where bucket_id = 'receipts' and split_part(name, '/', 2) = v_uid) < 300;
    else
      return false;
  end case;
end;
$$;
revoke execute on function private.has_file_room(text, text) from public, anon;
grant execute on function private.has_file_room(text, text) to authenticated;

-- The same policies as before, each with the room check
drop policy if exists "Users can upload own avatar" on storage.objects;
create policy "Users can upload own avatar" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.has_file_room(bucket_id, name)
  );
drop policy if exists "Users can upload own event images" on storage.objects;
create policy "Users can upload own event images" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-images'
    and (storage.foldername(name))[1] in ('covers', 'venues')
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.has_file_room(bucket_id, name)
  );
drop policy if exists "Users upload chat images to own folder" on storage.objects;
create policy "Users upload chat images to own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-images'
    and (storage.foldername(name))[1] = 'chat'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.has_file_room(bucket_id, name)
  );
drop policy if exists "Album: add to your own folder" on storage.objects;
create policy "Album: add to your own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'album'
    and split_part(name, '/', 2) = (select auth.uid())::text
    and private.can_add_photos(private.album_event(name))
    and private.has_file_room(bucket_id, name)
  );
drop policy if exists "Receipts: add to your own folder" on storage.objects;
create policy "Receipts: add to your own folder" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and split_part(name, '/', 2) = (select auth.uid())::text
    and private.is_going(private.album_event(name), (select auth.uid()))
    and private.has_file_room(bucket_id, name)
  );

-- Moving or renaming a file counts as adding one where it lands
drop policy if exists "Users can update own avatar" on storage.objects;
create policy "Users can update own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (
    bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.has_file_room(bucket_id, name)
  );
drop policy if exists "Users can update own event images" on storage.objects;
create policy "Users can update own event images" on storage.objects for update to authenticated
  using (bucket_id = 'event-images' and (storage.foldername(name))[2] = (select auth.uid())::text)
  with check (
    bucket_id = 'event-images' and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.has_file_room(bucket_id, name)
  );

------------------------------------------------------------------------------
-- Chat: what people write is 4,000 characters at most and 30 a minute per event. Cards and wya's
-- replies have other kinds. Insert only, so older, longer rows stay as they are.
------------------------------------------------------------------------------
create or replace function private.limit_chat_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if char_length(new.content) > 4000 then
    raise exception 'That message is too long. Keep it under 4,000 characters.' using errcode = 'P0001', hint = 'too_long';
  end if;
  perform private.hit_rate_limit('chat:' || new.event_id || ':' || new.user_id, 30, interval '1 minute');
  return new;
end;
$$;
revoke execute on function private.limit_chat_message() from public, anon, authenticated;
drop trigger if exists chat_message_limits on public.chat_messages;
create trigger chat_message_limits before insert on public.chat_messages
  for each row when (new.kind in ('text', 'image')) execute function private.limit_chat_message();
