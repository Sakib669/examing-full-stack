import { z } from "zod";
import { ApiError, jsonOk, parseQuery } from "@/lib/api";
import { handle } from "@/lib/route";
import { getInstitutionTimeline } from "@/services/institutions";

const querySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  return handle(async () => {
    const { slug } = await context.params;
    const query = parseQuery(request, querySchema);
    const timeline = await getInstitutionTimeline(slug, query);
    if (!timeline) {
      throw new ApiError(404, "INSTITUTION_NOT_FOUND", "Institution was not found");
    }
    return jsonOk(timeline, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  });
}
