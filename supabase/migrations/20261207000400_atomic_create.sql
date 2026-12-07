-- Creating or editing an event, and "/bill", each happen in one transaction (#44).
--
-- All three are security invoker: the same policies, column grants and checks apply as before.
--
-- Safe to re-run.

-- The app picks the event's id, so a retry after a lost reply returns the event it already made
create or replace function public.create_event(p_event jsonb, p_link jsonb default null, p_slots jsonb default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_event->>'id')::uuid;
  v_event jsonb := p_event || jsonb_build_object('host_id', (select auth.uid()));
  v_cols text;
begin
  if v_id is null then raise exception 'An event id is required' using errcode = '22023'; end if;
  if exists (select 1 from public.events where id = v_id and host_id = (select auth.uid())) then return v_id; end if;

  -- Only the columns sent, so the others keep their defaults
  select string_agg(quote_ident(k), ',') into v_cols from jsonb_object_keys(v_event) k;
  execute format('insert into public.events (%1$s) select %1$s from jsonb_populate_record(null::public.events, $1)', v_cols)
    using v_event;
  if p_link is not null then
    perform public.set_invite_limits(v_id, (p_link->>'expires_at')::timestamptz, (p_link->>'max_uses')::int, (p_link->>'requires_approval')::boolean);
  end if;
  if p_slots is not null then perform public.add_slots(v_id, p_slots); end if;
  return v_id;
end;
$$;

create or replace function public.update_event(p_event_id uuid, p_event jsonb, p_link jsonb, p_release_pledges boolean default false)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_cols text;
  v_rows int;
begin
  select string_agg(quote_ident(k), ',') into v_cols from jsonb_object_keys(p_event - 'id' - 'host_id') k;
  execute format('update public.events set (%1$s) = (select %1$s from jsonb_populate_record(null::public.events, $1)) where id = $2', v_cols)
    using p_event, p_event_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'Only the host can edit this event' using errcode = '42501'; end if;
  perform public.set_invite_limits(p_event_id, (p_link->>'expires_at')::timestamptz, (p_link->>'max_uses')::int, (p_link->>'requires_approval')::boolean);
  if p_release_pledges then perform public.release_pledges(p_event_id); end if;
end;
$$;

create or replace function public.create_bill(p_event_id uuid, p_items jsonb, p_total_cents int, p_description text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  -- shortcut: a retry is recognised as the same unsent draft (same name and total, last 10 minutes);
  -- give receipts a request id if two identical drafts ever need to coexist
  select id into v_id from public.receipts
  where event_id = p_event_id and payer_id = (select auth.uid()) and status = 'draft' and image_path is null
    and total_cents = p_total_cents and description = coalesce(nullif(btrim(coalesce(p_description, '')), ''), 'The bill')
    and created_at > now() - interval '10 minutes'
  order by created_at desc limit 1;
  if v_id is null then v_id := public.create_receipt(p_event_id, null, p_description); end if;
  perform public.save_receipt_draft(p_receipt_id => v_id, p_items => p_items, p_total_cents => p_total_cents,
                                    p_source => 'manual', p_description => p_description);
  return v_id;
end;
$$;

revoke execute on function public.create_event(jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.update_event(uuid, jsonb, jsonb, boolean) from public, anon;
revoke execute on function public.create_bill(uuid, jsonb, int, text) from public, anon;
grant execute on function public.create_event(jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.update_event(uuid, jsonb, jsonb, boolean) to authenticated;
grant execute on function public.create_bill(uuid, jsonb, int, text) to authenticated;
