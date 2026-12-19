import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-14 border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold text-ink">Examing</span> — লগইন নেই, বিজ্ঞাপন নেই, স্ট্রিক নেই।
        </p>
        <div className="flex items-center gap-4">
          <Link href="/" className="underline-offset-4 hover:text-ink hover:underline">
            সব প্রতিষ্ঠান
          </Link>
          <Link href="/admin" className="underline-offset-4 hover:text-ink hover:underline">
            অ্যাডমিন
          </Link>
        </div>
      </div>
    </footer>
  );
}
