import { ok, route } from "@/lib/api/respond";
import { listCurrencies } from "@/lib/repositories/reference.repo";

/** GET /api/v1/currencies — active currency reference data. Cacheable. */
export const GET = route(async () => {
  const data = await listCurrencies();
  return ok(
    { data },
    { headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" } },
  );
});
