-- Meta account connections and scheduled image posts for ZARA AI STUDIO.
-- Apply this migration in the Supabase SQL Editor before enabling the feature.

create table if not exists public.meta_connected_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  page_id text not null,
  page_name text not null,
  instagram_user_id text,
  instagram_username text,
  encrypted_access_token text not null,
  token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, page_id)
);

create index if not exists meta_connected_accounts_user_idx
  on public.meta_connected_accounts(user_id);

alter table public.meta_connected_accounts enable row level security;
drop policy if exists "Users can view their own Meta accounts" on public.meta_connected_accounts;
create policy "Users can view their own Meta accounts"
  on public.meta_connected_accounts for select to authenticated
  using (auth.uid() = user_id);
-- No client writes: OAuth callback uses the authenticated server session.

create table if not exists public.scheduled_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.meta_connected_accounts(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook')),
  image_url text not null,
  caption text not null,
  scheduled_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'publishing', 'published', 'failed', 'cancelled')),
  published_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scheduled_posts_due_idx
  on public.scheduled_posts(status, scheduled_at);
create index if not exists scheduled_posts_user_idx
  on public.scheduled_posts(user_id, scheduled_at);

alter table public.scheduled_posts enable row level security;
drop policy if exists "Users can view their own scheduled posts" on public.scheduled_posts;
create policy "Users can view their own scheduled posts"
  on public.scheduled_posts for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users can create their own scheduled posts" on public.scheduled_posts;
create policy "Users can create their own scheduled posts"
  on public.scheduled_posts for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Users can cancel their own pending posts" on public.scheduled_posts;
create policy "Users can cancel their own pending posts"
  on public.scheduled_posts for update to authenticated
  using (auth.uid() = user_id and status = 'pending')
  with check (auth.uid() = user_id and status = 'cancelled');

-- Public read is required because Meta fetches the image URL when publishing.
-- Upload is restricted to the authenticated user's own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('poster-assets', 'poster-assets', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Users upload their own poster assets" on storage.objects;
create policy "Users upload their own poster assets"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'poster-assets' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users delete their own poster assets" on storage.objects;
create policy "Users delete their own poster assets"
  on storage.objects for delete to authenticated
  using (bucket_id = 'poster-assets' and (storage.foldername(name))[1] = auth.uid()::text);
