"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "@phosphor-icons/react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "দিনের থিমে যাও" : "রাতের থিমে যাও"}
      className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-chip"
    >
      {isDark ? <Sun size={22} weight="duotone" /> : <Moon size={22} weight="duotone" />}
    </button>
  );
}
