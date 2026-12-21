# CeylonGo Phase 2 setup

Phase 2 adds Supabase auth, real bookings, a customer dashboard and an admin foundation.

## 1. Create a Supabase project
1. Create a project at supabase.com.
2. Project Settings > API: copy the **Project URL** and the **anon public** key.

## 2. Environment variables
Copy `.env.example` to `.env.local` and fill in:

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Anon key. Safe in the browser because every table has Row Level Security |
| `NEXT_PUBLIC_SITE_URL` | recommended | e.g. `http://localhost:3000`, later your Vercel URL. Used in email links |
| `SUPABASE_SERVICE_ROLE_KEY` | booking and driver applications | Required for secure fare confirmation, quote signing and private application uploads/status lookups. Server-side only; never put it in client code or a `NEXT_PUBLIC_` variable |
| `GOOGLE_MAPS_API_KEY` | automatic fare routes | Server-only Google Routes API key. Enable Routes API and never use a `NEXT_PUBLIC_` prefix |

If the two Supabase variables are missing, the public homepage still works; login, booking and account pages show a "not configured" notice.

## 3. Run the SQL
Open **SQL Editor** in Supabase and run the migrations in timestamp order:

- `supabase/migrations/20260101000000_phase2_core.sql`
- `supabase/migrations/20261217000001_add_pending_assignment_enum.sql`
- `supabase/migrations/20261217000002_corridor_guest_bookings.sql`
- `supabase/migrations/20261219000001_driver_partner_applications.sql`
- `supabase/migrations/20261219000002_hybrid_fare_calculator.sql`
- `supabase/migrations/20261220000001_driver_portal_foundation.sql`
- `supabase/migrations/20261221000001_customer_booking_dispatch.sql`
- `supabase/migrations/20261222000001_fare_snapshot_permission_fixes.sql`
- `supabase/migrations/20261222000002_driver_schedule_conflict_safety.sql`

The application migration adds the `driver_applications` table, admin-only RLS access, the approval RPC, and a private `driver-application-files` Storage bucket. It does not change booking tables or booking logic. The application upload and status endpoints require the server-side service role key; all application documents are validated and uploaded by the server, and admin viewing links expire after one minute. Incomplete drafts and their uploaded files are cleaned up after 24 hours when a new application is started.

Set `SUPABASE_SERVICE_ROLE_KEY` in the local server environment and Vercel project environment variables before enabling customer bookings, fare confirmation, or `/driver-register`. Never expose this key in browser code. Applicants receive a one-time private access code along with their application reference; they need both to check status at `/driver-status`, so they should save them securely. Admins review applications at `/admin/driver-applications`. File uploads accept JPG, PNG, and PDF for identity documents, JPG/PNG for photos, up to 3 MB per file.

The fare migration adds admin-managed pricing per vehicle category and fare snapshots on bookings. After applying it, configure the approved amounts and enable automatic pricing at `/admin/fares`; no prices are seeded or hardcoded. Set `GOOGLE_MAPS_API_KEY` in the server environment and enable Google Routes API for actual driving distances. If routes or enabled pricing are unavailable, the system stores no estimated fare and requests a manual quotation. The key is used only server-side. The additive fare fixes grant `service_role` read-only access to fare rows and correctly handle SQL `NULL` route distances. They do not update historical `estimated_fare` values or backfill legacy snapshots; inspect existing bookings before planning any separate backfill.

The Driver Portal foundation links verified driver records to auth accounts and adds availability, offers, and secured accept/reject RPCs. Availability windows are checked at the booking's scheduled pickup. Since trip durations are not stored, an active trip or offer reserves its driver and vehicle until that booking/offer becomes terminal, regardless of the pickup-time gap; this conservative rule prevents guessed-duration overlaps but can reduce dispatch capacity. The customer booking dispatch migration sends one offer at a time, progresses after a rejection or expiry, and schedules expired-offer processing every minute with Supabase `pg_cron`. Confirm that `pg_cron` is enabled for the project before applying that migration. New customer bookings begin as `pending_assignment`; dispatch will only offer them to verified, active, linked drivers with an active verified vehicle, matching category/capacity, availability covering the scheduled pickup, and no active reservation. No eligible driver leaves the booking pending and creates an in-app admin notification.

Automatic fare estimates have a mandatory customer confirmation step. The quote token is signed on the server, expires after five minutes, and is checked against the route and current fare before submission. The database recalculates the fare and compares the confirmed amount in the same transaction. Browser-submitted fare amounts are not used. If route pricing is unavailable, the existing manual-quotation workflow remains available and the customer confirms that no automatic estimate is shown.

## 4. Auth settings (Supabase Dashboard > Authentication)
- **URL Configuration > Site URL**: your site URL (`http://localhost:3000` for local work).
- **Redirect URLs**: add `http://localhost:3000/auth/callback` and your production `/auth/callback`.
- **Providers > Email**: keep enabled. "Confirm email" can be on (users must click the link) or off (users are signed in immediately). Both work.
- Email delivery: Supabase's built-in sender is rate-limited. Configure your own SMTP before launch.

## 5. Create the first admin
Roles can never be set from the website. Register a normal account, then run in the SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Log out and in again; an **Admin** link appears in the menu.

## 6. Run
```bash
npm install
npm run dev      # development
npm run build    # production build check
```

## Configurable rules (table `admin_settings`)
| key | default | Meaning |
|---|---|---|
| `min_lead_hours` | 2 | Earliest pickup, hours from now |
| `cancellation_cutoff_hours` | 12 | Customers can cancel assigned bookings until this many hours before pickup. Bookings still "submitted" can always be cancelled |
| `driver_offer_expiry_seconds` | 120 | Time given to each sequential driver offer (15–3600 seconds) |

Change with SQL, e.g. `update public.admin_settings set value = '24' where key = 'cancellation_cutoff_hours';` or `update public.admin_settings set value = '180' where key = 'driver_offer_expiry_seconds';` (general settings UI is not available yet).

## Security model
- Customers can read only their own profile, bookings, history and notifications.
- Customers cannot update bookings directly; cancelling goes through `cancel_booking()`, which checks ownership, status and the cutoff.
- Admin actions go through `SECURITY DEFINER` functions that call `is_admin()` first; admin pages also re-check the role on every request.
- `profiles.role` and `profiles.status` are not writable by users (column-level privileges). New users are always `customer`.
- Invalid status transitions are rejected by a database trigger.
- Driver offers and acceptance serialize on booking, offer, driver, and vehicle locks; partial unique indexes prevent concurrent active/accepted offers for one booking.
- Drivers can only view their own offers and can accept/reject only offers linked to their authenticated, active, verified driver account. Acceptance rechecks availability, vehicle eligibility, and booking conflicts.
- Admin intervention sends an offer to a selected eligible driver; only that driver's successful acceptance can confirm the booking.
- Fare quote confirmation is bound to a short-lived server-signed token, and the database transaction validates the displayed amount against its own current fare calculation.
- All inputs are validated with zod on the server; the database adds its own constraints and triggers.
- Driver application data is readable only by active admins. Applicants can only retrieve their status when they provide both their reference and secret access code.
- Driver application documents use a private Storage bucket without public read policies. The server role is used only by the application API, and admin file links are short-lived.
- Approval is an explicit admin action. It reuses an existing driver by normalized phone number and a vehicle by registration number; it does not create duplicates for an already-known driver or vehicle.

## Remaining limitations
Payments and email/WhatsApp delivery are not implemented; booking, offer, and no-driver notifications are in-app only. General admin settings are changed through `admin_settings` rather than a settings page. A customer receives an automatic numeric fare only when a driving distance and an enabled category fare are available; otherwise the existing manual quotation process applies.

## Manual test checklist
1. Register a customer; confirm email if enabled; log in; log out.
2. Forgot password: request link, open it, set a new password, log in with it.
3. Home page search form -> lands on `/book` with fields prefilled (after login).
4. Complete the 3 steps; confirm the booking page shows a `CG-xxxxxx` reference.
5. Booking appears under "Upcoming trips"; open it; cancel it; it moves to "Previous trips".
6. Try a pickup less than 2 hours away: rejected with a clear message.
7. Try 10 passengers with "Cars": rejected.
8. Promote an admin (step 5). `/admin` opens; a normal customer visiting `/admin` is redirected to `/account`.
9. Admin: send an offer to an online eligible driver; verify the booking remains unconfirmed until that driver accepts and both customer and admin receive in-app notifications.
10. Admin: suspend a customer; they can no longer create bookings.
11. As customer A, open customer B's booking URL: 404.
12. Submit a driver application; verify it is pending and that the status page requires the reference and private access code.
13. As an admin, open the application, view a document, move it to Under Verification, then approve it and confirm the existing fleet records are reused.
14. Configure different enabled fares for two vehicle categories; verify booking quotes show each category's own fare and breakdown.
15. Set a minimum above the normal formula result; verify the quote applies the minimum.
16. Remove/disable `GOOGLE_MAPS_API_KEY` or make Routes API unavailable; verify the booking requires a manual quotation rather than showing a guessed distance or fare.
17. Submit a booking with forged fare/distance fields; verify the server ignores them and saves a fare snapshot based on the current route and admin settings. Change pricing afterward and confirm the old snapshot remains unchanged.
18. As a normal customer, try `/admin/fares` and direct fare-table writes; verify both are denied.
19. For a booking requiring manual quotation, submit a quote from its admin detail page; verify the booking changes to `manual_quote_provided`, the fare snapshot records the amount, and an automatic snapshot cannot be replaced.
20. Configure a verified active driver, verified matching vehicle, link the driver auth account, and set availability online. Submit a booking and verify exactly one offer is created.
21. Reject that offer and verify the next eligible driver receives it; confirm the first driver's offer is no longer actionable.
22. Leave an offer unanswered and verify `pg_cron` expires it and offers the booking to the next eligible driver.
23. With no available drivers, verify the booking remains `pending_assignment`, an admin notification is created, and admin assignment remains available.
24. Confirm the displayed fare, then change the fare settings before submitting; verify the server rejects the stale fare confirmation. Forge browser fare fields and verify they do not affect the stored fare.
