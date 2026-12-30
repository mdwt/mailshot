import { vi } from "vitest";
import type { Context } from "aws-lambda";
import { createLogger, extractErrorFields, withHandlerLogger } from "../logger.js";

describe("logger", () => {
  it("extractErrorFields normalizes Error, AWS-like error objects, and primitives", () => {
    expect(extractErrorFields(new TypeError("bad type"))).toEqual({
      errorName: "TypeError",
      errorMessage: "bad type",
    });
    expect(extractErrorFields({ name: "ThrottlingException", message: "slow down" })).toEqual({
      errorName: "ThrottlingException",
      errorMessage: "slow down",
    });
    expect(extractErrorFields("raw string error")).toEqual({
      errorName: "UnknownError",
      errorMessage: "raw string error",
    });
  });

  it("propagates handler, awsRequestId, and functionName via AsyncLocalStorage to downstream loggers", async () => {
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const downstream = createLogger("dynamo-client");

    const ctx = {
      awsRequestId: "req-123",
      functionName: "mailshot-send-email",
    } as Context;

    try {
      const result = await withHandlerLogger("send-email", ctx, async ({ elapsedMs }) => {
        downstream.info("Downstream event", { email: "alice@example.com" });
        return elapsedMs();
      });

      expect(typeof result).toBe("number");
      expect(result).toBeGreaterThanOrEqual(0);

      const combined = stdoutSpy.mock.calls.map((c) => String(c[0])).join("\n");
      expect(combined).toContain('"handler":"send-email"');
      expect(combined).toContain('"awsRequestId":"req-123"');
      expect(combined).toContain('"functionName":"mailshot-send-email"');
      expect(combined).toContain('"email":"alice@example.com"');
    } finally {
      stdoutSpy.mockRestore();
    }
  });

  it("logs structured error fields and rethrows on unhandled handler error", async () => {
    const stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const ctx = { awsRequestId: "req-err", functionName: "mailshot-fn" } as Context;

    try {
      await expect(
        withHandlerLogger("broadcast", ctx, async () => {
          throw new RangeError("boom");
        }),
      ).rejects.toThrow("boom");

      const combined = [...stdoutSpy.mock.calls, ...stderrSpy.mock.calls]
        .map((c) => String(c[0]))
        .join("\n");
      expect(combined).toContain('"outcome":"error"');
      expect(combined).toContain('"errorName":"RangeError"');
      expect(combined).toContain('"errorMessage":"boom"');
      expect(combined).toContain('"awsRequestId":"req-err"');
    } finally {
      stdoutSpy.mockRestore();
      stderrSpy.mockRestore();
    }
  });
});
