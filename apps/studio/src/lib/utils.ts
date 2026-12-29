import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const numberFormatter = new Intl.NumberFormat("en-US");
const compactNumberFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function formatNumber(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0";
  }
  if (compact && Math.abs(value) >= 10_000) {
    return compactNumberFormatter.format(value);
  }
  return numberFormatter.format(value);
}

export function formatPercent(
  value: number | null | undefined,
  options?: { decimals?: number; isRatio?: boolean },
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0%";
  }
  const decimals = options?.decimals ?? 1;
  const pct = options?.isRatio ? value * 100 : value;
  return `${pct.toFixed(decimals)}%`;
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const dateOnlyFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatDateTime(
  input: string | number | Date | null | undefined,
  options?: { includeTime?: boolean },
): string {
  if (!input) return "—";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return options?.includeTime === false
    ? dateOnlyFormatter.format(date)
    : dateTimeFormatter.format(date);
}

const rtf = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

export function formatRelativeTime(input: string | number | Date | null | undefined): string {
  if (!input) return "—";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";

  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);

  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(diffSeconds / 3600), "hour");
  if (abs < 2_592_000) return rtf.format(Math.round(diffSeconds / 86_400), "day");
  if (abs < 31_536_000) return rtf.format(Math.round(diffSeconds / 2_592_000), "month");
  return rtf.format(Math.round(diffSeconds / 31_536_000), "year");
}
