type DecimalLike = { toString(): string };

export function decimalToThousandths(value: DecimalLike | string | number | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const text = typeof value === "object" ? value.toString() : String(value);
  const numeric = Number(text);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.round(numeric * 1000);
}

export function fromThousandths(thousandths: number): number {
  return thousandths / 1000;
}

export function formatMark(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return String(value);
  }
  return numeric.toLocaleString("en-US", { maximumFractionDigits: 3 });
}
