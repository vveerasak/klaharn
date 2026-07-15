import { ok, route } from "@/lib/api/respond";
import { COUNTRIES } from "@/lib/countries";

/** GET /api/v1/countries — static country reference list. Cacheable. */
export const GET = route(async () => {
  return ok(
    { data: COUNTRIES },
    { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
  );
});
