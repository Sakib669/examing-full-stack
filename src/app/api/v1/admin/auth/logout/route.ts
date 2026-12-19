import { jsonOk } from "@/lib/api";
import { clearAdminCookieHeader } from "@/lib/admin-auth";

export function POST() {
  return jsonOk(
    { ok: true },
    { headers: { "Set-Cookie": clearAdminCookieHeader(), "Cache-Control": "no-store" } },
  );
}
