import { jsonOk } from "@/lib/api";
import { requireCronSecret } from "@/lib/cron";
import { handle } from "@/lib/route";
import { cleanupOrphanAssets } from "@/services/media";

export function GET(request: Request) {
  return handle(async () => {
    requireCronSecret(request);
    const result = await cleanupOrphanAssets();
    return jsonOk(result, { headers: { "Cache-Control": "no-store" } });
  });
}
