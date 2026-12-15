-- Leo Studio: run once in Supabase > SQL Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  email text not null,
  name text not null,
  brief text not null default '',
  items jsonb not null,
  total numeric(10,2) not null check (total >= 0),
  due_now numeric(10,2) not null check (due_now >= 0),
  deposit boolean not null default false,
  method text not null,
  status text not null default 'pending'
    check (status in ('pending','paid','sketch','revision','final','delivered')),
  created_at timestamptz not null default now()
);

-- Create a profile row for every new sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, nullif(left(coalesce(new.raw_user_meta_data->>'name', ''), 80), ''))
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());

drop policy if exists "read own or admin" on public.orders;
create policy "read own or admin" on public.orders for select using (user_id = auth.uid() or public.is_admin());

-- Clients can only create their own orders, and always start as 'pending'.
drop policy if exists "insert own pending" on public.orders;
create policy "insert own pending" on public.orders for insert
  with check (user_id = auth.uid() and status = 'pending');

-- Only the studio can change an order (status updates).
drop policy if exists "admin update" on public.orders;
create policy "admin update" on public.orders for update using (public.is_admin()) with check (public.is_admin());

-- After you sign in on the site once, make yourself the studio admin:
-- update public.profiles set is_admin = true where email = 'YOUR-EMAIL@example.com';

-- ---------- Portfolio and services (managed from admin.html) ----------

create table if not exists public.works (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Background',
  alt text not null default '',
  src800 text not null,
  src1600 text not null,
  wide boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  commission boolean not null default true,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.works enable row level security;
alter table public.services enable row level security;

drop policy if exists "public read works" on public.works;
create policy "public read works" on public.works for select using (true);
drop policy if exists "admin write works" on public.works;
create policy "admin write works" on public.works for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read services" on public.services;
create policy "public read services" on public.services for select using (active or public.is_admin());
drop policy if exists "admin write services" on public.services;
create policy "admin write services" on public.services for all using (public.is_admin()) with check (public.is_admin());

-- Public image bucket; only the studio can upload or delete.
insert into storage.buckets (id, name, public) values ('portfolio', 'portfolio', true) on conflict (id) do nothing;
drop policy if exists "admin upload portfolio" on storage.objects;
create policy "admin upload portfolio" on storage.objects for insert with check (bucket_id = 'portfolio' and public.is_admin());
drop policy if exists "admin change portfolio" on storage.objects;
create policy "admin change portfolio" on storage.objects for update using (bucket_id = 'portfolio' and public.is_admin());
drop policy if exists "admin delete portfolio" on storage.objects;
create policy "admin delete portfolio" on storage.objects for delete using (bucket_id = 'portfolio' and public.is_admin());

-- Starting content (only if the tables are empty).
insert into public.works (title, category, alt, src800, src1600, wide, sort)
select * from (values
  ('Background Showcase 2: Night','Background','An abandoned bedroom at night, moonlight through the window, overgrown plants and a gaming chair','img/night-800.webp','img/night-1600.webp',true,1),
  ('Stream Ending','Stream overlay','A streamer desk at night with a green-screen monitor for live content','img/stream-800.webp','img/stream-1600.webp',false,2),
  ('Afternoon Study','Background','A sunlit study with bookshelves, a computer and a cat sleeping on the desk','img/study-800.webp','img/study-1600.webp',false,3),
  ('TV Wall','Stream overlay','A wall of retro televisions with transparent screens for overlays','img/tv-800.webp','img/tv-1600.webp',true,4)
) v where not exists (select 1 from public.works);

insert into public.services (name, description, price, commission, sort)
select * from (values
  ('Background illustration','One full scene, 3840×2160, 7–10 days',60,true,1),
  ('Background + character','Scene with one character, 10–14 days',90,true,2),
  ('Location concept art','Three colour thumbnails, 3–5 days',30,true,3),
  ('Stream background','Layered PSD for overlays or VTubers, 7–10 days',50,true,4),
  ('Brush pack','30 brushes for Clip Studio & Procreate, instant download',5,false,5),
  ('Wallpaper pack','10 wallpapers for desktop (4K) and phone, instant download',3,false,6)
) v where not exists (select 1 from public.services);

-- ---------- v2: service thumbnails and long descriptions ----------
alter table public.services add column if not exists image text not null default '';
alter table public.services add column if not exists details text not null default '';
update public.services set image = 'img/showcase-1-800.webp' where name = 'Background illustration' and image = '';
update public.services set image = 'img/night-800.webp' where name in ('Background + character','Wallpaper pack') and image = '';
update public.services set image = 'img/study-800.webp' where name = 'Location concept art' and image = '';
update public.services set image = 'img/stream-800.webp' where name = 'Stream background' and image = '';
update public.services set image = 'img/tv-800.webp' where name = 'Brush pack' and image = '';

-- ---------- v3: dashboards ----------
alter table public.orders add column if not exists paid_amount numeric(10,2) not null default 0 check (paid_amount >= 0);
alter table public.orders add column if not exists delivery_url text not null default '';
alter table public.orders add column if not exists studio_note text not null default '';
alter table public.profiles add column if not exists display_name text not null default '';

-- Clients may edit their own display name, never their admin flag.
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create or replace function public.keep_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_admin is distinct from old.is_admin and auth.uid() is not null and not public.is_admin() then
    new.is_admin := old.is_admin;
  end if;
  return new;
end $$;
drop trigger if exists keep_admin_flag on public.profiles;
create trigger keep_admin_flag before update on public.profiles for each row execute function public.keep_admin_flag();

-- ---------- v4: notifications ----------
-- One row per alert. user_id = the client it is for; for_admin = an alert for the studio.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  for_admin boolean not null default false,
  order_id uuid references public.orders(id) on delete cascade,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;

drop policy if exists "read own notifications" on public.notifications;
create policy "read own notifications" on public.notifications for select
  using (user_id = auth.uid() or (for_admin and public.is_admin()));
drop policy if exists "mark own notifications read" on public.notifications;
create policy "mark own notifications read" on public.notifications for update
  using (user_id = auth.uid() or (for_admin and public.is_admin()))
  with check (user_id = auth.uid() or (for_admin and public.is_admin()));
-- No insert policy: only the triggers below (security definer) create notifications.

create or replace function public.notify_new_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (for_admin, order_id, title, body)
  values (true, new.id, 'New order ' || new.code,
          coalesce(nullif(new.name, ''), new.email) || ' ordered '
          || coalesce((select string_agg(x->>'name', ', ') from jsonb_array_elements(new.items) x), 'items')
          || ' ($' || new.total || ').');
  return new;
end $$;
drop trigger if exists on_order_created on public.orders;
create trigger on_order_created after insert on public.orders
  for each row execute function public.notify_new_order();

create or replace function public.notify_order_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare lbl text;
begin
  if new.user_id is null then return new; end if;
  if new.status is distinct from old.status then
    lbl := case new.status when 'pending' then 'Awaiting payment' when 'paid' then 'Paid' when 'sketch' then 'Sketch'
             when 'revision' then 'Revision' when 'final' then 'Final' when 'delivered' then 'Delivered' else new.status end;
    insert into public.notifications (user_id, order_id, title, body) values (new.user_id, new.id,
      'Order ' || new.code || ': ' || lbl,
      case new.status when 'delivered' then 'Your final files are ready to download.'
                      when 'paid' then 'Payment confirmed. We are starting soon.'
                      else 'Your order moved to ' || lbl || '.' end);
  elsif coalesce(new.delivery_url, '') <> '' and new.delivery_url is distinct from old.delivery_url then
    insert into public.notifications (user_id, order_id, title, body)
    values (new.user_id, new.id, 'Files ready for ' || new.code, 'Download them from your dashboard.');
  end if;
  if coalesce(new.studio_note, '') <> '' and new.studio_note is distinct from old.studio_note then
    insert into public.notifications (user_id, order_id, title, body)
    values (new.user_id, new.id, 'New note on ' || new.code, left(new.studio_note, 140));
  end if;
  return new;
end $$;
drop trigger if exists on_order_updated on public.orders;
create trigger on_order_updated after update on public.orders
  for each row execute function public.notify_order_update();

-- Live updates in the dashboards (Realtime respects the policies above).
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- ---------- table permissions ----------
grant usage on schema public to anon, authenticated;
grant select on public.works, public.services to anon;
grant select, insert, update, delete on public.works, public.services to authenticated;
grant select, insert, update, delete on public.orders to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.notifications to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
