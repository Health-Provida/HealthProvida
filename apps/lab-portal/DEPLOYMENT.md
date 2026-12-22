# Laboratory portal rollout

The lab portal at `/lab/` uses the shared Supabase project. The prototype brief in the README describes the original UI. Use the current [lab implementation plan](../../Project%20Bible/MVP%20Implementation%20Plans/lab-portal.md) for the MVP scope.

## Release together

1. Run the existing migrations through `20261226_imaging_requests.sql`, including the older lab, checkout, storage, notification and imaging delivery setup. Apply the four new lab migrations in date order from `20261227_lab_access.sql` through `20261230_lab_management.sql`. The lab changes replace direct table access with scoped RPCs and retire new single-test clinic-slot checkout. Keep the old payment handler available for existing references.
2. Deploy `lab-access`, `lab-report`, `lab-delivery`, `booking-payment` and `paystack-webhook` together. Use the supplied Supabase function configuration. The delivery worker authenticates with the shared delivery token. Check pg_cron, pg_net and the Vault URL and delivery token used by the existing delivery schedule. The lab worker runs every minute and records failed sends for admin review.
3. Supply the existing server secrets for Supabase, Resend, Paystack and `APP_URL`. The lab uses the same Vault-backed OTP and report cryptography helpers as imaging, with a separate private storage bucket, separate lab sessions and purpose-specific codes. Retain the existing keys. Configure Supabase Auth for six-digit signup and recovery codes with a ten-minute expiry and Resend SMTP. Use the token in the Auth email template. Login then requires a password session and the lab’s own email challenge. Configure the public client with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Publish the lab, patient and super-admin builds together. Serve the lab manifest, worker and hashed assets under `/lab/`. Use the SPA fallback only for navigation. The patient routes are `/laboratories`, `/appointments` and `/results`.
5. In Verification, review pending applications and evidence with two separate super admins. Check existing application records, the regulator checklist, agreement versions, approved preparation and master tests before opening bookings. Existing multi-branch technicians without an assignment need their owner to select a branch in Settings. Local tests stay in the catalogue until mapped, priced and enabled for a branch and collection method. Existing labs should confirm their expiry date. The migration starts the twelve-month term at migration for records without a date.
6. Reconcile the gateway statements in Verification. Checkout is NGN and self-pay. The default cancellation policy snapshot is a full refund. The refund queue records the amount for manual gateway processing. Confirm the refund only after the gateway has processed it. Expected payout dates and reconciled amounts come from admin entries. No automated transfers, paid plan billing or campaign invoices run.

## Local verification

Run from the workspace root with development client settings and a local Chrome installation. These tests use disposable data, simulated external services and the real SQL routines.

```powershell
pnpm build:lab
pnpm build:patient
pnpm build:super-admin
node --test supabase/tests/lab-workflow.test.cjs
$env:E2E_BROWSER_CHANNEL = "chrome"
pnpm exec playwright test e2e/lab-registration.spec.ts e2e/lab-portal.spec.ts e2e/lab-patient.spec.ts
```

Before enabling live bookings, verify real SMTP/Resend delivery, OTP rate limits, storage encryption round trips, cron timing, simultaneous transactions against Postgres, and callback and refund reconciliation in a staging project. The PGlite fixture serialises connections. The browser tests intercept external services. Neither test suite sends real messages or moves money.
