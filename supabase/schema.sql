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
