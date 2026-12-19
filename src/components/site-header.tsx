"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, ShieldCheck } from "@phosphor-icons/react";
import { ThemeToggle } from "@/components/theme-toggle";

const links = [
  { href: "/", label: "হোম", icon: House },
  { href: "/admin", label: "অ্যাডমিন", icon: ShieldCheck },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex min-h-12 items-center gap-2.5" aria-label="Examing হোম">
          <span className="grid h-10 w-10 place-items-center rounded-[10px] border border-line bg-surface font-mono text-sm font-semibold tracking-tight text-brand">
            Ex
          </span>
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight">Examing</span>
            <span className="block text-[11px] font-medium text-muted">ফ্রি এমসিকিউ প্রস্তুতি</span>
          </span>
        </Link>

        <nav className="flex items-center gap-1.5" aria-label="প্রধান মেনু">
          {links.map((link) => {
            const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
                  active ? "bg-brand-soft text-brand-strong" : "text-muted hover:bg-chip hover:text-ink"
                }`}
              >
                <Icon size={18} weight={active ? "fill" : "regular"} />
                <span className="hidden sm:inline">{link.label}</span>
              </Link>
            );
          })}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
