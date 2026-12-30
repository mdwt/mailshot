import {
  SESv2Client,
  PutSuppressedDestinationCommand,
  type SuppressionListReason,
} from "@aws-sdk/client-sesv2";
import { normalizeEmail } from "@mailshot/shared";
import { createLogger, extractErrorFields } from "./logger.js";

const logger = createLogger("ses-suppression");
const ses = new SESv2Client({});

export async function addToSuppressionList(
  email: string,
  reason: "BOUNCE" | "COMPLAINT",
): Promise<void> {
  const normalized = normalizeEmail(email);
  try {
    await ses.send(
      new PutSuppressedDestinationCommand({
        EmailAddress: normalized,
        Reason: reason as SuppressionListReason,
      }),
    );
    logger.debug("Added to SES suppression list", { email: normalized, reason });
  } catch (error) {
    logger.warn("Failed to add to SES suppression list", {
      email: normalized,
      reason,
      ...extractErrorFields(error),
    });
  }
}
