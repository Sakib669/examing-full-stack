import { jsonOk } from "@/lib/api";
import { requireCronSecret } from "@/lib/cron";
import { handle } from "@/lib/route";
import { flushDailyStats } from "@/services/stats";

export function GET(request: Request) {
  return handle(async () => {
    requireCronSecret(request);
    const items = await flushDailyStats();
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}
