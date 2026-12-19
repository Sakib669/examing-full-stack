import { getClientIp, jsonOk, readJson } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { handle } from "@/lib/route";
import { createReport, createReportSchema } from "@/services/reports";

export function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("reports", getClientIp(request), 5, 3600);
    const input = await readJson(request, createReportSchema);
    const report = await createReport(input);
    return jsonOk(report, { status: 201 });
  });
}
