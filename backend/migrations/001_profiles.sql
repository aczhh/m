-- 001: profiles sebagai satu-satunya sumber role.
-- Menggantikan trigger handle_new_user yang lama (menulis ke public.users).

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text,
  role text not null default 'customer' check (role in ('customer', 'owner')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Read own profile" on public.profiles;
drop policy if exists "Insert own profile" on public.profiles;
drop policy if exists "Update own profile" on public.profiles;

create policy "Read own profile" on public.profiles
  for select using (auth.uid() = id);

-- User hanya boleh membuat profil sendiri dengan role customer.
-- Role owner hanya diberikan oleh trigger (saat signup) atau admin lewat SQL.
create policy "Insert own profile" on public.profiles
  for insert with check (auth.uid() = id and role = 'customer');

create policy "Update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

revoke all on public.profiles from anon;
grant select, insert on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (username) on public.profiles to authenticated;

-- Ganti trigger lama: jangan lagi menulis ke public.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, username, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    case
      when coalesce(new.raw_user_meta_data->>'role', 'customer') = 'owner' then 'owner'
      else 'customer'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill user yang sudah ada.
insert into public.profiles (id, username, role)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'username', split_part(u.email, '@', 1)),
  case
    when coalesce(u.raw_user_meta_data->>'role', 'customer') = 'owner' then 'owner'
    else 'customer'
  end
from auth.users u
on conflict (id) do nothing;
