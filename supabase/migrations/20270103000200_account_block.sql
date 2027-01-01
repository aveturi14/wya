-- Block someone from all of wya (#564, part of #400). The wya team only, from the SQL Editor:
--   select private.block_account('<user id>');  /  select private.unblock_account('<user id>');
-- It's Auth's own ban, so sign-in, codes and session refresh are refused. Nothing of theirs is deleted.
--
-- Safe to re-run.

create or replace function private.block_account(p_user uuid)
returns void language plpgsql set search_path = '' as $$
begin
  -- A deleted account is banned already and stays that way
  update auth.users set banned_until = '9999-12-31 00:00:00+00' where id = p_user and coalesce(email, '') not like '%@deleted.invalid';
  if not found then raise exception 'No account to block with that id'; end if;
  delete from auth.sessions where user_id = p_user;
end;
$$;

create or replace function private.unblock_account(p_user uuid)
returns void language plpgsql set search_path = '' as $$
begin
  -- Never lifts the ban that deleting an account sets
  update auth.users set banned_until = null where id = p_user and coalesce(email, '') not like '%@deleted.invalid';
  if not found then raise exception 'No account to unblock with that id'; end if;
end;
$$;

revoke execute on function private.block_account(uuid), private.unblock_account(uuid) from public, anon, authenticated;

-- An access token already handed out lasts up to an hour and PostgREST doesn't ask Auth about it,
-- so every database request checks for the ban first. Its own schema: the API's roles need usage
-- to run it, and they shouldn't get that on `private`.
create schema if not exists hooks;
grant usage on schema hooks to anon, authenticated, service_role;

create or replace function hooks.refuse_blocked()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users where id = (select auth.uid()) and banned_until > now()
             and coalesce(email, '') not like '%@deleted.invalid') then
    raise exception 'This account is blocked' using errcode = '42501', hint = 'account_blocked';
  end if;
end;
$$;

grant execute on function hooks.refuse_blocked() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'hooks.refuse_blocked';
notify pgrst, 'reload config';
