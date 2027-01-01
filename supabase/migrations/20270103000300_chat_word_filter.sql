-- Refuse chat messages with a blocked word (#563, part of #400; App Review guideline 1.2).
-- Slurs and the clearest sexual-abuse terms only, not swearing. Whole words, any case. The owner agrees the list.
-- To change it: insert into or delete from private.blocked_words (lower-case letters, spaces between words).
--
-- Safe to re-run.

create table if not exists private.blocked_words (
  word text primary key check (word ~ '^[a-z]+( [a-z]+)*$')
);
alter table private.blocked_words enable row level security;
revoke all on private.blocked_words from public, anon, authenticated;

insert into private.blocked_words (word) values
  ('nigger'), ('niggers'), ('nigga'), ('niggas'),
  ('faggot'), ('faggots'),
  ('kike'), ('kikes'),
  ('raghead'), ('ragheads'), ('towelhead'), ('towelheads'),
  ('boong'), ('boongs'),
  ('gook'), ('gooks'),
  ('wetback'), ('wetbacks'),
  ('paki'), ('pakis'),
  ('child porn'), ('childporn'), ('kiddie porn'), ('kiddy porn'),
  ('jailbait')
on conflict do nothing;

create or replace function private.refuse_blocked_words()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- One pattern for the whole list. \m and \M are the start and end of a word; a space also matches a hyphen
  if new.content ~* (select '\m(' || string_agg(replace(word, ' ', '[[:space:]-]+'), '|') || ')\M' from private.blocked_words) then
    raise exception 'blocked_word';
  end if;
  return new;
end;
$$;
revoke execute on function private.refuse_blocked_words() from public, anon, authenticated;

-- What people type (text, and a photo's caption). Cards and wya's replies have other kinds
drop trigger if exists chat_message_words on public.chat_messages;
create trigger chat_message_words before insert on public.chat_messages
  for each row when (new.kind in ('text', 'image')) execute function private.refuse_blocked_words();
