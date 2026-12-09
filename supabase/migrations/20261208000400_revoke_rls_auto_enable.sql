-- #157: Supabase's "Enable RLS on new tables automatically" option (ticked when wya-production
-- was created) adds public.rls_auto_enable(), a security definer event-trigger function that
-- public, anon and authenticated can execute by default. It can't be called through the API
-- (it returns event_trigger), but signed-out visitors should only reach get_invite_preview and
-- get_collection_preview. The event trigger keeps firing: Postgres checks execute rights when
-- a trigger is created, not when it fires. Databases without the function (wya-dev) skip this.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
