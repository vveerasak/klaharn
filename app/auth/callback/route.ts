import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureProfile } from "@/lib/repositories/reference.repo";

/**
 * OAuth (PKCE) redirect target. Exchanges the `code` for a session, bootstraps a
 * profile row keyed by the auth user id on first login, then forwards the user:
 * to onboarding if their profile still needs a home country, else to `next`.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  let next = searchParams.get("next") ?? "/trips";
  if (!next.startsWith("/")) next = "/trips";

  if (!code) return NextResponse.redirect(`${origin}/login?error=missing_code`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=auth`);

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  let needsOnboarding = false;
  if (claims?.sub) {
    const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
    const displayName =
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      (typeof claims.email === "string" && claims.email.split("@")[0]) ||
      "เพื่อน";
    const profile = await ensureProfile({
      id: claims.sub,
      displayName,
      email: typeof claims.email === "string" ? claims.email : null,
    });
    needsOnboarding = !profile.countryCode;
  }

  const dest = needsOnboarding ? `/onboarding?next=${encodeURIComponent(next)}` : next;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";
  if (isLocal) return NextResponse.redirect(`${origin}${dest}`);
  if (forwardedHost) return NextResponse.redirect(`https://${forwardedHost}${dest}`);
  return NextResponse.redirect(`${origin}${dest}`);
}
