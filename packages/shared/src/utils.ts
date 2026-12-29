import type { WaitStep } from "./types.js";

/**
 * Fixed system columns on DynamoDB subscriber PROFILE items.
 * Everything else on a PROFILE item is a dynamic custom attribute.
 */
export const SYSTEM_KEYS = new Set<string>([
  "PK",
  "SK",
  "email",
  "firstName",
  "unsubscribed",
  "suppressed",
  "createdAt",
  "updatedAt",
  "tags",
]);

/**
 * Separate custom subscriber attributes from fixed system columns.
 */
export function extractAttributes(profile: Record<string, unknown>): Record<string, unknown> {
  const attrs: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(profile)) {
    if (!SYSTEM_KEYS.has(key)) {
      attrs[key] = value;
    }
  }
  return attrs;
}

/**
 * Convert kebab-case or snake_case identifier to PascalCase.
 */
export function pascalCase(id: string): string {
  return id
    .split(/[-_]/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join("");
}

/**
 * Convert PascalCase back to kebab-case.
 */
export function unpascalCase(pascal: string): string {
  return pascal
    .replace(/([A-Z])/g, (match, _p1, offset: number) => (offset === 0 ? match : `-${match}`))
    .toLowerCase();
}

/**
 * Canonical Step Functions state machine name for a sequence within a stack.
 */
export function sequenceStateMachineName(stackName: string, sequenceId: string): string {
  return `${stackName}-${pascalCase(sequenceId)}Sequence`;
}

/**
 * Convert a WaitStep into total seconds.
 */
export function durationToSeconds(wait: Pick<WaitStep, "days" | "hours" | "minutes">): number {
  return (wait.days ?? 0) * 86400 + (wait.hours ?? 0) * 3600 + (wait.minutes ?? 0) * 60;
}

/**
 * Convert total seconds into a compact WaitStep duration shape.
 */
export function secondsToDuration(secs: number): {
  days?: number;
  hours?: number;
  minutes?: number;
} {
  if (secs <= 0) return { minutes: 0 };

  const days = Math.floor(secs / 86400);
  const remainder = secs % 86400;
  const hours = Math.floor(remainder / 3600);
  const minutes = Math.floor((remainder % 3600) / 60);

  const result: { days?: number; hours?: number; minutes?: number } = {};
  if (days > 0) result.days = days;
  if (hours > 0) result.hours = hours;
  if (minutes > 0) result.minutes = minutes;
  return Object.keys(result).length > 0 ? result : { minutes: 0 };
}

/**
 * Lightweight HTML-to-plain-text fallback used when a template has no dedicated .txt file.
 */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(
      /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, text: string) => {
        const cleanText = text.replace(/<[^>]+>/g, "").trim();
        return cleanText && cleanText !== href ? `${cleanText} (${href})` : href;
      },
    )
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|header|footer)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<hr\s*\/?>/gi, "\n---\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
