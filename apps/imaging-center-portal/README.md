# Health Provida Imaging Center

The portal runs under `/imaging-center/`. Use `pnpm dev:imaging-center` at the workspace root. Local development uses port 5176. The shared patient and admin applications provide discovery and verification.

## Supabase management

Supabase owns the database, Auth, Storage, scheduled work and Edge Functions. The repository holds the migration history. Use the linked project’s Supabase CLI or dashboard to manage changes. Keep the server credentials and database connection in Supabase. Only `VITE_SUPABASE_URL` and the publishable key belong in the browser.

1. Confirm the Supabase project, backups and migration history. The production database was provisioned before CLI tracking. For deployment, prepare a clean working directory with `supabase/config.toml`, the migrations already tracked on that target and only the reviewed new migrations. Inspect `supabase db push --dry-run` there before applying. Never replay the repository’s historical setup or seed files against an existing project.
2. The workflow depends on the provider application and correction migrations, Auth, Storage, the two original imaging migrations, the existing Vault delivery secrets and pg_cron / pg_net. Apply [imaging workflows](../../supabase/migrations/20261223_imaging_workflows.sql) followed by [email scheduling](../../supabase/migrations/20261224_imaging_delivery.sql) and [appointment changes and referrals](../../supabase/migrations/20261225_imaging_continuity.sql) in staging first. Keep `imaging_private` out of exposed API schemas.
3. Existing centers start in Awaiting approval. Confirm licences, regulators and expiry dates before listing. Reconcile locations and scan assignments where several choices exist. The migration registers legacy reports using their original owners and fails if they cannot be matched. The scheduled delivery function keeps original files and links, creates separate encrypted objects, decrypts each copy and compares its SHA-256 digest with the original. Check `imaging_private.reports` for legacy rows without `encrypted_path` and `imaging_private.audit` for `legacy_report_verified` events.
4. Configure `APP_URL` (patient origin), `RESEND_API_KEY`, `RESEND_FROM`, `DELIVERY_TOKEN`, `PAYSTACK_SECRET_KEY` and `IMAGING_REGISTRATION_RULES` as Edge Function secrets. Email codes require both Resend settings. Without them, staff sign-in and patient report access cannot complete, and the worker leaves messages queued. Registration rules use a `required` array of evidence keys from `registration`, `identity`, `professional`, `photo` and a `versions` object with published `terms`, `fees` and `data` versions. Confirm that the corresponding pages serve the approved agreements. The delivery migration generates `healthprovida_imaging_report_v1` and `healthprovida_imaging_otp_v1` in Supabase Vault once. Include the report key in your secure recovery plan. Replacing it without re-encrypting results makes prior encrypted reports unreadable.
5. Set the allowed Auth redirect URLs for `/imaging-center/register` and `/imaging-center/recover`. Deploy `imaging-access`, `imaging-registration`, `imaging-report`, `imaging-tools`, `imaging-delivery`, `booking-payment` and `paystack-webhook` from `supabase/functions`. The delivery endpoint checks the shared delivery token. Check Vault entries `healthprovida_supabase_url` and `healthprovida_delivery_token`. Deploy the three portal builds together.
6. Populate approved catalogue records, agreement margins, HMO plans, offers and cancellation policies. Check the price, waiver, cutoff, refund and settlement terms for each center before accepting payments. The bank form records a verified transfer recipient with a 24-hour hold. Actual payout and refund execution remains with the settlement process.

## Operations

Use the admin imaging queue to review pending documents, add approved preparation instructions and synonyms to the catalogue, or submit existing centers for a licence review. An independent second officer must confirm the licence. A pending renewal preserves the currently approved details until the decision or expiry.

The applicant signs in and verifies an email code. Drafts are stored in Supabase. Review applications in the admin verification queue. A second officer must approve each branch. Confirm prices and schedules after approval, then set team locations and assign staff to orders. A paused center stays listed without slots.

A patient hold lasts at most ten minutes and ends by scan start. Check the live pass before check-in. Attendance can be recorded from 15 minutes through 48 hours after the start. Accept the imaging order, record the scan, process the order, upload a private PDF, then release it. A patient needs a fresh email code to download the report. The service worker caches static assets only.

Patients can change a booking before its saved deadline. The server checks the current pass, availability and booked policy on every change. Rescheduling issues a new pass. Before the scan, a patient can attach a single encrypted PDF, PNG or JPEG up to 10 MB. The owner or assigned imaging staff can download the referral and confirm the requested service from Imaging Orders. Referral access is audited.

## Verification

Run from the repository root.

```sh
pnpm build:imaging-center
pnpm lint:imaging-center
pnpm --filter @healthprovida/imaging-center-portal typecheck
pnpm --filter @healthprovida/imaging-center-portal test
pnpm build:patient
node supabase/tests/imaging-center.test.cjs
pnpm --package=deno@2.5.6 dlx deno test --no-lock --node-modules-dir=none --allow-env supabase/tests/imaging-files.test.ts
pnpm exec playwright test e2e/imaging-registration.spec.ts e2e/imaging-center.spec.ts e2e/patient-imaging.spec.ts
```

The cross-portal Playwright test runs the built patient and staff portals, payment handlers and PostgreSQL functions with a local database. Authentication, network transport, Paystack and object storage use fixtures. It does not create hosted records or charge a card. The [database test](../../supabase/tests/imaging-center.test.cjs) builds an isolated PostgreSQL fixture with PGlite. The fixture SQL is only for the local tests.
