import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  QueryCommand,
  ScanCommand,
  BatchGetItemCommand,
  TransactWriteItemsCommand,
} from "@aws-sdk/client-dynamodb";
import type { AttributeValue } from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import {
  subscriberPK,
  PROFILE_SK,
  executionSK,
  sentSK,
  SUPPRESSION_SK,
  EXEC_SK_PREFIX,
  SENT_SK_PREFIX,
  tagPK,
  BROADCAST_PK,
  broadcastSK,
  statsPK,
  STATS_COUNTERS_SK,
  SYSTEM_KEYS,
  extractAttributes,
} from "@mailshot/shared";
import type {
  Subscriber,
  SubscriberProfile,
  ActiveExecution,
  SendLog,
  TagItem,
  SenderConfig,
  BroadcastFilters,
  BroadcastStatus,
} from "@mailshot/shared";
import { createLogger } from "./logger.js";
import { syncTags } from "./tags.js";

export { SYSTEM_KEYS, extractAttributes };

const logger = createLogger("dynamo-client");
const dynamo = new DynamoDBClient({});

// ── Subscriber profile ──────────────────────────────────────────────────────

export async function getSubscriberProfile(
  tableName: string,
  email: string,
): Promise<SubscriberProfile | null> {
  logger.debug("Getting subscriber profile", { email });
  const result = await dynamo.send(
    new GetItemCommand({
      TableName: tableName,
      Key: marshall({ PK: subscriberPK(email), SK: PROFILE_SK }),
    }),
  );
  const profile = result.Item ? (unmarshall(result.Item) as SubscriberProfile) : null;
  logger.debug("Subscriber profile result", {
    email,
    found: !!profile,
    unsubscribed: profile?.unsubscribed,
    suppressed: profile?.suppressed,
  });
  return profile;
}

export async function upsertSubscriberProfile(
  tableName: string,
  subscriber: Subscriber,
): Promise<void> {
  const now = new Date().toISOString();
  const pk = subscriberPK(subscriber.email);
  const rawAttrs = subscriber.attributes ?? {};
  // Filter out system keys to avoid duplicate paths in the UpdateExpression
  const attrs: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawAttrs)) {
    if (!SYSTEM_KEYS.has(key)) {
      attrs[key] = value;
    }
  }

  logger.info("Upserting subscriber profile", {
    email: subscriber.email,
    firstName: subscriber.firstName,
    attributeCount: Object.keys(attrs).length,
  });

  // Build SET expressions - never overwrite unsubscribed or suppressed
  const expressionParts = ["email = :email", "firstName = :firstName", "updatedAt = :updatedAt"];
  const expressionValues: Record<string, unknown> = {
    ":email": subscriber.email,
    ":firstName": subscriber.firstName,
    ":updatedAt": now,
    ":createdAt": now,
    ":defaultFalse": false,
  };

  const expressionNames: Record<string, string> = {};

  // Write each attribute as a top-level column
  for (const [key, value] of Object.entries(attrs)) {
    expressionParts.push(`#attr_${key} = :attr_${key}`);
    expressionNames[`#attr_${key}`] = key;
    expressionValues[`:attr_${key}`] = value;
  }

  await dynamo.send(
    new UpdateItemCommand({
      TableName: tableName,
      Key: marshall({ PK: pk, SK: PROFILE_SK }),
      UpdateExpression: `SET ${expressionParts.join(", ")}, createdAt = if_not_exists(createdAt, :createdAt), unsubscribed = if_not_exists(unsubscribed, :defaultFalse), suppressed = if_not_exists(suppressed, :defaultFalse)`,
      ExpressionAttributeValues: marshall(expressionValues),
      ...(Object.keys(expressionNames).length > 0
        ? { ExpressionAttributeNames: expressionNames }
        : {}),
    }),
  );

  // Sync tags if provided
  if (subscriber.tags && subscriber.tags.length > 0) {
    await syncTags(tableName, subscriber.email, subscriber.tags);
  }
}

// ── Active executions ───────────────────────────────────────────────────────

export async function getExecution(
  tableName: string,
  email: string,
  sequenceId: string,
): Promise<ActiveExecution | null> {
  logger.debug("Getting execution", { email, sequenceId });
  const result = await dynamo.send(
    new GetItemCommand({
      TableName: tableName,
      Key: marshall({
        PK: subscriberPK(email),
        SK: executionSK(sequenceId),
      }),
    }),
  );
  return result.Item ? (unmarshall(result.Item) as ActiveExecution) : null;
}

export async function putExecution(
  tableName: string,
  email: string,
  sequenceId: string,
  executionArn: string,
  transactional: boolean,
): Promise<void> {
  logger.info("Storing execution", { email, sequenceId, executionArn, transactional });
  const startedAt = new Date().toISOString();
  await dynamo.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        // Subscriber-side row: "what sequences is alice in?"
        {
          Put: {
            TableName: tableName,
            Item: marshall({
              PK: subscriberPK(email),
              SK: executionSK(sequenceId),
              executionArn,
              sequenceId,
              startedAt,
              transactional,
            }),
          },
        },
        // Inverted sequence-side row: "who is in sequence onboarding?"
        {
          Put: {
            TableName: tableName,
            Item: marshall({
              PK: executionSK(sequenceId),
              SK: subscriberPK(email),
              email,
              executionArn,
              startedAt,
              transactional,
            }),
          },
        },
      ],
    }),
  );
}

export async function deleteExecution(
  tableName: string,
  email: string,
  sequenceId: string,
): Promise<void> {
  logger.info("Deleting execution", { email, sequenceId });
  await dynamo.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        {
          Delete: {
            TableName: tableName,
            Key: marshall({
              PK: subscriberPK(email),
              SK: executionSK(sequenceId),
            }),
          },
        },
        {
          Delete: {
            TableName: tableName,
            Key: marshall({
              PK: executionSK(sequenceId),
              SK: subscriberPK(email),
            }),
          },
        },
      ],
    }),
  );
}

export async function getAllExecutions(
  tableName: string,
  email: string,
): Promise<ActiveExecution[]> {
  logger.debug("Querying all executions", { email });
  const result = await dynamo.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
      ExpressionAttributeValues: marshall({
        ":pk": subscriberPK(email),
        ":prefix": EXEC_SK_PREFIX,
      }),
    }),
  );
  const executions = (result.Items ?? []).map((item) => unmarshall(item) as ActiveExecution);
  logger.debug("Found executions", { email, count: executions.length });
  return executions;
}

// ── Send log ────────────────────────────────────────────────────────────────

export async function writeSendLog(
  tableName: string,
  email: string,
  log: Omit<SendLog, "PK" | "SK" | "ttl">,
  ttlDays?: number,
): Promise<void> {
  const now = new Date();
  const ttl = ttlDays ? Math.floor(now.getTime() / 1000) + ttlDays * 86400 : undefined;
  logger.info("Writing send log", {
    email,
    templateKey: log.templateKey,
    sequenceId: log.sequenceId,
    sesMessageId: log.sesMessageId,
  });
  await dynamo.send(
    new PutItemCommand({
      TableName: tableName,
      Item: marshall(
        {
          PK: subscriberPK(email),
          SK: sentSK(now.toISOString()),
          ...log,
          ...(ttl !== undefined ? { ttl } : {}),
        },
        { removeUndefinedValues: true },
      ),
    }),
  );
}

export async function getSendLogByMessageId(
  tableName: string,
  email: string,
  sesMessageId: string,
): Promise<SendLog | null> {
  logger.debug("Querying send log by message ID", { email, sesMessageId });
  const result = await dynamo.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
      FilterExpression: "sesMessageId = :msgId",
      ExpressionAttributeValues: marshall({
        ":pk": subscriberPK(email),
        ":prefix": SENT_SK_PREFIX,
        ":msgId": sesMessageId,
      }),
      Limit: 1,
    }),
  );
  if (result.Items && result.Items.length > 0) {
    return unmarshall(result.Items[0]) as SendLog;
  }
  return null;
}

export async function hasBeenSent(
  tableName: string,
  email: string,
  templateKey: string,
): Promise<boolean> {
  logger.debug("Checking if template has been sent", { email, templateKey });
  const result = await dynamo.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
      FilterExpression: "templateKey = :templateKey",
      ExpressionAttributeValues: marshall({
        ":pk": subscriberPK(email),
        ":prefix": SENT_SK_PREFIX,
        ":templateKey": templateKey,
      }),
      Limit: 1,
    }),
  );
  const sent = (result.Count ?? 0) > 0;
  logger.debug("Has been sent result", { email, templateKey, sent });
  return sent;
}

// ── Suppression ─────────────────────────────────────────────────────────────

export async function writeSuppression(
  tableName: string,
  email: string,
  reason: "bounce" | "complaint",
  bounceType: string | undefined,
  sesNotificationId: string,
): Promise<void> {
  logger.warn("Writing suppression record", { email, reason, bounceType, sesNotificationId });
  await dynamo.send(
    new PutItemCommand({
      TableName: tableName,
      Item: marshall({
        PK: subscriberPK(email),
        SK: SUPPRESSION_SK,
        reason,
        ...(bounceType ? { bounceType } : {}),
        sesNotificationId,
        recordedAt: new Date().toISOString(),
      }),
    }),
  );
}

export async function setProfileFlag(
  tableName: string,
  email: string,
  flag: "unsubscribed" | "suppressed",
): Promise<void> {
  logger.warn("Setting profile flag", { email, flag });
  await dynamo.send(
    new UpdateItemCommand({
      TableName: tableName,
      Key: marshall({ PK: subscriberPK(email), SK: PROFILE_SK }),
      UpdateExpression: `SET #flag = :val, updatedAt = :now`,
      ExpressionAttributeNames: { "#flag": flag },
      ExpressionAttributeValues: marshall({
        ":val": true,
        ":now": new Date().toISOString(),
      }),
    }),
  );
}

// ── Tags (inverted index) ──────────────────────────────────────────────────

// Tag mutations live in ./tags.ts; re-exported here for backwards compatibility.
export { syncTags } from "./tags.js";

export async function getSubscriberEmailsByTag(tableName: string, tag: string): Promise<string[]> {
  logger.debug("Querying subscribers by tag", { tag });
  const emails: string[] = [];
  let lastKey: Record<string, AttributeValue> | undefined;

  do {
    const result = await dynamo.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: marshall({ ":pk": tagPK(tag) }),
        ProjectionExpression: "email",
        ExclusiveStartKey: lastKey,
      }),
    );
    for (const item of result.Items ?? []) {
      const record = unmarshall(item) as TagItem;
      emails.push(record.email);
    }
    lastKey = result.LastEvaluatedKey;
  } while (lastKey);

  logger.debug("Subscribers found for tag", { tag, count: emails.length });
  return emails;
}

export async function batchGetSubscriberProfiles(
  tableName: string,
  emails: string[],
): Promise<SubscriberProfile[]> {
  if (emails.length === 0) return [];

  const profiles: SubscriberProfile[] = [];
  // DynamoDB BatchGetItem supports max 100 keys per request
  const batchSize = 100;

  for (let i = 0; i < emails.length; i += batchSize) {
    const batch = emails.slice(i, i + batchSize);
    const keys = batch.map((email) => marshall({ PK: subscriberPK(email), SK: PROFILE_SK }));

    const result = await dynamo.send(
      new BatchGetItemCommand({
        RequestItems: {
          [tableName]: { Keys: keys },
        },
      }),
    );

    for (const item of result.Responses?.[tableName] ?? []) {
      profiles.push(unmarshall(item) as SubscriberProfile);
    }
  }

  return profiles;
}

export async function scanActiveSubscribers(
  tableName: string,
  attributeFilters?: Record<string, unknown>,
): Promise<SubscriberProfile[]> {
  logger.debug("Scanning active subscribers", { attributeFilters });
  const subscribers: SubscriberProfile[] = [];
  let lastKey: Record<string, AttributeValue> | undefined;

  // Build filter expression
  const filterParts = ["SK = :sk", "unsubscribed = :false", "suppressed = :false"];
  const expressionValues: Record<string, unknown> = {
    ":sk": PROFILE_SK,
    ":false": false,
  };
  const expressionNames: Record<string, string> = {};

  if (attributeFilters) {
    for (const [key, value] of Object.entries(attributeFilters)) {
      const safeKey = key.replace(/[^a-zA-Z0-9]/g, "_");
      filterParts.push(`#flt_${safeKey} = :flt_${safeKey}`);
      expressionNames[`#flt_${safeKey}`] = key;
      expressionValues[`:flt_${safeKey}`] = value;
    }
  }

  do {
    const result = await dynamo.send(
      new ScanCommand({
        TableName: tableName,
        FilterExpression: filterParts.join(" AND "),
        ExpressionAttributeValues: marshall(expressionValues),
        ...(Object.keys(expressionNames).length > 0
          ? { ExpressionAttributeNames: expressionNames }
          : {}),
        ExclusiveStartKey: lastKey,
      }),
    );

    for (const item of result.Items ?? []) {
      subscribers.push(unmarshall(item) as SubscriberProfile);
    }
    lastKey = result.LastEvaluatedKey;
  } while (lastKey);

  logger.debug("Active subscribers found", { count: subscribers.length });
  return subscribers;
}

// ── Broadcast records ──────────────────────────────────────────────────────

export async function writeBroadcastRecord(
  tableName: string,
  params: {
    broadcastId: string;
    templateKey: string;
    subject: string;
    sender: SenderConfig;
    filters?: BroadcastFilters;
    audienceSize: number;
    status?: BroadcastStatus;
  },
): Promise<void> {
  const status = params.status ?? "sent";
  logger.info("Writing broadcast record", {
    broadcastId: params.broadcastId,
    audienceSize: params.audienceSize,
    status,
  });
  const sentAt = new Date().toISOString();
  await dynamo.send(
    new PutItemCommand({
      TableName: tableName,
      Item: marshall(
        {
          PK: BROADCAST_PK,
          SK: broadcastSK(sentAt, params.broadcastId),
          broadcastId: params.broadcastId,
          templateKey: params.templateKey,
          subject: params.subject,
          sender: params.sender,
          filters: params.filters,
          audienceSize: params.audienceSize,
          status,
          sentAt,
        },
        { removeUndefinedValues: true },
      ),
    }),
  );
}

export async function markScheduledBroadcastSent(
  tableName: string,
  broadcastId: string,
  audienceSize: number,
): Promise<boolean> {
  logger.info("Marking scheduled broadcast as sent", { broadcastId, audienceSize });
  let lastKey: Record<string, AttributeValue> | undefined;
  let matchedSk: string | undefined;

  do {
    const result = await dynamo.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk",
        FilterExpression: "broadcastId = :bid AND #status = :scheduled",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: marshall({
          ":pk": BROADCAST_PK,
          ":bid": broadcastId,
          ":scheduled": "scheduled",
        }),
        ExclusiveStartKey: lastKey,
      }),
    );

    if (result.Items && result.Items.length > 0) {
      const record = unmarshall(result.Items[0]) as { SK?: string };
      if (typeof record.SK === "string") {
        matchedSk = record.SK;
        break;
      }
    }
    lastKey = result.LastEvaluatedKey;
  } while (lastKey);

  if (!matchedSk) {
    logger.debug("No scheduled broadcast record found to update", { broadcastId });
    return false;
  }

  const sentAt = new Date().toISOString();
  await dynamo.send(
    new UpdateItemCommand({
      TableName: tableName,
      Key: marshall({ PK: BROADCAST_PK, SK: matchedSk }),
      UpdateExpression: "SET #status = :sent, audienceSize = :audienceSize, sentAt = :sentAt",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: marshall({
        ":sent": "sent",
        ":audienceSize": audienceSize,
        ":sentAt": sentAt,
      }),
    }),
  );

  return true;
}

// ── Stats counters (per sequence or broadcast) ─────────────────────────────

const COUNTER_FIELD_BY_EVENT: Record<string, string> = {
  delivery: "deliveryCount",
  open: "openCount",
  click: "clickCount",
  bounce: "bounceCount",
  complaint: "complaintCount",
};

export async function incrementSequenceCounter(
  tableName: string,
  sequenceId: string,
  eventType: string,
): Promise<void> {
  const field = COUNTER_FIELD_BY_EVENT[eventType];
  if (!field) {
    logger.debug("Skipping counter for unknown event type", { eventType });
    return;
  }
  await dynamo.send(
    new UpdateItemCommand({
      TableName: tableName,
      Key: marshall({
        PK: statsPK(sequenceId),
        SK: STATS_COUNTERS_SK,
      }),
      UpdateExpression: `ADD #f :one SET sequenceId = :sid, updatedAt = :now`,
      ExpressionAttributeNames: { "#f": field },
      ExpressionAttributeValues: marshall({
        ":one": 1,
        ":sid": sequenceId,
        ":now": new Date().toISOString(),
      }),
    }),
  );
}
