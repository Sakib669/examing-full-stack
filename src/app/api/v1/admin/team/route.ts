import { jsonOk, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/admin-auth";
import { handle } from "@/lib/route";
import {
  createTeamMember,
  listTeamMembers,
  teamCreateSchema,
  teamUpdateSchema,
  updateTeamMember,
} from "@/services/admin";

export function GET(request: Request) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const items = await listTeamMembers();
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const actor = await requireAdmin(request, "super");
    const input = await readJson(request, teamCreateSchema);
    const admin = await createTeamMember(input, actor, request);
    return jsonOk({ admin }, { status: 201 });
  });
}

export function PATCH(request: Request) {
  return handle(async () => {
    const actor = await requireAdmin(request, "super");
    const input = await readJson(request, teamUpdateSchema);
    const admin = await updateTeamMember(input, actor, request);
    return jsonOk({ admin });
  });
}
