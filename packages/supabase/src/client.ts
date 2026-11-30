import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Create a Supabase client with explicit credentials.
 * Useful for server-side or test scenarios.
 */
export function createSupabaseClient(
  url: string,
  anonKey: string,
): SupabaseClient {
  return createClient(url, anonKey);
}

// ---------------------------------------------------------------------------
// Singleton for browser apps using Vite env vars
// ---------------------------------------------------------------------------

let _instance: SupabaseClient | null = null;
let _initialized = false;

/**
 * Returns a singleton Supabase client initialised from Vite environment
 * variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`).
 *
 * Returns `null` when the variables are not set (e.g. during CI or SSR).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (_initialized) return _instance;
  _initialized = true;

  const url = (import.meta as any).env?.VITE_SUPABASE_URL as string | undefined;
  const key =
    ((import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    ((import.meta as any).env?.VITE_SUPABASE_ANON_KEY as string | undefined);

  if (!url || !key) {
    console.warn(
      "[HealthProvida] Supabase environment variables are missing. " +
        "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your .env file.",
    );
    return null;
  }

  _instance = createClient(url, key);
  return _instance;
}

/**
 * Convenience export — equivalent to `getSupabaseClient()`.
 * Consumers that prefer a simple import can do:
 *   `import { supabase } from "@healthprovida/supabase";`
 */
export const supabase = /* @__PURE__ */ getSupabaseClient();
