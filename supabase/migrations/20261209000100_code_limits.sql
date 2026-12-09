-- #96: limits on emailed sign-in codes. 5 per inbox per hour, 500 a day for the whole site.
--
-- Only the send-code Edge Function (service role) calls this, before it asks Supabase Auth to
-- send a code. The inbox is the address with any "+tag" removed and lower-cased, so
-- a+1@x.com, a+2@x.com and A@x.com share one allowance. Only a hash is stored.
-- Safe to re-run.

create or replace function public.take_code_slot(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_inbox text := lower(regexp_replace(btrim(p_email), '\+[^@]*@', '@'));
begin
  if v_inbox !~ '^[^@\s]+@[^@\s]+$' then
    raise exception 'That email address doesn''t look right.' using errcode = 'P0001', hint = 'bad_email';
  end if;
  perform private.hit_rate_limit('code:' || md5(v_inbox), 5, interval '1 hour');
  perform private.hit_rate_limit('code:all', 500, interval '1 day');
end;
$$;

revoke execute on function public.take_code_slot(text) from public, anon, authenticated;
grant execute on function public.take_code_slot(text) to service_role;

notify pgrst, 'reload schema';
