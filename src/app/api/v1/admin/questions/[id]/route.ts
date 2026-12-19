import { ApiError, jsonOk, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle, parsePositiveInt } from "@/lib/route";
import { getQuestionForAdmin, questionUpdateSchema, updateQuestion } from "@/services/admin";

export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const { id } = await context.params;
    const questionId = parsePositiveInt(id);
    if (!Number.isInteger(questionId)) {
      throw new ApiError(400, "INVALID_QUESTION_ID", "Question id is invalid");
    }
    const question = await getQuestionForAdmin(questionId);
    return jsonOk({ question }, { headers: { "Cache-Control": "no-store" } });
  });
}

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const actor = await requireAdmin(request, "write");
    const { id } = await context.params;
    const questionId = parsePositiveInt(id);
    if (!Number.isInteger(questionId)) {
      throw new ApiError(400, "INVALID_QUESTION_ID", "Question id is invalid");
    }
    const input = await readJson(request, questionUpdateSchema);
    const question = await updateQuestion(questionId, input, actor, request);
    return jsonOk({ question });
  });
}
