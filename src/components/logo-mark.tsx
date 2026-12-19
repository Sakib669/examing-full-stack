import { cn } from "@/lib/cn";

export function LogoMark({
  logoUrl,
  shortCode,
  nameBn,
  size = "md",
  className,
}: {
  logoUrl?: string | null;
  shortCode?: string | null;
  nameBn: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const box = size === "lg" ? "h-14 w-14" : "h-12 w-12";
  const monogram = (shortCode ?? nameBn.slice(0, 2)).slice(0, 4);

  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-[10px] border border-line bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]",
        box,
        className,
      )}
      aria-hidden="true"
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt=""
          width={size === "lg" ? 56 : 48}
          height={size === "lg" ? 56 : 48}
          className="h-full w-full object-contain p-1.5"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <span
          className={cn(
            "font-mono font-bold leading-none tracking-tight text-[#0F766E]",
            monogram.length <= 2 ? "text-[15px]" : monogram.length === 3 ? "text-[12px]" : "text-[10px]",
          )}
        >
          {monogram}
        </span>
      )}
    </span>
  );
}
