-- Nothing runs on a time until the host sets it (#308). An open event's `date` only holds its
-- earliest candidate time, so it sends no RSVP reminder, and it counts as upcoming when
-- someone deletes their account. Otherwise unchanged from 20261017000600_nudges.sql and
-- 20261212000000_delete_ban_date.sql.
-- Safe to re-run.

create or replace function public.process_nudges()
returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int := 0; v_n int;
begin
  with due as (
    update public.rsvps r set nudged_at = now()
    from public.events e
    where e.id = r.event_id and e.kind <> 'open' and r.status = 'invited' and r.nudged_at is null
      and (
        (e.deposit_mode = 'pledge' and now() >= private.cutoff_at(e) - interval '24 hours' and now() < private.cutoff_at(e))
        or (e.deposit_mode <> 'pledge' and now() >= e.date - interval '24 hours' and now() < e.date)
      )
    returning r.user_id, e.id as event_id, e.title, e.host_id
  )
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select d.user_id, 'rsvp_reminder', d.event_id, d.host_id,
         jsonb_build_object('title', d.title, 'actor_name', (select full_name from public.profiles where id = d.host_id))
  from due d;
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  with due as (
    update public.obligations o set excuse_prompted_at = now()
    where o.kind = 'pledge' and o.reason = 'late_cancel' and o.status = 'owed' and o.excuse is null
      and o.excuse_prompted_at is null and o.created_at <= now() - interval '24 hours'
    returning o.guest_id, o.event_id, o.host_id, o.id, o.amount_cents
  )
  insert into public.notifications (user_id, type, event_id, actor_id, data)
  select d.guest_id, 'excuse_prompt', d.event_id, d.host_id, jsonb_build_object(
    'title', (select title from public.events where id = d.event_id),
    'actor_name', (select full_name from public.profiles where id = d.host_id),
    'amount_cents', d.amount_cents, 'obligation_id', d.id)
  from due d;
  get diagnostics v_n = row_count;
  return v_count + v_n;
end;
$$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  -- Things other people are counting on: the person ends them first, so nothing vanishes silently
  if exists (select 1 from public.events where host_id = v_uid and kind <> 'collection' and (kind = 'open' or date >= now())) then
    raise exception 'Delete your upcoming events first' using errcode = 'P0001', hint = 'has_upcoming_events';
  end if;
  if exists (select 1 from public.collections where organiser_id = v_uid and status in ('open', 'funded')) then
    raise exception 'Book or cancel your open collections first' using errcode = 'P0001', hint = 'has_open_collections';
  end if;
  if exists (select 1 from public.obligations where host_id = v_uid and kind = 'collect' and status = 'paid'
             and refund_requested_at is not null and refunded_at is null) then
    raise exception 'Send the refunds you owe first' using errcode = 'P0001', hint = 'refunds_due';
  end if;

  -- Money they owe has to be settled first. A reported payment isn't settled until it's confirmed
  -- (a wallet payment needs no confirmation).
  if exists (select 1 from public.obligations where guest_id = v_uid
             and (status in ('owed', 'disputed', 'excuse_pending')
                  or (status = 'paid' and confirmed_at is null and paid_via is distinct from 'wallet' and refunded_at is null))) then
    raise exception 'Settle what you owe first. A payment counts once the other person confirms it'
      using errcode = 'P0001', hint = 'has_debts';
  end if;

  -- Nobody can pay or confirm to a deleted person
  update public.obligations set status = 'waived', resolved_at = now()
  where host_id = v_uid and kind <> 'collect' and status in ('owed', 'disputed', 'excuse_pending');
  update public.obligations set excuse = null where guest_id = v_uid;

  delete from public.chat_messages where user_id = v_uid and kind in ('text', 'image');
  delete from public.photos where user_id = v_uid;
  delete from public.rsvps r using public.events e
  where r.event_id = e.id and r.user_id = v_uid and e.host_id <> v_uid and (e.kind = 'open' or e.date >= now());
  update public.rsvps set additional_details = null where user_id = v_uid;
  delete from public.collection_requests where user_id = v_uid and status = 'requested';
  delete from public.notifications where user_id = v_uid or actor_id = v_uid;
  delete from public.payment_methods where user_id = v_uid;
  delete from public.wallet_methods where user_id = v_uid;
  delete from public.circles where owner_id = v_uid;
  delete from public.circle_members where user_id = v_uid;
  delete from public.host_mutes where user_id = v_uid or host_id = v_uid;
  delete from public.agent_actions where user_id = v_uid;
  delete from public.agent_grants where user_id = v_uid;
  delete from public.chat_reads where user_id = v_uid;
  delete from private.collection_link_views where user_id = v_uid;
  delete from private.collection_reminders where user_id = v_uid;
  update public.event_personal_invites set used_by = null where used_by = v_uid;

  update public.profiles set full_name = 'Deleted user', avatar_url = null, phone = null where id = v_uid;
  delete from auth.sessions where user_id = v_uid;
  delete from auth.identities where user_id = v_uid;
  update auth.users set email = 'deleted-' || v_uid || '@deleted.invalid', phone = null, encrypted_password = '',
    raw_user_meta_data = '{}'::jsonb, banned_until = '9999-12-31 00:00:00+00' where id = v_uid;
end;
$$;
