import {
  type DynamoDBClient,
  QueryCommand,
  UpdateItemCommand,
  DeleteItemCommand,
  ScanCommand,
  BatchGetItemCommand,
  PutItemCommand,
  TransactWriteItemsCommand,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { type SFNClient, StopExecutionCommand } from "@aws-sdk/client-sfn";
import {
  subscriberPK,
  executionSK,
  tagPK,
  PROFILE_SK,
  EXEC_SK_PREFIX,
  SENT_SK_PREFIX,
  SUPPRESSION_SK,
  SYSTEM_KEYS,
} from "@mailshot/shared";
import type {
  ActiveExecution,
  SendLog,
  Subscriber,
  SubscriberProfile,
  SuppressionRecord,
} from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";

export interface SubscriberDetail {
  profile: SubscriberProfile | null;
  executions: ActiveExecution[];
  sendLog: SendLog[];
  suppression: SuppressionRecord | null;
}

export interface BulkImportResult {
  imported: number;
  failed: Array<{ email: string; error: string }>;
}

export class SubscribersService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
    private readonly sfn: SFNClient,
  ) {}

  async get(email: string): Promise<SubscriberDetail> {
    const pk = subscriberPK(email);
    const result = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.tableName,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: marshall({ ":pk": pk }),
      }),
    );

    const items = (result.Items ?? []).map((i) => unmarshall(i));
    const profile =
      (items.find((i) => i.SK === PROFILE_SK) as SubscriberProfile | undefined) ?? null;
    const executions = items.filter((i) =>
      String(i.SK).startsWith(EXEC_SK_PREFIX),
    ) as ActiveExecution[];
    const sendLog = (items.filter((i) => String(i.SK).startsWith(SENT_SK_PREFIX)) as SendLog[])
      .sort((a, b) => b.SK.localeCompare(a.SK))
      .slice(0, 50);
    const suppression =
      (items.find((i) => i.SK === SUPPRESSION_SK) as SuppressionRecord | undefined) ?? null;

    return { profile, executions, sendLog, suppression };
  }

  async list(
    status?: "active" | "unsubscribed" | "suppressed" | "all",
    limit: number = 50,
  ): Promise<SubscriberProfile[]> {
    const expressionValues: Record<string, unknown> = { ":sk": PROFILE_SK };
    let filterExpression = "SK = :sk";

    if (status === "active") {
      filterExpression = "SK = :sk AND unsubscribed = :false AND suppressed = :false";
      expressionValues[":false"] = false;
    } else if (status === "unsubscribed") {
      filterExpression = "SK = :sk AND unsubscribed = :true";
      expressionValues[":true"] = true;
    } else if (status === "suppressed") {
      filterExpression = "SK = :sk AND suppressed = :true";
      expressionValues[":true"] = true;
    }

    const profiles: SubscriberProfile[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.tableName,
          FilterExpression: filterExpression,
          ExpressionAttributeValues: marshall(expressionValues),
          Limit: Math.min(limit, 100) * 10,
          ExclusiveStartKey: lastKey,
        }),
      );
      for (const item of result.Items ?? []) {
        profiles.push(unmarshall(item) as SubscriberProfile);
        if (profiles.length >= limit) break;
      }
      lastKey = result.LastEvaluatedKey;
    } while (lastKey && profiles.length < limit);

    return profiles.slice(0, limit);
  }

  async listByTag(tag: string, limit: number = 100): Promise<SubscriberProfile[]> {
    const emails: string[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const res = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": tagPK(tag) }),
          ProjectionExpression: "email",
          Limit: limit - emails.length,
          ExclusiveStartKey: lastKey,
        }),
      );
      for (const item of res.Items ?? []) {
        const u = unmarshall(item);
        if (typeof u.email === "string") emails.push(u.email);
      }
      lastKey = res.LastEvaluatedKey;
    } while (lastKey && emails.length < limit);

    if (emails.length === 0) return [];

    const profiles: SubscriberProfile[] = [];
    for (let i = 0; i < emails.length; i += 100) {
      const chunk = emails.slice(i, i + 100);
      const res = await this.dynamo.send(
        new BatchGetItemCommand({
          RequestItems: {
            [this.config.tableName]: {
              Keys: chunk.map((email) => marshall({ PK: subscriberPK(email), SK: PROFILE_SK })),
            },
          },
        }),
      );
      for (const item of res.Responses?.[this.config.tableName] ?? []) {
        profiles.push(unmarshall(item) as SubscriberProfile);
      }
    }

    return profiles;
  }

  async upsert(subscriber: Subscriber): Promise<{ upserted: true }> {
    const now = new Date().toISOString();
    const pk = subscriberPK(subscriber.email);
    const expressionParts = ["email = :email", "firstName = :firstName", "updatedAt = :updatedAt"];
    const expressionValues: Record<string, unknown> = {
      ":email": subscriber.email,
      ":firstName": subscriber.firstName,
      ":updatedAt": now,
      ":createdAt": now,
      ":defaultFalse": false,
    };
    const expressionNames: Record<string, string> = {};

    for (const [key, value] of Object.entries(subscriber.attributes ?? {})) {
      if (SYSTEM_KEYS.has(key) || value === undefined) continue;
      const safe = key.replace(/[^a-zA-Z0-9_]/g, "_");
      expressionParts.push(`#attr_${safe} = :attr_${safe}`);
      expressionNames[`#attr_${safe}`] = key;
      expressionValues[`:attr_${safe}`] = value;
    }

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: `SET ${expressionParts.join(", ")}, createdAt = if_not_exists(createdAt, :createdAt), unsubscribed = if_not_exists(unsubscribed, :defaultFalse), suppressed = if_not_exists(suppressed, :defaultFalse)`,
        ExpressionAttributeValues: marshall(expressionValues),
        ...(Object.keys(expressionNames).length > 0
          ? { ExpressionAttributeNames: expressionNames }
          : {}),
      }),
    );

    if (subscriber.tags && subscriber.tags.length > 0) {
      const cleanTags = [...new Set(subscriber.tags.map((t) => t.trim()).filter(Boolean))];
      for (const tag of cleanTags) {
        await this.dynamo.send(
          new PutItemCommand({
            TableName: this.config.tableName,
            Item: marshall({ PK: tagPK(tag), SK: pk, email: subscriber.email, taggedAt: now }),
          }),
        );
      }
      await this.dynamo.send(
        new UpdateItemCommand({
          TableName: this.config.tableName,
          Key: marshall({ PK: pk, SK: PROFILE_SK }),
          UpdateExpression: "SET #tags = :tags, updatedAt = :now",
          ExpressionAttributeNames: { "#tags": "tags" },
          ExpressionAttributeValues: marshall({ ":tags": cleanTags, ":now": now }),
        }),
      );
    }

    return { upserted: true };
  }

  async bulkImport(subscribers: Subscriber[]): Promise<BulkImportResult> {
    let imported = 0;
    const failed: Array<{ email: string; error: string }> = [];

    for (const sub of subscribers) {
      const email = sub.email?.trim().toLowerCase();
      if (!email || !email.includes("@")) {
        failed.push({ email: sub.email ?? "", error: "Invalid email address" });
        continue;
      }
      try {
        await this.upsert({ ...sub, email, firstName: sub.firstName?.trim() ?? "" });
        imported++;
      } catch (err) {
        failed.push({
          email,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { imported, failed };
  }

  async update(email: string, attributes: Record<string, unknown>): Promise<{ updated: true }> {
    const parts: string[] = [];
    const values: Record<string, unknown> = { ":now": new Date().toISOString() };
    const names: Record<string, string> = {};

    for (const [key, value] of Object.entries(attributes)) {
      if (
        key === "PK" ||
        key === "SK" ||
        key === "email" ||
        key === "unsubscribed" ||
        key === "suppressed"
      ) {
        continue;
      }
      const safe = key.replace(/[^a-zA-Z0-9_]/g, "_");
      parts.push(`#attr_${safe} = :attr_${safe}`);
      names[`#attr_${safe}`] = key;
      values[`:attr_${safe}`] = value;
    }

    if (parts.length === 0) {
      return { updated: true };
    }

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: subscriberPK(email), SK: PROFILE_SK }),
        UpdateExpression: `SET ${parts.join(", ")}, updatedAt = :now`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: marshall(values),
        ConditionExpression: "attribute_exists(PK)",
      }),
    );

    return { updated: true };
  }

  async delete(email: string): Promise<{ deleted: true; itemCount: number }> {
    const pk = subscriberPK(email);

    const [mainItems, eventItems] = await Promise.all([
      this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": pk }),
        }),
      ),
      this.dynamo.send(
        new QueryCommand({
          TableName: this.config.eventsTableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": pk }),
          ProjectionExpression: "PK, SK",
        }),
      ),
    ]);

    const mainUnmarshalled = (mainItems.Items ?? []).map((i) => unmarshall(i));
    let deletedCount = 0;

    // Clean up inverted TAG# rows from profile
    const profile = mainUnmarshalled.find((i) => i.SK === PROFILE_SK);
    if (profile && Array.isArray(profile.tags)) {
      for (const tag of profile.tags as string[]) {
        await this.dynamo.send(
          new DeleteItemCommand({
            TableName: this.config.tableName,
            Key: marshall({ PK: tagPK(tag), SK: pk }),
          }),
        );
        deletedCount++;
      }
    }

    // Stop active executions & clean up inverted EXEC# rows
    for (const item of mainUnmarshalled) {
      if (String(item.SK).startsWith(EXEC_SK_PREFIX)) {
        if (typeof item.executionArn === "string") {
          try {
            await this.sfn.send(
              new StopExecutionCommand({
                executionArn: item.executionArn,
                cause: "Subscriber deleted",
              }),
            );
          } catch {
            // Execution may already be stopped
          }
        }
        if (typeof item.sequenceId === "string") {
          await this.dynamo.send(
            new DeleteItemCommand({
              TableName: this.config.tableName,
              Key: marshall({ PK: executionSK(item.sequenceId), SK: pk }),
            }),
          );
          deletedCount++;
        }
      }
    }

    // Delete subscriber-side main items
    for (const raw of mainItems.Items ?? []) {
      await this.dynamo.send(
        new DeleteItemCommand({
          TableName: this.config.tableName,
          Key: { PK: raw.PK, SK: raw.SK },
        }),
      );
      deletedCount++;
    }

    // Delete engagement events
    for (const raw of eventItems.Items ?? []) {
      await this.dynamo.send(
        new DeleteItemCommand({
          TableName: this.config.eventsTableName,
          Key: { PK: raw.PK, SK: raw.SK },
        }),
      );
      deletedCount++;
    }

    return { deleted: true, itemCount: deletedCount };
  }

  /**
   * Mark subscriber unsubscribed and stop active non-transactional executions
   * (cleaning both subscriber-side and sequence-side EXEC rows transactionally).
   */
  async unsubscribe(
    email: string,
    skipTransactional: boolean = true,
  ): Promise<{ unsubscribed: true; executionsStopped: number }> {
    const pk = subscriberPK(email);

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: "SET unsubscribed = :val, updatedAt = :now",
        ExpressionAttributeValues: marshall({
          ":val": true,
          ":now": new Date().toISOString(),
        }),
      }),
    );

    const execResult = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
        ExpressionAttributeValues: marshall({
          ":pk": pk,
          ":prefix": EXEC_SK_PREFIX,
        }),
      }),
    );

    const executions = (execResult.Items ?? []).map((i) => unmarshall(i) as ActiveExecution);
    let stopped = 0;

    for (const exec of executions) {
      if (skipTransactional && exec.transactional) {
        continue;
      }
      try {
        await this.sfn.send(
          new StopExecutionCommand({
            executionArn: exec.executionArn,
            cause: "Subscriber unsubscribed",
          }),
        );
      } catch {
        // Execution may already be stopped
      }
      await this.dynamo.send(
        new TransactWriteItemsCommand({
          TransactItems: [
            {
              Delete: {
                TableName: this.config.tableName,
                Key: marshall({ PK: pk, SK: exec.SK }),
              },
            },
            {
              Delete: {
                TableName: this.config.tableName,
                Key: marshall({ PK: executionSK(exec.sequenceId), SK: pk }),
              },
            },
          ],
        }),
      );
      stopped++;
    }

    return { unsubscribed: true, executionsStopped: stopped };
  }

  async resubscribe(email: string): Promise<{ resubscribed: true }> {
    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: subscriberPK(email), SK: PROFILE_SK }),
        UpdateExpression: "SET unsubscribed = :val, updatedAt = :now",
        ExpressionAttributeValues: marshall({
          ":val": false,
          ":now": new Date().toISOString(),
        }),
        ConditionExpression: "attribute_exists(PK)",
      }),
    );

    return { resubscribed: true };
  }
}
