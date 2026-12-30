import type { Context } from "aws-lambda";
import { normalizeEmail } from "@mailshot/shared";
import { resolveConfig } from "../lib/config.js";
import { stopSequenceExecution } from "../lib/execution-stopper.js";
import { createLogger, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("sequence-exit");

interface SequenceExitEvent {
  email: string;
  sequenceId: string;
}

export const handler = async (
  event: SequenceExitEvent,
  context?: Context,
): Promise<{ stopped: boolean }> => {
  return withHandlerLogger("sequence-exit", context, async ({ elapsedMs }) => {
    const email = normalizeEmail(event.email);
    logger.debug("SequenceExit invoked", { email, sequenceId: event.sequenceId });
    const config = resolveConfig();

    const stopped = await stopSequenceExecution(config.tableName, email, event.sequenceId);

    logger.info("SequenceExit complete", {
      outcome: stopped ? "stopped" : "not_found",
      email,
      sequenceId: event.sequenceId,
      stopped,
      durationMs: elapsedMs(),
    });

    return { stopped };
  });
};
