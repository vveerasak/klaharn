import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy that refreshes the Auth token and re-stores the cookies on every
 * matched request, so Server Components always see a fresh session. Follows the
 * @supabase/ssr Next.js recipe. Do NOT run code between creating the client and
 * calling getClaims(), and always return the `supabaseResponse` unmodified.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  // Mock mode (local dev without Google): skip auth entirely.
  if (process.env.AUTH_MODE === "mock") return supabaseResponse;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          supabaseResponse = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            supabaseResponse.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // IMPORTANT: refresh the session. Do not remove.
  await supabase.auth.getClaims();

  return supabaseResponse;
}
