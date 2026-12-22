# Imaging center portal

Use the shared Supabase project for all database management. Keep schema changes in new versioned files under `supabase/migrations/`, access policies in SQL, and privileged operations in `supabase/functions/`. Manage secrets through Supabase. Never expose service-role credentials or encryption keys in the frontend.

Keep generated files and published Git history intact. Check changes locally with `node supabase/tests/imaging-center.test.cjs`, `pnpm --filter @healthprovida/imaging-center-portal test` and `pnpm build:imaging-center`.
