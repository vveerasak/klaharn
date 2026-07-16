/**
 * Client-readable auth mode. `NEXT_PUBLIC_AUTH_MODE=live` turns on real Supabase
 * Google OAuth; anything else (default) keeps the mock flow for local dev. Must
 * mirror the server-side `AUTH_MODE` (see lib/auth/current-user.ts): set both to
 * the same mode, or the client UI and the API will disagree about who's signed in.
 */
export const AUTH_LIVE = process.env.NEXT_PUBLIC_AUTH_MODE === "live";
