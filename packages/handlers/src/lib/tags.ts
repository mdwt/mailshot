import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  DeleteItemCommand,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { normalizeEmail, subscriberPK, PROFILE_SK, tagPK } from "@mailshot/shared";
import { createLogger } from "./logger.js";

const logger = createLogger("tags");
const dynamo = new DynamoDBClient({});

// ── Internals ──────────────────────────────────────────────────────────────

function normaliseTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = typeof raw === "string" ? raw.trim() : "";
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      out.push(tag);
    }
  }
  return out;
}

function requireTags(tags: string[]): string[] {
  const clean = normaliseTags(tags);
  if (clean.length === 0) {
    throw new Error("At least one tag is required");
  }
  return clean;
}

/** Returns the profile's current tags, or null when the profile does not exist. */
async function readCurrentTags(tableName: string, email: string): Promise<string[] | null> {
  const normalized = normalizeEmail(email);
  const result = await dynamo.send(
    new GetItemCommand({
      TableName: tableName,
      Key: marshall({ PK: subscriberPK(normalized), SK: PROFILE_SK }),
      ProjectionExpression: "#tags",
      ExpressionAttributeNames: { "#tags": "tags" },
    }),
  );
  if (!result.Item) return null;
  const item = unmarshall(result.Item);
  return Array.isArray(item.tags) ? (item.tags as string[]) : [];
}

async function requireCurrentTags(tableName: string, email: string): Promise<string[]> {
  const normalized = normalizeEmail(email);
  const current = await readCurrentTags(tableName, normalized);
  if (current === null) {
    throw new Error(`Subscriber not found: ${normalized}`);
  }
  return current;
}

interface TagDelta {
  toAdd: string[];
  toRemove: string[];
  finalTags: string[];
}

/**
 * Writes/deletes TAG#<tag> → SUB#<email> inverted-index rows for the delta
 * and stores the final tag list on the PROFILE item. Skips the PROFILE write
 * when nothing changed.
 */
async function applyTagDelta(tableName: string, email: string, delta: TagDelta): Promise<void> {
  const normalized = normalizeEmail(email);
  const { toAdd, toRemove, finalTags } = delta;
  if (toAdd.length === 0 && toRemove.length === 0) {
    logger.debug("No tag changes", { email: normalized });
    return;
  }

  const pk = subscriberPK(normalized);
  const now = new Date().toISOString();

  for (const tag of toAdd) {
    await dynamo.send(
      new PutItemCommand({
        TableName: tableName,
        Item: marshall({ PK: tagPK(tag), SK: pk, email: normalized, taggedAt: now }),
      }),
    );
  }

  for (const tag of toRemove) {
    await dynamo.send(
      new DeleteItemCommand({
        TableName: tableName,
        Key: marshall({ PK: tagPK(tag), SK: pk }),
      }),
    );
  }

  if (finalTags.length > 0) {
    await dynamo.send(
      new UpdateItemCommand({
        TableName: tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: "SET #tags = :tags, updatedAt = :now",
        ExpressionAttributeNames: { "#tags": "tags" },
        ExpressionAttributeValues: marshall({ ":tags": finalTags, ":now": now }),
      }),
    );
  } else {
    await dynamo.send(
      new UpdateItemCommand({
        TableName: tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: "REMOVE #tags SET updatedAt = :now",
        ExpressionAttributeNames: { "#tags": "tags" },
        ExpressionAttributeValues: marshall({ ":now": now }),
      }),
    );
  }

  logger.debug("Tags updated", {
    email: normalized,
    added: toAdd.length,
    removed: toRemove.length,
  });
}

// ── Table-scoped primitives ────────────────────────────────────────────────

/** Union `tags` into the subscriber's existing set. Returns the resulting set. */
export async function addSubscriberTags(
  tableName: string,
  email: string,
  tags: string[],
): Promise<string[]> {
  const normalized = normalizeEmail(email);
  const wanted = requireTags(tags);
  const current = await requireCurrentTags(tableName, normalized);
  const have = new Set(current);
  const toAdd = wanted.filter((t) => !have.has(t));
  const finalTags = [...current, ...toAdd];
  await applyTagDelta(tableName, normalized, { toAdd, toRemove: [], finalTags });
  return finalTags;
}

/** Remove `tags` from the subscriber's existing set. Returns the resulting set. */
export async function removeSubscriberTags(
  tableName: string,
  email: string,
  tags: string[],
): Promise<string[]> {
  const normalized = normalizeEmail(email);
  const unwanted = new Set(requireTags(tags));
  const current = await requireCurrentTags(tableName, normalized);
  const toRemove = current.filter((t) => unwanted.has(t));
  const finalTags = current.filter((t) => !unwanted.has(t));
  await applyTagDelta(tableName, normalized, { toAdd: [], toRemove, finalTags });
  return finalTags;
}

/**
 * Replace the subscriber's tag set with `newTags` (used by subscribe/upsert).
 * Tolerates a missing profile because it runs right after the PROFILE upsert.
 */
export async function syncTags(tableName: string, email: string, newTags: string[]): Promise<void> {
  const normalized = normalizeEmail(email);
  logger.debug("Syncing tags", { email: normalized, tagCount: newTags.length });
  const current = (await readCurrentTags(tableName, normalized)) ?? [];
  const desired = normaliseTags(newTags);
  const have = new Set(current);
  const want = new Set(desired);
  const toAdd = desired.filter((t) => !have.has(t));
  const toRemove = current.filter((t) => !want.has(t));
  await applyTagDelta(tableName, normalized, { toAdd, toRemove, finalTags: desired });
}
