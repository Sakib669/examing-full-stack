import { ApiError, getClientIp, jsonOk, parseQuery } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { handle, parsePositiveInt } from "@/lib/route";
import { getPracticePage, practiceQuerySchema } from "@/services/exam";

export function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const { id } = await context.params;
    const paperId = parsePositiveInt(id);
    if (!Number.isInteger(paperId)) {
      throw new ApiError(400, "INVALID_PAPER_ID", "Paper id is invalid");
    }
    await enforceRateLimit("practice", getClientIp(request), 60, 600);
    const query = parseQuery(request, practiceQuerySchema);
    const response = await getPracticePage(paperId, query);
    return jsonOk(response, { headers: { "Cache-Control": "no-store" } });
  });
}
