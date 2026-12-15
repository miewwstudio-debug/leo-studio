-- Table permissions for the website's roles. Newer Supabase projects do not expose
-- tables to the API automatically, so run this once (it is also at the end of schema.sql).
-- Row-level security policies still decide which rows each person can see or change.
grant usage on schema public to anon, authenticated;
grant select on public.works, public.services to anon;
grant select, insert, update, delete on public.works, public.services to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.notifications to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
