import { parsePositiveInt } from "@mailshot/shared";

export interface ResolvedConfig {
  tableName: string;
  eventsTableName: string;
  templateBucket: string;
  sesConfigSet: string;
  unsubscribeBaseUrl: string;
  unsubscribeSecret: string;
  eventBusName: string;
  dataTtlDays?: number;
  replyForwardTo?: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function resolveConfig(): ResolvedConfig {
  return {
    tableName: required("TABLE_NAME"),
    eventsTableName: required("EVENTS_TABLE_NAME"),
    templateBucket: required("TEMPLATE_BUCKET"),
    sesConfigSet: required("SES_CONFIG_SET"),
    unsubscribeBaseUrl: process.env.UNSUBSCRIBE_BASE_URL ?? "",
    unsubscribeSecret: process.env.UNSUBSCRIBE_SECRET ?? "",
    eventBusName: process.env.EVENT_BUS_NAME ?? "",
    dataTtlDays: parsePositiveInt(process.env.DATA_TTL_DAYS),
    replyForwardTo: process.env.REPLY_FORWARD_TO || undefined,
  };
}

/**
 * Asserts UNSUBSCRIBE_SECRET is present. Only SendEmailFn and UnsubscribeFn
 * receive UNSUBSCRIBE_SECRET in their Lambda environment.
 */
export function requireUnsubscribeSecret(
  config: Pick<ResolvedConfig, "unsubscribeSecret">,
): string {
  if (!config.unsubscribeSecret) {
    throw new Error("Missing required environment variable: UNSUBSCRIBE_SECRET");
  }
  return config.unsubscribeSecret;
}
