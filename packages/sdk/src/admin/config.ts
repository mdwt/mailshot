import * as fs from "node:fs";
import * as path from "node:path";
import { fromIni } from "@aws-sdk/credential-providers";

export type AwsCredentialProvider = ReturnType<typeof fromIni>;

export interface MailshotAdminConfig {
  region: string;
  stackName: string;
  tableName: string;
  eventsTableName: string;
  templateBucketName: string;
  eventBusName: string;
  broadcastFnName: string;
  tagsFnName: string;
  sesConfigSetName?: string;
  schedulerRoleArn?: string;
  broadcastFnArn?: string;
  awsProfile?: string;
  credentials?: AwsCredentialProvider;
}

export interface AwsClientOptions {
  region: string;
  credentials?: AwsCredentialProvider;
}

export function buildAwsClientOptions(config: MailshotAdminConfig): AwsClientOptions {
  const opts: AwsClientOptions = { region: config.region };
  if (config.credentials) {
    opts.credentials = config.credentials;
  } else if (config.awsProfile) {
    opts.credentials = fromIni({ profile: config.awsProfile });
  }
  return opts;
}

/**
 * Parse a .env file into a key-value map (skipping blanks and # comments).
 */
export function parseEnvFile(envPath: string): Record<string, string> {
  const env: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) env[key] = value;
  }
  return env;
}

export function findEnvFile(startDir: string = process.cwd()): string | null {
  let dir = path.resolve(startDir);
  for (let i = 0; i < 10; i++) {
    const candidate = path.join(dir, ".env");
    if (fs.existsSync(candidate)) return candidate;
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return null;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Load MailshotAdminConfig from environment variables merged with an optional .env file.
 * Useful for MCP, CLI scripts, and Mailshot Studio.
 */
export function loadAdminConfigFromEnv(options?: {
  projectDir?: string;
  overrides?: Partial<MailshotAdminConfig>;
}): MailshotAdminConfig {
  const envPath = options?.projectDir
    ? path.join(options.projectDir, ".env")
    : findEnvFile(process.cwd());
  const fileEnv = envPath ? parseEnvFile(envPath) : {};

  const get = (key: string): string | undefined => process.env[key] ?? fileEnv[key];

  const region = options?.overrides?.region ?? get("REGION") ?? get("AWS_REGION") ?? "us-east-1";
  const stackName = options?.overrides?.stackName ?? get("STACK_NAME");
  const tableName = options?.overrides?.tableName ?? get("TABLE_NAME");
  const eventsTableName = options?.overrides?.eventsTableName ?? get("EVENTS_TABLE_NAME");
  const templateBucketName = options?.overrides?.templateBucketName ?? get("TEMPLATE_BUCKET_NAME");
  const eventBusName = options?.overrides?.eventBusName ?? get("EVENT_BUS_NAME");

  if (!stackName || !tableName || !eventsTableName || !templateBucketName || !eventBusName) {
    throw new Error(
      "Missing required Mailshot configuration: STACK_NAME, TABLE_NAME, EVENTS_TABLE_NAME, TEMPLATE_BUCKET_NAME, EVENT_BUS_NAME.",
    );
  }

  return {
    region,
    stackName,
    tableName,
    eventsTableName,
    templateBucketName,
    eventBusName,
    broadcastFnName: options?.overrides?.broadcastFnName ?? `${stackName}-broadcast`,
    tagsFnName: options?.overrides?.tagsFnName ?? `${stackName}-tags`,
    sesConfigSetName: options?.overrides?.sesConfigSetName ?? get("SES_CONFIG_SET_NAME"),
    schedulerRoleArn: options?.overrides?.schedulerRoleArn ?? get("SCHEDULER_ROLE_ARN"),
    broadcastFnArn: options?.overrides?.broadcastFnArn ?? get("BROADCAST_FN_ARN"),
    awsProfile: options?.overrides?.awsProfile ?? get("AWS_PROFILE"),
    credentials: options?.overrides?.credentials,
  };
}
