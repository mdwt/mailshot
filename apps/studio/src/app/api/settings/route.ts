import { NextResponse } from "next/server";
import { z } from "zod";
import { createDefaultAiRegistry } from "@mailshot/ai";
import { DEFAULT_BRAND_THEME } from "@mailshot/sdk/admin";
import type { AiProviderConfig, AiProviderId, EmailBrandTheme } from "@mailshot/shared";
import { writeProjectEnv } from "@/lib/local-project";
import {
  getAiConfig,
  getProjectDir,
  getStudioEnv,
  getStudioMode,
  tryGetAdmin,
} from "@/lib/studio-context";

export const dynamic = "force-dynamic";

const SAFE_ENV_KEYS = [
  "STACK_NAME",
  "REGION",
  "AWS_PROFILE",
  "TABLE_NAME",
  "EVENTS_TABLE_NAME",
  "TEMPLATE_BUCKET_NAME",
  "EVENT_BUS_NAME",
  "SES_CONFIG_SET_NAME",
  "SCHEDULER_ROLE_ARN",
  "BROADCAST_MAX_CONCURRENCY",
  "AI_PROVIDER",
  "AI_MODEL",
  "AI_BASE_URL",
  "AWS_BEDROCK_REGION",
] as const;

const SECRET_ENV_KEYS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "AI_API_KEY",
  "AWS_BEARER_TOKEN_BEDROCK",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
  "UNSUBSCRIBE_SECRET",
] as const;

const WRITABLE_ENV_KEYS = new Set<string>([...SAFE_ENV_KEYS, ...SECRET_ENV_KEYS]);

const brandThemeSchema = z.object({
  companyName: z.string().trim().min(1, "Company name is required."),
  logoUrl: z.string().trim().optional(),
  accentColor: z.string().trim().min(1),
  accentTextColor: z.string().trim().min(1),
  backgroundColor: z.string().trim().min(1),
  surfaceColor: z.string().trim().min(1),
  textColor: z.string().trim().min(1),
  mutedTextColor: z.string().trim().min(1),
  borderColor: z.string().trim().min(1),
  fontFamily: z.string().trim().min(1),
  borderRadius: z.number().min(0).max(32),
  physicalAddress: z.string().optional(),
  footerLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1),
        href: z.string().trim().min(1),
      }),
    )
    .optional(),
});

async function buildSettingsPayload() {
  const mode = getStudioMode();
  const projectDir = getProjectDir();
  const env = getStudioEnv();
  const { admin, config, missing } = tryGetAdmin();

  const sanitizedConfig = {
    region: config.region ?? "us-east-1",
    stackName: config.stackName ?? "",
    tableName: config.tableName ?? "",
    eventsTableName: config.eventsTableName ?? "",
    templateBucketName: config.templateBucketName ?? "",
    eventBusName: config.eventBusName ?? "",
    broadcastFnName: config.broadcastFnName ?? "",
    tagsFnName: config.tagsFnName ?? "",
    sesConfigSetName: config.sesConfigSetName ?? "",
    schedulerRoleArn: config.schedulerRoleArn ?? "",
    awsProfile: config.awsProfile ?? "",
    broadcastMaxConcurrency: env.BROADCAST_MAX_CONCURRENCY ?? "",
  };

  const envValues: Record<string, string> = {};
  for (const key of SAFE_ENV_KEYS) {
    envValues[key] = env[key] ?? "";
  }

  const envKeysPresent: Record<string, boolean> = {};
  for (const key of [...SAFE_ENV_KEYS, ...SECRET_ENV_KEYS]) {
    envKeysPresent[key] = Boolean(env[key] && env[key].trim().length > 0);
  }

  const registry = createDefaultAiRegistry();
  const aiProviders = registry.list();
  const rawAiConfig = getAiConfig();
  const activeAdapter = registry.get(rawAiConfig.provider);
  const aiValidation = activeAdapter.validateConfig(rawAiConfig);

  const aiConfig = {
    provider: rawAiConfig.provider,
    model: rawAiConfig.model,
    baseUrl: rawAiConfig.baseUrl ?? "",
    awsRegion: rawAiConfig.awsRegion ?? "",
    awsProfile: rawAiConfig.awsProfile ?? "",
    hasApiKey: Boolean(rawAiConfig.apiKey),
    hasAwsAccessKey: Boolean(rawAiConfig.awsAccessKeyId && rawAiConfig.awsSecretAccessKey),
  };

  let whoami = null;
  let stack = null;
  let ses = null;
  let brandTheme: EmailBrandTheme = DEFAULT_BRAND_THEME;
  const awsErrors: Record<string, string> = {};

  if (admin) {
    const [whoamiRes, stackRes, sesRes, brandRes] = await Promise.allSettled([
      admin.system.whoami(),
      admin.system.stackStatus(),
      admin.system.sesStatus(),
      admin.brand.getTheme(),
    ]);

    if (whoamiRes.status === "fulfilled") {
      whoami = whoamiRes.value;
    } else {
      awsErrors.whoami =
        whoamiRes.reason instanceof Error ? whoamiRes.reason.message : String(whoamiRes.reason);
    }

    if (stackRes.status === "fulfilled") {
      stack = stackRes.value;
    } else {
      awsErrors.stack =
        stackRes.reason instanceof Error ? stackRes.reason.message : String(stackRes.reason);
    }

    if (sesRes.status === "fulfilled") {
      ses = sesRes.value;
    } else {
      awsErrors.ses =
        sesRes.reason instanceof Error ? sesRes.reason.message : String(sesRes.reason);
    }

    if (brandRes.status === "fulfilled") {
      brandTheme = brandRes.value;
    } else {
      awsErrors.brandTheme =
        brandRes.reason instanceof Error ? brandRes.reason.message : String(brandRes.reason);
    }
  }

  return {
    mode,
    projectDir,
    awsConfigured: admin !== null,
    missing,
    config: sanitizedConfig,
    envValues,
    envKeysPresent,
    whoami,
    stack,
    ses,
    awsErrors,
    aiProviders,
    aiConfig,
    aiValidation,
    brandTheme,
  };
}

export async function GET() {
  try {
    const payload = await buildSettingsPayload();
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load studio settings.",
      },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action =
    typeof body.action === "string"
      ? body.action
      : body.env
        ? "update_env"
        : body.brandTheme
          ? "save_brand_theme"
          : "";

  if (action === "update_env") {
    const mode = getStudioMode();
    const projectDir = getProjectDir();
    if (mode !== "local" || !projectDir) {
      return NextResponse.json(
        {
          error:
            "Environment editing is only available in local mode. Set environment variables in your cloud host instead.",
        },
        { status: 403 },
      );
    }

    const rawEnv = body.env;
    if (!rawEnv || typeof rawEnv !== "object") {
      return NextResponse.json({ error: "env object is required." }, { status: 400 });
    }

    const sanitizedUpdates: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(rawEnv as Record<string, unknown>)) {
      if (!WRITABLE_ENV_KEYS.has(key)) continue;
      if (value === null) {
        sanitizedUpdates[key] = null;
      } else if (typeof value === "string") {
        const trimmed = value.trim();
        sanitizedUpdates[key] = trimmed.length === 0 ? null : trimmed;
      }
    }

    try {
      writeProjectEnv(projectDir, sanitizedUpdates);
      const nextPayload = await buildSettingsPayload();
      return NextResponse.json({ ok: true, ...nextPayload });
    } catch (err) {
      return NextResponse.json(
        {
          error: err instanceof Error ? err.message : "Failed to write .env file.",
        },
        { status: 500 },
      );
    }
  }

  if (action === "save_brand_theme") {
    const { admin, error } = tryGetAdmin();
    if (!admin) {
      return NextResponse.json({ error: error ?? "AWS stack is not configured." }, { status: 400 });
    }

    const parsed = brandThemeSchema.safeParse(body.brandTheme);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid brand theme values.",
        },
        { status: 400 },
      );
    }

    try {
      const saved = await admin.brand.saveTheme({
        ...DEFAULT_BRAND_THEME,
        ...parsed.data,
        logoUrl: parsed.data.logoUrl || undefined,
        physicalAddress: parsed.data.physicalAddress ?? "",
        footerLinks: parsed.data.footerLinks ?? [],
      });
      return NextResponse.json({ ok: true, brandTheme: saved });
    } catch (err) {
      return NextResponse.json(
        {
          error: err instanceof Error ? err.message : "Failed to save brand theme.",
        },
        { status: 500 },
      );
    }
  }

  if (action === "test_connection") {
    const target = body.target === "ai" ? "ai" : "aws";

    if (target === "ai") {
      const overrides = (body.aiOverrides ?? {}) as Partial<AiProviderConfig>;
      const validProviders = new Set<AiProviderId>([
        "anthropic",
        "bedrock",
        "openai",
        "google",
        "openai-compatible",
      ]);
      const providerOverride =
        overrides.provider && validProviders.has(overrides.provider)
          ? overrides.provider
          : undefined;

      const resolved = getAiConfig({
        ...overrides,
        ...(providerOverride ? { provider: providerOverride } : {}),
      });
      const registry = createDefaultAiRegistry();
      const adapter = registry.get(resolved.provider);
      const validation = adapter.validateConfig(resolved);

      if (!validation.valid) {
        return NextResponse.json({
          ok: false,
          target: "ai",
          provider: resolved.provider,
          model: resolved.model,
          validation,
          message: `Missing required configuration: ${validation.missing.join(", ")}`,
        });
      }

      try {
        registry.resolveModel(resolved);
        return NextResponse.json({
          ok: true,
          target: "ai",
          provider: resolved.provider,
          model: resolved.model,
          validation,
          message: `${adapter.label} adapter configured for ${resolved.model}.`,
        });
      } catch (err) {
        return NextResponse.json({
          ok: false,
          target: "ai",
          provider: resolved.provider,
          model: resolved.model,
          validation,
          message: err instanceof Error ? err.message : "Unable to initialize AI model.",
        });
      }
    }

    const { admin, error } = tryGetAdmin();
    if (!admin) {
      return NextResponse.json(
        {
          ok: false,
          target: "aws",
          message: error ?? "AWS stack is not configured.",
        },
        { status: 400 },
      );
    }

    const [whoamiRes, stackRes, sesRes] = await Promise.allSettled([
      admin.system.whoami(),
      admin.system.stackStatus(),
      admin.system.sesStatus(),
    ]);

    const ok = whoamiRes.status === "fulfilled";
    return NextResponse.json({
      ok,
      target: "aws",
      whoami: whoamiRes.status === "fulfilled" ? whoamiRes.value : null,
      stack: stackRes.status === "fulfilled" ? stackRes.value : null,
      ses: sesRes.status === "fulfilled" ? sesRes.value : null,
      errors: {
        ...(whoamiRes.status === "rejected"
          ? {
              whoami:
                whoamiRes.reason instanceof Error
                  ? whoamiRes.reason.message
                  : String(whoamiRes.reason),
            }
          : {}),
        ...(stackRes.status === "rejected"
          ? {
              stack:
                stackRes.reason instanceof Error
                  ? stackRes.reason.message
                  : String(stackRes.reason),
            }
          : {}),
        ...(sesRes.status === "rejected"
          ? {
              ses: sesRes.reason instanceof Error ? sesRes.reason.message : String(sesRes.reason),
            }
          : {}),
      },
      message: ok
        ? `Connected to AWS account ${whoamiRes.value.account} (${whoamiRes.value.region}).`
        : "Unable to authenticate with AWS STS.",
    });
  }

  return NextResponse.json({ error: "Unsupported settings action." }, { status: 400 });
}
