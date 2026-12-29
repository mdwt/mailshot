import { randomBytes } from "node:crypto";
import type { Context, SNSEvent } from "aws-lambda";
import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { marshall } from "@aws-sdk/util-dynamodb";
import { EventBridgeClient, PutEventsCommand } from "@aws-sdk/client-eventbridge";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { simpleParser } from "mailparser";
import { normalizeEmail, subscriberPK, eventSK } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import {
  getSubscriberProfile,
  getSendLogByMessageId,
  incrementSequenceCounter,
} from "../lib/dynamo-client.js";
import { createLogger, extractErrorFields, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("reply-handler");
const dynamo = new DynamoDBClient({});
const eventBridge = new EventBridgeClient({});
const ses = new SESv2Client({});

interface SESReceiptNotification {
  notificationType: "Received";
  receipt: {
    timestamp: string;
    recipients: string[];
    action: { type: string };
  };
  mail: {
    source: string;
    commonHeaders: {
      from: string[];
      subject: string;
      messageId: string;
    };
    headers?: Array<{ name: string; value: string }>;
  };
  content: string; // Raw MIME email content
}

function extractHeader(
  headers: Array<{ name: string; value: string }>,
  name: string,
): string | undefined {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n"]/g, "").trim();
}

export const handler = async (event: SNSEvent, context?: Context): Promise<void> => {
  return withHandlerLogger("reply-handler", context, async ({ elapsedMs }) => {
    logger.debug("ReplyHandler invoked", { recordCount: event.Records.length });
    const config = resolveConfig();

    for (const record of event.Records) {
      const notification = JSON.parse(record.Sns.Message) as SESReceiptNotification;

      if (notification.notificationType !== "Received") {
        logger.debug("Skipping non-received notification", {
          type: notification.notificationType,
        });
        continue;
      }

      // Parse the raw email content from the SNS notification
      const parsed = await simpleParser(notification.content);
      const rawFrom = parsed.from?.value?.[0]?.address ?? notification.mail.source;
      const fromAddress = normalizeEmail(rawFrom);
      const subject = parsed.subject ?? notification.mail.commonHeaders.subject ?? "";
      const body = parsed.text ?? "";
      const inReplyTo =
        parsed.inReplyTo ?? extractHeader(notification.mail.headers ?? [], "In-Reply-To");

      // Look up subscriber by sender email
      const profile = await getSubscriberProfile(config.tableName, fromAddress);
      if (!profile) {
        logger.info("Inbound reply from unknown sender skipped", {
          outcome: "unknown_sender",
          email: fromAddress,
          durationMs: elapsedMs(),
        });
        continue;
      }

      // Best-effort correlation: match In-Reply-To header to send log
      let sequenceId = "";
      let templateKey = "";
      const sesMessageId = inReplyTo?.replace(/^<|>$/g, "") ?? "";
      if (sesMessageId) {
        const sendLog = await getSendLogByMessageId(config.tableName, fromAddress, sesMessageId);
        if (sendLog) {
          sequenceId = sendLog.sequenceId;
          templateKey = sendLog.templateKey;
          logger.debug("Correlated reply to original email", {
            email: fromAddress,
            sequenceId,
            templateKey,
            sesMessageId,
          });
        }
      }

      // Write reply event to Events table (same pattern as engagement-handler)
      const timestamp = notification.receipt.timestamp;
      const now = new Date();
      const ttl = config.dataTtlDays
        ? Math.floor(now.getTime() / 1000) + config.dataTtlDays * 86400
        : undefined;

      await dynamo.send(
        new PutItemCommand({
          TableName: config.eventsTableName,
          Item: marshall(
            {
              PK: subscriberPK(fromAddress),
              SK: eventSK(timestamp, "reply", randomBytes(3).toString("hex")),
              eventType: "reply",
              subject,
              body,
              templateKey,
              sequenceId,
              sesMessageId,
              timestamp,
              ...(ttl !== undefined ? { ttl } : {}),
            },
            { removeUndefinedValues: true },
          ),
        }),
      );

      // Update sequence reply counter when correlated
      if (sequenceId) {
        try {
          await incrementSequenceCounter(config.tableName, sequenceId, "reply");
        } catch (err) {
          logger.warn("Failed to increment reply counter", {
            sequenceId,
            email: fromAddress,
            ...extractErrorFields(err),
          });
        }
      }

      // Publish email.replied event to EventBridge
      if (config.eventBusName) {
        await eventBridge.send(
          new PutEventsCommand({
            Entries: [
              {
                EventBusName: config.eventBusName,
                Source: "mailshot",
                DetailType: "email.replied",
                Detail: JSON.stringify({
                  email: fromAddress,
                  subject,
                  sequenceId,
                  templateKey,
                }),
              },
            ],
          }),
        );
      }

      // Forward reply to configured inbox
      let forwarded = false;
      if (config.replyForwardTo) {
        const safeFrom = sanitizeHeaderValue(fromAddress);
        const safeRecipient = sanitizeHeaderValue(
          (notification.receipt.recipients[0] ?? "").toLowerCase(),
        ).replace(/[<>]/g, "");
        try {
          const rewritten = rewriteFromHeader(notification.content, {
            newFrom: `"Reply from ${safeFrom}" <${safeRecipient}>`,
            replyTo: safeFrom,
          });

          await ses.send(
            new SendEmailCommand({
              Destination: { ToAddresses: [config.replyForwardTo] },
              Content: {
                Raw: { Data: new Uint8Array(Buffer.from(rewritten, "utf-8")) },
              },
            }),
          );
          forwarded = true;
        } catch (err) {
          logger.error("Failed to forward reply", {
            email: fromAddress,
            forwardTo: config.replyForwardTo,
            sequenceId,
            templateKey,
            sesMessageId,
            ...extractErrorFields(err),
          });
        }
      }

      logger.info("Reply captured", {
        outcome: "recorded",
        email: fromAddress,
        sequenceId,
        templateKey,
        sesMessageId,
        forwarded,
        durationMs: elapsedMs(),
      });
    }
  });
};

/**
 * Rewrites the RFC 5322 From/Reply-To headers strictly within the header section
 * (before the first blank line), properly handling folded header continuations
 * and leaving the email body completely untouched.
 */
export function rewriteFromHeader(
  rawEmail: string,
  opts: { newFrom: string; replyTo: string },
): string {
  const safeNewFrom = opts.newFrom.replace(/[\r\n]/g, "").trim();
  const safeReplyTo = sanitizeHeaderValue(opts.replyTo);

  const separatorMatch = /\r?\n\r?\n/.exec(rawEmail);
  const headerSection = separatorMatch ? rawEmail.slice(0, separatorMatch.index) : rawEmail;
  const bodySection = separatorMatch
    ? rawEmail.slice(separatorMatch.index + separatorMatch[0].length)
    : null;

  // Group folded continuation lines (starting with SP or HTAB) with their parent header
  const rawLines = headerSection.split(/\r?\n/);
  const logicalHeaders: string[] = [];
  for (const line of rawLines) {
    if (/^[ \t]/.test(line) && logicalHeaders.length > 0) {
      logicalHeaders[logicalHeaders.length - 1] += `\r\n${line}`;
    } else {
      logicalHeaders.push(line);
    }
  }

  const replacementBlock = [
    `From: ${safeNewFrom}`,
    `Reply-To: ${safeReplyTo}`,
    `X-Original-From: ${safeReplyTo}`,
  ];

  const outHeaders: string[] = [];
  let replacedFrom = false;

  for (const header of logicalHeaders) {
    if (/^Reply-To:/i.test(header) || /^X-Original-From:/i.test(header)) {
      continue;
    }
    if (/^From:/i.test(header)) {
      if (!replacedFrom) {
        outHeaders.push(...replacementBlock);
        replacedFrom = true;
      }
      continue;
    }
    outHeaders.push(header);
  }

  if (!replacedFrom) {
    outHeaders.unshift(...replacementBlock);
  }

  const rewrittenHeaders = outHeaders.join("\r\n");
  return bodySection !== null ? `${rewrittenHeaders}\r\n\r\n${bodySection}` : rewrittenHeaders;
}
