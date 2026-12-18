# HealthProvida HMO portal

Run `pnpm dev:hmo` at the workspace root and open [the local HMO portal](http://localhost:5178/hmo/). Vercel serves the production build under `/hmo/`. The original [Stitch export](stitch_healthprovida_hmo_portal_prototype/healthprovida_hmo_portal_design_system.md) is a design reference. Vite ships the React app and the two local brand assets.

The portal uses the existing `@healthprovida/supabase` client and the repository root `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`). Keep elevated credentials outside Vite.

## Backend setup

1. Apply [the HMO migration](../../supabase/migrations/20261220_hmo_portal.sql) once to the intended database after the base schema, provider dashboard and Phase 3 migrations. It needs Supabase Auth, active profiles, the canonical HMO directory, the clinic network, appointments and the admin contact inbox. It creates no staff or sample data.
2. Enable authenticator app (TOTP) enrolment and verification in Supabase Auth. Allow the password recovery redirect URLs `http://localhost:5178/hmo/reset-password` and `https://healthprovida.com/hmo/reset-password` for the corresponding environments.
3. In a trusted SQL session, link an approved, verified existing account to one active HMO. Replace the placeholders with approved identifiers. The account keeps its existing platform profile role.

```sql
insert into public.hmo_staff(user_id,hmo_id,job_title)
select p.id,h.id,'HMO relationship manager'
from public.profiles p
join auth.users u on u.id=p.id and u.email_confirmed_at is not null
cross join public.hmos h
where p.id='<approved_user_uuid>' and p.status='active'
  and h.id=<approved_hmo_id> and h.is_active;
```

4. Sign in with that account. First-time staff scan the QR code with an authenticator app. Existing TOTP users enter their six-digit code. The portal checks membership before setup. Every protected database function checks membership and the signed session's `aal2` claim. To revoke access, set `hmo_staff.active=false` for the user. Data is refreshed on focus and every minute while the tab is active.

## Plan mapping and concierge workflow

The provider directory comes from `clinic_hmos` and active `clinics`. A clinic may serve many insurers. Network membership alone does not release any appointments. Operations maintains plan records and maps them to existing network clinics through trusted SQL or a backend service. The portal has no permission to perform these writes.

```sql
insert into public.hmo_plans(hmo_id,code,name,coverage_summary)
values (<hmo_id>,'<plan_code>','<approved_plan_name>',null);
insert into public.hmo_plan_providers(hmo_id,plan_code,clinic_id)
values (<hmo_id>,'<plan_code>',<clinic_id>);
```

After confirming the member's identity, the plan, the specific appointment and the consent record, the concierge can link that booking. Supply the time of actual consent and only the final four alphanumeric characters of the member number. Never put a full policy number or clinical information in these tables.

```sql
insert into public.hmo_booking_links
  (appointment_id,patient_id,clinic_id,hmo_id,plan_code,member_suffix,consented_at)
select a.id,a.patient_id,a.clinic_id,m.hmo_id,m.plan_code,'<last_four>','<consent_timestamp>'
from public.appointments a
join public.hmo_plan_providers m on m.clinic_id=a.clinic_id
where a.id='<approved_appointment_uuid>' and a.patient_id='<consenting_patient_uuid>'
  and m.hmo_id=<hmo_id> and m.plan_code='<plan_code>';
```

The initial outcome is `pending`. Record the concierge decision with `outcome='verified'` or `'not_verified'` and `verified_at` in the same update. Set `revoked_at` when consent is withdrawn. A changed patient or clinic, inactive clinic, missing mapping or revoked consent excludes the booking from new queries and exports.

Appointments supply the date, time and status. Completed appointments count as attended. Optional operational observations on the link are `checked_in_at`, `wait_minutes` and `rating` (1–5). The portal uses recorded waits and grouped ratings from attended appointments, with missing observations excluded from averages. It never reads clinical notes or infers an insurer from payer status. Support requests enter the existing admin contact inbox under the provider category with an HMO reference in the subject.

Weekly reports are computed on demand for completed Monday to Sunday weeks with shared appointments in Africa/Lagos time. They reflect current consent and network mappings. The CSV and PDF files contain aggregate data only.

## Local verification

From the repository root, run the following commands. The PostgreSQL tests use PGlite. The authenticated browser test uses that database with simulated Auth and PostgREST transport. Both use synthetic records only.

```sh
pnpm build:hmo
pnpm lint:hmo
pnpm --filter @healthprovida/hmo-portal typecheck
pnpm --filter @healthprovida/hmo-portal test
node --test supabase/tests/hmo-portal.test.cjs
pnpm exec playwright test e2e/public.spec.ts e2e/hmo.spec.ts --grep hmo
```
