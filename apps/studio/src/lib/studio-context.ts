import * as fs from "node:fs";
import * as path from "node:path";
import { resolveAiConfigFromEnv } from "@mailshot/ai";
import {
  MailshotAdmin,
  findEnvFile,
  parseEnvFile,
  type MailshotAdminConfig,
} from "@mailshot/sdk/admin";
import type { AiProviderConfig, AiProviderId } from "@mailshot/shared";

export type StudioMode = "local" | "cloud";

export interface TryGetAdminResult {
  admin: MailshotAdmin | null;
  config: Partial<MailshotAdminConfig>;
  missing: string[];
  error?: string;
}

const VALID_AI_PROVIDERS = new Set<AiProviderId>([
  "anthropic",
  "bedrock",
  "openai",
  "google",
  "openai-compatible",
]);

/**
 * Locate the user's Mailshot project directory when running in local mode.
 * Returns null in cloud mode or when no local project directory exists.
 */
export function getProjectDir(): string | null {
  const envDir = process.env.MAILSHOT_PROJECT_DIR;
  if (envDir) {
    const resolved = path.resolve(envDir);
    if (fs.existsSync(resolved)) {
      return resolved;
    }
  }

  if (process.env.STUDIO_MODE === "cloud") {
    return null;
  }

  let dir = path.resolve(/*turbopackIgnore: true*/ process.cwd());
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(dir, "sequences"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return null;
}

/**
 * Determine whether Mailshot Studio is operating against a local project
 * directory (with file-system workflows & deploy) or as a cloud control plane.
 */
export function getStudioMode(): StudioMode {
  const explicit = process.env.STUDIO_MODE?.toLowerCase();
  if (explicit === "cloud") return "cloud";
  if (explicit === "local") return "local";
  return getProjectDir() ? "local" : "cloud";
}

/**
 * Read merged environment variables from process.env and the local project's .env.
 * Non-empty process.env values take precedence over .env values.
 */
export function getStudioEnv(): Record<string, string> {
  const merged: Record<string, string> = {};

  const projectDir = getProjectDir();
  const envPath = projectDir ? path.join(projectDir, ".env") : findEnvFile(process.cwd());

  if (envPath && fs.existsSync(envPath)) {
    Object.assign(merged, parseEnvFile(envPath));
  }

  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string" && value.length > 0) {
      merged[key] = value;
    }
  }

  return merged;
}

/**
 * Attempt to construct a MailshotAdmin client without throwing when AWS stack
 * variables are not yet configured. Pages can render a setup banner gracefully.
 */
export function tryGetAdmin(overrides?: Partial<MailshotAdminConfig>): TryGetAdminResult {
  const env = getStudioEnv();
  const get = (key: string): string | undefined => env[key];

  const region = overrides?.region ?? get("REGION") ?? get("AWS_REGION") ?? "us-east-1";
  const stackName = overrides?.stackName ?? get("STACK_NAME");
  const tableName = overrides?.tableName ?? get("TABLE_NAME");
  const eventsTableName = overrides?.eventsTableName ?? get("EVENTS_TABLE_NAME");
  const templateBucketName = overrides?.templateBucketName ?? get("TEMPLATE_BUCKET_NAME");
  const eventBusName = overrides?.eventBusName ?? get("EVENT_BUS_NAME");

  const partialConfig: Partial<MailshotAdminConfig> = {
    region,
    stackName,
    tableName,
    eventsTableName,
    templateBucketName,
    eventBusName,
    broadcastFnName:
      overrides?.broadcastFnName ?? (stackName ? `${stackName}-broadcast` : undefined),
    tagsFnName: overrides?.tagsFnName ?? (stackName ? `${stackName}-tags` : undefined),
    sesConfigSetName: overrides?.sesConfigSetName ?? get("SES_CONFIG_SET_NAME"),
    schedulerRoleArn: overrides?.schedulerRoleArn ?? get("SCHEDULER_ROLE_ARN"),
    broadcastFnArn: overrides?.broadcastFnArn ?? get("BROADCAST_FN_ARN"),
    awsProfile: overrides?.awsProfile ?? get("AWS_PROFILE"),
    credentials: overrides?.credentials,
  };

  const missing: string[] = [];
  if (!stackName) missing.push("STACK_NAME");
  if (!tableName) missing.push("TABLE_NAME");
  if (!eventsTableName) missing.push("EVENTS_TABLE_NAME");
  if (!templateBucketName) missing.push("TEMPLATE_BUCKET_NAME");
  if (!eventBusName) missing.push("EVENT_BUS_NAME");

  if (missing.length > 0) {
    return {
      admin: null,
      config: partialConfig,
      missing,
      error: `AWS stack is not configured yet. Missing: ${missing.join(", ")}.`,
    };
  }

  const fullConfig: MailshotAdminConfig = {
    region,
    stackName: stackName!,
    tableName: tableName!,
    eventsTableName: eventsTableName!,
    templateBucketName: templateBucketName!,
    eventBusName: eventBusName!,
    broadcastFnName: partialConfig.broadcastFnName!,
    tagsFnName: partialConfig.tagsFnName!,
    sesConfigSetName: partialConfig.sesConfigSetName,
    schedulerRoleArn: partialConfig.schedulerRoleArn,
    broadcastFnArn: partialConfig.broadcastFnArn,
    awsProfile: partialConfig.awsProfile,
    credentials: partialConfig.credentials,
  };

  try {
    const admin = new MailshotAdmin(fullConfig);
    return { admin, config: fullConfig, missing: [] };
  } catch (err) {
    return {
      admin: null,
      config: partialConfig,
      missing: [],
      error: err instanceof Error ? err.message : "Unable to initialize MailshotAdmin client.",
    };
  }
}

/**
 * Resolve the active AI provider configuration from local .env, process.env,
 * and optional runtime overrides (such as request headers or settings form).
 */
export function getAiConfig(overrides?: Partial<AiProviderConfig>): AiProviderConfig {
  const env = getStudioEnv();

  const rawProvider = overrides?.provider ?? env.AI_PROVIDER;
  let envProvider: AiProviderId | undefined;
  if (rawProvider && VALID_AI_PROVIDERS.has(rawProvider as AiProviderId)) {
    envProvider = rawProvider as AiProviderId;
  } else if (env.ANTHROPIC_API_KEY) {
    envProvider = "anthropic";
  } else if (env.OPENAI_API_KEY) {
    envProvider = "openai";
  } else if (env.GOOGLE_GENERATIVE_AI_API_KEY) {
    envProvider = "google";
  } else if (env.AI_BASE_URL) {
    envProvider = "openai-compatible";
  }

  const providerSpecificKey =
    envProvider === "anthropic"
      ? env.ANTHROPIC_API_KEY
      : envProvider === "openai"
        ? env.OPENAI_API_KEY
        : envProvider === "google"
          ? env.GOOGLE_GENERATIVE_AI_API_KEY
          : undefined;

  return resolveAiConfigFromEnv({
    provider: envProvider,
    model: overrides?.model ?? env.AI_MODEL,
    apiKey: overrides?.apiKey ?? env.AI_API_KEY ?? providerSpecificKey,
    baseUrl: overrides?.baseUrl ?? env.AI_BASE_URL,
    awsRegion: overrides?.awsRegion ?? env.AWS_BEDROCK_REGION ?? env.AWS_REGION ?? env.REGION,
    awsProfile: overrides?.awsProfile ?? env.AWS_PROFILE,
    awsAccessKeyId: overrides?.awsAccessKeyId ?? env.AWS_ACCESS_KEY_ID,
    awsSecretAccessKey: overrides?.awsSecretAccessKey ?? env.AWS_SECRET_ACCESS_KEY,
    awsSessionToken: overrides?.awsSessionToken ?? env.AWS_SESSION_TOKEN,
  });
}

/**
 * Lightweight shell metadata safe to serialize into client components.
 */
export interface StudioShellStatus {
  mode: StudioMode;
  projectDir: string | null;
  stackName: string | null;
  region: string;
  awsConfigured: boolean;
}

export function getStudioShellStatus(): StudioShellStatus {
  const mode = getStudioMode();
  const projectDir = getProjectDir();
  const { admin, config } = tryGetAdmin();
  return {
    mode,
    projectDir,
    stackName: config.stackName ?? null,
    region: config.region ?? "us-east-1",
    awsConfigured: admin !== null,
  };
}
