import { ApiError, getClientIp, jsonOk, readJson } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { handle, parsePositiveInt } from "@/lib/route";
import { startAttempt, startAttemptSchema } from "@/services/exam";

export function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handle(async () => {
    const { id } = await context.params;
    const paperId = parsePositiveInt(id);
    if (!Number.isInteger(paperId)) {
      throw new ApiError(400, "INVALID_PAPER_ID", "Paper id is invalid");
    }
    await enforceRateLimit("start", getClientIp(request), 30, 600);
    const input = await readJson(request, startAttemptSchema);
    const response = await startAttempt(paperId, input);
    return jsonOk(response, { headers: { "Cache-Control": "no-store" } });
  });
}
