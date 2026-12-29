import { SFNClient, StopExecutionCommand } from "@aws-sdk/client-sfn";
import { normalizeEmail } from "@mailshot/shared";
import { getExecution, getAllExecutions, deleteExecution } from "./dynamo-client.js";
import { createLogger, extractErrorFields } from "./logger.js";

const logger = createLogger("execution-stopper");
const sfn = new SFNClient({});

export async function stopSequenceExecution(
  tableName: string,
  email: string,
  sequenceId: string,
): Promise<boolean> {
  const normalized = normalizeEmail(email);
  const exec = await getExecution(tableName, normalized, sequenceId);
  if (!exec) {
    logger.debug("No active execution found for sequence", { email: normalized, sequenceId });
    return false;
  }

  try {
    await sfn.send(
      new StopExecutionCommand({
        executionArn: exec.executionArn,
        cause: "Exit event received",
      }),
    );
    logger.debug("Stopped execution for exit event", {
      email: normalized,
      sequenceId,
      executionArn: exec.executionArn,
    });
  } catch (err) {
    logger.warn("Failed to stop execution (may already be stopped)", {
      email: normalized,
      sequenceId,
      executionArn: exec.executionArn,
      ...extractErrorFields(err),
    });
  }

  await deleteExecution(tableName, normalized, sequenceId);
  return true;
}

export async function stopAllExecutions(
  tableName: string,
  email: string,
  skipTransactional: boolean,
): Promise<void> {
  const normalized = normalizeEmail(email);
  const all = await getAllExecutions(tableName, normalized);
  const executions = skipTransactional ? all.filter((e) => !e.transactional) : all;
  logger.debug("Stopping executions for subscriber", {
    email: normalized,
    skipTransactional,
    candidateCount: all.length,
    stoppingCount: executions.length,
  });

  await Promise.all(
    executions.map(async (exec) => {
      try {
        await sfn.send(
          new StopExecutionCommand({
            executionArn: exec.executionArn,
            cause: "Subscriber unsubscribed or suppressed",
          }),
        );
        logger.debug("Stopped execution", {
          email: normalized,
          sequenceId: exec.sequenceId,
          executionArn: exec.executionArn,
        });
      } catch (err) {
        logger.warn("Failed to stop execution (may already be stopped)", {
          email: normalized,
          sequenceId: exec.sequenceId,
          executionArn: exec.executionArn,
          ...extractErrorFields(err),
        });
      }
      await deleteExecution(tableName, normalized, exec.sequenceId);
    }),
  );
}
