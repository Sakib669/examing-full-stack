import { z } from "zod";
import { ApiError, jsonOk, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle, parsePositiveInt } from "@/lib/route";
import { reportStatusSchema, updateReport } from "@/services/admin";

const bodySchema = z.object({ status: reportStatusSchema });

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin(request, "write");
    const { id } = await context.params;
    const reportId = parsePositiveInt(id);
    if (!Number.isInteger(reportId)) {
      throw new ApiError(400, "INVALID_REPORT_ID", "Report id is invalid");
    }
    const input = await readJson(request, bodySchema);
    const report = await updateReport(reportId, input.status, actor, request);
    return jsonOk({ report });
  });
}
