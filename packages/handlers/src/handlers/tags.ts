import type { TagsInput, TagsResult } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { addSubscriberTags, removeSubscriberTags } from "../lib/tags.js";
import { createLogger } from "../lib/logger.js";

const logger = createLogger("tags");

/**
 * TagsFn — invoked directly by the app via Lambda.invoke().
 * `add` and `merge` union the given tags into the subscriber's set; `delete` subtracts.
 */
export const handler = async (event: TagsInput): Promise<TagsResult> => {
  const email = typeof event?.email === "string" ? event.email.trim() : "";
  if (!email) {
    throw new Error("email is required");
  }
  if (!Array.isArray(event.tags) || event.tags.length === 0) {
    throw new Error("tags must be a non-empty array");
  }

  logger.info("Tags invoked", { email, action: event.action, tags: event.tags });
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
    default:
      throw new Error(
        `Unknown action "${String(event.action)}" — expected "add", "delete" or "merge"`,
      );
  }

  logger.info("Tags applied", { email, action: event.action, tagCount: tags.length });
  return { email, tags };
};
