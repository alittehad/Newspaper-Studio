# ZARA AI STUDIO — modular project structure

The project is being separated by responsibility. Keep feature code out of the root page and keep shared UI/design logic reusable.

## Structure

- `app/` — Next.js routes/pages and global layout only.
- `app/components/ui/` — reusable buttons and common controls.
- `app/components/layout/` — header, sidebar, navigation and page shell.
- `app/components/features/` — feature-specific UI (social posts, reels, stories, accounts).
- `app/theme/` — shared design tokens and theme definitions.
- `lib/services/` — service catalog and service metadata.
- `lib/subscriptions/` — subscription types, status rules and later billing adapters.
- `lib/auth/` — authentication helpers (to be implemented).
- `lib/payments/` — payment verification helpers (to be implemented).
- `lib/notifications/` — expiry reminder logic (to be implemented).
- `lib/firebase/` — Firebase client/server setup (only after checking project credentials).
- `docs/` — architecture and implementation notes.

## Rules

1. Every service has its own stable `serviceId` and its own subscription record.
2. A payment for one service must never activate another service.
3. Only server-verified payments can activate a subscription.
4. UI visibility is not authorization; protected actions must check access on the server.
5. Keep YouTube code intact and mark its service as coming soon until explicitly activated.
6. Keep dependencies and hosting on free tiers where practical; do not enable paid billing or services without approval.
7. Feature CSS belongs with its feature; shared colors, spacing and controls belong in the theme/UI layer.

## Current implementation status

The service catalog, subscription domain types/status helpers, shared button and design tokens are foundational modules. Login, database persistence, verified payments, automatic expiry reminders and per-user subscription enforcement are not yet implemented.


## Subscription extension flow

`lib/subscriptions/extend.ts` calculates date extension without discarding unused days.
`lib/subscriptions/activate.ts` prepares activation for exactly one user and one service, and rejects unverified payments or mismatched existing records.

The application must still provide a trusted server route that verifies payment, reads the matching user/service record, calls the activation helper, and saves the result in a database transaction. This repository currently has no Firebase/Auth/Firestore configuration or payment verification integration, so the helper is not yet connected to live user accounts or persistent storage. Do not expose this helper through a public client-side action.


## Shared Supabase project

Use the existing Supabase project already configured for YouTube Studio:
`https://dksucwkyxweteecglukw.supabase.co`. The Vercel project already has `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configured for Production, Preview, and Development. Do not create a second Supabase project or replace the existing YouTube setup.

Supabase browser/server clients live in `utils/supabase/`. The new `supabase/migrations/20270102000000_service_subscriptions.sql` creates an isolated `public.service_subscriptions` table with per-user/per-service uniqueness and read-only user RLS. Apply this migration in the existing project's Supabase SQL Editor before using the table. Client-side writes are intentionally blocked. Verified-payment activation still needs a trusted server-side implementation and secure payment verification; no payment gateway has been enabled.
