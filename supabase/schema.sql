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
  insert into public.profiles (id, email) values (new.id, new.email) on conflict do nothing;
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
