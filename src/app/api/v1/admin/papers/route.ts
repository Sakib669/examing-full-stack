import { jsonOk } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle } from "@/lib/route";
import { listAdminPapers } from "@/services/admin";

export function GET(request: Request) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const items = await listAdminPapers();
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}
