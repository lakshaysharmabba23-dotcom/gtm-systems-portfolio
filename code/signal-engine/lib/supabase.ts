import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const DEMO_MODE = process.env.DEMO_MODE !== "false";

let _admin: SupabaseClient | null = null;

/** Server-side client using the service role key. Never import this from
 * client components. Throws if called while DEMO_MODE is on and no
 * Supabase project is configured — callers should check DEMO_MODE first
 * and serve from lib/demo/seed-data.ts instead. */
export function supabaseAdmin(): SupabaseClient {
  if (_admin) return _admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Supabase not configured. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "SUPABASE_SERVICE_ROLE_KEY in .env, or leave DEMO_MODE=true to " +
        "use the bundled seed data instead."
    );
  }
  _admin = createClient(url, key, {
    auth: { persistSession: false },
  });
  return _admin;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}
