-- Only the host collects before an event (#334, decision of 2026-12-22). The screens stopped offering it to guests
-- with J10 (#324); this makes the database agree. Same function as 20261022000000 except the first check.
-- A standalone collection is unchanged (its caller hosts the hidden event), and collections a guest already
-- started keep working: only starting one is refused.
create or replace function public.create_collection(
  p_event_id uuid, p_title text, p_per_person_cents int, p_min_people int, p_deadline timestamptz,
  p_max_people int default null, p_target_cents int default null, p_merchant_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_event public.events%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_note text := nullif(btrim(coalesce(p_merchant_note, '')), '');
  v_id uuid;
  v_message uuid;
  v_guests uuid[];
begin
  if v_uid is null then raise exception 'Not authenticated' using errcode = '28000'; end if;
  select * into v_event from public.events where id = p_event_id;
  if v_event.id is null or v_event.host_id <> v_uid then
    raise exception 'Only the host can collect money for this event' using errcode = '42501';
  end if;
  if not exists (select 1 from public.payment_methods m where m.user_id = v_uid and m.provider = 'payid') then
    raise exception 'Add your PayID first, so people can pay you.' using errcode = 'P0001', hint = 'needs_payid';
  end if;
  if length(v_title) not between 1 and 80 then
    raise exception 'Say what it''s for (up to 80 characters)' using errcode = '22023', hint = 'title';
  end if;
  if v_note is not null and length(v_note) > 200 then
    raise exception 'Keep the note under 200 characters' using errcode = '22023', hint = 'note';
  end if;
  if p_per_person_cents is null or p_per_person_cents not between 100 and 20000 then
    raise exception 'Each person''s amount must be between $1 and $200' using errcode = '22023', hint = 'amount';
  end if;
  if p_min_people is null or p_min_people not between 1 and 200 then
    raise exception 'The minimum must be between 1 and 200 people' using errcode = '22023', hint = 'min_people';
  end if;
  if p_max_people is not null and p_max_people not between p_min_people and 200 then
    raise exception 'The most people can''t be less than the minimum' using errcode = '22023', hint = 'max_people';
  end if;
  if p_target_cents is not null and (p_target_cents < 100
     or p_target_cents > p_per_person_cents::bigint * coalesce(p_max_people, 200)) then
    raise exception 'That target can''t be reached at % each', to_char(p_per_person_cents / 100.0, 'FM$999990.00')
      using errcode = '22023', hint = 'target';
  end if;
  if p_deadline is null or p_deadline <= now() or p_deadline > now() + interval '60 days' then
    raise exception 'Pick a deadline in the next 60 days' using errcode = '22023', hint = 'deadline';
  end if;
  if exists (select 1 from public.collections where event_id = p_event_id and status in ('open', 'funded')) then
    raise exception 'There''s already a collection going on this event' using errcode = 'P0001', hint = 'already_collecting';
  end if;
  perform private.hit_rate_limit('collect:' || p_event_id, 10, interval '1 hour');

  begin
    insert into public.collections (event_id, organiser_id, title, merchant_note, per_person_cents, min_people,
                                    target_cents, max_people, deadline, standalone)
    values (p_event_id, v_uid, v_title, v_note, p_per_person_cents, p_min_people, p_target_cents, p_max_people, p_deadline,
            v_event.kind = 'collection')
    returning id into v_id;
  exception when unique_violation then
    raise exception 'There''s already a collection going on this event' using errcode = 'P0001', hint = 'already_collecting';
  end;

  -- A hidden event has no chat and no guests to tell
  if v_event.kind <> 'collection' then
    v_message := private.post_message(p_event_id, v_uid, 'collect', null, jsonb_build_object(
      'collection_id', v_id, 'title', v_title, 'per_person_cents', p_per_person_cents,
      'deadline', p_deadline, 'status', 'open'
    ));
    update public.collections set message_id = v_message where id = v_id;
    select array_agg(x) into v_guests from (
      select v_event.host_id as x
      union
      select r.user_id from public.rsvps r where r.event_id = p_event_id and r.status not in ('requested', 'no')
    ) people;
    perform private.notify_collection(v_id, v_guests, 'collect_started', v_uid);
  end if;
  return v_id;
end;
$$;

notify pgrst, 'reload schema';
