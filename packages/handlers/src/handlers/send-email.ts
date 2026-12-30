import { createHash } from "node:crypto";
import { SFNClient, StopExecutionCommand } from "@aws-sdk/client-sfn";
import {
  formatFromAddress,
  normalizeEmail,
  type SendEmailInput,
  type RegisterOutput,
  type SendOutput,
  type SubscriberProfile,
} from "@mailshot/shared";
import type { Context, SQSBatchItemFailure, SQSBatchResponse, SQSEvent } from "aws-lambda";
import { resolveConfig, requireUnsubscribeSecret } from "../lib/config.js";
import {
  getSubscriberProfile,
  upsertSubscriberProfile,
  extractAttributes,
  getExecution,
  putExecution,
  deleteExecution,
  writeSendLog,
} from "../lib/dynamo-client.js";
import { renderTemplateBundle, renderString } from "../lib/template-renderer.js";
import { sendEmail } from "../lib/ses-sender.js";
import { generateToken } from "../lib/unsubscribe-token.js";
import { loadDisplayNames, resolveDisplayNames } from "../lib/display-names.js";
import { createLogger, extractErrorFields, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("send-email");
const sfn = new SFNClient({});

function parseSqsPayload(body: string): SendEmailInput {
  const parsed: unknown = JSON.parse(body);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Invalid SQS payload: expected JSON object");
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.action !== "string") {
    throw new Error("Invalid SQS payload: missing action");
  }
  if (
    typeof obj.subscriber !== "object" ||
    obj.subscriber === null ||
    typeof (obj.subscriber as Record<string, unknown>).email !== "string"
  ) {
    throw new Error("Invalid SQS payload: missing subscriber.email");
  }
  return parsed as SendEmailInput;
}

export const handler = async (
  event: SendEmailInput | SQSEvent,
  context?: Context,
): Promise<RegisterOutput | SendOutput | { completed: true } | SQSBatchResponse> => {
  return withHandlerLogger("send-email", context, async ({ elapsedMs }) => {
    if ("Records" in event) {
      const batchItemFailures: SQSBatchItemFailure[] = [];
      let processedCount = 0;

      for (const record of event.Records) {
        try {
          const payload = parseSqsPayload(record.body);
          await processEvent(payload, elapsedMs, { isBroadcast: true });
          processedCount += 1;
        } catch (err) {
          logger.error("Failed to process SQS broadcast record", {
            outcome: "record_error",
            sqsMessageId: record.messageId,
            ...extractErrorFields(err),
          });
          batchItemFailures.push({ itemIdentifier: record.messageId });
        }
      }

      logger.info("SendEmail SQS batch complete", {
        outcome: batchItemFailures.length === 0 ? "success" : "partial_failure",
        recordCount: event.Records.length,
        processedCount,
        failureCount: batchItemFailures.length,
        durationMs: elapsedMs(),
      });

      return { batchItemFailures };
    }

    return processEvent(event, elapsedMs, { isBroadcast: false });
  });
};

async function processEvent(
  event: SendEmailInput,
  elapsedMs: () => number,
  options: { isBroadcast: boolean },
): Promise<RegisterOutput | SendOutput | { completed: true }> {
  const email = normalizeEmail(event.subscriber.email);
  logger.debug("SendEmail action started", { action: event.action, email });
  const config = resolveConfig();

  switch (event.action) {
    case "register":
      return handleRegister(event, config, elapsedMs);
    case "send":
      return handleSend(event, config, event.sequenceId ?? "unknown", elapsedMs);
    case "fire_and_forget": {
      const normalizedSubscriber = { ...event.subscriber, email };
      let prefetchedProfile: SubscriberProfile | null | undefined;

      if (options.isBroadcast) {
        // Broadcast payloads carry a snapshot read at fan-out time. Do NOT
        // overwrite an existing subscriber's newer attributes or tags.
        prefetchedProfile = await getSubscriberProfile(config.tableName, email);
        if (!prefetchedProfile) {
          await upsertSubscriberProfile(config.tableName, normalizedSubscriber);
        }
      } else {
        await upsertSubscriberProfile(config.tableName, normalizedSubscriber);
      }

      return handleSend(
        {
          action: "send",
          templateKey: event.templateKey,
          subject: event.subject,
          subscriber: normalizedSubscriber,
          sender: event.sender,
          transactional: event.transactional,
        },
        config,
        event.sequenceId ?? "fire_and_forget",
        elapsedMs,
        prefetchedProfile,
      );
    }
    case "complete":
      await deleteExecution(config.tableName, email, event.sequenceId);
      logger.info("Sequence execution completed", {
        outcome: "completed",
        action: "complete",
        email,
        sequenceId: event.sequenceId,
        durationMs: elapsedMs(),
      });
      return { completed: true };
    default: {
      const _exhaustive: never = event;
      throw new Error(
        `Unhandled send-email action: ${String((_exhaustive as { action?: unknown }).action)}`,
      );
    }
  }
}

async function handleRegister(
  event: Extract<SendEmailInput, { action: "register" }>,
  config: ReturnType<typeof resolveConfig>,
  elapsedMs: () => number,
): Promise<RegisterOutput> {
  const email = normalizeEmail(event.subscriber.email);
  const normalizedSubscriber = { ...event.subscriber, email };

  await upsertSubscriberProfile(config.tableName, normalizedSubscriber);

  const profile = await getSubscriberProfile(config.tableName, email);
  if (profile?.unsubscribed && !event.transactional) {
    logger.info("Registration blocked - subscriber unsubscribed", {
      outcome: "skipped_unsubscribed",
      action: "register",
      email,
      sequenceId: event.sequenceId,
      durationMs: elapsedMs(),
    });
    throw new Error(`Cannot register sequence for unsubscribed subscriber: ${email}`);
  }
  if (profile?.suppressed) {
    logger.info("Registration blocked - subscriber suppressed", {
      outcome: "skipped_suppressed",
      action: "register",
      email,
      sequenceId: event.sequenceId,
      durationMs: elapsedMs(),
    });
    throw new Error(`Cannot register sequence for suppressed subscriber: ${email}`);
  }

  const existing = await getExecution(config.tableName, email, event.sequenceId);
  if (existing) {
    logger.warn("Stopping existing execution before registering new one", {
      email,
      sequenceId: event.sequenceId,
      oldArn: existing.executionArn,
      newArn: event.executionArn,
    });
    try {
      await sfn.send(
        new StopExecutionCommand({
          executionArn: existing.executionArn,
          cause: "Replaced by new execution",
        }),
      );
    } catch (err) {
      logger.warn("Failed to stop previous execution (may already be stopped)", {
        email,
        sequenceId: event.sequenceId,
        executionArn: existing.executionArn,
        ...extractErrorFields(err),
      });
    }
    await deleteExecution(config.tableName, email, event.sequenceId);
  }

  await putExecution(
    config.tableName,
    email,
    event.sequenceId,
    event.executionArn,
    event.transactional ?? false,
  );

  logger.info("Sequence registration complete", {
    outcome: "registered",
    action: "register",
    email,
    sequenceId: event.sequenceId,
    durationMs: elapsedMs(),
  });
  return { registered: true };
}

async function handleSend(
  event: Extract<SendEmailInput, { action: "send" }>,
  config: ReturnType<typeof resolveConfig>,
  sequenceId: string = "unknown",
  elapsedMs: () => number,
  prefetchedProfile?: SubscriberProfile | null,
): Promise<SendOutput> {
  const email = normalizeEmail(event.subscriber.email);

  let templateKey: string;
  let subject: string;
  if (event.variants !== undefined) {
    if (event.variants.length === 0) {
      throw new Error("Send event variants must not be empty");
    }
    const index = selectVariant(email, sequenceId, event.variants.length);
    templateKey = event.variants[index].templateKey;
    subject = event.variants[index].subject;
    logger.debug("Selected A/B variant", {
      email,
      sequenceId,
      variantIndex: index,
      templateKey,
    });
  } else {
    templateKey = event.templateKey;
    subject = event.subject;
  }

  const profile =
    prefetchedProfile !== undefined
      ? prefetchedProfile
      : await getSubscriberProfile(config.tableName, email);

  if (profile?.unsubscribed && !event.transactional) {
    logger.info("Email send skipped", {
      outcome: "skipped_unsubscribed",
      action: "send",
      email,
      sequenceId,
      templateKey,
      durationMs: elapsedMs(),
    });
    return { sent: false, reason: "unsubscribed" };
  }
  if (profile?.suppressed) {
    logger.info("Email send skipped", {
      outcome: "skipped_suppressed",
      action: "send",
      email,
      sequenceId,
      templateKey,
      durationMs: elapsedMs(),
    });
    return { sent: false, reason: "suppressed" };
  }

  const sender = event.sender;
  if (!sender?.fromEmail) {
    throw new Error("Missing sender.fromEmail in event payload");
  }

  const displayNameMap = await loadDisplayNames(config.templateBucket);
  const attributes =
    (profile ? extractAttributes(profile) : null) ?? event.subscriber.attributes ?? {};
  const displayNames = resolveDisplayNames(displayNameMap, attributes);

  const hasUnsubscribeBaseUrl = Boolean(config.unsubscribeBaseUrl);
  const wantsListUnsubscribe = !event.transactional && sender.listUnsubscribe !== false;

  if (wantsListUnsubscribe && !hasUnsubscribeBaseUrl) {
    logger.warn(
      "UNSUBSCRIBE_BASE_URL is empty for marketing send; omitting List-Unsubscribe headers",
      {
        email,
        sequenceId,
        templateKey,
      },
    );
  }

  const unsubscribeUrl = hasUnsubscribeBaseUrl
    ? `${config.unsubscribeBaseUrl}?token=${generateToken(
        email,
        requireUnsubscribeSecret(config),
        sequenceId,
        templateKey,
      )}`
    : "";

  const context = {
    email,
    firstName: event.subscriber.firstName,
    ...attributes,
    ...displayNames,
    unsubscribeUrl,
    currentYear: new Date().getFullYear(),
  };

  const renderContext = context as Parameters<typeof renderTemplateBundle>[2];
  const { html: htmlBody, text: textBody } = await renderTemplateBundle(
    config.templateBucket,
    templateKey,
    renderContext,
  );
  const renderedSubject = await renderString(subject, renderContext);

  const fromAddress = formatFromAddress(sender.fromName ?? "", sender.fromEmail);

  const messageId = await sendEmail({
    from: fromAddress,
    to: email,
    subject: renderedSubject,
    htmlBody,
    textBody,
    configurationSetName: config.sesConfigSet,
    unsubscribeUrl,
    replyToAddress: sender.replyToEmail || undefined,
    templateKey,
    sequenceId,
    listUnsubscribe: wantsListUnsubscribe && hasUnsubscribeBaseUrl,
  });

  await writeSendLog(
    config.tableName,
    email,
    {
      templateKey,
      sequenceId,
      subject: renderedSubject,
      sesMessageId: messageId,
    },
    config.dataTtlDays,
  );

  logger.info("Email sent", {
    outcome: "sent",
    action: "send",
    email,
    sequenceId,
    templateKey,
    sesMessageId: messageId,
    durationMs: elapsedMs(),
  });
  return { sent: true, messageId };
}

function selectVariant(email: string, sequenceId: string, count: number): number {
  const hash = createHash("sha256").update(`${email}:${sequenceId}`).digest();
  return hash.readUInt32BE(0) % count;
}
