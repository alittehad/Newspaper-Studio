-- ZARA NEWS REEL STUDIO: Admin panel + payment review setup
-- Run this once in Supabase SQL Editor after checking the project backup.

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists plan text not null default 'free';
alter table public.profiles add column if not exists credits_balance integer not null default 3;
alter table public.profiles add column if not exists branding_choice text not null default 'choice';
alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and (p.email is null or p.email = '');

insert into public.profiles (id, email, role)
select u.id, u.email, 'user'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do update set email = excluded.email;

create or replace function public.is_studio_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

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
create index if not exists payment_requests_status_created_idx on public.payment_requests(status, created_at desc);
create index if not exists profiles_email_idx on public.profiles(email);

alter table public.payment_requests enable row level security;
drop policy if exists "Users read own payment requests" on public.payment_requests;
create policy "Users read own payment requests" on public.payment_requests for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users create own payment requests" on public.payment_requests;
create policy "Users create own payment requests" on public.payment_requests for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Admins read all payment requests" on public.payment_requests;
create policy "Admins read all payment requests" on public.payment_requests for select to authenticated using (public.is_studio_admin());

create or replace function public.admin_adjust_credits(p_user_id uuid, p_amount integer, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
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
$$;
revoke all on function public.admin_adjust_credits(uuid,integer,text) from public;
grant execute on function public.admin_adjust_credits(uuid,integer,text) to authenticated;

create or replace function public.admin_set_user_plan(p_user_id uuid, p_plan text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_studio_admin() then raise exception 'Admin access required'; end if;
  if p_plan not in ('free','pro','business') then raise exception 'Invalid plan'; end if;
  update public.profiles set plan = p_plan, updated_at = now() where id = p_user_id;
  if not found then raise exception 'User not found'; end if;
  if p_plan = 'free' then
    update public.subscriptions set status = 'cancelled' where user_id = p_user_id and status = 'active';
  else
    insert into public.subscriptions(user_id, plan, status, provider)
    values (p_user_id, p_plan, 'active', 'admin')
    on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.admin_set_user_plan(uuid,text) from public;
grant execute on function public.admin_set_user_plan(uuid,text) to authenticated;

create or replace function public.admin_review_payment(p_payment_id uuid, p_approve boolean, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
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
    insert into public.subscriptions(user_id, plan, status, provider)
    values (v_request.user_id, v_request.requested_plan, 'active', 'manual_upi');
  end if;
end;
$$;
revoke all on function public.admin_review_payment(uuid,boolean,text) from public;
grant execute on function public.admin_review_payment(uuid,boolean,text) to authenticated;
