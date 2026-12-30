import { type LambdaClient, InvokeCommand, GetFunctionCommand } from "@aws-sdk/client-lambda";
import {
  type DynamoDBClient,
  QueryCommand,
  GetItemCommand,
  BatchGetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  type AttributeValue,
} from "@aws-sdk/client-dynamodb";
import {
  type SchedulerClient,
  CreateScheduleCommand,
  DeleteScheduleCommand,
} from "@aws-sdk/client-scheduler";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  BROADCAST_PK,
  broadcastSK,
  statsPK,
  STATS_COUNTERS_SK,
  emptyCounters,
} from "@mailshot/shared";
import type {
  BroadcastInput,
  BroadcastRecord,
  BroadcastResult,
  ScheduleBroadcastInput,
  SequenceStatsCounters,
} from "@mailshot/shared";
import type { MailshotAdminConfig } from "./config.js";
import { type PageResult, clampLimit, decodeCursor, encodeCursor } from "./pagination.js";

function matchesBroadcast(
  record: BroadcastRecord,
  query: string,
  status?: "sent" | "scheduled" | "cancelled" | "all",
): boolean {
  const effectiveStatus = record.status ?? "sent";
  if (status && status !== "all" && effectiveStatus !== status) {
    return false;
  }
  if (query) {
    const matchesQ =
      (record.broadcastId ?? "").toLowerCase().includes(query) ||
      (record.subject ?? "").toLowerCase().includes(query) ||
      (record.templateKey ?? "").toLowerCase().includes(query);
    if (!matchesQ) return false;
  }
  return true;
}

export type BroadcastWithStats = BroadcastRecord & SequenceStatsCounters;

const COUNTER_FIELDS = [
  "deliveryCount",
  "openCount",
  "clickCount",
  "bounceCount",
  "complaintCount",
  "replyCount",
  "unsubscribeCount",
] as const;

function pickCounters(item: Record<string, unknown>): SequenceStatsCounters {
  const out = emptyCounters();
  for (const field of COUNTER_FIELDS) {
    const val = item[field];
    if (typeof val === "number") {
      out[field] = val;
    }
  }
  return out;
}

function toScheduleExpression(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid scheduledAt timestamp: ${isoDate}`);
  }
  // EventBridge Scheduler at() requires yyyy-mm-ddThh:mm:ss without milliseconds or Z
  const stripped = d.toISOString().replace(/\.\d{3}Z$/, "");
  return `at(${stripped})`;
}

export class BroadcastsService {
  constructor(
    private readonly config: MailshotAdminConfig,
    private readonly dynamo: DynamoDBClient,
    private readonly lambda: LambdaClient,
    private readonly scheduler: SchedulerClient,
  ) {}

  async send(input: BroadcastInput): Promise<BroadcastResult> {
    const result = await this.lambda.send(
      new InvokeCommand({
        FunctionName: this.config.broadcastFnName,
        Payload: Buffer.from(JSON.stringify(input)),
      }),
    );

    const raw = result.Payload ? Buffer.from(result.Payload).toString("utf-8") : "{}";
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};

    if (result.FunctionError) {
      throw new Error(
        `BroadcastFn error: ${typeof body.errorMessage === "string" ? body.errorMessage : result.FunctionError}`,
      );
    }

    return body as unknown as BroadcastResult;
  }

  /**
   * Schedule a broadcast via AWS EventBridge Scheduler targeting BroadcastFn
   * and persist a `status: "scheduled"` record in DynamoDB.
   */
  async schedule(input: ScheduleBroadcastInput): Promise<{
    broadcastId: string;
    scheduleName: string;
    scheduledAt: string;
    audienceSize: number;
  }> {
    if (!this.config.schedulerRoleArn) {
      throw new Error(
        "SCHEDULER_ROLE_ARN is required to schedule broadcasts. Deploy the updated Mailshot CDK stack and set SCHEDULER_ROLE_ARN.",
      );
    }

    // Dry-run first to capture expected audience size
    const dryRun = await this.send({ ...input, dryRun: true });

    let targetArn = this.config.broadcastFnArn;
    if (!targetArn) {
      const fnInfo = await this.lambda.send(
        new GetFunctionCommand({ FunctionName: this.config.broadcastFnName }),
      );
      targetArn = fnInfo.Configuration?.FunctionArn;
    }
    if (!targetArn) {
      throw new Error(`Could not resolve ARN for BroadcastFn: ${this.config.broadcastFnName}`);
    }

    const scheduleName = `ms-${this.config.stackName}-${input.broadcastId}`
      .replace(/[^a-zA-Z0-9-_.]/g, "-")
      .slice(0, 64);

    const invokePayload: BroadcastInput = {
      broadcastId: input.broadcastId,
      templateKey: input.templateKey,
      subject: input.subject,
      sender: input.sender,
      ...(input.filters ? { filters: input.filters } : {}),
      scheduleName,
    };

    await this.scheduler.send(
      new CreateScheduleCommand({
        Name: scheduleName,
        ScheduleExpression: toScheduleExpression(input.scheduledAt),
        ScheduleExpressionTimezone: "UTC",
        FlexibleTimeWindow: { Mode: "OFF" },
        ActionAfterCompletion: "DELETE",
        Target: {
          Arn: targetArn,
          RoleArn: this.config.schedulerRoleArn,
          Input: JSON.stringify(invokePayload),
        },
      }),
    );

    const scheduledIso = new Date(input.scheduledAt).toISOString();
    await this.dynamo.send(
      new PutItemCommand({
        TableName: this.config.tableName,
        Item: marshall(
          {
            PK: BROADCAST_PK,
            SK: broadcastSK(scheduledIso, input.broadcastId),
            broadcastId: input.broadcastId,
            templateKey: input.templateKey,
            subject: input.subject,
            sender: input.sender,
            filters: input.filters,
            audienceSize: dryRun.audienceSize,
            sentAt: scheduledIso,
            scheduledAt: scheduledIso,
            scheduleName,
            status: "scheduled",
          },
          { removeUndefinedValues: true },
        ),
      }),
    );

    return {
      broadcastId: input.broadcastId,
      scheduleName,
      scheduledAt: scheduledIso,
      audienceSize: dryRun.audienceSize,
    };
  }

  async cancelScheduled(broadcastId: string): Promise<{ cancelled: true; broadcastId: string }> {
    const existing = await this.get(broadcastId);
    if (!existing) {
      throw new Error(`Broadcast not found: ${broadcastId}`);
    }
    if (existing.status !== "scheduled") {
      throw new Error(
        `Broadcast ${broadcastId} is not scheduled (status: ${existing.status ?? "sent"})`,
      );
    }

    if (existing.scheduleName) {
      try {
        await this.scheduler.send(new DeleteScheduleCommand({ Name: existing.scheduleName }));
      } catch (err) {
        const name = (err as { name?: string }).name;
        if (name !== "ResourceNotFoundException") {
          throw err;
        }
      }
    }

    try {
      await this.dynamo.send(
        new UpdateItemCommand({
          TableName: this.config.tableName,
          Key: marshall({ PK: BROADCAST_PK, SK: existing.SK }),
          UpdateExpression: "SET #status = :cancelled",
          ConditionExpression: "#status = :scheduled",
          ExpressionAttributeNames: { "#status": "status" },
          ExpressionAttributeValues: marshall({
            ":cancelled": "cancelled",
            ":scheduled": "scheduled",
          }),
        }),
      );
    } catch (err) {
      if ((err as { name?: string })?.name === "ConditionalCheckFailedException") {
        throw new Error(
          `Broadcast ${broadcastId} is no longer scheduled and could not be cancelled`,
          { cause: err },
        );
      }
      throw err;
    }

    return { cancelled: true, broadcastId };
  }

  async get(broadcastId: string): Promise<BroadcastWithStats | null> {
    let record: BroadcastRecord | null = null;
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const result = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          FilterExpression: "broadcastId = :bid",
          ExpressionAttributeValues: marshall({
            ":pk": BROADCAST_PK,
            ":bid": broadcastId,
          }),
          ScanIndexForward: false,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      const items = (result.Items ?? []).map((i) => unmarshall(i) as BroadcastRecord);
      if (items.length > 0) {
        record = items[0];
        break;
      }

      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    if (!record) return null;

    const countersRes = await this.dynamo.send(
      new GetItemCommand({
        TableName: this.config.tableName,
        Key: marshall({ PK: statsPK(broadcastId), SK: STATS_COUNTERS_SK }),
      }),
    );
    const counters = countersRes.Item
      ? pickCounters(unmarshall(countersRes.Item))
      : emptyCounters();
    return { ...record, ...counters };
  }

  async list(limit: number = 50): Promise<BroadcastWithStats[]> {
    const records: BroadcastRecord[] = [];
    let lastKey: Record<string, AttributeValue> | undefined;

    do {
      const remaining = limit - records.length;
      const result = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": BROADCAST_PK }),
          ScanIndexForward: false,
          Limit: Math.min(remaining, 100),
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      for (const item of result.Items ?? []) {
        records.push(unmarshall(item) as BroadcastRecord);
        if (records.length >= limit) break;
      }

      lastKey = result.LastEvaluatedKey;
    } while (lastKey && records.length < limit);

    if (records.length === 0) return [];

    const broadcastIds = records.map((r) => r.broadcastId).filter(Boolean);
    const countersMap = new Map<string, SequenceStatsCounters>();

    for (let i = 0; i < broadcastIds.length; i += 100) {
      const chunk = broadcastIds.slice(i, i + 100);
      const res = await this.dynamo.send(
        new BatchGetItemCommand({
          RequestItems: {
            [this.config.tableName]: {
              Keys: chunk.map((id) => marshall({ PK: statsPK(id), SK: STATS_COUNTERS_SK })),
            },
          },
        }),
      );
      for (const item of res.Responses?.[this.config.tableName] ?? []) {
        const u = unmarshall(item);
        if (typeof u.sequenceId === "string") {
          countersMap.set(u.sequenceId, pickCounters(u));
        }
      }
    }

    return records.map((r) => ({
      ...r,
      ...(countersMap.get(r.broadcastId) ?? emptyCounters()),
    }));
  }

  async listPage(options?: {
    limit?: number;
    cursor?: string;
    query?: string;
    status?: "sent" | "scheduled" | "cancelled" | "all";
  }): Promise<PageResult<BroadcastWithStats>> {
    const limit = clampLimit(options?.limit, 20, 100);
    const query = options?.query?.trim().toLowerCase() || "";
    const status = options?.status;
    const hasFilter = Boolean(query) || (Boolean(status) && status !== "all");

    const MAX_PAGES = 10;
    let lastKey: Record<string, AttributeValue> | undefined = decodeCursor(options?.cursor);
    const records: BroadcastRecord[] = [];
    let pages = 0;

    while (records.length < limit && pages < MAX_PAGES) {
      pages++;
      const remaining = limit - records.length;
      const queryLimit = hasFilter ? Math.min(Math.max(remaining * 2, 25), 100) : remaining;

      const result = await this.dynamo.send(
        new QueryCommand({
          TableName: this.config.tableName,
          KeyConditionExpression: "PK = :pk",
          ExpressionAttributeValues: marshall({ ":pk": BROADCAST_PK }),
          ScanIndexForward: false,
          Limit: queryLimit,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      const rawItems = result.Items ?? [];
      let reachedLimit = false;

      for (let idx = 0; idx < rawItems.length; idx++) {
        const raw = rawItems[idx];
        const record = unmarshall(raw) as BroadcastRecord;
        if (matchesBroadcast(record, query, status)) {
          records.push(record);
          if (records.length === limit) {
            if (idx < rawItems.length - 1) {
              const hasMoreMatchingInPage = rawItems
                .slice(idx + 1)
                .some((later) =>
                  matchesBroadcast(unmarshall(later) as BroadcastRecord, query, status),
                );
              lastKey =
                result.LastEvaluatedKey || hasMoreMatchingInPage
                  ? { PK: raw.PK, SK: raw.SK }
                  : undefined;
            } else {
              lastKey = result.LastEvaluatedKey;
            }
            reachedLimit = true;
            break;
          }
        }
      }

      if (reachedLimit) break;
      lastKey = result.LastEvaluatedKey;
      if (!lastKey) break;
    }

    if (records.length === 0) {
      return { items: [], nextCursor: encodeCursor(lastKey) };
    }

    const broadcastIds = [...new Set(records.map((r) => r.broadcastId).filter(Boolean))];
    const countersMap = new Map<string, SequenceStatsCounters>();

    for (let i = 0; i < broadcastIds.length; i += 100) {
      const chunk = broadcastIds.slice(i, i + 100);
      const res = await this.dynamo.send(
        new BatchGetItemCommand({
          RequestItems: {
            [this.config.tableName]: {
              Keys: chunk.map((id) => marshall({ PK: statsPK(id), SK: STATS_COUNTERS_SK })),
            },
          },
        }),
      );
      for (const item of res.Responses?.[this.config.tableName] ?? []) {
        const u = unmarshall(item);
        if (typeof u.sequenceId === "string") {
          countersMap.set(u.sequenceId, pickCounters(u));
        }
      }
    }

    return {
      items: records.map((r) => ({
        ...r,
        ...(countersMap.get(r.broadcastId) ?? emptyCounters()),
      })),
      nextCursor: encodeCursor(lastKey),
    };
  }
}
