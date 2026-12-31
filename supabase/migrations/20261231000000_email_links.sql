-- Email links (#527, part of #100): claim_emails also returns the ids the sender needs to link each email to the
-- page Activity opens. Ids only, added at the end, so an older sender keeps working.
-- The claim, retry, cap and skip rules are unchanged from 20261209000400.
--
-- Safe to re-run: the return columns change, so both functions are dropped first.

drop function if exists public.claim_emails(int);
drop function if exists private.claim_emails(int);

create function private.claim_emails(p_limit int default 20)
returns table (outbox_id uuid, to_email text, type text, event_title text, actor_name text,
               event_id uuid, obligation_id text, collection_id text, obligation_kind text)
language plpgsql security definer set search_path = '' as $$
begin
  -- Drop what is no longer due (opted out since, settled, answered, too old)
  update private.email_outbox o set skipped_at = now()
  from public.notifications n, public.profiles p
  where n.id = o.notification_id and p.id = o.user_id and o.sent_at is null and o.skipped_at is null
    and (not private.email_due(n) or not p.email_reminders);

  return query
  with cands as (
    select o.id, o.user_id, o.created_at,
           row_number() over (partition by o.user_id order by o.created_at, o.id) as rn
    from private.email_outbox o
    where o.sent_at is null and o.skipped_at is null and o.attempts < 5
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
  ), recent as (
    select o.user_id, count(*) as n from private.email_outbox o
    where o.claimed_at > now() - interval '1 hour' group by o.user_id
  ), picked as (
    select o.id from cands o left join recent r on r.user_id = o.user_id
    where coalesce(r.n, 0) + o.rn <= 3
    order by o.created_at limit greatest(least(p_limit, 50), 0)
  ), got as (
    update private.email_outbox o set claimed_at = now(), attempts = o.attempts + 1
    where o.id in (select id from picked)
      and o.sent_at is null and o.skipped_at is null  -- re-checked after waiting on a run at the same moment
      and (o.claimed_at is null or o.claimed_at < now() - interval '10 minutes')
    returning o.id, o.notification_id, o.user_id
  )
  select g.id, u.email::text, n.type, n.data->>'title', n.data->>'actor_name',
         n.event_id, n.data->>'obligation_id', n.data->>'collection_id', n.data->>'kind'
  from got g
  join public.notifications n on n.id = g.notification_id
  join auth.users u on u.id = g.user_id;
end;
$$;

revoke execute on function private.claim_emails(int) from public, anon, authenticated;

create function public.claim_emails(p_limit int default 20)
returns table (outbox_id uuid, to_email text, type text, event_title text, actor_name text,
               event_id uuid, obligation_id text, collection_id text, obligation_kind text)
language sql security definer set search_path = '' as $$ select * from private.claim_emails(p_limit); $$;
revoke execute on function public.claim_emails(int) from public, anon, authenticated;
grant execute on function public.claim_emails(int) to service_role;

notify pgrst, 'reload schema';
