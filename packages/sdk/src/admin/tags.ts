import {
  type DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  DeleteItemCommand,
  ScanCommand,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { type LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";
import { normalizeEmail, subscriberPK, PROFILE_SK, TAG_PK_PREFIX, tagPK } from "@mailshot/shared";
import type { TagsAction, TagsInput, TagsResult } from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

export interface TagSummary {
  tag: string;
  count: number;
}

export async function syncSubscriberTagsDirect(
  dynamo: DynamoDBClient,
  tableName: string,
  email: string,
  desiredTags: string[],
): Promise<string[]> {
  const normalizedEmail = normalizeEmail(email);
  const pk = subscriberPK(normalizedEmail);
  const existingRes = await dynamo.send(
    new GetItemCommand({
      TableName: tableName,
      Key: marshall({ PK: pk, SK: PROFILE_SK }),
      ProjectionExpression: "#tags",
      ExpressionAttributeNames: { "#tags": "tags" },
    }),
  );
  const current: string[] =
    existingRes.Item && Array.isArray(unmarshall(existingRes.Item).tags)
      ? (unmarshall(existingRes.Item).tags as string[])
      : [];
  const desired = [...new Set(desiredTags.map((t) => t.trim()).filter(Boolean))];
  const have = new Set(current);
  const want = new Set(desired);
  const now = new Date().toISOString();

  for (const tag of desired.filter((t) => !have.has(t))) {
    await dynamo.send(
      new PutItemCommand({
        TableName: tableName,
        Item: marshall({ PK: tagPK(tag), SK: pk, email: normalizedEmail, taggedAt: now }),
      }),
    );
  }
  for (const tag of current.filter((t) => !want.has(t))) {
    await dynamo.send(
      new DeleteItemCommand({
        TableName: tableName,
        Key: marshall({ PK: tagPK(tag), SK: pk }),
      }),
    );
  }

  if (desired.length > 0) {
    await dynamo.send(
      new UpdateItemCommand({
        TableName: tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: "SET #tags = :tags, updatedAt = :now",
        ExpressionAttributeNames: { "#tags": "tags" },
        ExpressionAttributeValues: marshall({ ":tags": desired, ":now": now }),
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

  return desired;
}

export class TagsService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
    private readonly lambda: LambdaClient,
  ) {}

  /** Mutate tags via TagsFn Lambda (canonical write path). */
  async mutate(email: string, action: TagsAction, tags: string[]): Promise<TagsResult> {
    const payload: TagsInput = { email: normalizeEmail(email), action, tags };
    const res = await this.lambda.send(
      new InvokeCommand({
        FunctionName: this.config.tagsFnName,
        Payload: Buffer.from(JSON.stringify(payload)),
      }),
    );

    const decoded = res.Payload ? Buffer.from(res.Payload).toString("utf-8") : "{}";
    const parsed = decoded ? (JSON.parse(decoded) as Record<string, unknown>) : {};

    if (res.FunctionError) {
      throw new Error(
        `TagsFn error: ${typeof parsed.errorMessage === "string" ? parsed.errorMessage : res.FunctionError}`,
      );
    }

    return parsed as unknown as TagsResult;
  }

  /** Direct DynamoDB tag sync fallback (useful when updating tags offline/batch). */
  async syncDirect(email: string, desiredTags: string[]): Promise<string[]> {
    return syncSubscriberTagsDirect(this.dynamo, this.config.tableName, email, desiredTags);
  }

  /** Scan TAG# partitions to list all known tags with subscriber counts. */
  async listAll(): Promise<TagSummary[]> {
    const counts = new Map<string, number>();
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const res = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.tableName,
          FilterExpression: "begins_with(PK, :prefix)",
          ExpressionAttributeValues: marshall({ ":prefix": TAG_PK_PREFIX }),
          ProjectionExpression: "PK",
          ExclusiveStartKey: lastKey,
        }),
      );
      for (const item of res.Items ?? []) {
        const u = unmarshall(item);
        const pk = String(u.PK ?? "");
        if (pk.startsWith(TAG_PK_PREFIX)) {
          const tag = pk.slice(TAG_PK_PREFIX.length);
          counts.set(tag, (counts.get(tag) ?? 0) + 1);
        }
      }
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);

    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }
}
