# HealthProvida Monorepo

HealthProvida connects patients in Nigeria with healthcare providers and diagnostic laboratories. The pnpm workspace contains six React and TypeScript portals built with Vite and coordinated by Turborepo.

| Portal | Main workflows | Local URL | Production URL |
| --- | --- | --- | --- |
| Patient (`apps/patient-portal`) | Clinic and imaging discovery, booking and checkout, messaging, lab and scan results, and partner applications | `http://localhost:8080/` | `https://healthprovida.com/` |
| Provider (`apps/provider-portal`) | Appointments, encounters, patient messaging, and clinic schedules | `http://localhost:5175/provider/` | `https://healthprovida.com/provider/` |
| Lab (`apps/lab-portal`) | Diagnostic orders, samples, test catalogues, and result publishing | `http://localhost:5174/lab/` | `https://healthprovida.com/lab/` |
| [Imaging Centre](apps/imaging-center-portal/README.md) | Scan bookings, scheduling, orders, reports, and team access | `http://localhost:5176/imaging-center/` | `https://healthprovida.com/imaging-center/` |
| Super Admin (`apps/super-admin-portal`) | Partner verification and application review, moderation, and audit logs | `http://localhost:5177/admin/` | `https://healthprovida.com/admin/` |
| [HMO](apps/hmo-portal/README.md) | Member bookings, concierge eligibility, provider networks, coverage and weekly utilisation reports | `http://localhost:5178/hmo/` | `https://healthprovida.com/hmo/` |

The patient portal uses React 18, React Router 6, and Tailwind CSS 3. The provider, lab, imaging centre, HMO and super-admin portals use React 19, React Router 7, and Tailwind CSS 4. Shared Supabase code and types live in `packages/supabase` and `packages/types`. Database migrations, Edge Functions, and backend tests live in `supabase/`.

## Local development

Use Node.js 22.12 or newer and pnpm 12.16.1, as pinned in [package.json](package.json). From the repository root, run `pnpm install`.

The imaging centre and HMO portals read the repository root `.env` or `.env.local`. For the other portals, create a `.env.local` file in each portal directory. Use the same Supabase project for portals that participate in the same workflow.

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

The provider, lab, imaging centre, and super-admin portals also accept `VITE_SUPABASE_ANON_KEY` as a fallback. Set `VITE_GOOGLE_MAPS_API_KEY` in the patient portal to enable Google Maps features. Keep service-role keys and payment or notification secrets in the backend environment.

Run `pnpm dev` to start all six portals, or use the individual commands below. Use an account with the appropriate Supabase role to access a partner or admin portal.

| Task | Whole workspace | Individual portal |
| --- | --- | --- |
| Development server | `pnpm dev` | `pnpm dev:patient`, `pnpm dev:provider`, `pnpm dev:lab`, `pnpm dev:imaging-center`, `pnpm dev:super-admin`, `pnpm dev:hmo` |
| Production build | `pnpm build` | `pnpm build:patient`, `pnpm build:provider`, `pnpm build:lab`, `pnpm build:imaging-center`, `pnpm build:super-admin`, `pnpm build:hmo` |
| Lint | `pnpm lint` | `pnpm lint:patient`, `pnpm lint:provider`, `pnpm lint:lab`, `pnpm lint:imaging-center`, `pnpm lint:super-admin`, `pnpm lint:hmo` |
| Type checking | `pnpm typecheck` | |
| Build preview | `pnpm preview` | |

## Deployment

The repository deploys as one Vercel project. Run `pnpm run build:vercel` to assemble the apps in `dist/`. Path-based rewrites in [vercel.json](vercel.json) serve each portal and its assets under the same domain. The patient app opens at `/`. Follow [HMO setup](apps/hmo-portal/README.md) to configure the database, two-factor authentication and staff access for `/hmo/`.

For Google Maps on staging or production, enable Maps JavaScript, Places, and Directions in the Google Cloud project. Restrict browser keys to the required APIs and the intended website referrers. Use separate keys for staging and production. After rebuilding with the key, check a known clinic pin, map and satellite switching where available, and the emergency directions link.

## Supabase staging setup

For an existing HealthProvida project with messaging, lab and checkout tables, run [the search migration](supabase/migrations/20261212_patient_directory_search.sql) in the Supabase SQL Editor. On the dummy directory only, run [the search seed](supabase/seeds/patient_search_dummy.sql) next. It adds missing example offerings and fills a rolling 14-day window using Lagos time and opening hours. Run the seed again to extend the window. Existing slots are preserved. Confirm the public directory loads before releasing the patient portal.

Check the target project's schema and migration history against [supabase/migrations](supabase/migrations) before applying changes. The directory contains historical schema and seed scripts alongside dated migrations. On a staging database with the Phase 3 schema, apply checkout, notifications, delivery scheduling, and application approval in order, from `20261203_checkout.sql` through `20261206_application_approval.sql`.

Deploy `booking-payment`, `paystack-webhook`, `deliver-notices`, `send-email`, and `send-sms` from [supabase/functions](supabase/functions) using [supabase/config.toml](supabase/config.toml). Configure these Edge Function secrets.

| Integration | Secrets and setup |
| --- | --- |
| Paystack | Set `PAYSTACK_SECRET_KEY` to a test secret on staging. Register `/functions/v1/paystack-webhook` on the Supabase functions host in Paystack. Checkout uses a server-initialized access code. |
| Termii | Set `TERMII_BASE_URL` to the HTTPS API base assigned to the account. Set `TERMII_SENDER_ID` and `TERMII_API_KEY`. |
| Resend | Set `RESEND_API_KEY` and `RESEND_FROM` to the API key and verified sender. |
| Scheduled delivery | The scheduler uses Supabase Cron, pg_net, and Vault. Set the Vault secrets `healthprovida_supabase_url` and `healthprovida_delivery_token`. The latter must match the Edge Function secret `DELIVERY_TOKEN`. |

For patient imaging, apply [the centre schema](supabase/migrations/20261218_imaging_center.sql) followed by [patient imaging](supabase/migrations/20261219_patient_imaging.sql). Redeploy both `booking-payment` and `paystack-webhook` together. Follow [centre provisioning](apps/imaging-center-portal/README.md) to enrol a clinic and publish services. Patients search at `/imaging`, resume checkout and see their booking code at `/appointments`, and download completed reports at `/results`. Monitor `imaging_checkouts` rows in state `review` for late or mismatched charges. These require manual reconciliation.

The patient lab catalogue uses `clinic_lab_partners` to connect collection sites to performing laboratories. The migration links existing records with the same owner and organization name. Add any additional partnerships using their database IDs.

Checkout holds a slot for 20 minutes. Verified payments with an expired or released reservation, or an amount or currency mismatch, are marked `review` in `booking_checkouts` for reconciliation. Failed deliveries remain in `notification_outbox`. Inspect unsent rows that have reached eight attempts before retrying. Email retries reuse the Resend idempotency key. An ambiguous SMS provider timeout can result in a duplicate SMS.

## Verification

From the repository root, build the portals and run the public Playwright tests.

```sh
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

The public tests serve the built portals at `http://127.0.0.1:4180` by default. Set `E2E_BROWSER_CHANNEL=msedge` to use installed Microsoft Edge.

Run the Edge Function tests with simulated providers. Run `phase3.sql` and `phase4.sql` from [supabase/tests](supabase/tests) against a disposable database with the migrations applied. Both SQL tests roll back their changes.

```sh
deno test --no-config --no-lock --node-modules-dir=none --allow-env --allow-read supabase/tests/edge_workflows_test.ts
```

For the authenticated Playwright tests, set `E2E_BASE_URL` to the shared staging origin, and `E2E_RUN_WORKFLOWS=1`. Use test accounts, Paystack test checkout, and the fixtures below. Recreate the fixtures between runs because the tests change their state.

| Variables | Required values |
| --- | --- |
| `E2E_PATIENT_STATE`, `E2E_PROVIDER_STATE`, `E2E_LAB_STATE`, `E2E_ADMIN_STATE` | Playwright storage-state file paths for the four test accounts |
| `E2E_CLINIC_NAME` | Name of a clinic with an available GP slot |
| `E2E_PROVIDER_APPOINTMENT` | ID of a confirmed provider appointment |
| `E2E_CONVERSATION_PATIENT` | Patient name in an existing conversation |
| `E2E_LAB_ORDER` | Identifier of a new lab order |
| `E2E_APPLICATION_NAME` | Name on a pending provider application |
| `E2E_PATIENT_EMAIL`, `E2E_PATIENT_PHONE` | Controlled test destinations |
