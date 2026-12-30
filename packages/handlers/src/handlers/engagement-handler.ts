import { randomBytes } from "node:crypto";
import type { Context, SNSEvent } from "aws-lambda";
import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { normalizeEmail, subscriberPK, eventSK, type EmailEventType } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { incrementSequenceCounter } from "../lib/dynamo-client.js";
import { createLogger, extractErrorFields, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("engagement-handler");
const dynamo = new DynamoDBClient({});

interface SESMailHeader {
  name: string;
  value: string;
}

interface SESMail {
  messageId: string;
  destination: string[];
  headers?: SESMailHeader[];
  tags?: Record<string, string[]>;
}

interface SESDeliveryNotification {
  eventType: "Delivery";
  mail: SESMail;
  delivery: { timestamp: string };
}

interface SESOpenNotification {
  eventType: "Open";
  mail: SESMail;
  open: { timestamp: string; userAgent?: string };
}

interface SESClickNotification {
  eventType: "Click";
  mail: SESMail;
  click: { timestamp: string; link: string; userAgent?: string };
}

interface SESBounceNotification {
  eventType: "Bounce";
  mail: SESMail;
  bounce: {
    bounceType: string;
    bouncedRecipients: Array<{ emailAddress: string }>;
    timestamp: string;
  };
}

interface SESComplaintNotification {
  eventType: "Complaint";
  mail: SESMail;
  complaint: {
    complainedRecipients: Array<{ emailAddress: string }>;
    timestamp: string;
  };
}

type SESEventNotification =
  | SESDeliveryNotification
  | SESOpenNotification
  | SESClickNotification
  | SESBounceNotification
  | SESComplaintNotification;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function parseHeaders(value: unknown): SESMailHeader[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const headers: SESMailHeader[] = [];
  for (const item of value) {
    if (isRecord(item) && typeof item.name === "string" && typeof item.value === "string") {
      headers.push({ name: item.name, value: item.value });
    }
  }
  return headers;
}

function parseTags(value: unknown): Record<string, string[]> | undefined {
  if (!isRecord(value)) return undefined;
  const tags: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isStringArray(entry)) {
      tags[key] = entry;
    }
  }
  return tags;
}

function parseRecipients(value: unknown): Array<{ emailAddress: string }> | null {
  if (!Array.isArray(value)) return null;
  const recipients: Array<{ emailAddress: string }> = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.emailAddress !== "string") return null;
    recipients.push({ emailAddress: item.emailAddress });
  }
  return recipients;
}

function parseMail(value: unknown): SESMail | null {
  if (!isRecord(value)) return null;
  if (typeof value.messageId !== "string" || !isStringArray(value.destination)) return null;
  return {
    messageId: value.messageId,
    destination: value.destination,
    headers: parseHeaders(value.headers),
    tags: parseTags(value.tags),
  };
}

function parseEngagementNotification(raw: string): {
  notification: SESEventNotification | null;
  rawEventType?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { notification: null };
  }
  if (!isRecord(parsed) || typeof parsed.eventType !== "string") {
    return { notification: null };
  }
  const rawEventType = parsed.eventType;
  if (!EVENT_TYPE_MAP.has(rawEventType)) {
    return { notification: null, rawEventType };
  }
  const mail = parseMail(parsed.mail);
  if (!mail) {
    return { notification: null, rawEventType };
  }

  switch (rawEventType) {
    case "Delivery": {
      if (!isRecord(parsed.delivery) || typeof parsed.delivery.timestamp !== "string") {
        return { notification: null, rawEventType };
      }
      return {
        notification: {
          eventType: "Delivery",
          mail,
          delivery: { timestamp: parsed.delivery.timestamp },
        },
        rawEventType,
      };
    }
    case "Open": {
      if (!isRecord(parsed.open) || typeof parsed.open.timestamp !== "string") {
        return { notification: null, rawEventType };
      }
      return {
        notification: {
          eventType: "Open",
          mail,
          open: {
            timestamp: parsed.open.timestamp,
            userAgent:
              typeof parsed.open.userAgent === "string" ? parsed.open.userAgent : undefined,
          },
        },
        rawEventType,
      };
    }
    case "Click": {
      if (
        !isRecord(parsed.click) ||
        typeof parsed.click.timestamp !== "string" ||
        typeof parsed.click.link !== "string"
      ) {
        return { notification: null, rawEventType };
      }
      return {
        notification: {
          eventType: "Click",
          mail,
          click: {
            timestamp: parsed.click.timestamp,
            link: parsed.click.link,
            userAgent:
              typeof parsed.click.userAgent === "string" ? parsed.click.userAgent : undefined,
          },
        },
        rawEventType,
      };
    }
    case "Bounce": {
      if (
        !isRecord(parsed.bounce) ||
        typeof parsed.bounce.bounceType !== "string" ||
        typeof parsed.bounce.timestamp !== "string"
      ) {
        return { notification: null, rawEventType };
      }
      const bouncedRecipients = parseRecipients(parsed.bounce.bouncedRecipients);
      if (!bouncedRecipients) return { notification: null, rawEventType };
      return {
        notification: {
          eventType: "Bounce",
          mail,
          bounce: {
            bounceType: parsed.bounce.bounceType,
            bouncedRecipients,
            timestamp: parsed.bounce.timestamp,
          },
        },
        rawEventType,
      };
    }
    case "Complaint": {
      if (!isRecord(parsed.complaint) || typeof parsed.complaint.timestamp !== "string") {
        return { notification: null, rawEventType };
      }
      const complainedRecipients = parseRecipients(parsed.complaint.complainedRecipients);
      if (!complainedRecipients) return { notification: null, rawEventType };
      return {
        notification: {
          eventType: "Complaint",
          mail,
          complaint: {
            complainedRecipients,
            timestamp: parsed.complaint.timestamp,
          },
        },
        rawEventType,
      };
    }
    default:
      return { notification: null, rawEventType };
  }
}

function getHeader(headers: SESMailHeader[], name: string): string {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function extractRecipients(notification: SESEventNotification): string[] {
  if (notification.eventType === "Bounce") {
    return notification.bounce.bouncedRecipients.map((r) => normalizeEmail(r.emailAddress));
  }
  if (notification.eventType === "Complaint") {
    return notification.complaint.complainedRecipients.map((r) => normalizeEmail(r.emailAddress));
  }
  return notification.mail.destination.map((addr) => normalizeEmail(addr));
}

function extractTimestamp(notification: SESEventNotification): string {
  switch (notification.eventType) {
    case "Delivery":
      return notification.delivery.timestamp;
    case "Open":
      return notification.open.timestamp;
    case "Click":
      return notification.click.timestamp;
    case "Bounce":
      return notification.bounce.timestamp;
    case "Complaint":
      return notification.complaint.timestamp;
    default: {
      const _exhaustive: never = notification;
      throw new Error(`Unhandled engagement event: ${JSON.stringify(_exhaustive)}`);
    }
  }
}

const EVENT_TYPE_MAP: ReadonlyMap<string, EmailEventType> = new Map<string, EmailEventType>([
  ["Delivery", "delivery"],
  ["Open", "open"],
  ["Click", "click"],
  ["Bounce", "bounce"],
  ["Complaint", "complaint"],
]);

export const handler = async (event: SNSEvent, context?: Context): Promise<void> => {
  return withHandlerLogger("engagement-handler", context, async ({ elapsedMs }) => {
    logger.debug("EngagementHandler invoked", { recordCount: event.Records.length });
    const config = resolveConfig();

    let recordedCount = 0;

    for (const record of event.Records) {
      const { notification, rawEventType } = parseEngagementNotification(record.Sns.Message);
      if (!notification) {
        logger.debug("Skipping unrecognized or malformed engagement payload", {
          eventType: rawEventType ?? "unknown",
        });
        continue;
      }

      const eventType = EVENT_TYPE_MAP.get(notification.eventType);
      if (!eventType) {
        continue;
      }

      const headers = notification.mail.headers ?? [];
      const timestamp = extractTimestamp(notification);
      const recipients = extractRecipients(notification);
      const subject = getHeader(headers, "Subject");
      const headerTemplateKey = getHeader(headers, "X-Template-Key");
      const tagTemplateKey = notification.mail.tags?.templateKey?.[0]?.replace(/--/g, "/");
      const templateKey = headerTemplateKey || tagTemplateKey || "";
      const sequenceId =
        getHeader(headers, "X-Sequence-Id") ||
        notification.mail.tags?.sequenceId?.[0] ||
        "fire_and_forget";
      const sesMessageId = notification.mail.messageId;

      const linkUrl = notification.eventType === "Click" ? notification.click.link : undefined;
      const userAgent =
        notification.eventType === "Open"
          ? notification.open.userAgent
          : notification.eventType === "Click"
            ? notification.click.userAgent
            : undefined;
      const bounceType =
        notification.eventType === "Bounce" ? notification.bounce.bounceType : undefined;

      const now = new Date();
      const ttl = config.dataTtlDays
        ? Math.floor(now.getTime() / 1000) + config.dataTtlDays * 86400
        : undefined;

      const shouldIncrementCounter = eventType !== "bounce" || bounceType !== "Transient";

      for (const email of recipients) {
        const suffix = randomBytes(3).toString("hex");
        await dynamo.send(
          new PutItemCommand({
            TableName: config.eventsTableName,
            Item: marshall(
              {
                PK: subscriberPK(email),
                SK: eventSK(timestamp, eventType, suffix),
                eventType,
                templateKey,
                sequenceId,
                subject,
                ...(linkUrl ? { linkUrl } : {}),
                ...(userAgent ? { userAgent } : {}),
                ...(bounceType ? { bounceType } : {}),
                sesMessageId,
                timestamp,
                ...(ttl !== undefined ? { ttl } : {}),
              },
              { removeUndefinedValues: true },
            ),
          }),
        );

        // Update denormalised counters on the main table. Best-effort: failures
        // are logged but never block engagement-event writes (EmailEvents is the
        // source of truth; counters are an eventually-consistent rollup).
        // Transient bounces are logged in EventsTable but excluded from bounceCount
        // so SES reputation rates match AWS's hard-bounce threshold.
        if (shouldIncrementCounter) {
          try {
            await incrementSequenceCounter(config.tableName, sequenceId, eventType);
          } catch (err) {
            logger.warn("Failed to increment sequence counter", {
              sequenceId,
              eventType,
              ...extractErrorFields(err),
            });
          }
        }

        recordedCount += 1;
        logger.info("Recorded engagement event", {
          outcome: "recorded",
          eventType,
          email,
          sequenceId,
          templateKey,
          sesMessageId,
          ...(bounceType ? { bounceType } : {}),
          ...(linkUrl ? { linkUrl } : {}),
          durationMs: elapsedMs(),
        });
      }
    }

    logger.debug("EngagementHandler complete", {
      recordCount: event.Records.length,
      recordedCount,
      durationMs: elapsedMs(),
    });
  });
};
