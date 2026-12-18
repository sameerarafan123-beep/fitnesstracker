-- Run this entire script in Supabase Dashboard > SQL Editor > New query.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Member',
  daily_steps_goal integer not null default 8000 check (daily_steps_goal between 1 and 100000),
  daily_calories_goal integer not null default 500 check (daily_calories_goal between 1 and 20000),
  daily_minutes_goal integer not null default 30 check (daily_minutes_goal between 1 and 1440),
  theme text not null default 'dark' check (theme in ('dark','light')),
  distance_unit text not null default 'km' check (distance_unit in ('km','mi')),
  created_at timestamptz not null default now()
);
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  activity_type text not null check (activity_type in ('Walking','Running','Cycling','Strength','Yoga','Swimming','Sports','Other')),
  activity_date date not null,
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  calories integer not null default 0 check (calories between 0 and 20000),
  steps integer not null default 0 check (steps between 0 and 100000),
  distance_km numeric(8,2) not null default 0 check (distance_km between 0 and 1000),
  notes text not null default '' check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.activities enable row level security;
create policy "Profiles: read own" on public.profiles for select to authenticated using (auth.uid() = id);
create policy "Profiles: insert own" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Profiles: update own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "Activities: read own" on public.activities for select to authenticated using (auth.uid() = user_id);
create policy "Activities: insert own" on public.activities for insert to authenticated with check (auth.uid() = user_id);
create policy "Activities: update own" on public.activities for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Activities: delete own" on public.activities for delete to authenticated using (auth.uid() = user_id);
-- Create a profile row automatically when a new user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', 'Member'))
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();
-- Backfill profiles for users who already existed before running this script.
insert into public.profiles (id, display_name)
select id, coalesce(raw_user_meta_data->>'display_name','Member') from auth.users
on conflict (id) do nothing;