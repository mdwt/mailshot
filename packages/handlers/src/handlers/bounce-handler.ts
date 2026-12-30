import type { Context, SNSEvent } from "aws-lambda";
import { normalizeEmail } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { writeSuppression, setProfileFlag } from "../lib/dynamo-client.js";
import { stopAllExecutions } from "../lib/execution-stopper.js";
import { addToSuppressionList } from "../lib/ses-suppression.js";
import { createLogger, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("bounce-handler");

interface SESBouncePayload {
  bounceType: "Permanent" | "Transient" | "Undetermined" | string;
  bounceSubType?: string;
  bouncedRecipients: Array<{ emailAddress: string }>;
  feedbackId: string;
}

interface SESComplaintPayload {
  complainedRecipients: Array<{ emailAddress: string }>;
  feedbackId: string;
}

interface SESNotification {
  eventType?: string;
  notificationType?: string;
  bounce?: SESBouncePayload;
  complaint?: SESComplaintPayload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRecipientList(value: unknown): Array<{ emailAddress: string }> | null {
  if (!Array.isArray(value)) return null;
  const recipients: Array<{ emailAddress: string }> = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.emailAddress !== "string") return null;
    recipients.push({ emailAddress: item.emailAddress });
  }
  return recipients;
}

function parseNotification(raw: string): SESNotification | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const eventType = typeof parsed.eventType === "string" ? parsed.eventType : undefined;
  const notificationType =
    typeof parsed.notificationType === "string" ? parsed.notificationType : undefined;

  let bounce: SESBouncePayload | undefined;
  if (isRecord(parsed.bounce)) {
    const bouncedRecipients = parseRecipientList(parsed.bounce.bouncedRecipients);
    if (
      typeof parsed.bounce.bounceType === "string" &&
      typeof parsed.bounce.feedbackId === "string" &&
      bouncedRecipients
    ) {
      bounce = {
        bounceType: parsed.bounce.bounceType,
        bounceSubType:
          typeof parsed.bounce.bounceSubType === "string" ? parsed.bounce.bounceSubType : undefined,
        bouncedRecipients,
        feedbackId: parsed.bounce.feedbackId,
      };
    }
  }

  let complaint: SESComplaintPayload | undefined;
  if (isRecord(parsed.complaint)) {
    const complainedRecipients = parseRecipientList(parsed.complaint.complainedRecipients);
    if (typeof parsed.complaint.feedbackId === "string" && complainedRecipients) {
      complaint = {
        complainedRecipients,
        feedbackId: parsed.complaint.feedbackId,
      };
    }
  }

  return { eventType, notificationType, bounce, complaint };
}

export const handler = async (event: SNSEvent, context?: Context): Promise<void> => {
  return withHandlerLogger("bounce-handler", context, async ({ elapsedMs }) => {
    logger.debug("BounceHandler invoked", { recordCount: event.Records.length });
    const config = resolveConfig();

    let suppressedCount = 0;
    let transientCount = 0;
    let unrecognizedCount = 0;

    for (const record of event.Records) {
      const notification = parseNotification(record.Sns.Message);
      if (!notification) {
        unrecognizedCount += 1;
        logger.warn("Malformed SNS notification payload", {
          snsMessageId: record.Sns.MessageId,
        });
        continue;
      }
      const eventType = notification.eventType ?? notification.notificationType;

      if (eventType === "Bounce" && notification.bounce) {
        const { bounceType, bounceSubType, feedbackId, bouncedRecipients } = notification.bounce;

        if (bounceType === "Transient") {
          transientCount += bouncedRecipients.length;
          logger.info("Transient bounce received (not suppressed)", {
            outcome: "transient_ignored",
            bounceType,
            bounceSubType,
            feedbackId,
            recipientCount: bouncedRecipients.length,
          });
          continue;
        }

        if (bounceType === "Permanent" || bounceType === "Undetermined") {
          logger.warn("Processing bounce suppression", {
            bounceType,
            bounceSubType,
            feedbackId,
            recipientCount: bouncedRecipients.length,
          });

          for (const recipient of bouncedRecipients) {
            const email = normalizeEmail(recipient.emailAddress);
            await writeSuppression(config.tableName, email, "bounce", bounceType, feedbackId);
            await setProfileFlag(config.tableName, email, "suppressed");
            await stopAllExecutions(config.tableName, email, false);
            await addToSuppressionList(email, "BOUNCE");
            suppressedCount += 1;
          }
          continue;
        }

        unrecognizedCount += 1;
        logger.warn("Unrecognized bounceType received", {
          bounceType,
          bounceSubType,
          feedbackId,
        });
        continue;
      }

      if (eventType === "Complaint" && notification.complaint) {
        const { feedbackId, complainedRecipients } = notification.complaint;
        logger.warn("Processing complaint suppression", {
          feedbackId,
          recipientCount: complainedRecipients.length,
        });

        for (const recipient of complainedRecipients) {
          const email = normalizeEmail(recipient.emailAddress);
          await writeSuppression(config.tableName, email, "complaint", undefined, feedbackId);
          await setProfileFlag(config.tableName, email, "suppressed");
          await stopAllExecutions(config.tableName, email, false);
          await addToSuppressionList(email, "COMPLAINT");
          suppressedCount += 1;
        }
        continue;
      }

      unrecognizedCount += 1;
      logger.warn("Unrecognized SNS notification payload", {
        eventType: eventType ?? "unknown",
        snsMessageId: record.Sns.MessageId,
      });
    }

    logger.info("BounceHandler complete", {
      outcome: "processed",
      recordCount: event.Records.length,
      suppressedCount,
      transientCount,
      unrecognizedCount,
      durationMs: elapsedMs(),
    });
  });
};
