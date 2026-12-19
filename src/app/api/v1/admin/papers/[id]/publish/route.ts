import { ApiError, jsonOk } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle, parsePositiveInt } from "@/lib/route";
import { publishPaper } from "@/services/admin";

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin(request, "write");
    const { id } = await context.params;
    const paperId = parsePositiveInt(id);
    if (!Number.isInteger(paperId)) {
      throw new ApiError(400, "INVALID_PAPER_ID", "Paper id is invalid");
    }
    const result = await publishPaper(paperId, actor, request);
    return jsonOk(result);
  });
}
