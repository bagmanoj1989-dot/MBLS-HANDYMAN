import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { SUPABASE_ANON_KEY, SUPABASE_URL, hasSupabaseEnv } from "@/lib/supabase/config";

/**
 * Refreshes the Supabase auth session on every navigation.
 *
 * Server Components cannot write cookies during render, so without this step an
 * expired access token would never be renewed and users would be silently signed
 * out after ~1 hour. The refreshed cookies are written onto the outgoing response.
 * No authorisation decisions are made here — route guards stay in lib/auth.ts.
 */
export default async function proxy(request: NextRequest) {
  if (!hasSupabaseEnv()) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Touching getUser() is what triggers the refresh; the result is not trusted here.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  // Skip static assets, the service worker and the health probe.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|sw.js|api/health).*)"],
};
