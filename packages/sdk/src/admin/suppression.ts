import {
  type DynamoDBClient,
  GetItemCommand,
  ScanCommand,
  DeleteItemCommand,
  UpdateItemCommand,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { type SESv2Client, DeleteSuppressedDestinationCommand } from "@aws-sdk/client-sesv2";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { normalizeEmail, subscriberPK, PROFILE_SK, SUPPRESSION_SK } from "@mailshot/shared";
import type { SuppressionRecord } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";
import { type PageResult, clampLimit, decodeCursor, encodeCursor } from "./pagination.js";

function isAwsError(err: unknown, name: string): boolean {
  return typeof err === "object" && err !== null && (err as { name?: unknown }).name === name;
}

function matchesSuppression(record: SuppressionRecord, query: string, reason: string): boolean {
  if (reason && reason !== "all" && (record.reason ?? "").toLowerCase() !== reason) {
    return false;
  }
  if (query) {
    const email = (record.PK ?? "").replace(/^SUB#/, "").toLowerCase();
    const bounceType = (record.bounceType ?? "").toLowerCase();
    if (!email.includes(query) && !bounceType.includes(query)) {
      return false;
    }
  }
  return true;
}

export class SuppressionService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
    private readonly ses: SESv2Client,
  ) {}

  async list(limit: number = 50): Promise<SuppressionRecord[]> {
    const records: SuppressionRecord[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.tableName,
          FilterExpression: "SK = :sk",
          ExpressionAttributeValues: marshall({ ":sk": SUPPRESSION_SK }),
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      for (const item of result.Items ?? []) {
        records.push(unmarshall(item) as SuppressionRecord);
        if (records.length >= limit) {
          return records;
        }
      }

      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    return records;
  }

  async listPage(options?: {
    limit?: number;
    cursor?: string;
    query?: string;
    reason?: string;
  }): Promise<PageResult<SuppressionRecord>> {
    const limit = clampLimit(options?.limit, 25, 100);
    const query = options?.query?.trim().toLowerCase() || "";
    const reason = options?.reason?.trim().toLowerCase() || "";

    // Fast path: direct GetItem when searching an exact email without cursor
    if (query.includes("@") && !options?.cursor) {
      const res = await this.dynamo.send(
        new GetItemCommand({
          TableName: this.config.tableName,
          Key: marshall({ PK: subscriberPK(query), SK: SUPPRESSION_SK }),
        }),
      );
      if (res.Item) {
        const record = unmarshall(res.Item) as SuppressionRecord;
        if (!reason || reason === "all" || (record.reason ?? "").toLowerCase() === reason) {
          return { items: [record], nextCursor: null };
        }
      }
    }

    const MAX_SCAN_PAGES = 50;

    let lastKey: Record<string, AttributeValue> | undefined = decodeCursor(options?.cursor);
    const collected: SuppressionRecord[] = [];
    let pages = 0;

    while (collected.length < limit && pages < MAX_SCAN_PAGES) {
      pages++;
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.tableName,
          FilterExpression: "SK = :sk",
          ExpressionAttributeValues: marshall({ ":sk": SUPPRESSION_SK }),
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      const rawItems = result.Items ?? [];

      for (let idx = 0; idx < rawItems.length; idx++) {
        const raw = rawItems[idx];
        const record = unmarshall(raw) as SuppressionRecord;
        if (matchesSuppression(record, query, reason)) {
          collected.push(record);
          if (collected.length === limit) {
            let nextKey: Record<string, AttributeValue> | undefined;
            if (idx < rawItems.length - 1) {
              const hasMoreMatchingInPage = rawItems
                .slice(idx + 1)
                .some((later) =>
                  matchesSuppression(unmarshall(later) as SuppressionRecord, query, reason),
                );
              nextKey =
                result.LastEvaluatedKey || hasMoreMatchingInPage
                  ? { PK: raw.PK, SK: raw.SK }
                  : undefined;
            } else {
              nextKey = result.LastEvaluatedKey;
            }
            return { items: collected, nextCursor: encodeCursor(nextKey) };
          }
        }
      }

      lastKey = result.LastEvaluatedKey;
      if (!lastKey) break;
    }

    return { items: collected, nextCursor: encodeCursor(lastKey) };
  }

  /** Remove suppression from DynamoDB profile + record, and best-effort remove from SES account list. */
  async remove(email: string): Promise<{ removed: true; sesCleared: boolean }> {
    const normalizedEmail = normalizeEmail(email);
    const pk = subscriberPK(normalizedEmail);

    await this.dynamo.send(
      new DeleteItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: SUPPRESSION_SK }),
      }),
    );

    try {
      await this.dynamo.send(
        new UpdateItemCommand({
          TableName: this.config.tableName,
          Key: marshall({ PK: pk, SK: PROFILE_SK }),
          UpdateExpression: "SET suppressed = :val, updatedAt = :now",
          ExpressionAttributeValues: marshall({
            ":val": false,
            ":now": new Date().toISOString(),
          }),
          ConditionExpression: "attribute_exists(PK)",
        }),
      );
    } catch (err) {
      if (!isAwsError(err, "ConditionalCheckFailedException")) {
        throw err;
      }
    }

    let sesCleared = false;
    try {
      await this.ses.send(
        new DeleteSuppressedDestinationCommand({ EmailAddress: normalizedEmail }),
      );
      sesCleared = true;
    } catch (err) {
      if (!isAwsError(err, "NotFoundException")) {
        throw err;
      }
    }

    return { removed: true, sesCleared };
  }
}
