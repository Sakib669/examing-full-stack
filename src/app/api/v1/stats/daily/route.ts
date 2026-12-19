import { getClientIp, jsonOk } from "@/lib/api";
import { handle } from "@/lib/route";
import { recordVisitAndReadDailyStats } from "@/services/stats";

export function GET(request: Request) {
  return handle(async () => {
    const stats = await recordVisitAndReadDailyStats(getClientIp(request));
    return jsonOk(stats, { headers: { "Cache-Control": "no-store" } });
  });
}
