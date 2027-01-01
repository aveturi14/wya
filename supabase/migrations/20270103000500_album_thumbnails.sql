-- #573: album thumbnails skip photos from people you hid and photos you reported. The album covers those;
-- Home and Albums must not show them. The count stays, as in the album. Safe to re-run.
create or replace function public.get_my_albums()
returns table (event_id uuid, title text, theme text, cover_image text, starts_at timestamptz, photo_count int, thumb_paths text[], is_open boolean)
language sql stable security definer set search_path = '' as $$
  with candidates as (
    -- Narrow to the caller's own events first, then apply the album rule itself
    select e.id from public.events e where e.host_id = (select auth.uid()) and e.kind <> 'collection'
    union
    select r.event_id from public.rsvps r where r.user_id = (select auth.uid())
  )
  select e.id, e.title, e.theme, e.cover_image, e.date,
         coalesce(c.n, 0)::int,
         coalesce(t.paths, '{}'::text[]),
         now() < e.date + interval '30 days'  -- open from when the event is made
  from candidates k
  join public.events e on e.id = k.id
  left join lateral (select count(*) as n from public.photos p where p.event_id = e.id) c on true
  left join lateral (
    select array_agg(x.thumb_path order by x.created_at desc) as paths
    from (select p.thumb_path, p.created_at from public.photos p
          where p.event_id = e.id
            and not exists (select 1 from public.hidden_people h where h.user_id = (select auth.uid()) and h.hidden_id = p.user_id)
            and not exists (select 1 from public.reports r where r.reporter_id = (select auth.uid()) and r.kind = 'photo' and r.target_id = p.id)
          order by p.created_at desc limit 6) x
  ) t on true
  where private.can_view_photos(e.id)
    and (coalesce(c.n, 0) > 0 or (now() >= e.date and now() < e.date + interval '30 days'))
  order by e.date desc;
$$;

notify pgrst, 'reload schema';
