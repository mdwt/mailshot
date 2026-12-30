import type { AttributeValue } from "@aws-sdk/client-dynamodb";

export interface PageResult<T> {
  items: T[];
  nextCursor: string | null;
}

export interface OffsetPageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

/**
 * Encode a marshalled DynamoDB LastEvaluatedKey into an opaque base64url cursor.
 */
export function encodeCursor(key: Record<string, AttributeValue> | undefined): string | null {
  if (!key || Object.keys(key).length === 0) return null;
  return Buffer.from(JSON.stringify(key), "utf-8").toString("base64url");
}

/**
 * Safely decode a base64url cursor back into a DynamoDB ExclusiveStartKey.
 * Returns undefined on missing or malformed input.
 */
export function decodeCursor(
  cursor: string | undefined | null,
): Record<string, AttributeValue> | undefined {
  if (!cursor || typeof cursor !== "string") return undefined;
  if (!BASE64URL_RE.test(cursor)) return undefined;
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf-8");
    const parsed: unknown = JSON.parse(decoded);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return undefined;
    }
    const record = parsed as Record<string, unknown>;
    const entries = Object.entries(record);
    if (entries.length === 0) return undefined;
    for (const [, value] of entries) {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return undefined;
      }
    }
    return record as Record<string, AttributeValue>;
  } catch {
    return undefined;
  }
}

/** Clamp a requested page limit into [1, maxLimit]. */
export function clampLimit(
  limit: number | undefined,
  defaultLimit: number,
  maxLimit: number = 100,
): number {
  if (limit === undefined || !Number.isFinite(limit)) return defaultLimit;
  return Math.max(1, Math.min(Math.floor(limit), maxLimit));
}
