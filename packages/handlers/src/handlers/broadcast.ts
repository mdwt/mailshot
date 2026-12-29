import { SQSClient, SendMessageBatchCommand } from "@aws-sdk/client-sqs";
import type { Context } from "aws-lambda";
import type {
  BroadcastInput,
  BroadcastResult,
  FireAndForgetInput,
  SubscriberProfile,
} from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import {
  getSubscriberEmailsByTag,
  batchGetSubscriberProfiles,
  scanActiveSubscribers,
  extractAttributes,
  writeBroadcastRecord,
  markScheduledBroadcastSent,
} from "../lib/dynamo-client.js";
import { createLogger, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("broadcast");
const sqs = new SQSClient({});

const MAX_SQS_RETRIES = 3;
const SQS_RETRY_BASE_MS = 50;

export const handler = async (
  event: BroadcastInput,
  context?: Context,
): Promise<BroadcastResult> => {
  return withHandlerLogger("broadcast", context, async ({ elapsedMs }) => {
    logger.debug("Broadcast requested", {
      broadcastId: event.broadcastId,
      templateKey: event.templateKey,
      filters: event.filters,
      dryRun: event.dryRun ?? false,
    });

    const config = resolveConfig();

    // ── Build subscriber list ──────────────────────────────────────────────
    const subscribers = await resolveSubscribers(config.tableName, event);

    logger.debug("Subscribers resolved", {
      broadcastId: event.broadcastId,
      audienceSize: subscribers.length,
    });

    if (event.dryRun) {
      logger.info("Broadcast dry run complete", {
        outcome: "dry_run",
        broadcastId: event.broadcastId,
        templateKey: event.templateKey,
        audienceSize: subscribers.length,
        durationMs: elapsedMs(),
      });
      return { broadcastId: event.broadcastId, audienceSize: subscribers.length, dryRun: true };
    }

    if (subscribers.length === 0) {
      await recordBroadcastSent(config.tableName, event, 0);
      logger.info("Broadcast complete with empty audience", {
        outcome: "empty_audience",
        broadcastId: event.broadcastId,
        templateKey: event.templateKey,
        audienceSize: 0,
        durationMs: elapsedMs(),
      });
      return { broadcastId: event.broadcastId, audienceSize: 0, dryRun: false };
    }

    // ── Fan out via SQS ────────────────────────────────────────────────────
    const queueUrl = process.env.BROADCAST_QUEUE_URL;
    if (!queueUrl) {
      throw new Error("BROADCAST_QUEUE_URL environment variable is required");
    }

    const batchSize = 10; // SQS SendMessageBatch max

    for (let i = 0; i < subscribers.length; i += batchSize) {
      const batch = subscribers.slice(i, i + batchSize);
      const entries = batch.map((sub, idx) => {
        const payload: FireAndForgetInput = {
          action: "fire_and_forget",
          templateKey: event.templateKey,
          subject: event.subject,
          sender: event.sender,
          sequenceId: event.broadcastId,
          subscriber: {
            email: sub.email,
            firstName: sub.firstName,
            attributes: extractAttributes(sub),
            tags: Array.isArray(sub.tags) ? (sub.tags as string[]) : undefined,
          },
        };
        return {
          Id: String(i + idx),
          MessageBody: JSON.stringify(payload),
        };
      });

      await sendSqsBatchWithRetry(queueUrl, entries, event.broadcastId);
    }

    // ── Record broadcast completion ─────────────────────────────────────────
    await recordBroadcastSent(config.tableName, event, subscribers.length);

    logger.info("Broadcast queued", {
      outcome: "queued",
      broadcastId: event.broadcastId,
      templateKey: event.templateKey,
      audienceSize: subscribers.length,
      durationMs: elapsedMs(),
    });

    return {
      broadcastId: event.broadcastId,
      audienceSize: subscribers.length,
      dryRun: false,
    };
  });
};

async function sendSqsBatchWithRetry(
  queueUrl: string,
  entries: Array<{ Id: string; MessageBody: string }>,
  broadcastId: string,
): Promise<void> {
  const entryMap = new Map(entries.map((entry) => [entry.Id, entry]));
  let pending = entries;
  let attempt = 0;

  while (pending.length > 0) {
    const result = await sqs.send(
      new SendMessageBatchCommand({
        QueueUrl: queueUrl,
        Entries: pending,
      }),
    );

    const failed = result.Failed ?? [];
    if (failed.length === 0) {
      return;
    }

    attempt += 1;
    if (attempt > MAX_SQS_RETRIES) {
      logger.error("SQS SendMessageBatch failed after max retries", {
        broadcastId,
        failedCount: failed.length,
        attempts: attempt,
        failures: failed.map((f) => ({
          id: f.Id,
          code: f.Code,
          message: f.Message,
          senderFault: f.SenderFault,
        })),
      });
      throw new Error(
        `Failed to enqueue ${failed.length} broadcast message(s) after ${MAX_SQS_RETRIES} retries`,
      );
    }

    logger.warn("Retrying failed SQS SendMessageBatch entries", {
      broadcastId,
      failedCount: failed.length,
      attempt,
    });

    const delayMs = SQS_RETRY_BASE_MS * 2 ** (attempt - 1);
    await new Promise((resolve) => setTimeout(resolve, delayMs));

    pending = failed
      .map((f) => (f.Id ? entryMap.get(f.Id) : undefined))
      .filter((e): e is { Id: string; MessageBody: string } => e !== undefined);
  }
}

async function recordBroadcastSent(
  tableName: string,
  event: BroadcastInput,
  audienceSize: number,
): Promise<void> {
  if (event.scheduleName) {
    const updated = await markScheduledBroadcastSent(tableName, event.broadcastId, audienceSize);
    if (updated) {
      return;
    }
  }

  await writeBroadcastRecord(tableName, {
    broadcastId: event.broadcastId,
    templateKey: event.templateKey,
    subject: event.subject,
    sender: event.sender,
    filters: event.filters,
    audienceSize,
    status: "sent",
  });
}

async function resolveSubscribers(
  tableName: string,
  event: BroadcastInput,
): Promise<SubscriberProfile[]> {
  const { filters } = event;
  const hasTags = filters?.tags && filters.tags.length > 0;
  const hasAttributes = filters?.attributes && Object.keys(filters.attributes).length > 0;

  if (hasTags) {
    // Query inverted index for each tag, intersect results
    const tagSets = await Promise.all(
      filters!.tags!.map((tag) => getSubscriberEmailsByTag(tableName, tag)),
    );

    // Intersect: subscriber must have ALL tags
    let emailSet = new Set(tagSets[0]);
    for (let i = 1; i < tagSets.length; i++) {
      const next = new Set(tagSets[i]);
      emailSet = new Set([...emailSet].filter((e) => next.has(e)));
    }

    if (emailSet.size === 0) return [];

    // Fetch full profiles
    const profiles = await batchGetSubscriberProfiles(tableName, [...emailSet]);

    // Filter out inactive subscribers and apply attribute filters
    return profiles.filter((p) => {
      if (p.unsubscribed || p.suppressed) return false;
      if (hasAttributes) {
        for (const [key, value] of Object.entries(filters!.attributes!)) {
          if ((p as Record<string, unknown>)[key] !== value) return false;
        }
      }
      return true;
    });
  }

  // No tag filter — scan with attribute filters
  return scanActiveSubscribers(tableName, hasAttributes ? filters!.attributes : undefined);
}
