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

export const handler = async (event: SNSEvent, context?: Context): Promise<void> => {
  return withHandlerLogger("bounce-handler", context, async ({ elapsedMs }) => {
    logger.debug("BounceHandler invoked", { recordCount: event.Records.length });
    const config = resolveConfig();

    let suppressedCount = 0;
    let transientCount = 0;
    let unrecognizedCount = 0;

    for (const record of event.Records) {
      const notification = JSON.parse(record.Sns.Message) as SESNotification;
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
