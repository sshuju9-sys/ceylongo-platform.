# CeylonGo — Implementation Plan

*Your Journey, Our Destination.*

Status: **Phase 1 complete. Phase 2 code written (not yet built or run: see docs/PHASE2_SETUP.md). Phases 3–7 pending.**

## 1. Architecture

One Next.js (App Router, TypeScript) app, one Supabase project. Three surfaces share one backend and one database.

| Surface  | Route group      | Who                | Guard                                   |
|----------|------------------|--------------------|-----------------------------------------|
| Public + Customer | `/`, `/book`, `/account/*` | Visitors, customers | `/account/*` requires session |
| Driver   | `/driver/*`      | Drivers            | role = driver (approved for requests)   |
| Admin    | `/admin/*`       | Staff              | role = admin, verified server-side      |

Principles
- **Server is the authority.** Every mutation (booking create, assign, accept, status change) goes through a Server Action / Route Handler that re-validates the session, role and state transition. The client never decides.
- **RLS on every table.** The anon/authenticated keys are safe to ship only because RLS is on. The service-role key is used only in server code and never imported from client modules.
- **Pricing is data.** Fares come from `pricing_rules` + `admin_settings`; no price is hardcoded in components.
- **Booking state machine in the database.** A trigger rejects invalid transitions and writes `booking_status_history`. Driver acceptance uses an atomic `UPDATE … WHERE driver_id IS NULL` so two drivers can never accept the same booking.
- **No fake integrations.** Email / WhatsApp / payments / maps are adapters behind interfaces. Without credentials they report "not configured" rather than pretending to succeed.

## 2. Folder structure

```
src/
  app/                    routes (public, /account, /driver, /admin, /api)
  components/
    site/                 public marketing sections (Phase 1)
    ui/                   shared primitives (shadcn/ui in Phase 2)
  lib/
    content.ts            static marketing copy (Phase 1)
    supabase/             browser + server clients (Phase 2)
    booking/              state machine, validation (zod) (Phase 2)
    pricing/              fare calculator reading pricing_rules (Phase 6)
    notify/               email / WhatsApp / in-app adapters (Phase 6)
    maps/                 provider adapter (Phase 6)
  styles/ceylongo.css     design tokens + component styles
supabase/migrations/      SQL migrations, one per concern
```

## 3. Database (Supabase Postgres)

Tables: `users` (profile row per `auth.users`, with `role`), `customer_profiles`, `driver_profiles` (status: pending / approved / rejected / suspended; `is_online`), `vehicle_categories`, `vehicles`, `bookings`, `booking_status_history`, `driver_documents` (private storage paths), `payments` (status, provider ref, refunds), `pricing_rules`, `notifications`, `reviews`, `admin_settings`.

Booking status enum: `submitted → awaiting_driver → driver_assigned → driver_confirmed → in_progress → completed`, plus `cancelled`, `rejected`.

RLS summary
- Customer: own profile, own bookings, own notifications.
- Driver: own profile and documents; bookings only where `driver_id = auth.uid()` or open requests matching their category while approved + online.
- Admin: full access, checked via `is_admin()` SQL function reading `users.role`.
- Storage bucket `driver-documents` is private; access via signed URLs for owner and admin only.

## 4. Phases

| Phase | Scope | Status |
|------|-------|--------|
| 1 | Brand, design system, public homepage | Done |
| 2 | Customer auth, multi-step booking, account, tracking, admin foundation | Code written, awaiting first build and test |
| 3 | Driver registration, documents, dashboard, accept/reject | Pending |
| 4 | Admin dashboard and management modules | Pending |
| 5 | Migrations, RLS, storage policies, server validation | Pending |
| 6 | Maps, pricing engine, notifications adapters | Pending |
| 7 | Tests, performance, SEO, Vercel deployment | Pending |

Note: Phase 5 SQL is written alongside Phases 2–4 (each phase ships its own migration); Phase 5 is the audit and hardening pass.

## 5. Environment variables (documented in `.env.example`)

Required from Phase 2: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only).
Phase 6: `NEXT_PUBLIC_MAPBOX_TOKEN` (or Google Maps key), email provider key, WhatsApp Business API credentials.
Payments: provider keys once a Sri Lankan provider is chosen.

## 6. Phase 1 checklist

- [x] Brand palette, typography, tokens
- [x] Header with CSS-only mobile menu
- [x] Hero with booking search (submits to `/book`)
- [x] Airport transfer, destinations, vehicle categories
- [x] How it works, why CeylonGo, reviews (empty state), FAQ, footer
- [x] Static preview rendered from the same React components
- [ ] `npm install` and `next build` — **not run in the authoring sandbox (package installs blocked); run locally**
