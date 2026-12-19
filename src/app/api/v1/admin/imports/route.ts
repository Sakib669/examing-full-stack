import { jsonOk, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle } from "@/lib/route";
import { importPaperSchema, listImportBatches, runImport } from "@/services/imports";

export function GET(request: Request) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const items = await listImportBatches();
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const actor = await requireAdmin(request, "write");
    const input = await readJson(request, importPaperSchema);
    const result = await runImport(input, actor, request);
    return jsonOk(result, { status: result.replayed ? 200 : 201 });
  });
}
