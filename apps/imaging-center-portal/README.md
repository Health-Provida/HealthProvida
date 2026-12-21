# Health Provida Imaging Centre Portal

The portal is a Vite SPA with React Router, React Query and the workspace Supabase client. Run `pnpm dev:imaging-center` from the repository root, then open [the local portal](http://localhost:5176/imaging-center/). Super Admin uses port 5177. Vercel serves the built portal under `/imaging-center/`.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the **repository root** environment or in the build environment. Never put a service-role key in these variables.

## Registration

The public landing page is at `/imaging-center/`. Applicants sign in or create a Supabase account at `/imaging-center/register`. Allow the full registration URL in Supabase Auth redirect settings for each deployment. Save progress stores a draft in the current browser, keyed by account. Avoid saving drafts on shared devices. Files go to the existing private `registration-documents` bucket as soon as they are selected.

The [registration function](../../supabase/functions/imaging-registration/index.ts) needs the existing provider approval and correction workflows, the imaging tables below and the standard Supabase Edge Function environment. Deploy with `supabase functions deploy imaging-registration` from the linked workspace. Keep JWT verification enabled. Deploy the imaging and Super Admin frontends together.

Each submission creates one pending Diagnostic Center application per branch in a single transaction. The seven operating days retain the provider format. A versioned eighth JSON entry holds the imaging details and shared submission ID. The existing approval RPC imports only entries with an `isOpen` property. Keep that filter when updating the RPC. Document paths stay in the private application record.

Review imaging submissions in **Super Admin → Provider applications**. The updated reviewer screen uses the function to approve and enroll each branch in one transaction. Calling the generic approval RPC directly skips imaging enrollment. Services start unconfirmed. Owners must confirm their catalog before patients can book. Walk-in-only locations start paused.

Run `pnpm --filter @healthprovida/imaging-center-portal test` and build the portal before running `pnpm exec playwright test e2e/imaging-registration.spec.ts e2e/imaging-center.spec.ts`. Browser tests mock Supabase.

## Provisioning

The [imaging migration](../../supabase/migrations/20261218_imaging_center.sql) depends on the existing Health Provida clinic, profile, review, contact message, Supabase Auth and Storage schemas. Apply it once per environment, then apply [patient imaging](../../supabase/migrations/20261219_patient_imaging.sql) and deploy the shared `booking-payment` and `paystack-webhook` Edge Functions. It creates no users, clinic memberships, or patient records.

For pre-existing clinics only, an administrator can enrol a clinic after checking the clinic ID and owner. In a trusted SQL session, replace the placeholder below with the approved numeric ID. The clinic must be active and its owner must have an active profile.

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

Accept the order, check the patient in, record the scan and start processing. Uploading a PDF during processing marks the result ready. Complete the order after reviewing the report. Result files and verification documents use separate private buckets, each with a 10 MB PDF limit. Completing a patient booking releases the report to the signed-in patient. Staff-created walk-ins have no linked patient account. Reports have no public URL.

Active, confirmed scans at active, unpaused centres appear in the patient portal under **Imaging**. Patients and staff share the same calendar. A checkout holds the time for up to 20 minutes or until scan start, whichever comes first. Once Paystack confirms payment, the appointment, imaging order and read-only payment record appear together. Use the booking code from **My scans** for check-in. The portal does not initiate transfers or refunds. Profile changes update the linked clinic. Responses to clinic reviews are stored in `imaging_replies`. Verification documents await review by an administrator. New support tickets also appear in the existing admin contact inbox.

## Verification

Run from the repository root.

```sh
pnpm build:imaging-center
pnpm lint:imaging-center
pnpm --filter @healthprovida/imaging-center-portal typecheck
pnpm --filter @healthprovida/imaging-center-portal test
pnpm build:patient
node supabase/tests/imaging-center.test.cjs
pnpm exec playwright test e2e/imaging-center.spec.ts e2e/patient-imaging.spec.ts
```

The cross-portal Playwright test runs the built patient and staff portals, payment handlers and PostgreSQL functions with a local database. Authentication, network transport, Paystack and object storage use fixtures. It does not create hosted records or charge a card. The [database test](../../supabase/tests/imaging-center.test.cjs) builds an isolated PostgreSQL fixture with PGlite. The fixture SQL is only for the local tests.
