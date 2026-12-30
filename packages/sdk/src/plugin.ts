import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { MAILSHOT_ENV } from "@mailshot/shared";
import { Mailshot } from "./index.js";

export interface PluginRequest {
  method: string;
  path: string;
  headers: Record<string, string>;
  query: Record<string, string>;
  rawBody: string;
  json<T = unknown>(): T;
}

export interface PluginResponse {
  statusCode?: number;
  headers?: Record<string, string>;
  body?: string | Record<string, unknown>;
}

export interface PluginContext {
  mailshot: Mailshot;
  env: Record<string, string>;
}

export type PluginHandler = (
  req: PluginRequest,
  ctx: PluginContext,
) => Promise<PluginResponse | void>;

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`Missing required Mailshot plugin environment variable: ${key}`);
  }
  return val;
}

export function definePlugin(
  handler: PluginHandler,
): (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2> {
  const pluginId = requireEnv(MAILSHOT_ENV.PLUGIN_ID);
  const eventBusName = requireEnv(MAILSHOT_ENV.EVENT_BUS_NAME);
  const tagsFnName = requireEnv(MAILSHOT_ENV.TAGS_FN_NAME);
  const broadcastFnName = requireEnv(MAILSHOT_ENV.BROADCAST_FN_NAME);

  const mailshot = new Mailshot({
    eventBusName,
    tagsFnName,
    broadcastFnName,
  });

  const env: Record<string, string> = {};
  const declaredKeys = (process.env[MAILSHOT_ENV.PLUGIN_ENV_KEYS] ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  for (const key of declaredKeys) {
    if (process.env[key] !== undefined) {
      env[key] = process.env[key]!;
    }
  }

  const ctx: PluginContext = { mailshot, env };

  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(event.headers ?? {})) {
      if (v !== undefined) headers[k.toLowerCase()] = v;
    }

    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(event.queryStringParameters ?? {})) {
      if (v !== undefined) query[k] = v;
    }

    const rawBody = event.body
      ? event.isBase64Encoded
        ? Buffer.from(event.body, "base64").toString("utf-8")
        : event.body
      : "";

    const req: PluginRequest = {
      method: event.requestContext?.http?.method ?? "POST",
      path: event.rawPath ?? "/",
      headers,
      query,
      rawBody,
      json<T = unknown>(): T {
        return JSON.parse(rawBody) as T;
      },
    };

    try {
      const result = await handler(req, ctx);
      if (!result) {
        return { statusCode: 200 };
      }

      const statusCode = result.statusCode ?? 200;
      const outHeaders: Record<string, string> = { ...(result.headers ?? {}) };

      if (result.body === undefined) {
        return { statusCode, headers: outHeaders };
      }

      if (typeof result.body === "string") {
        return { statusCode, headers: outHeaders, body: result.body };
      }

      const hasContentType = Object.keys(outHeaders).some(
        (k) => k.toLowerCase() === "content-type",
      );
      if (!hasContentType) {
        outHeaders["content-type"] = "application/json";
      }

      return {
        statusCode,
        headers: outHeaders,
        body: JSON.stringify(result.body),
      };
    } catch (err) {
      process.stderr.write(
        `${JSON.stringify({
          level: "error",
          source: "mailshot-plugin",
          pluginId,
          message: "Unhandled plugin error",
          error: err instanceof Error ? err.message : String(err),
          ...(err instanceof Error && err.stack ? { stack: err.stack } : {}),
        })}\n`,
      );
      return {
        statusCode: 500,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ error: "Internal error" }),
      };
    }
  };
}
