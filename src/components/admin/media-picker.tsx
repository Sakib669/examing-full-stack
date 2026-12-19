"use client";

import { useRef, useState } from "react";
import { Images, Trash, UploadSimple, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type MediaAssetItem = {
  id: number;
  url: string;
  status: string;
  createdAt: string;
};

export function MediaPicker({
  value,
  onChange,
  label = "ছবি",
  disabled = false,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  label?: string;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [loadingGallery, setLoadingGallery] = useState(false);
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);

  async function uploadFile(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/v1/admin/media", { method: "POST", body: form });
      const payload = (await res.json().catch(() => ({}))) as {
        asset?: { url: string };
        error?: { message?: string };
      };
      if (!res.ok || !payload.asset?.url) {
        throw new Error(payload.error?.message ?? "ছবি আপলোড করা যায়নি");
      }
      onChange(payload.asset.url);
      toast.success("ছবি আপলোড ও কম্প্রেস সম্পন্ন");
      if (galleryOpen) {
        void loadGallery();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ছবি আপলোড ব্যর্থ");
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  }

  async function loadGallery() {
    setLoadingGallery(true);
    try {
      const res = await fetch("/api/v1/admin/media");
      const payload = (await res.json().catch(() => ({}))) as {
        items?: MediaAssetItem[];
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(payload.error?.message ?? "মিডিয়া তালিকা আনা যায়নি");
      }
      setAssets(payload.items ?? []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "মিডিয়া তালিকা আনা যায়নি");
    } finally {
      setLoadingGallery(false);
    }
  }

  function toggleGallery() {
    const next = !galleryOpen;
    setGalleryOpen(next);
    if (next) {
      void loadGallery();
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    if (disabled || uploading) return;
    const item = Array.from(event.clipboardData.items).find((entry) =>
      entry.type.startsWith("image/"),
    );
    const file = item?.getAsFile();
    if (file) {
      event.preventDefault();
      void uploadFile(file);
    }
  }

  return (
    <div
      onPaste={handlePaste}
      className="rounded-lg border border-line bg-surface-2 p-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted">{label}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            disabled={disabled || uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadFile(file);
            }}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
          >
            <UploadSimple size={14} />
            {uploading ? "আপলোড হচ্ছে..." : "আপলোড"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={toggleGallery}
          >
            <Images size={14} />
            গ্যালারি
          </Button>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onChange(null)}
              aria-label="ছবি সরিয়ে ফেলো"
            >
              <Trash size={14} />
            </Button>
          ) : null}
        </div>
      </div>

      {value ? (
        <div className="mt-2 flex items-center gap-2.5 rounded-md border border-line bg-surface p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt=""
            className="h-14 w-14 shrink-0 rounded border border-line bg-white object-contain"
            loading="lazy"
            decoding="async"
          />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">{value}</span>
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] text-muted">
          ছবি নেই — আপলোড করো, গ্যালারি থেকে বেছে নাও, অথবা এখানে Ctrl+V পেস্ট করো।
        </p>
      )}

      {galleryOpen ? (
        <div className="mt-2.5 rounded-lg border border-line bg-surface p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">মিডিয়া গ্যালারি</span>
            <button
              type="button"
              onClick={() => setGalleryOpen(false)}
              className="rounded p-1 text-muted hover:bg-surface-2 hover:text-ink"
              aria-label="গ্যালারি বন্ধ করো"
            >
              <X size={14} />
            </button>
          </div>
          {loadingGallery ? (
            <p className="text-xs text-muted">আনা হচ্ছে...</p>
          ) : assets.length === 0 ? (
            <p className="text-xs text-muted">এখনো কোনো ছবি আপলোড করা হয়নি।</p>
          ) : (
            <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
              {assets.map((asset) => {
                const selected = value === asset.url;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      onChange(asset.url);
                      setGalleryOpen(false);
                    }}
                    className={cn(
                      "group relative aspect-square overflow-hidden rounded-md border bg-white p-1 transition-colors",
                      selected ? "border-brand ring-2 ring-brand/40" : "border-line hover:border-brand",
                    )}
                    title={asset.url}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.url}
                      alt=""
                      className="h-full w-full object-contain"
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
