import { jsonOk, parseQuery } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle } from "@/lib/route";
import { auditLogQuerySchema, listAuditLogs } from "@/services/admin";

export function GET(request: Request) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const query = parseQuery(request, auditLogQuerySchema);
    const items = await listAuditLogs(query);
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}
