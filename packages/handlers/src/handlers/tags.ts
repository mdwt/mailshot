import type { Context } from "aws-lambda";
import { normalizeEmail, type TagsInput, type TagsResult } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { addSubscriberTags, removeSubscriberTags } from "../lib/tags.js";
import { createLogger, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("tags");

/**
 * TagsFn — invoked directly by the app via Lambda.invoke().
 * `add` and `merge` union the given tags into the subscriber's set; `delete` subtracts.
 */
export const handler = async (event: TagsInput, context?: Context): Promise<TagsResult> => {
  return withHandlerLogger("tags", context, async ({ elapsedMs }) => {
    const email = typeof event?.email === "string" ? normalizeEmail(event.email) : "";
    if (!email) {
      throw new Error("email is required");
    }
    if (!Array.isArray(event.tags) || event.tags.length === 0) {
      throw new Error("tags must be a non-empty array");
    }

    logger.debug("Tags invoked", { email, action: event.action, tagCount: event.tags.length });
    const config = resolveConfig();

    let tags: string[];
    switch (event.action) {
      case "add":
      case "merge":
        tags = await addSubscriberTags(config.tableName, email, event.tags);
        break;
      case "delete":
        tags = await removeSubscriberTags(config.tableName, email, event.tags);
        break;
      default: {
        const _exhaustive: never = event.action;
        throw new Error(
          `Unknown action "${String(_exhaustive)}" — expected "add", "delete" or "merge"`,
        );
      }
    }

    logger.info("Tags applied", {
      outcome: "updated",
      email,
      action: event.action,
      tagCount: tags.length,
      durationMs: elapsedMs(),
    });
    return { email, tags };
  });
};
