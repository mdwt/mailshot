import { AsyncLocalStorage } from "node:async_hooks";
import { Logger } from "@aws-lambda-powertools/logger";
import type { Context } from "aws-lambda";

export interface LogFields {
  [key: string]: unknown;
}

export interface InvocationLogContext {
  handler: string;
  awsRequestId?: string;
  functionName?: string;
}

export interface StructuredLogger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
}

const invocationStorage = new AsyncLocalStorage<InvocationLogContext>();

export function extractErrorFields(err: unknown): {
  errorName: string;
  errorMessage: string;
} {
  if (err instanceof Error) {
    return { errorName: err.name, errorMessage: err.message };
  }
  if (err && typeof err === "object" && "name" in err && "message" in err) {
    return {
      errorName: String((err as { name: unknown }).name),
      errorMessage: String((err as { message: unknown }).message),
    };
  }
  return { errorName: "UnknownError", errorMessage: String(err) };
}

function withInvocationFields(fields?: LogFields): LogFields | undefined {
  const store = invocationStorage.getStore();
  if (!store) {
    return fields;
  }

  const contextFields: LogFields = {
    handler: store.handler,
    ...(store.awsRequestId ? { awsRequestId: store.awsRequestId } : {}),
    ...(store.functionName ? { functionName: store.functionName } : {}),
  };

  return fields ? { ...contextFields, ...fields } : contextFields;
}

/**
 * Creates a structured Logger scoped to a component or handler name.
 * Automatically enriches all log entries with invocation context
 * (handler, awsRequestId, functionName) when invoked inside `withHandlerLogger`.
 * LOG_LEVEL is controlled via environment variable (default: INFO).
 */
export function createLogger(serviceName: string): StructuredLogger {
  const base = new Logger({ serviceName });

  return {
    debug(message: string, fields?: LogFields): void {
      const merged = withInvocationFields(fields);
      if (merged) {
        base.debug(message, merged);
      } else {
        base.debug(message);
      }
    },
    info(message: string, fields?: LogFields): void {
      const merged = withInvocationFields(fields);
      if (merged) {
        base.info(message, merged);
      } else {
        base.info(message);
      }
    },
    warn(message: string, fields?: LogFields): void {
      const merged = withInvocationFields(fields);
      if (merged) {
        base.warn(message, merged);
      } else {
        base.warn(message);
      }
    },
    error(message: string, fields?: LogFields): void {
      const merged = withInvocationFields(fields);
      if (merged) {
        base.error(message, merged);
      } else {
        base.error(message);
      }
    },
  };
}

/**
 * Wraps a Lambda handler invocation in an AsyncLocalStorage context so every
 * downstream module log automatically carries `handler`, `awsRequestId`, and
 * `functionName`. Also tracks `elapsedMs()` and logs unhandled errors with
 * standardized `{ outcome: "error", durationMs, errorName, errorMessage }`.
 */
export async function withHandlerLogger<T>(
  handlerName: string,
  context: Context | undefined,
  fn: (helpers: { elapsedMs: () => number }) => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  const elapsedMs = () => Date.now() - startedAt;
  const store: InvocationLogContext = {
    handler: handlerName,
    awsRequestId: context?.awsRequestId,
    functionName: context?.functionName,
  };
  const handlerLogger = createLogger(handlerName);

  return invocationStorage.run(store, async () => {
    try {
      return await fn({ elapsedMs });
    } catch (err) {
      handlerLogger.error("Handler failed with unhandled error", {
        outcome: "error",
        durationMs: elapsedMs(),
        ...extractErrorFields(err),
      });
      throw err;
    }
  });
}
