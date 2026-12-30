import type { Context } from "aws-lambda";
import {
  normalizeEmail,
  type CheckConditionInput,
  type CheckConditionOutput,
} from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { getSubscriberProfile, hasBeenSent } from "../lib/dynamo-client.js";
import { createLogger, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("check-condition");

export const handler = async (
  event: CheckConditionInput,
  context?: Context,
): Promise<CheckConditionOutput> => {
  return withHandlerLogger("check-condition", context, async ({ elapsedMs }) => {
    const email = normalizeEmail(event.subscriber.email);
    logger.debug("CheckCondition invoked", {
      check: event.check,
      email,
      field: event.field,
      templateKey: event.templateKey,
    });

    const config = resolveConfig();
    let result = false;

    switch (event.check) {
      case "subscriber_field_exists": {
        const profile = await getSubscriberProfile(config.tableName, email);
        if (profile && event.field) {
          const value = profile[event.field];
          result = value !== undefined && value !== null && value !== "";
        }
        break;
      }

      case "subscriber_field_equals": {
        const profile = await getSubscriberProfile(config.tableName, email);
        if (profile && event.field) {
          result = profile[event.field] === event.value;
        }
        break;
      }

      case "has_been_sent": {
        if (event.templateKey) {
          result = await hasBeenSent(config.tableName, email, event.templateKey);
        }
        break;
      }

      default: {
        const _exhaustive: never = event;
        logger.warn("Unknown check type", {
          outcome: "unknown_check",
          check: (_exhaustive as { check?: unknown }).check,
          email,
          durationMs: elapsedMs(),
        });
        return { result: false };
      }
    }

    logger.info("Condition evaluated", {
      outcome: result ? "matched" : "not_matched",
      check: event.check,
      email,
      ...(event.field ? { field: event.field } : {}),
      ...(event.templateKey ? { templateKey: event.templateKey } : {}),
      result,
      durationMs: elapsedMs(),
    });
    return { result };
  });
};
