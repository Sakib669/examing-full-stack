import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "@/lib/api";
import { sha256Hex } from "@/lib/crypto";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export type MediaAssetView = {
  id: number;
  url: string;
  sha256Hash: string;
  status: "PENDING" | "ATTACHED" | "PURGED";
  storageKey: string;
  createdAt: Date;
};

async function ensureLocalDir() {
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function uploadMedia(file: File, batchId?: number | null): Promise<MediaAssetView> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new ApiError(400, "UNSUPPORTED_MEDIA", "Only PNG, JPEG, WebP and GIF images are allowed");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "FILE_TOO_LARGE", "Image must be 5 MB or smaller");
  }

  const input = Buffer.from(await file.arrayBuffer());
  let compressed: Buffer;
  try {
    compressed = await sharp(input, { limitInputPixels: 16_000_000 })
      .rotate()
      .resize({ width: 1400, height: 1400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
  } catch {
    throw new ApiError(400, "INVALID_IMAGE", "File is not a readable image");
  }

  const digest = sha256Hex(compressed);
  const storageKey = `examing/${digest}.webp`;

  const existing = await prisma.mediaAsset.findUnique({ where: { sha256Hash: digest } });
  if (existing && existing.status !== "PURGED") {
    return existing;
  }

  let url: string;
  if (env.CDN_UPLOAD_TOKEN && env.CDN_BASE_URL) {
    const target = `${env.CDN_BASE_URL.replace(/\/$/, "")}/${storageKey}`;
    const response = await fetch(target, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${env.CDN_UPLOAD_TOKEN}`,
        "Content-Type": "image/webp",
      },
      body: new Uint8Array(compressed),
    });
    if (!response.ok) {
      throw new ApiError(502, "CDN_UPLOAD_FAILED", "Media CDN rejected the upload");
    }
    url = target;
  } else {
    const dir = await ensureLocalDir();
    await writeFile(path.join(dir, `${digest}.webp`), compressed);
    url = `/uploads/${digest}.webp`;
  }

  if (existing) {
    return prisma.mediaAsset.update({
      where: { id: existing.id },
      data: { url, storageKey, status: "PENDING", batchId: batchId ?? existing.batchId },
    });
  }

  return prisma.mediaAsset.create({
    data: {
      sha256Hash: digest,
      url,
      storageKey,
      status: "PENDING",
      batchId: batchId ?? null,
    },
  });
}

export async function cleanupOrphanAssets(now = new Date()): Promise<{ purged: number }> {
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const orphans = await prisma.mediaAsset.findMany({
    where: { status: "PENDING", createdAt: { lt: cutoff } },
    select: { id: true, storageKey: true },
    take: 500,
  });

  for (const asset of orphans) {
    if (asset.storageKey.startsWith("examing/")) {
      const filename = asset.storageKey.slice("examing/".length);
      if (!filename.includes("/") && !filename.includes("..")) {
        const filePath = path.join(process.cwd(), "public", "uploads", filename);
        await unlink(filePath).catch(() => undefined);
      }
    }
  }

  if (orphans.length > 0) {
    await prisma.mediaAsset.updateMany({
      where: { id: { in: orphans.map((asset) => asset.id) } },
      data: { status: "PURGED" },
    });
  }

  return { purged: orphans.length };
}
