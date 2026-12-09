-- Delete and export, completed for code-only guests (#96, #55).
-- Delete now also clears collection link views, reminders and the personal invite they used;
-- export now also covers collections, requests, votes, circles, mutes, bills and receipts.
-- Votes and reports stay, shown against "Deleted user", so poll results and safety reports hold.
--
-- (Original header, #55, #41:)
-- The auth.users row is kept and stripped of everything personal. Deleting it would cascade through
-- events, debts and ledger rows that other people rely on; they see "Deleted user" instead.
--
-- Safe to re-run.

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  -- Things other people are counting on: the person ends them first, so nothing vanishes silently
  if exists (select 1 from public.events where host_id = v_uid and kind <> 'collection' and date >= now()) then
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
  where r.event_id = e.id and r.user_id = v_uid and e.host_id <> v_uid and (e.date is null or e.date >= now());
  update public.rsvps set additional_details = null where user_id = v_uid;
  delete from public.collection_requests where user_id = v_uid and status = 'pending';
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
    raw_user_meta_data = '{}'::jsonb, banned_until = 'infinity' where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- A copy of what wya holds about the caller (the other half of #55)
create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'email', (select email from auth.users where id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'payment_methods', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.payment_methods x where x.user_id = v_uid),
    'events_hosted', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.events x where x.host_id = v_uid),
    'rsvps', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('event_title', e.title, 'event_date', e.date)), '[]')
              from public.rsvps r join public.events e on e.id = r.event_id where r.user_id = v_uid),
    'chat_messages', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.chat_messages x where x.user_id = v_uid),
    'photos', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.photos x where x.user_id = v_uid),
    'receipt_claims', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('item', i.name)), '[]')
                       from public.receipt_claims c join public.receipt_items i on i.id = c.item_id where c.user_id = v_uid),
    'collections_organised', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.collections x where x.organiser_id = v_uid),
    'collection_requests', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.collection_requests x where x.user_id = v_uid),
    'poll_votes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.poll_votes x where x.user_id = v_uid),
    'slot_votes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.slot_votes x where x.user_id = v_uid),
    'circles', (select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('member_ids',
                  (select coalesce(jsonb_agg(m.user_id), '[]') from public.circle_members m where m.circle_id = c.id))), '[]')
                from public.circles c where c.owner_id = v_uid),
    'host_mutes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.host_mutes x where v_uid in (x.user_id, x.host_id)),
    'bills_paid_for', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.split_bills x where x.payer_id = v_uid),
    'receipts_scanned', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.receipts x where x.payer_id = v_uid),
    'debts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.obligations x where v_uid in (x.guest_id, x.host_id))
  );
end;
$$;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
