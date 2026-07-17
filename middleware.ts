import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Run on page routes only (refresh the session cookie for Server Components).
  // `/api/*` is excluded: every route handler already resolves the user via
  // `requireUserId()` (which verifies + refreshes the token itself), so running
  // the middleware there too is a redundant auth round-trip in live mode.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
