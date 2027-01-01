-- Run this once in Supabase SQL Editor for per-user data isolation.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'user' check (role in ('user','admin')),
  plan text not null default 'free' check (plan in ('free','pro','business')),
  branding_choice text not null default 'choice' check (branding_choice in ('own','zara','choice')),
  credits_balance integer not null default 3 check (credits_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'नया न्यूज़ प्रोजेक्ट',
  project_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null,
  kind text not null check (kind in ('signup_bonus','purchase','video_use','admin_adjustment','refund')),
  reference text,
  created_at timestamptz not null default now()
);
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('pro','business')),
  status text not null default 'pending' check (status in ('pending','active','cancelled','expired')),
  provider text,
  provider_subscription_id text unique,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, credits_balance)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), 3)
  on conflict (id) do nothing;
  insert into public.credit_transactions (user_id, amount, kind) values (new.id, 3, 'signup_bonus');
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.is_studio_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
alter table public.studio_projects enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "profile owner reads own profile" on public.profiles;
create policy "profile owner or admin reads profile" on public.profiles for select to authenticated using (auth.uid() = id or public.is_studio_admin());
drop policy if exists "profile owner updates safe fields" on public.profiles;
create policy "profile owner updates own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "admin reads all projects" on public.studio_projects for select to authenticated using (public.is_studio_admin());
create policy "users read own projects" on public.studio_projects for select to authenticated using (auth.uid() = user_id);
create policy "users create own projects" on public.studio_projects for insert to authenticated with check (auth.uid() = user_id);
create policy "users update own projects" on public.studio_projects for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users delete own projects" on public.studio_projects for delete to authenticated using (auth.uid() = user_id);
create policy "admin reads all credits" on public.credit_transactions for select to authenticated using (public.is_studio_admin());
create policy "users read own credit history" on public.credit_transactions for select to authenticated using (auth.uid() = user_id);
create policy "admin reads all subscriptions" on public.subscriptions for select to authenticated using (public.is_studio_admin());
create policy "users read own subscriptions" on public.subscriptions for select to authenticated using (auth.uid() = user_id);

-- Users may change only their display name and logo preference, never role, plan or credits.
revoke update on public.profiles from authenticated;
grant update (full_name, branding_choice, updated_at) on public.profiles to authenticated;

create or replace function public.consume_video_credit()
returns integer language plpgsql security definer set search_path = public as $$
declare new_balance integer;
begin
  update public.profiles set credits_balance = credits_balance - 1, updated_at = now()
  where id = auth.uid() and credits_balance > 0 returning credits_balance into new_balance;
  if new_balance is null then raise exception 'No video credits available'; end if;
  insert into public.credit_transactions(user_id, amount, kind) values (auth.uid(), -1, 'video_use');
  return new_balance;
end;
$$;
grant execute on function public.consume_video_credit() to authenticated;

-- After creating your own account, promote only your account to admin:
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR_ADMIN_EMAIL');


-- Publicly readable UPI QR image; only studio admins can upload, replace or delete it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('zara-payment-qr', 'zara-payment-qr', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view ZARA payment QR" on storage.objects;
create policy "Public can view ZARA payment QR"
on storage.objects for select
using (bucket_id = 'zara-payment-qr');

drop policy if exists "Admins upload ZARA payment QR" on storage.objects;
create policy "Admins upload ZARA payment QR"
on storage.objects for insert to authenticated
with check (bucket_id = 'zara-payment-qr' and public.is_studio_admin());

drop policy if exists "Admins update ZARA payment QR" on storage.objects;
create policy "Admins update ZARA payment QR"
on storage.objects for update to authenticated
using (bucket_id = 'zara-payment-qr' and public.is_studio_admin())
with check (bucket_id = 'zara-payment-qr' and public.is_studio_admin());

drop policy if exists "Admins delete ZARA payment QR" on storage.objects;
create policy "Admins delete ZARA payment QR"
on storage.objects for delete to authenticated
using (bucket_id = 'zara-payment-qr' and public.is_studio_admin());
