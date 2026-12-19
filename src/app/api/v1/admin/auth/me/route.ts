import { jsonOk } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle } from "@/lib/route";

export function GET(request: Request) {
  return handle(async () => {
    const admin = await requireAdmin(request, "read");
    return jsonOk({ admin }, { headers: { "Cache-Control": "no-store" } });
  });
}
