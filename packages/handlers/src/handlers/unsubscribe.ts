import { randomBytes } from "node:crypto";
import type { APIGatewayProxyResultV2, Context } from "aws-lambda";
import { normalizeEmail } from "@mailshot/shared";
import { resolveConfig, requireUnsubscribeSecret } from "../lib/config.js";
import { validateToken } from "../lib/unsubscribe-token.js";
import { setProfileFlag, writeEmailEvent, incrementSequenceCounter } from "../lib/dynamo-client.js";
import { stopAllExecutions } from "../lib/execution-stopper.js";
import { createLogger, extractErrorFields, withHandlerLogger } from "../lib/logger.js";

const logger = createLogger("unsubscribe");

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Type": "text/html; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
};

export interface UnsubscribeEvent {
  httpMethod?: string;
  requestContext?: {
    http?: {
      method?: string;
    };
  };
  queryStringParameters?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlPage(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;text-align:center;color:#333}h1{font-size:24px}p{font-size:16px;line-height:1.5;color:#666}button{margin-top:20px;padding:12px 24px;font-size:16px;font-weight:600;color:#fff;background:#111;border:none;border-radius:6px;cursor:pointer}button:hover{background:#333}</style>
</head><body>${body}</body></html>`;
}

function extractPostToken(event: UnsubscribeEvent): string | undefined {
  if (event.queryStringParameters?.token) {
    return event.queryStringParameters.token;
  }
  if (event.body) {
    const rawBody = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf8")
      : event.body;
    const params = new URLSearchParams(rawBody);
    const bodyToken = params.get("token");
    if (bodyToken) {
      return bodyToken;
    }
  }
  return undefined;
}

function resolveMethod(event: UnsubscribeEvent): string {
  return (event.requestContext?.http?.method ?? event.httpMethod ?? "GET").toUpperCase();
}

export const handler = async (
  event: UnsubscribeEvent,
  context?: Context,
): Promise<APIGatewayProxyResultV2> => {
  return withHandlerLogger("unsubscribe", context, async ({ elapsedMs }) => {
    const method = resolveMethod(event);

    if (method === "HEAD") {
      logger.info("Unsubscribe HEAD check", {
        outcome: "head_ok",
        method,
        durationMs: elapsedMs(),
      });
      return {
        statusCode: 200,
        headers: SECURITY_HEADERS,
        body: "",
      };
    }

    if (method !== "GET" && method !== "POST") {
      logger.warn("Unsupported HTTP method on unsubscribe endpoint", {
        outcome: "method_not_allowed",
        method,
        durationMs: elapsedMs(),
      });
      return {
        statusCode: 405,
        headers: {
          ...SECURITY_HEADERS,
          Allow: "GET, POST, HEAD",
        },
        body: htmlPage(
          "Method Not Allowed",
          "<h1>Method Not Allowed</h1><p>This endpoint only accepts GET, POST, and HEAD requests.</p>",
        ),
      };
    }

    try {
      const token =
        method === "POST" ? extractPostToken(event) : event.queryStringParameters?.token;

      if (!token) {
        logger.warn("Unsubscribe request missing token", {
          outcome: "missing_token",
          method,
          durationMs: elapsedMs(),
        });
        return {
          statusCode: 400,
          headers: SECURITY_HEADERS,
          body: htmlPage(
            "Invalid Request",
            "<h1>Invalid Request</h1><p>No unsubscribe token provided.</p>",
          ),
        };
      }

      const config = resolveConfig();
      const secret = requireUnsubscribeSecret(config);
      const result = validateToken(token, secret);

      if (!result.valid) {
        logger.warn("Invalid unsubscribe token", {
          outcome: "invalid_token",
          method,
          reason: result.reason,
          durationMs: elapsedMs(),
        });
        return {
          statusCode: 400,
          headers: SECURITY_HEADERS,
          body: htmlPage(
            "Invalid Link",
            "<h1>Invalid Link</h1><p>This unsubscribe link is invalid. Please contact support if you need help.</p>",
          ),
        };
      }

      const email = normalizeEmail(result.email);

      if (method === "GET") {
        logger.info("Rendered unsubscribe confirmation page", {
          outcome: "confirmation_rendered",
          method,
          email,
          sequenceId: result.sequenceId,
          templateKey: result.templateKey,
          durationMs: elapsedMs(),
        });
        return {
          statusCode: 200,
          headers: SECURITY_HEADERS,
          body: htmlPage(
            "Confirm Unsubscribe",
            `<h1>Confirm Unsubscribe</h1><p>Click the button below to unsubscribe from marketing emails. You may still receive important account or transactional emails.</p><form method="POST"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Unsubscribe</button></form>`,
          ),
        };
      }

      // POST: execute unsubscribe (supports RFC 8058 one-click & confirmation form)
      await setProfileFlag(config.tableName, email, "unsubscribed");
      await stopAllExecutions(config.tableName, email, true);

      const now = new Date();
      const timestamp = now.toISOString();
      const ttl = config.dataTtlDays
        ? Math.floor(now.getTime() / 1000) + config.dataTtlDays * 86400
        : undefined;
      const sequenceId = result.sequenceId ?? "direct";
      const templateKey = result.templateKey ?? "unsubscribe";

      if (config.eventsTableName) {
        await writeEmailEvent(config.eventsTableName, {
          email,
          eventType: "unsubscribe",
          sequenceId,
          templateKey,
          sesMessageId: "unsubscribe",
          subject: "Unsubscribed",
          timestamp,
          uniqueSuffix: randomBytes(3).toString("hex"),
          ...(ttl !== undefined ? { ttl } : {}),
        });
      }

      if (result.sequenceId) {
        try {
          await incrementSequenceCounter(config.tableName, result.sequenceId, "unsubscribe");
        } catch (err) {
          logger.warn("Failed to increment unsubscribe counter", {
            sequenceId: result.sequenceId,
            ...extractErrorFields(err),
          });
        }
      }

      logger.info("Unsubscribe complete", {
        outcome: "unsubscribed",
        method,
        email,
        sequenceId,
        templateKey,
        durationMs: elapsedMs(),
      });

      return {
        statusCode: 200,
        headers: SECURITY_HEADERS,
        body: htmlPage(
          "Unsubscribed",
          "<h1>You've been unsubscribed</h1><p>You won't receive any more marketing emails from us. You may still receive important account or transactional emails. If this was a mistake, please contact support.</p>",
        ),
      };
    } catch (err) {
      logger.error("Unsubscribe handler error", {
        outcome: "error",
        method,
        durationMs: elapsedMs(),
        ...extractErrorFields(err),
      });
      return {
        statusCode: 500,
        headers: SECURITY_HEADERS,
        body: htmlPage(
          "Something went wrong",
          "<h1>Something went wrong</h1><p>We could not process your unsubscribe request right now. Please try again shortly or contact support.</p>",
        ),
      };
    }
  });
};
