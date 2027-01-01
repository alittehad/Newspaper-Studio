-- ZARA AI STUDIO service subscriptions.
-- Apply this in the existing Supabase project used by YouTube Studio.
-- Each row belongs to one authenticated user and exactly one service.

create table if not exists public.service_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_id text not null,
  plan_id text not null,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'expired', 'cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending-verification', 'verified', 'failed')),
  start_at timestamptz,
  end_at timestamptz,
  duration_days integer not null check (duration_days > 0),
  payment_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_subscriptions_user_service_unique unique (user_id, service_id)
);

create index if not exists service_subscriptions_user_idx
  on public.service_subscriptions(user_id);
create index if not exists service_subscriptions_end_at_idx
  on public.service_subscriptions(end_at);

alter table public.service_subscriptions enable row level security;

drop policy if exists "Users can read their own service subscriptions"
  on public.service_subscriptions;
create policy "Users can read their own service subscriptions"
  on public.service_subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- No client-side INSERT/UPDATE/DELETE policies are intentionally created.
-- A trusted server must verify payment, then write using the server-only
-- SUPABASE_SERVICE_ROLE_KEY. Never expose that key to the browser.
