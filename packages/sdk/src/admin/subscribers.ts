import { randomUUID } from "node:crypto";
import {
  type DynamoDBClient,
  GetItemCommand,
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
  normalizeEmail,
  subscriberPK,
  executionSK,
  eventSK,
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
import { type PageResult, clampLimit, decodeCursor, encodeCursor } from "./pagination.js";
import { syncSubscriberTagsDirect } from "./tags.js";

function isAwsError(err: unknown, name: string): boolean {
  return typeof err === "object" && err !== null && (err as { name?: unknown }).name === name;
}

function matchesSubscriberStatus(
  profile: SubscriberProfile,
  status?: "active" | "unsubscribed" | "suppressed" | "all",
): boolean {
  if (!status || status === "all") return true;
  if (status === "active") return !profile.unsubscribed && !profile.suppressed;
  if (status === "unsubscribed") return Boolean(profile.unsubscribed);
  if (status === "suppressed") return Boolean(profile.suppressed);
  return true;
}

function matchesSubscriberQuery(profile: SubscriberProfile, query: string): boolean {
  if (!query) return true;
  return (
    (profile.email ?? "").toLowerCase().includes(query) ||
    (profile.firstName ?? "").toLowerCase().includes(query)
  );
}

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
    const pk = subscriberPK(normalizeEmail(email));
    const items: Record<string, unknown>[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const result = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": pk }),
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      for (const raw of result.Items ?? []) {
        items.push(unmarshall(raw));
      }
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    const profile =
      (items.find((i) => i.SK === PROFILE_SK) as unknown as SubscriberProfile | undefined) ?? null;
    const executions = items.filter((i) =>
      String(i.SK).startsWith(EXEC_SK_PREFIX),
    ) as unknown as ActiveExecution[];
    const sendLog = (
      items.filter((i) => String(i.SK).startsWith(SENT_SK_PREFIX)) as unknown as SendLog[]
    )
      .sort((a, b) => b.SK.localeCompare(a.SK))
      .slice(0, 50);
    const suppression =
      (items.find((i) => i.SK === SUPPRESSION_SK) as unknown as SuppressionRecord | undefined) ??
      null;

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

  async listPage(options?: {
    status?: "active" | "unsubscribed" | "suppressed" | "all";
    tag?: string;
    query?: string;
    limit?: number;
    cursor?: string;
  }): Promise<PageResult<SubscriberProfile>> {
    const limit = clampLimit(options?.limit, 25, 100);
    const status = options?.status;
    const tag = options?.tag?.trim() || "";
    const query = options?.query?.trim().toLowerCase() || "";

    // Fast path: exact email lookup when searching an email without cursor or tag filter
    if (query.includes("@") && !options?.cursor && !tag) {
      const res = await this.dynamo.send(
        new GetItemCommand({
          TableName: this.config.tableName,
          Key: marshall({ PK: subscriberPK(query), SK: PROFILE_SK }),
        }),
      );
      if (res.Item) {
        const profile = unmarshall(res.Item) as SubscriberProfile;
        if (matchesSubscriberStatus(profile, status)) {
          return { items: [profile], nextCursor: null };
        }
      }
    }

    // Tag path: bounded query on TAG#<tag> + BatchGetItem profiles for the chunk
    if (tag) {
      const MAX_TAG_PAGES = 5;
      const hasExtraFilter = Boolean(query) || (Boolean(status) && status !== "all");
      let lastKey = decodeCursor(options?.cursor);
      const collected: SubscriberProfile[] = [];
      let pages = 0;

      while (collected.length < limit && pages < MAX_TAG_PAGES) {
        pages++;
        const remaining = limit - collected.length;
        const queryLimit = hasExtraFilter ? Math.min(Math.max(remaining * 2, 25), 100) : remaining;

        const res = await this.dynamo.send(
          new QueryCommand({
            TableName: this.config.tableName,
            KeyConditionExpression: "PK = :pk",
            ExpressionAttributeValues: marshall({ ":pk": tagPK(tag) }),
            ProjectionExpression: "PK, SK, email",
            Limit: queryLimit,
            ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
          }),
        );

        const tagRows: Array<{ email: string; key: Record<string, AttributeValue> }> = [];
        for (const raw of res.Items ?? []) {
          const u = unmarshall(raw);
          if (typeof u.email === "string" && raw.PK && raw.SK) {
            tagRows.push({ email: u.email, key: { PK: raw.PK, SK: raw.SK } });
          }
        }

        if (tagRows.length > 0) {
          const uniqueEmails = [...new Set(tagRows.map((r) => r.email))];
          const profileByPk = new Map<string, SubscriberProfile>();
          let pendingKeys: Record<string, AttributeValue>[] = uniqueEmails.map((email) =>
            marshall({ PK: subscriberPK(email), SK: PROFILE_SK }),
          );
          let attempts = 0;

          while (pendingKeys.length > 0 && attempts < 3) {
            attempts++;
            const batchRes = await this.dynamo.send(
              new BatchGetItemCommand({
                RequestItems: {
                  [this.config.tableName]: { Keys: pendingKeys },
                },
              }),
            );
            for (const item of batchRes.Responses?.[this.config.tableName] ?? []) {
              const profile = unmarshall(item) as SubscriberProfile;
              profileByPk.set(profile.PK, profile);
            }
            pendingKeys = batchRes.UnprocessedKeys?.[this.config.tableName]?.Keys ?? [];
          }

          for (let idx = 0; idx < tagRows.length; idx++) {
            const row = tagRows[idx];
            const profile = profileByPk.get(subscriberPK(row.email));
            if (
              profile &&
              matchesSubscriberStatus(profile, status) &&
              matchesSubscriberQuery(profile, query)
            ) {
              collected.push(profile);
              if (collected.length === limit) {
                let nextKey: Record<string, AttributeValue> | undefined;
                if (idx < tagRows.length - 1) {
                  const hasMoreMatchingInPage = tagRows.slice(idx + 1).some((laterRow) => {
                    const p = profileByPk.get(subscriberPK(laterRow.email));
                    return (
                      Boolean(p) &&
                      matchesSubscriberStatus(p!, status) &&
                      matchesSubscriberQuery(p!, query)
                    );
                  });
                  nextKey = res.LastEvaluatedKey || hasMoreMatchingInPage ? row.key : undefined;
                } else {
                  nextKey = res.LastEvaluatedKey;
                }
                return { items: collected, nextCursor: encodeCursor(nextKey) };
              }
            }
          }
        }

        lastKey = res.LastEvaluatedKey;
        if (!lastKey) break;
      }

      return { items: collected, nextCursor: encodeCursor(lastKey) };
    }

    // Default scan path: bounded scan across up to 15 pages / 1500 scanned items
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

    const MAX_SCAN_PAGES = 15;
    const MAX_SCANNED_ITEMS = 1500;
    const SCAN_BATCH_SIZE = 100;

    let lastKey = decodeCursor(options?.cursor);
    const collected: SubscriberProfile[] = [];
    let pages = 0;
    let scannedItems = 0;

    while (collected.length < limit && pages < MAX_SCAN_PAGES && scannedItems < MAX_SCANNED_ITEMS) {
      pages++;
      const scanLimit = Math.min(SCAN_BATCH_SIZE, MAX_SCANNED_ITEMS - scannedItems);
      const result = await this.dynamo.send(
        new ScanCommand({
          TableName: this.config.tableName,
          FilterExpression: filterExpression,
          ExpressionAttributeValues: marshall(expressionValues),
          Limit: scanLimit,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      scannedItems += result.ScannedCount ?? scanLimit;
      const rawItems = result.Items ?? [];

      for (let idx = 0; idx < rawItems.length; idx++) {
        const raw = rawItems[idx];
        const profile = unmarshall(raw) as SubscriberProfile;
        if (matchesSubscriberQuery(profile, query)) {
          collected.push(profile);
          if (collected.length === limit) {
            let nextKey: Record<string, AttributeValue> | undefined;
            if (idx < rawItems.length - 1) {
              const hasMoreMatchingInPage = rawItems
                .slice(idx + 1)
                .some((later) =>
                  matchesSubscriberQuery(unmarshall(later) as SubscriberProfile, query),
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

  async getSendLogPage(
    email: string,
    options?: { limit?: number; cursor?: string },
  ): Promise<PageResult<SendLog>> {
    const limit = clampLimit(options?.limit, 20, 100);
    const startKey = decodeCursor(options?.cursor);

    const res = await this.dynamo.send(
      new QueryCommand({
        TableName: this.config.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
        ExpressionAttributeValues: marshall({
          ":pk": subscriberPK(normalizeEmail(email)),
          ":prefix": SENT_SK_PREFIX,
        }),
        ScanIndexForward: false,
        Limit: limit,
        ...(startKey ? { ExclusiveStartKey: startKey } : {}),
      }),
    );

    return {
      items: (res.Items ?? []).map((i) => unmarshall(i) as SendLog),
      nextCursor: encodeCursor(res.LastEvaluatedKey),
    };
  }

  async upsert(subscriber: Subscriber): Promise<{ upserted: true }> {
    const now = new Date().toISOString();
    const email = normalizeEmail(subscriber.email);
    const pk = subscriberPK(email);
    const expressionParts = ["email = :email", "firstName = :firstName", "updatedAt = :updatedAt"];
    const expressionValues: Record<string, unknown> = {
      ":email": email,
      ":firstName": subscriber.firstName,
      ":updatedAt": now,
      ":createdAt": now,
      ":defaultFalse": false,
    };
    const expressionNames: Record<string, string> = {};

    let attrIdx = 0;
    for (const [key, value] of Object.entries(subscriber.attributes ?? {})) {
      if (SYSTEM_KEYS.has(key) || value === undefined) continue;
      const nameKey = `#attr_${attrIdx}`;
      const valKey = `:attr_${attrIdx}`;
      attrIdx++;
      expressionParts.push(`${nameKey} = ${valKey}`);
      expressionNames[nameKey] = key;
      expressionValues[valKey] = value;
    }

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: pk, SK: PROFILE_SK }),
        UpdateExpression: `SET ${expressionParts.join(", ")}, createdAt = if_not_exists(createdAt, :createdAt), unsubscribed = if_not_exists(unsubscribed, :defaultFalse), suppressed = if_not_exists(suppressed, :defaultFalse)`,
        ExpressionAttributeValues: marshall(expressionValues, { removeUndefinedValues: true }),
        ...(Object.keys(expressionNames).length > 0
          ? { ExpressionAttributeNames: expressionNames }
          : {}),
      }),
    );

    if (subscriber.tags !== undefined) {
      await syncSubscriberTagsDirect(this.dynamo, this.config.tableName, email, subscriber.tags);
    }

    return { upserted: true };
  }

  async bulkImport(subscribers: Subscriber[]): Promise<BulkImportResult> {
    let imported = 0;
    const failed: Array<{ email: string; error: string }> = [];

    for (const sub of subscribers) {
      const email = normalizeEmail(sub.email ?? "");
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
    const normalizedEmail = normalizeEmail(email);
    const parts: string[] = [];
    const values: Record<string, unknown> = { ":now": new Date().toISOString() };
    const names: Record<string, string> = {};

    let attrIdx = 0;
    for (const [key, value] of Object.entries(attributes)) {
      if ((SYSTEM_KEYS.has(key) && key !== "firstName") || value === undefined) {
        continue;
      }
      const nameKey = `#attr_${attrIdx}`;
      const valKey = `:attr_${attrIdx}`;
      attrIdx++;
      parts.push(`${nameKey} = ${valKey}`);
      names[nameKey] = key;
      values[valKey] = value;
    }

    if (parts.length === 0) {
      return { updated: true };
    }

    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: subscriberPK(normalizedEmail), SK: PROFILE_SK }),
        UpdateExpression: `SET ${parts.join(", ")}, updatedAt = :now`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: marshall(values, { removeUndefinedValues: true }),
        ConditionExpression: "attribute_exists(PK)",
      }),
    );

    return { updated: true };
  }

  async delete(email: string): Promise<{ deleted: true; itemCount: number }> {
    const pk = subscriberPK(normalizeEmail(email));

    const queryAll = async (
      tableName: string,
      projectionExpression?: string,
    ): Promise<Record<string, AttributeValue>[]> => {
      const rows: Record<string, AttributeValue>[] = [];
      let lastKey: Record<string, AttributeValue> | undefined;
      do {
        const res = await this.dynamo.send(
          new QueryCommand({
            TableName: tableName,
            KeyConditionExpression: "PK = :pk",
            ExpressionAttributeValues: marshall({ ":pk": pk }),
            ...(projectionExpression ? { ProjectionExpression: projectionExpression } : {}),
            ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
          }),
        );
        rows.push(...(res.Items ?? []));
        lastKey = res.LastEvaluatedKey;
      } while (lastKey);
      return rows;
    };

    const [mainRawItems, eventRawItems] = await Promise.all([
      queryAll(this.config.tableName),
      this.config.eventsTableName
        ? queryAll(this.config.eventsTableName, "PK, SK")
        : Promise.resolve([]),
    ]);

    const mainUnmarshalled = mainRawItems.map((i) => unmarshall(i));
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
          } catch (err) {
            if (!isAwsError(err, "ExecutionDoesNotExist")) {
              throw err;
            }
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
    for (const raw of mainRawItems) {
      await this.dynamo.send(
        new DeleteItemCommand({
          TableName: this.config.tableName,
          Key: { PK: raw.PK, SK: raw.SK },
        }),
      );
      deletedCount++;
    }

    // Delete engagement events
    for (const raw of eventRawItems) {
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
   * Mark subscriber unsubscribed, stop active non-transactional executions
   * (cleaning both subscriber-side and sequence-side EXEC rows transactionally),
   * and record an "unsubscribe" event in the events table.
   */
  async unsubscribe(
    email: string,
    skipTransactional: boolean = true,
  ): Promise<{ unsubscribed: true; executionsStopped: number }> {
    const normalizedEmail = normalizeEmail(email);
    const pk = subscriberPK(normalizedEmail);
    const now = new Date().toISOString();

    let profileExists = true;
    try {
      await this.dynamo.send(
        new UpdateItemCommand({
          TableName: this.config.tableName,
          Key: marshall({ PK: pk, SK: PROFILE_SK }),
          UpdateExpression: "SET unsubscribed = :val, updatedAt = :now",
          ExpressionAttributeValues: marshall({
            ":val": true,
            ":now": now,
          }),
          ConditionExpression: "attribute_exists(PK)",
        }),
      );
    } catch (err) {
      if (isAwsError(err, "ConditionalCheckFailedException")) {
        profileExists = false;
      } else {
        throw err;
      }
    }

    const executions: ActiveExecution[] = [];
    let lastExecKey: Record<string, AttributeValue> | undefined;
    do {
      const execResult = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
          ExpressionAttributeValues: marshall({
            ":pk": pk,
            ":prefix": EXEC_SK_PREFIX,
          }),
          ...(lastExecKey ? { ExclusiveStartKey: lastExecKey } : {}),
        }),
      );
      for (const raw of execResult.Items ?? []) {
        executions.push(unmarshall(raw) as ActiveExecution);
      }
      lastExecKey = execResult.LastEvaluatedKey;
    } while (lastExecKey);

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
      } catch (err) {
        if (!isAwsError(err, "ExecutionDoesNotExist")) {
          throw err;
        }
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

    if (this.config.eventsTableName && (profileExists || stopped > 0)) {
      const suffix = randomUUID().slice(0, 8);
      const ttl = Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60;
      await this.dynamo.send(
        new PutItemCommand({
          TableName: this.config.eventsTableName,
          Item: marshall({
            PK: pk,
            SK: eventSK(now, "unsubscribe", suffix),
            eventType: "unsubscribe",
            templateKey: "unsubscribe",
            sequenceId: "studio",
            subject: "Unsubscribed via Studio",
            sesMessageId: "studio-unsubscribe",
            timestamp: now,
            ttl,
          }),
        }),
      );
    }

    return { unsubscribed: true, executionsStopped: stopped };
  }

  async resubscribe(email: string): Promise<{ resubscribed: true }> {
    await this.dynamo.send(
      new UpdateItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: subscriberPK(normalizeEmail(email)), SK: PROFILE_SK }),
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
