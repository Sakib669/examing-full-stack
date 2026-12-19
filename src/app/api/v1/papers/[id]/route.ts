import { ApiError, jsonOk } from "@/lib/api";
import { handle, parsePositiveInt } from "@/lib/route";
import { getPaperMeta } from "@/services/institutions";

export function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await context.params;
    const paperId = parsePositiveInt(id);
    if (!Number.isInteger(paperId)) {
      throw new ApiError(400, "INVALID_PAPER_ID", "Paper id is invalid");
    }
    const meta = await getPaperMeta(paperId);
    return jsonOk(meta, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  });
}
