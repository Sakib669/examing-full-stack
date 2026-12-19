import { z } from "zod";
import { jsonOk, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle } from "@/lib/route";
import { listReports } from "@/services/admin";

const querySchema = z.object({
  status: z.enum(["OPEN", "RESOLVED", "DISMISSED"]).optional(),
});

export function GET(request: Request) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const query = parseQuery(request, querySchema);
    const items = await listReports(query.status);
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}
