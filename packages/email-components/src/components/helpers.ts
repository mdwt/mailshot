import type { EmailBrandTheme } from "@mailshot/shared";

export const MONO_FONT =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

export const CALLOUT_TONES = {
  neutral: { bg: "#f4f4f5", border: "#a1a1aa", title: "#18181b", badge: "#e4e4e7" },
  info: { bg: "#eff6ff", border: "#3b82f6", title: "#1e3a8a", badge: "#dbeafe" },
  tip: { bg: "#f5f3ff", border: "#8b5cf6", title: "#4c1d95", badge: "#ede9fe" },
  success: { bg: "#f0fdf4", border: "#22c55e", title: "#14532d", badge: "#dcfce7" },
  warning: { bg: "#fffbeb", border: "#f59e0b", title: "#78350f", badge: "#fef3c7" },
} as const;

export const CHANGELOG_CATEGORY_STYLES = {
  New: { bg: "#ecfdf5", color: "#065f46", border: "#a7f3d0" },
  Improved: { bg: "#eff6ff", color: "#1e40af", border: "#bfdbfe" },
  Fixed: { bg: "#f4f4f5", color: "#3f3f46", border: "#d4d4d8" },
} as const;

export function clampRadius(radius: number, max = 12): number {
  return Math.max(0, Math.min(radius, max));
}

export function innerRadius(radius: number): number {
  return Math.max(radius - 2, 4);
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  const safeSize = Math.max(1, size);
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    rows.push(items.slice(i, i + safeSize));
  }
  return rows;
}

export function buttonStyle(
  theme: EmailBrandTheme,
  variant: "primary" | "secondary" | "outline" | "inverted" = "primary",
  fullWidth = false,
) {
  const bg =
    variant === "primary"
      ? theme.accentColor
      : variant === "inverted"
        ? "#ffffff"
        : variant === "secondary"
          ? "#f4f4f5"
          : "transparent";

  const color =
    variant === "primary"
      ? theme.accentTextColor
      : variant === "inverted"
        ? "#18181b"
        : theme.textColor;

  const border =
    variant === "outline"
      ? `1px solid ${theme.borderColor}`
      : variant === "secondary"
        ? "1px solid #e4e4e7"
        : variant === "inverted"
          ? "1px solid #ffffff"
          : `1px solid ${theme.accentColor}`;

  return {
    backgroundColor: bg,
    color,
    border,
    borderRadius: `${clampRadius(theme.borderRadius)}px`,
    fontSize: "14px",
    fontWeight: 600,
    textDecoration: "none",
    padding: "11px 20px",
    display: fullWidth ? ("block" as const) : ("inline-block" as const),
    textAlign: "center" as const,
  };
}
