import { ApiError, jsonOk } from "@/lib/api";
import { requireAdmin, writeAuditLog } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { handle } from "@/lib/route";
import { uploadMedia } from "@/services/media";

export function GET(request: Request) {
  return handle(async () => {
    await requireAdmin(request, "read");
    const items = await prisma.mediaAsset.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        url: true,
        sha256Hash: true,
        status: true,
        storageKey: true,
        createdAt: true,
      },
    });
    return jsonOk({ items }, { headers: { "Cache-Control": "no-store" } });
  });
}

export function POST(request: Request) {
  return handle(async () => {
    const actor = await requireAdmin(request, "write");
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "INVALID_FORM", "Send multipart form data with a file field");
    }
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "INVALID_FORM", "A file field is required");
    }
    const rawBatch = form.get("batchId");
    const batchId =
      typeof rawBatch === "string" && /^\d+$/.test(rawBatch) ? Number(rawBatch) : null;

    const asset = await uploadMedia(file, batchId);
    await writeAuditLog({
      adminUserId: actor.id,
      action: "CREATE",
      targetType: "MediaAsset",
      targetId: asset.id,
      afterJson: { url: asset.url, sha256Hash: asset.sha256Hash, status: asset.status },
      request,
    });
    return jsonOk({ asset }, { status: 201 });
  });
}
