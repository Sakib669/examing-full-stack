const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBn(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => bnDigits[Number(digit)] ?? digit);
}

export function formatBnNumber(value: string | number | null | undefined, maxFractionDigits = 3): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return String(value);
  }
  const formatted = numeric.toLocaleString("en-US", { maximumFractionDigits: maxFractionDigits });
  return toBn(formatted);
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return toBn(`${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`);
}

export function formatDurationBn(startMs: number, endMs: number): string {
  const seconds = Math.max(0, Math.floor((endMs - startMs) / 1000));
  if (seconds < 60) return `${toBn(seconds)} সেকেন্ড`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest > 0 ? `${toBn(minutes)} মিনিট ${toBn(rest)} সেকেন্ড` : `${toBn(minutes)} মিনিট`;
}

export function formatDateTimeBn(input: string | number | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return toBn(formatted.replace(",", ""));
}
