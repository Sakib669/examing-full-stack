import { getClientIp, jsonOk, readJson } from "@/lib/api";
import { adminCookieHeader } from "@/lib/admin-auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { handle } from "@/lib/route";
import { loginAdmin, loginSchema } from "@/services/admin";

export function POST(request: Request) {
  return handle(async () => {
    await enforceRateLimit("admin-login", getClientIp(request), 10, 600);
    const input = await readJson(request, loginSchema);
    const { token, admin } = await loginAdmin(input, request);
    return jsonOk(
      { admin },
      { headers: { "Set-Cookie": adminCookieHeader(token), "Cache-Control": "no-store" } },
    );
  });
}
