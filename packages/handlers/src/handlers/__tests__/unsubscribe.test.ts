import { vi } from "vitest";
import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";

const mockResolveConfig = vi.fn();
const mockValidateToken = vi.fn();
const mockSetProfileFlag = vi.fn();
const mockWriteEmailEvent = vi.fn();
const mockIncrementSequenceCounter = vi.fn();
const mockStopAllExecutions = vi.fn();

vi.mock("../../lib/config.js", () => ({
  resolveConfig: () => mockResolveConfig(),
  requireUnsubscribeSecret: (cfg: { unsubscribeSecret?: string }) => {
    if (!cfg.unsubscribeSecret) {
      throw new Error("Missing required environment variable: UNSUBSCRIBE_SECRET");
    }
    return cfg.unsubscribeSecret;
  },
}));

vi.mock("../../lib/unsubscribe-token.js", () => ({
  validateToken: (...args: unknown[]) => mockValidateToken(...args),
}));

vi.mock("../../lib/dynamo-client.js", () => ({
  setProfileFlag: (...args: unknown[]) => mockSetProfileFlag(...args),
  writeEmailEvent: (...args: unknown[]) => mockWriteEmailEvent(...args),
  incrementSequenceCounter: (...args: unknown[]) => mockIncrementSequenceCounter(...args),
}));

vi.mock("../../lib/execution-stopper.js", () => ({
  stopAllExecutions: (...args: unknown[]) => mockStopAllExecutions(...args),
}));

const { handler } = await import("../unsubscribe.js");

const CONFIG = {
  tableName: "TestTable",
  eventsTableName: "EventsTable",
  unsubscribeSecret: "test-secret",
};

function makeEvent(
  method: string,
  opts: {
    queryStringParameters?: Record<string, string | undefined>;
    body?: string;
    isBase64Encoded?: boolean;
  } = {},
) {
  return {
    requestContext: { http: { method } },
    ...opts,
  };
}

function expectSecurityHeaders(headers: Record<string, string | number | boolean> | undefined) {
  expect(headers).toMatchObject({
    "Content-Type": "text/html; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
  });
}

beforeEach(() => {
  mockResolveConfig.mockReset().mockReturnValue(CONFIG);
  mockValidateToken.mockReset();
  mockSetProfileFlag.mockReset().mockResolvedValue(undefined);
  mockWriteEmailEvent.mockReset().mockResolvedValue(undefined);
  mockIncrementSequenceCounter.mockReset().mockResolvedValue(undefined);
  mockStopAllExecutions.mockReset().mockResolvedValue(undefined);
});

describe("unsubscribe handler", () => {
  describe("HTTP method safety", () => {
    it("returns 200 with security headers and performs no mutation on HEAD", async () => {
      const result = (await handler(
        makeEvent("HEAD", { queryStringParameters: { token: "any-token" } }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(200);
      expect(result.body).toBe("");
      expectSecurityHeaders(result.headers);
      expect(mockValidateToken).not.toHaveBeenCalled();
      expect(mockSetProfileFlag).not.toHaveBeenCalled();
      expect(mockStopAllExecutions).not.toHaveBeenCalled();
    });

    it("returns 405 Method Not Allowed for unsupported HTTP methods (PUT)", async () => {
      const result = (await handler(makeEvent("PUT"))) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(405);
      expectSecurityHeaders(result.headers);
      expect(result.headers?.Allow).toBe("GET, POST, HEAD");
      expect(mockSetProfileFlag).not.toHaveBeenCalled();
    });
  });

  describe("GET confirmation page", () => {
    it("returns 400 when no token is provided", async () => {
      const result = (await handler(
        makeEvent("GET", { queryStringParameters: {} }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(400);
      expectSecurityHeaders(result.headers);
      expect(result.body).toContain("No unsubscribe token provided");
    });

    it("returns 400 for invalid token", async () => {
      mockValidateToken.mockReturnValueOnce({
        valid: false,
        reason: "invalid signature",
      });

      const result = (await handler(
        makeEvent("GET", { queryStringParameters: { token: "bad-token" } }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(400);
      expectSecurityHeaders(result.headers);
      expect(result.body).toContain("invalid");
      expect(mockSetProfileFlag).not.toHaveBeenCalled();
    });

    it("renders POST confirmation form without mutating subscriber state on GET", async () => {
      mockValidateToken.mockReturnValueOnce({
        valid: true,
        email: "user@example.com",
        sendTimestamp: "2026-01-01T00:00:00.000Z",
        sequenceId: "onboarding",
      });

      const result = (await handler(
        makeEvent("GET", { queryStringParameters: { token: 'valid"token<script>' } }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(200);
      expectSecurityHeaders(result.headers);
      expect(result.body).toContain('<form method="POST">');
      expect(result.body).toContain('value="valid&quot;token&lt;script&gt;"');
      expect(result.body).not.toContain("<script>");
      expect(mockSetProfileFlag).not.toHaveBeenCalled();
      expect(mockStopAllExecutions).not.toHaveBeenCalled();
      expect(mockWriteEmailEvent).not.toHaveBeenCalled();
    });
  });

  describe("POST unsubscribe execution", () => {
    it("unsubscribes via RFC 8058 query token, writes event, and increments sequence counter", async () => {
      mockValidateToken.mockReturnValueOnce({
        valid: true,
        email: "Alice@Example.com",
        sendTimestamp: "2026-01-01T00:00:00.000Z",
        sequenceId: "onboarding",
        templateKey: "onboarding/welcome",
      });

      const result = (await handler(
        makeEvent("POST", {
          queryStringParameters: { token: "valid-token" },
          body: "List-Unsubscribe=One-Click",
        }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(200);
      expectSecurityHeaders(result.headers);
      expect(result.body).toContain("unsubscribed");
      expect(mockSetProfileFlag).toHaveBeenCalledWith(
        "TestTable",
        "alice@example.com",
        "unsubscribed",
      );
      expect(mockStopAllExecutions).toHaveBeenCalledWith("TestTable", "alice@example.com", true);
      expect(mockWriteEmailEvent).toHaveBeenCalledWith(
        "EventsTable",
        expect.objectContaining({
          email: "alice@example.com",
          eventType: "unsubscribe",
          sequenceId: "onboarding",
          templateKey: "onboarding/welcome",
          sesMessageId: "unsubscribe",
          subject: "Unsubscribed",
        }),
      );
      expect(mockIncrementSequenceCounter).toHaveBeenCalledWith(
        "TestTable",
        "onboarding",
        "unsubscribe",
      );
    });

    it("accepts form-urlencoded token in POST body and defaults attribution when legacy token has no sequenceId", async () => {
      mockValidateToken.mockReturnValueOnce({
        valid: true,
        email: "user@example.com",
        sendTimestamp: "2026-01-01T00:00:00.000Z",
      });

      const result = (await handler(
        makeEvent("POST", {
          body: "token=form-body-token",
        }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(200);
      expect(mockValidateToken).toHaveBeenCalledWith("form-body-token", "test-secret");
      expect(mockWriteEmailEvent).toHaveBeenCalledWith(
        "EventsTable",
        expect.objectContaining({
          email: "user@example.com",
          eventType: "unsubscribe",
          sequenceId: "direct",
          templateKey: "unsubscribe",
          sesMessageId: "unsubscribe",
          subject: "Unsubscribed",
        }),
      );
      expect(mockIncrementSequenceCounter).not.toHaveBeenCalled();
    });

    it("returns clean HTML 500 when DynamoDB fails instead of throwing raw error", async () => {
      mockValidateToken.mockReturnValueOnce({
        valid: true,
        email: "user@example.com",
        sendTimestamp: "2026-01-01T00:00:00.000Z",
      });
      mockSetProfileFlag.mockRejectedValueOnce(new Error("DynamoDB unavailable"));

      const result = (await handler(
        makeEvent("POST", { queryStringParameters: { token: "valid-token" } }),
      )) as APIGatewayProxyStructuredResultV2;

      expect(result.statusCode).toBe(500);
      expectSecurityHeaders(result.headers);
      expect(result.body).toContain("Something went wrong");
    });
  });
});
