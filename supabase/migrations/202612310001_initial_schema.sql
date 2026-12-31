-- Newspaper Studio: owner-isolated data model
-- Run this once in Supabase SQL Editor after reviewing the statements.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.newspapers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  language text not null default 'Hindi',
  page_size text not null default 'A3',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.newspaper_pages (
  id uuid primary key default gen_random_uuid(),
  newspaper_id uuid not null references public.newspapers(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  page_number integer not null,
  page_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (newspaper_id, page_number)
);

alter table public.profiles enable row level security;
alter table public.newspapers enable row level security;
alter table public.newspaper_pages enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select to authenticated using (auth.uid() = id);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Owners can manage own newspapers" on public.newspapers;
create policy "Owners can manage own newspapers" on public.newspapers
  for all to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "Owners can manage own newspaper pages" on public.newspaper_pages;
create policy "Owners can manage own newspaper pages" on public.newspaper_pages
  for all to authenticated
  using (auth.uid() = owner_id)
  with check (
    auth.uid() = owner_id
    and exists (
      select 1 from public.newspapers n
      where n.id = newspaper_id and n.owner_id = auth.uid()
    )
  );

create index if not exists newspapers_owner_id_idx on public.newspapers(owner_id);
create index if not exists newspaper_pages_owner_id_idx on public.newspaper_pages(owner_id);
create index if not exists newspaper_pages_newspaper_id_idx on public.newspaper_pages(newspaper_id);
