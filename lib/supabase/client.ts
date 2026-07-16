"use client";

import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client (auth only — the app's data still goes through
 * the REST API / Drizzle). Reads the publishable/anon key, which is safe to
 * ship to the browser.
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
