-- Optional runner-profile fields (spec 7.10): personal data, one row per user, owner only.
-- Checks reject impossible values; the form has tighter bounds.
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  birth_year integer check (birth_year between 1900 and 2100),
  sex text check (sex in ('male', 'female')),
  weight_kg numeric(4, 1) check (weight_kg > 0),
  height_cm integer check (height_cm between 1 and 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy own_rows on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.profiles from anon;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function extensions.moddatetime(updated_at);
