import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser Supabase client.
 *
 * The public configuration is serialised into the document by the root layout
 * at request time, so the browser uses the same runtime values as the server
 * (build-time NEXT_PUBLIC_* inlining would bake in whatever the image builder
 * happened to have). Returns null when the project has not been connected yet,
 * so pages can render an explicit setup state instead of crashing.
 */

type PublicConfig = { url: string; anonKey: string };

declare global {
  interface Window {
    __MBLS_PUBLIC_CONFIG__?: PublicConfig | null;
  }
}

function runtimePublicConfig(): PublicConfig | null {
  if (typeof window === "undefined") return null;
  const config = window.__MBLS_PUBLIC_CONFIG__;
  if (!config || !config.url || !config.anonKey) return null;
  return config;
}

export function createSupabaseBrowserClient() {
  const config = runtimePublicConfig();
  if (!config) return null;
  return createBrowserClient(config.url, config.anonKey);
}
