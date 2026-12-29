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
import { subscriberPK, PROFILE_SK, SUPPRESSION_SK } from "@mailshot/shared";
import type { SuppressionRecord } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";
import { type PageResult, clampLimit, decodeCursor, encodeCursor } from "./pagination.js";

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
    const result = await this.dynamo.send(
      new ScanCommand({
        TableName: this.config.tableName,
        FilterExpression: "SK = :sk",
        ExpressionAttributeValues: marshall({ ":sk": SUPPRESSION_SK }),
        Limit: Math.min(limit, 100) * 10,
      }),
    );

    return (result.Items ?? []).map((i) => unmarshall(i) as SuppressionRecord).slice(0, limit);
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

    const MAX_SCAN_PAGES = 15;
    const MAX_SCANNED_ITEMS = 1500;
    const SCAN_BATCH_SIZE = 100;

    let lastKey: Record<string, AttributeValue> | undefined = decodeCursor(options?.cursor);
    const collected: SuppressionRecord[] = [];
    let pages = 0;
    let scannedItems = 0;

    while (collected.length < limit && pages < MAX_SCAN_PAGES && scannedItems < MAX_SCANNED_ITEMS) {
      pages++;
      const scanLimit = Math.min(SCAN_BATCH_SIZE, MAX_SCANNED_ITEMS - scannedItems);
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.tableName,
          FilterExpression: "SK = :sk",
          ExpressionAttributeValues: marshall({ ":sk": SUPPRESSION_SK }),
          Limit: scanLimit,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      scannedItems += result.ScannedCount ?? scanLimit;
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
    const pk = subscriberPK(email);

    await this.dynamo.send(
      new DeleteItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: SUPPRESSION_SK }),
      }),
    );

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: "SET suppressed = :val, updatedAt = :now",
        ExpressionAttributeValues: marshall({
          ":val": false,
          ":now": new Date().toISOString(),
        }),
      }),
    );

    let sesCleared = false;
    try {
      await this.ses.send(new DeleteSuppressedDestinationCommand({ EmailAddress: email }));
      sesCleared = true;
    } catch {
      // Address may not be in SES suppression list or IAM may lack ses:DeleteSuppressedDestination
    }

    return { removed: true, sesCleared };
  }
}
