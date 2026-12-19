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
| `SUPABASE_SERVICE_ROLE_KEY` | driver applications | Required for private application uploads/status lookups. Server-side only; never put it in client code or a `NEXT_PUBLIC_` variable |

If the two Supabase variables are missing, the public homepage still works; login, booking and account pages show a "not configured" notice.

## 3. Run the SQL
Open **SQL Editor** in Supabase and run the migrations in timestamp order:

- `supabase/migrations/20260101000000_phase2_core.sql`
- `supabase/migrations/20261217000001_add_pending_assignment_enum.sql`
- `supabase/migrations/20261217000002_corridor_guest_bookings.sql`
- `supabase/migrations/20261219000001_driver_partner_applications.sql`

The application migration adds the `driver_applications` table, admin-only RLS access, the approval RPC, and a private `driver-application-files` Storage bucket. It does not change booking tables or booking logic. The application upload and status endpoints require the server-side service role key; all application documents are validated and uploaded by the server, and admin viewing links expire after one minute. Incomplete drafts and their uploaded files are cleaned up after 24 hours when a new application is started.

Set `SUPABASE_SERVICE_ROLE_KEY` in the local server environment and Vercel project environment variables before using `/driver-register`. Never expose this key in browser code. Applicants receive a one-time private access code along with their application reference; they need both to check status at `/driver-status`, so they should save them securely. Admins review applications at `/admin/driver-applications`. File uploads accept JPG, PNG, and PDF for identity documents, JPG/PNG for photos, up to 3 MB per file.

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

Change with SQL, e.g. `update public.admin_settings set value = '24' where key = 'cancellation_cutoff_hours';` (an admin UI comes in Phase 4).

## Security model
- Customers can read only their own profile, bookings, history and notifications.
- Customers cannot update bookings directly; cancelling goes through `cancel_booking()`, which checks ownership, status and the cutoff.
- Admin actions go through `SECURITY DEFINER` functions that call `is_admin()` first; admin pages also re-check the role on every request.
- `profiles.role` and `profiles.status` are not writable by users (column-level privileges). New users are always `customer`.
- Invalid status transitions are rejected by a database trigger.
- All inputs are validated with zod on the server; the database adds its own constraints and triggers.
- Driver application data is readable only by active admins. Applicants can only retrieve their status when they provide both their reference and secret access code.
- Driver application documents use a private Storage bucket without public read policies. The server role is used only by the application API, and admin file links are short-lived.
- Approval is an explicit admin action. It reuses an existing driver by normalized phone number and a vehicle by registration number; it does not create duplicates for an already-known driver or vehicle.

## Not built yet (by design)
Fares/pricing and maps (Phase 6), driver accounts (Phase 3), payments, email/WhatsApp delivery (only in-app notifications exist), admin editing of vehicle categories and settings (Phase 4).

## Manual test checklist
1. Register a customer; confirm email if enabled; log in; log out.
2. Forgot password: request link, open it, set a new password, log in with it.
3. Home page search form -> lands on `/book` with fields prefilled (after login).
4. Complete the 3 steps; confirm the booking page shows a `CG-xxxxxx` reference.
5. Booking appears under "Upcoming trips"; open it; cancel it; it moves to "Previous trips".
6. Try a pickup less than 2 hours away: rejected with a clear message.
7. Try 10 passengers with "Cars": rejected.
8. Promote an admin (step 5). `/admin` opens; a normal customer visiting `/admin` is redirected to `/account`.
9. Admin: approve a booking; customer sees the status change and an in-app update.
10. Admin: suspend a customer; they can no longer create bookings.
11. As customer A, open customer B's booking URL: 404.
12. Submit a driver application; verify it is pending and that the status page requires the reference and private access code.
13. As an admin, open the application, view a document, move it to Under Verification, then approve it and confirm the existing fleet records are reused.
