# Health Provida Imaging Centre Portal

The portal is a Vite SPA with React Router, React Query and the workspace Supabase client. Run `pnpm dev:imaging-center` from the repository root, then open [the local portal](http://localhost:5176/imaging-center/). Super Admin uses port 5177. Vercel serves the built portal under `/imaging-center/`.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the **repository root** environment or in the build environment. Never put a service-role key in these variables.

## Provisioning

The [imaging migration](../../supabase/migrations/20261218_imaging_center.sql) depends on the existing Health Provida clinic, profile, review, contact message, Supabase Auth and Storage schemas. Apply it once per environment. It creates no users, clinic memberships, or patient records.

An administrator must explicitly enrol each existing clinic after checking the clinic ID and owner. In a trusted SQL session, replace the placeholder below with the approved numeric ID. The clinic must be active and its owner must have an active profile.

```sql
insert into public.imaging_centers (clinic_id)
select id from public.clinics
where id = <approved_clinic_id> and owner_id is not null and is_active
on conflict (clinic_id) do nothing;
```

1. Sign in with the clinic owner's existing Supabase email and password. If the account owns multiple enrolled clinics, use the centre selector.
2. Set weekly operating hours under **Schedule & Availability**. Blank days are closed. Times are in Africa/Lagos. A block-out stops new bookings for the entire centre on that date and leaves existing bookings intact.
3. Add a service with a location, duration, price and turnaround. Each service allows one concurrent scan at its location. Bookings preserve the original price and service details.
4. Under **Team & Staff**, grant access to existing active accounts with verified email addresses. Check the address before granting access. No invitation email is sent.

| Role | Access |
| --- | --- |
| Provider Owner | All pages for the enrolled clinic, including team, verification, payments and catalogue management |
| Front Desk | Schedule, booking, check-in, attendance and support |
| Imaging Staff | Schedule, order processing, result files and support |

All roles have an overview and account settings. Membership is centre-wide. Service locations filter the interface. They are not separate access boundaries.

## Workflows and boundaries

Creating a booking under **Appointments** creates a linked imaging order atomically. Check-in is available on the scheduled day. Attendance opens 15 minutes after the start and closes at 48 hours. Once a scan has been performed, staff cannot reschedule or cancel it.

Accept the order, check the patient in, record the scan and start processing. Uploading a PDF during processing marks the result ready. Complete the order after reviewing the report. Result files and verification documents use separate private buckets, each with a 10 MB PDF limit. There is no automatic patient delivery or public result URL.

The portal uses its own imaging calendar. Patient checkout and lab orders are independent. Payments are read-only records from `imaging_transactions`. A trusted reconciliation process must populate these rows. The portal does not initiate transfers or refunds. Profile changes update the linked clinic. Responses to clinic reviews are stored in `imaging_replies`. Verification documents await review by an administrator. New support tickets also appear in the existing admin contact inbox.

## Verification

Run from the repository root.

```sh
pnpm build:imaging-center
pnpm lint:imaging-center
pnpm --filter @healthprovida/imaging-center-portal typecheck
pnpm --filter @healthprovida/imaging-center-portal test
pnpm exec playwright test --grep imaging-center
```

Playwright uses a local build and intercepted test responses. The [database test](../../supabase/tests/imaging-center.test.cjs) builds an isolated PostgreSQL fixture with PGlite. Run `node supabase/tests/imaging-center.test.cjs` with `@electric-sql/pglite` available on the Node module path. The fixture SQL is only for that runner.
