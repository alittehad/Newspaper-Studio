-- Business profiles for ZARA AI STUDIO.
-- Apply in the existing Supabase project; this does not alter YouTube tables.

create table if not exists public.business_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default '',
  business_description text not null default '',
  contact_details text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.business_profiles enable row level security;

drop policy if exists "Users can read their own business profile" on public.business_profiles;
create policy "Users can read their own business profile"
  on public.business_profiles for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can create their own business profile" on public.business_profiles;
create policy "Users can create their own business profile"
  on public.business_profiles for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own business profile" on public.business_profiles;
create policy "Users can update their own business profile"
  on public.business_profiles for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
