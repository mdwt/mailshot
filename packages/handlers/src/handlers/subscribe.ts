import type { Context } from "aws-lambda";
import { normalizeEmail, type SubscribeInput } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { upsertSubscriberProfile } from "../lib/dynamo-client.js";
import { createLogger, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("subscribe");

export const handler = async (
  event: SubscribeInput,
  context?: Context,
): Promise<{ subscribed: true }> => {
  return withHandlerLogger("subscribe", context, async ({ elapsedMs }) => {
    const email = normalizeEmail(event.subscriber.email);
    logger.debug("Subscribe invoked", {
      email,
      tagCount: event.subscriber.tags?.length ?? 0,
    });
    const config = resolveConfig();

    await upsertSubscriberProfile(config.tableName, {
      ...event.subscriber,
      email,
    });

    logger.info("Subscriber registered", {
      outcome: "subscribed",
      email,
      tagCount: event.subscriber.tags?.length ?? 0,
      durationMs: elapsedMs(),
    });

    return { subscribed: true };
  });
};
