import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabaseEnv } from "./config";

/**
 * Browser Supabase client. Returns null when the project has not been connected yet,
 * so pages can render an explicit setup state instead of crashing.
 */
export function createSupabaseBrowserClient() {
  if (!hasSupabaseEnv()) return null;
  return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
