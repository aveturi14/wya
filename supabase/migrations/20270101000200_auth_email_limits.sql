-- #541: the same limits for every email Auth sends, checked by the auth-email hook. Safe to re-run.
--
-- A sign-in code is counted by send-code (take_code_slot), which now also leaves a one-minute,
-- single-use slot for the inbox. The hook sends a sign-in code only by using one up, so nothing is
-- counted twice. Every other email is counted by the hook itself.

create table if not exists private.code_slots (inbox text not null, expires_at timestamptz not null);
create index if not exists code_slots_inbox on private.code_slots (inbox);

-- The inbox is the address with any "+tag" removed and lower-cased; only a hash is stored.
create or replace function private.inbox_key(p_email text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v_inbox text := lower(regexp_replace(btrim(coalesce(p_email, '')), '\+[^@]*@', '@'));
begin
  if v_inbox !~ '^[^@\s]+@[^@\s]+$' then
    raise exception 'That email address doesn''t look right.' using errcode = 'P0001', hint = 'bad_email';
  end if;
  return md5(v_inbox);
end;
$$;

-- 5 per inbox per hour, 500 a day for everyone (the numbers from 20261209000100)
create or replace function private.count_email(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.hit_rate_limit('code:' || private.inbox_key(p_email), 5, interval '1 hour');
  perform private.hit_rate_limit('code:all', 500, interval '1 day');
end;
$$;

create or replace function public.take_code_slot(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.count_email(p_email);
  delete from private.code_slots where expires_at < now();
  insert into private.code_slots values (private.inbox_key(p_email), now() + interval '1 minute');
end;
$$;

-- All or nothing: a refusal for one address counts none of them.
create or replace function public.allow_auth_email(p_emails text[], p_sign_in boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
begin
  if p_sign_in then
    -- skip locked: two sends at once never use the same slot
    delete from private.code_slots where ctid = (
      select ctid from private.code_slots
      where inbox = private.inbox_key(p_emails[1]) and expires_at >= now()
      limit 1 for update skip locked);
    if not found then
      raise exception 'No code was asked for.' using errcode = 'P0001', hint = 'no_slot';
    end if;
    return;
  end if;
  foreach v_email in array p_emails loop
    perform private.count_email(v_email);
  end loop;
end;
$$;

revoke execute on function private.inbox_key(text), private.count_email(text) from public, anon, authenticated;
revoke execute on function public.take_code_slot(text), public.allow_auth_email(text[], boolean) from public, anon, authenticated;
grant execute on function public.take_code_slot(text), public.allow_auth_email(text[], boolean) to service_role;

notify pgrst, 'reload schema';
