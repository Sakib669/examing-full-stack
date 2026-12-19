import { z } from "zod";
import { jsonOk, parseQuery } from "@/lib/api";
import { handle } from "@/lib/route";
import { listInstitutionCards } from "@/services/institutions";

const querySchema = z.object({
  category: z.enum(["ADMISSION", "HSC"]).optional(),
});

export function GET(request: Request) {
  return handle(async () => {
    const query = parseQuery(request, querySchema);
    const items = await listInstitutionCards(query.category);
    return jsonOk(
      { items },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
    );
  });
}
