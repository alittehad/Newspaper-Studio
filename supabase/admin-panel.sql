-- ZARA NEWS REEL STUDIO: Admin panel + database security setup
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- It keeps the existing admin role and does not require a paid service.

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists full_name text;
alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles add column if not exists credits_balance integer not null default 3;
alter table public.profiles add column if not exists branding_choice text not null default 'choice';
alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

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

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and (p.email is null or p.email = '');

insert into public.profiles (id, email, role)
select u.id, u.email, 'user'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do update set email = excluded.email;

create index if not exists profiles_email_idx on public.profiles(email);

create or replace function public.is_studio_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $func$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$func$;

alter table public.profiles enable row level security;
alter table public.studio_projects enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "profile owner or admin reads profile" on public.profiles;
drop policy if exists "profile owner reads own profile" on public.profiles;
create policy "profile owner or admin reads profile"
on public.profiles for select to authenticated
using (auth.uid() = id or public.is_studio_admin());

drop policy if exists "profile owner updates own profile" on public.profiles;
drop policy if exists "profile owner updates safe fields" on public.profiles;
create policy "profile owner updates own profile"
on public.profiles for update to authenticated
using (auth.uid() = id) with check (auth.uid() = id);
revoke update on public.profiles from authenticated;
grant update (full_name, branding_choice, updated_at) on public.profiles to authenticated;

drop policy if exists "admin reads all projects" on public.studio_projects;
create policy "admin reads all projects" on public.studio_projects for select to authenticated
using (public.is_studio_admin());
drop policy if exists "users read own projects" on public.studio_projects;
create policy "users read own projects" on public.studio_projects for select to authenticated
using (auth.uid() = user_id);
drop policy if exists "users create own projects" on public.studio_projects;
create policy "users create own projects" on public.studio_projects for insert to authenticated
with check (auth.uid() = user_id);
drop policy if exists "users update own projects" on public.studio_projects;
create policy "users update own projects" on public.studio_projects for update to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "users delete own projects" on public.studio_projects;
create policy "users delete own projects" on public.studio_projects for delete to authenticated
using (auth.uid() = user_id);

drop policy if exists "admin reads all credits" on public.credit_transactions;
create policy "admin reads all credits" on public.credit_transactions for select to authenticated
using (public.is_studio_admin());
drop policy if exists "users read own credit history" on public.credit_transactions;
create policy "users read own credit history" on public.credit_transactions for select to authenticated
using (auth.uid() = user_id);

drop policy if exists "admin reads all subscriptions" on public.subscriptions;
create policy "admin reads all subscriptions" on public.subscriptions for select to authenticated
using (public.is_studio_admin());
drop policy if exists "users read own subscriptions" on public.subscriptions;
create policy "users read own subscriptions" on public.subscriptions for select to authenticated
using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  insert into public.profiles (id, email, full_name, credits_balance)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''), 3)
  on conflict (id) do update set email = excluded.email;
  insert into public.credit_transactions (user_id, amount, kind)
  values (new.id, 3, 'signup_bonus');
  return new;
end;
$func$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_plan text not null check (requested_plan in ('pro','business')),
  amount numeric(12,2) not null check (amount > 0),
  requested_credits integer not null default 0 check (requested_credits >= 0),
  utr text not null,
  screenshot_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists payment_requests_status_created_idx
on public.payment_requests(status, created_at desc);
alter table public.payment_requests enable row level security;

drop policy if exists "Users read own payment requests" on public.payment_requests;
create policy "Users read own payment requests" on public.payment_requests for select to authenticated
using (auth.uid() = user_id);
drop policy if exists "Users create own payment requests" on public.payment_requests;
create policy "Users create own payment requests" on public.payment_requests for insert to authenticated
with check (auth.uid() = user_id);
drop policy if exists "Admins read all payment requests" on public.payment_requests;
create policy "Admins read all payment requests" on public.payment_requests for select to authenticated
using (public.is_studio_admin());

create or replace function public.admin_adjust_credits(p_user_id uuid, p_amount integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = public
as $func$
declare v_balance integer;
begin
  if not public.is_studio_admin() then raise exception 'Admin access required'; end if;
  if p_amount = 0 or abs(p_amount) > 10000 then raise exception 'Credit adjustment must be between -10000 and 10000'; end if;
  if coalesce(length(trim(p_reason)),0) < 3 then raise exception 'Please enter a reason'; end if;
  update public.profiles
  set credits_balance = credits_balance + p_amount, updated_at = now()
  where id = p_user_id and credits_balance + p_amount >= 0
  returning credits_balance into v_balance;
  if v_balance is null then raise exception 'User not found or balance cannot go below zero'; end if;
  insert into public.credit_transactions(user_id, amount, kind, reference)
  values (p_user_id, p_amount, 'admin_adjustment', left(trim(p_reason),200));
  return v_balance;
end;
$func$;
revoke all on function public.admin_adjust_credits(uuid,integer,text) from public;
grant execute on function public.admin_adjust_credits(uuid,integer,text) to authenticated;

create or replace function public.admin_set_user_plan(p_user_id uuid, p_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $func$
begin
  if not public.is_studio_admin() then raise exception 'Admin access required'; end if;
  if p_plan not in ('free','pro','business') then raise exception 'Invalid plan'; end if;
  update public.profiles set plan = p_plan, updated_at = now() where id = p_user_id;
  if not found then raise exception 'User not found'; end if;
  if p_plan = 'free' then
    update public.subscriptions set status = 'cancelled'
    where user_id = p_user_id and status = 'active';
  else
    update public.subscriptions set plan = p_plan, provider = 'admin'
    where user_id = p_user_id and status = 'active';
    if not found then
      insert into public.subscriptions(user_id, plan, status, provider)
      values (p_user_id, p_plan, 'active', 'admin');
    end if;
  end if;
end;
$func$;
revoke all on function public.admin_set_user_plan(uuid,text) from public;
grant execute on function public.admin_set_user_plan(uuid,text) to authenticated;

create or replace function public.admin_review_payment(p_payment_id uuid, p_approve boolean, p_note text default '')
returns void
language plpgsql
security definer
set search_path = public
as $func$
declare v_request public.payment_requests%rowtype;
begin
  if not public.is_studio_admin() then raise exception 'Admin access required'; end if;
  select * into v_request from public.payment_requests where id = p_payment_id for update;
  if not found then raise exception 'Payment request not found'; end if;
  if v_request.status <> 'pending' then raise exception 'This payment request was already reviewed'; end if;
  update public.payment_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      admin_note = left(coalesce(p_note,''),500), reviewed_at = now()
  where id = p_payment_id;
  if p_approve then
    update public.profiles
    set plan = v_request.requested_plan,
        credits_balance = credits_balance + v_request.requested_credits,
        updated_at = now()
    where id = v_request.user_id;
    if v_request.requested_credits > 0 then
      insert into public.credit_transactions(user_id, amount, kind, reference)
      values (v_request.user_id, v_request.requested_credits, 'purchase', 'Approved payment UTR: ' || v_request.utr);
    end if;
    update public.subscriptions set status = 'cancelled'
    where user_id = v_request.user_id and status = 'active';
    insert into public.subscriptions(user_id, plan, status, provider)
    values (v_request.user_id, v_request.requested_plan, 'active', 'manual_upi');
  end if;
end;
$func$;
revoke all on function public.admin_review_payment(uuid,boolean,text) from public;
grant execute on function public.admin_review_payment(uuid,boolean,text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('zara-payment-qr', 'zara-payment-qr', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view ZARA payment QR" on storage.objects;
create policy "Public can view ZARA payment QR" on storage.objects for select
using (bucket_id = 'zara-payment-qr');
drop policy if exists "Admins upload ZARA payment QR" on storage.objects;
create policy "Admins upload ZARA payment QR" on storage.objects for insert to authenticated
with check (bucket_id = 'zara-payment-qr' and public.is_studio_admin());
drop policy if exists "Admins update ZARA payment QR" on storage.objects;
create policy "Admins update ZARA payment QR" on storage.objects for update to authenticated
using (bucket_id = 'zara-payment-qr' and public.is_studio_admin())
with check (bucket_id = 'zara-payment-qr' and public.is_studio_admin());
drop policy if exists "Admins delete ZARA payment QR" on storage.objects;
create policy "Admins delete ZARA payment QR" on storage.objects for delete to authenticated
using (bucket_id = 'zara-payment-qr' and public.is_studio_admin());


-- Extended admin dashboard: account status, site settings and audit history.
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists "Admins read site settings" on public.site_settings;
create policy "Admins read site settings" on public.site_settings for select to authenticated
using (public.is_studio_admin());

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs(created_at desc);
alter table public.admin_audit_logs enable row level security;
drop policy if exists "Admins read audit logs" on public.admin_audit_logs;
create policy "Admins read audit logs" on public.admin_audit_logs for select to authenticated
using (public.is_studio_admin());

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $func$
begin
  if not public.is_studio_admin() then raise exception 'Admin access required'; end if;
  if p_user_id = auth.uid() then raise exception 'You cannot deactivate your own admin account'; end if;
  if exists (select 1 from public.profiles where id = p_user_id and role = 'admin') then
    raise exception 'Admin accounts cannot be deactivated from this control';
  end if;
  update public.profiles set is_active = p_active, updated_at = now() where id = p_user_id;
  if not found then raise exception 'User not found'; end if;
  insert into public.admin_audit_logs(actor_id, action, target_user_id, details)
  values (auth.uid(), case when p_active then 'user_activated' else 'user_deactivated' end, p_user_id, jsonb_build_object('is_active',p_active));
end;
$func$;
revoke all on function public.admin_set_user_active(uuid,boolean) from public;
grant execute on function public.admin_set_user_active(uuid,boolean) to authenticated;

create or replace function public.admin_save_site_setting(p_key text, p_value text)
returns void
language plpgsql
security definer
set search_path = public
as $func$
begin
  if not public.is_studio_admin() then raise exception 'Admin access required'; end if;
  if p_key not in ('site_name','announcement','maintenance_mode') then raise exception 'Invalid setting key'; end if;
  if p_key = 'site_name' and length(trim(p_value)) not between 2 and 80 then raise exception 'Site name must be 2 to 80 characters'; end if;
  if p_key = 'announcement' and length(p_value) > 1000 then raise exception 'Announcement is too long'; end if;
  if p_key = 'maintenance_mode' and p_value not in ('true','false') then raise exception 'Invalid maintenance value'; end if;
  insert into public.site_settings(key,value,updated_by,updated_at)
  values (p_key,to_jsonb(p_value),auth.uid(),now())
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  insert into public.admin_audit_logs(actor_id,action,details)
  values (auth.uid(),'site_setting_updated',jsonb_build_object('key',p_key,'value',p_value));
end;
$func$;
revoke all on function public.admin_save_site_setting(text,text) from public;
grant execute on function public.admin_save_site_setting(text,text) to authenticated;

create or replace function public.log_admin_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  if auth.uid() is not null and public.is_studio_admin() then
    if old.plan is distinct from new.plan or old.credits_balance is distinct from new.credits_balance or old.is_active is distinct from new.is_active then
      insert into public.admin_audit_logs(actor_id,action,target_user_id,details)
      values (
        auth.uid(),
        'user_profile_updated',
        new.id,
        jsonb_build_object(
          'old_plan',old.plan,'new_plan',new.plan,
          'old_credits',old.credits_balance,'new_credits',new.credits_balance,
          'old_is_active',old.is_active,'new_is_active',new.is_active
        )
      );
    end if;
  end if;
  return new;
end;
$func$;
drop trigger if exists admin_profile_change_audit on public.profiles;
create trigger admin_profile_change_audit after update on public.profiles
for each row execute function public.log_admin_profile_change();

create or replace function public.log_admin_payment_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  if old.status is distinct from new.status and auth.uid() is not null and public.is_studio_admin() then
    insert into public.admin_audit_logs(actor_id,action,target_user_id,details)
    values (auth.uid(),'payment_' || new.status,new.user_id,jsonb_build_object('payment_id',new.id,'utr',new.utr,'admin_note',new.admin_note));
  end if;
  return new;
end;
$func$;
drop trigger if exists admin_payment_review_audit on public.payment_requests;
create trigger admin_payment_review_audit after update on public.payment_requests
for each row execute function public.log_admin_payment_review();


-- One credit is reserved for each generated browser video.
-- A failed render returns the same credit exactly once.
create or replace function public.consume_video_credit()
returns text
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_reference text := gen_random_uuid()::text;
  v_balance integer;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  update public.profiles
  set credits_balance = credits_balance - 1, updated_at = now()
  where id = auth.uid()
    and coalesce(is_active,true) = true
    and credits_balance > 0
  returning credits_balance into v_balance;
  if v_balance is null then
    if exists (select 1 from public.profiles where id = auth.uid() and is_active = false) then
      raise exception 'Your account is inactive. Contact the administrator.';
    end if;
    raise exception 'वीडियो क्रेडिट खत्म हो गए हैं। Admin से क्रेडिट लें।';
  end if;
  insert into public.credit_transactions(user_id,amount,kind,reference)
  values (auth.uid(),-1,'video_use','video:' || v_reference);
  return v_reference;
end;
$func$;
revoke all on function public.consume_video_credit() from public;
grant execute on function public.consume_video_credit() to authenticated;

create or replace function public.refund_video_credit(p_reference text)
returns integer
language plpgsql
security definer
set search_path = public
as $func$
declare
  v_balance integer;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if p_reference is null or p_reference !~ '^[0-9a-fA-F-]{36}$' then
    raise exception 'Invalid video reference';
  end if;
  perform 1 from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'User profile not found'; end if;
  if not exists (
    select 1 from public.credit_transactions
    where user_id = auth.uid()
      and kind = 'video_use'
      and reference = 'video:' || p_reference
  ) then raise exception 'Video credit reservation not found'; end if;
  if exists (
    select 1 from public.credit_transactions
    where user_id = auth.uid()
      and kind = 'refund'
      and reference = 'video_refund:' || p_reference
  ) then raise exception 'This video credit was already refunded'; end if;
  update public.profiles
  set credits_balance = credits_balance + 1, updated_at = now()
  where id = auth.uid()
  returning credits_balance into v_balance;
  insert into public.credit_transactions(user_id,amount,kind,reference)
  values (auth.uid(),1,'refund','video_refund:' || p_reference);
  return v_balance;
end;
$func$;
revoke all on function public.refund_video_credit(text) from public;
grant execute on function public.refund_video_credit(text) to authenticated;

-- Publicly readable display settings are limited to non-secret site content.
drop policy if exists "Public read display settings" on public.site_settings;
create policy "Public read display settings" on public.site_settings
for select to anon, authenticated
using (key in ('site_name','announcement','maintenance_mode'));
