"use client";

import * as React from "react";
import { Check, Cloud, Copy, Cpu, FileCode2, Palette, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AiProviderSummary, AiValidationResult } from "@mailshot/ai";
import type { CallerIdentityInfo, SesStatusInfo, StackStatusInfo } from "@mailshot/sdk/admin";
import type { AiProviderId, EmailBrandTheme } from "@mailshot/shared";
import {
  Badge,
  Button,
  Input,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  StatStrip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
} from "@/components/ui";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

type SettingsSection = "aws" | "ai" | "brand" | "env";

interface RedactedAiConfig {
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  awsRegion: string;
  awsProfile: string;
  hasApiKey: boolean;
  hasAwsAccessKey: boolean;
}

interface SettingsPayload {
  mode: "local" | "cloud";
  projectDir: string | null;
  awsConfigured: boolean;
  missing: string[];
  config: {
    region: string;
    stackName: string;
    tableName: string;
    eventsTableName: string;
    templateBucketName: string;
    eventBusName: string;
    broadcastFnName: string;
    tagsFnName: string;
    sesConfigSetName: string;
    schedulerRoleArn: string;
    awsProfile: string;
    broadcastMaxConcurrency: string;
  };
  envValues: Record<string, string>;
  envKeysPresent: Record<string, boolean>;
  whoami: CallerIdentityInfo | null;
  stack: StackStatusInfo | null;
  ses: SesStatusInfo | null;
  awsErrors: Record<string, string>;
  aiProviders: AiProviderSummary[];
  aiConfig: RedactedAiConfig;
  aiValidation: AiValidationResult;
  brandTheme: EmailBrandTheme;
}

interface EnvFieldSpec {
  key: string;
  label: string;
  hint: string;
  placeholder: string;
  required?: boolean;
}

const ENV_SCHEMA: EnvFieldSpec[] = [
  {
    key: "STACK_NAME",
    label: "Stack name",
    hint: "CloudFormation stack name (also prefixes Lambda functions)",
    placeholder: "mailshot-prod",
    required: true,
  },
  {
    key: "REGION",
    label: "AWS region",
    hint: "Primary AWS region for DynamoDB, S3, SES, and Scheduler",
    placeholder: "us-east-1",
    required: true,
  },
  {
    key: "AWS_PROFILE",
    label: "AWS profile",
    hint: "Optional local ~/.aws/credentials profile name",
    placeholder: "default",
  },
  {
    key: "TABLE_NAME",
    label: "Main DynamoDB table",
    hint: "Stores profiles, tags, executions, broadcasts, and brand theme",
    placeholder: "mailshot-table",
    required: true,
  },
  {
    key: "EVENTS_TABLE_NAME",
    label: "Events DynamoDB table",
    hint: "Stores delivery, open, click, bounce, complaint, and reply events",
    placeholder: "mailshot-events",
    required: true,
  },
  {
    key: "TEMPLATE_BUCKET_NAME",
    label: "Template S3 bucket",
    hint: "Bucket holding compiled .html, .txt, and .email.json templates",
    placeholder: "mailshot-templates-123456789012",
    required: true,
  },
  {
    key: "EVENT_BUS_NAME",
    label: "EventBridge bus name",
    hint: "Custom EventBridge bus triggering sequence workflows",
    placeholder: "mailshot-events-bus",
    required: true,
  },
  {
    key: "SES_CONFIG_SET_NAME",
    label: "SES configuration set",
    hint: "Optional SES configuration set for open/click tracking",
    placeholder: "mailshot-tracking",
  },
  {
    key: "SCHEDULER_ROLE_ARN",
    label: "Scheduler IAM role ARN",
    hint: "Required for EventBridge Scheduler one-shot broadcast scheduling",
    placeholder: "arn:aws:iam::123456789012:role/mailshot-scheduler-role",
  },
  {
    key: "BROADCAST_MAX_CONCURRENCY",
    label: "Broadcast max concurrency",
    hint: "Maximum parallel SES sends inside BroadcastFn (default 10)",
    placeholder: "10",
  },
];

const SECTION_NAV: Array<{
  id: SettingsSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  {
    id: "aws",
    label: "AWS & SES",
    description: "Connection, stack, quota",
    icon: Cloud,
  },
  {
    id: "ai",
    label: "AI providers",
    description: "Ports & adapters",
    icon: Cpu,
  },
  {
    id: "brand",
    label: "Brand kit",
    description: "Default email theme",
    icon: Palette,
  },
  {
    id: "env",
    label: "Environment",
    description: ".env configuration",
    icon: FileCode2,
  },
];

function getApiKeyEnvVarForProvider(provider: AiProviderId): string | null {
  switch (provider) {
    case "anthropic":
      return "ANTHROPIC_API_KEY";
    case "openai":
      return "OPENAI_API_KEY";
    case "google":
      return "GOOGLE_GENERATIVE_AI_API_KEY";
    case "openai-compatible":
      return "AI_API_KEY";
    case "bedrock":
      return "AWS_BEARER_TOKEN_BEDROCK";
  }
}

export function SettingsClient() {
  const [section, setSection] = React.useState<SettingsSection>("aws");
  const [data, setData] = React.useState<SettingsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);

  // AWS connection test
  const [testingAws, setTestingAws] = React.useState(false);

  // AI provider form state
  const [aiProvider, setAiProvider] = React.useState<AiProviderId>("anthropic");
  const [aiModel, setAiModel] = React.useState("");
  const [customModel, setCustomModel] = React.useState("");
  const [aiApiKeyInput, setAiApiKeyInput] = React.useState("");
  const [aiBaseUrl, setAiBaseUrl] = React.useState("");
  const [aiBedrockRegion, setAiBedrockRegion] = React.useState("");
  const [savingAi, setSavingAi] = React.useState(false);
  const [testingAi, setTestingAi] = React.useState(false);
  const [aiTestMessage, setAiTestMessage] = React.useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Brand kit form state
  const [brandDraft, setBrandDraft] = React.useState<EmailBrandTheme | null>(null);
  const [savingBrand, setSavingBrand] = React.useState(false);

  // Environment (.env) form state
  const [envDraft, setEnvDraft] = React.useState<Record<string, string>>({});
  const [savingEnv, setSavingEnv] = React.useState(false);

  const hydrateForms = React.useCallback((payload: SettingsPayload) => {
    setAiProvider(payload.aiConfig.provider);
    const providerMeta = payload.aiProviders.find((p) => p.id === payload.aiConfig.provider);
    const isPreset = providerMeta?.models.some((m) => m.id === payload.aiConfig.model);
    setAiModel(isPreset ? payload.aiConfig.model : "__custom__");
    setCustomModel(isPreset ? "" : payload.aiConfig.model);
    setAiApiKeyInput("");
    setAiBaseUrl(payload.aiConfig.baseUrl ?? "");
    setAiBedrockRegion(
      payload.envValues.AWS_BEDROCK_REGION ||
        payload.aiConfig.awsRegion ||
        payload.config.region ||
        "us-east-1",
    );
    setBrandDraft({
      ...payload.brandTheme,
      footerLinks: payload.brandTheme.footerLinks ?? [],
    });
    const nextEnv: Record<string, string> = {};
    for (const field of ENV_SCHEMA) {
      nextEnv[field.key] = payload.envValues[field.key] ?? "";
    }
    setEnvDraft(nextEnv);
  }, []);

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = (await res.json()) as SettingsPayload & { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Unable to load settings.");
        return;
      }
      setData(json);
      hydrateForms(json);
    } catch {
      toast.error("Unable to load settings.");
    } finally {
      setLoading(false);
    }
  }, [hydrateForms]);

  React.useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSelectProvider = (nextId: AiProviderId) => {
    setAiProvider(nextId);
    setAiApiKeyInput("");
    setAiTestMessage(null);
    const meta = data?.aiProviders.find((p) => p.id === nextId);
    if (meta) {
      setAiModel(meta.defaultModel);
      setCustomModel("");
    }
  };

  const resolvedModel = aiModel === "__custom__" ? customModel.trim() : aiModel.trim();

  const handleTestAws = async () => {
    setTestingAws(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_connection", target: "aws" }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        message?: string;
        whoami?: CallerIdentityInfo | null;
        stack?: StackStatusInfo | null;
        ses?: SesStatusInfo | null;
        errors?: Record<string, string>;
      };
      if (json.ok) {
        toast.success(json.message ?? "AWS connection succeeded.");
      } else {
        toast.error(json.message ?? "AWS connection test failed.");
      }
      setData((prev) =>
        prev
          ? {
              ...prev,
              whoami: json.whoami ?? prev.whoami,
              stack: json.stack ?? prev.stack,
              ses: json.ses ?? prev.ses,
              awsErrors: json.errors ?? {},
            }
          : prev,
      );
    } catch {
      toast.error("Network error testing AWS connection.");
    } finally {
      setTestingAws(false);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestMessage(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_connection",
          target: "ai",
          aiOverrides: {
            provider: aiProvider,
            model: resolvedModel || undefined,
            ...(aiApiKeyInput.trim() ? { apiKey: aiApiKeyInput.trim() } : {}),
            ...(aiBaseUrl.trim() ? { baseUrl: aiBaseUrl.trim() } : {}),
            ...(aiProvider === "bedrock" && aiBedrockRegion.trim()
              ? { awsRegion: aiBedrockRegion.trim() }
              : {}),
          },
        }),
      });
      const json = (await res.json()) as { ok: boolean; message?: string };
      setAiTestMessage({
        ok: Boolean(json.ok),
        text: json.message ?? (json.ok ? "Adapter configuration is valid." : "Validation failed."),
      });
      if (json.ok) {
        toast.success(json.message ?? "AI adapter validated.");
      } else {
        toast.error(json.message ?? "AI adapter validation failed.");
      }
    } catch {
      toast.error("Network error validating AI adapter.");
    } finally {
      setTestingAi(false);
    }
  };

  const handleSaveAi = async (event: React.FormEvent) => {
    event.preventDefault();
    if (data?.mode !== "local") return;

    const updates: Record<string, string | null> = {
      AI_PROVIDER: aiProvider,
      AI_MODEL: resolvedModel || null,
    };

    const keyEnvName = getApiKeyEnvVarForProvider(aiProvider);
    if (keyEnvName && aiApiKeyInput.trim()) {
      updates[keyEnvName] = aiApiKeyInput.trim();
    }

    if (
      aiProvider === "openai-compatible" ||
      aiProvider === "anthropic" ||
      aiProvider === "openai"
    ) {
      updates.AI_BASE_URL = aiBaseUrl.trim() || null;
    }

    if (aiProvider === "bedrock") {
      updates.AWS_BEDROCK_REGION = aiBedrockRegion.trim() || null;
    }

    setSavingAi(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_env", env: updates }),
      });
      const json = (await res.json()) as SettingsPayload & {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to save AI provider settings.");
        return;
      }
      setData(json);
      hydrateForms(json);
      toast.success("AI provider settings saved to .env.");
    } catch {
      toast.error("Network error saving AI settings.");
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveBrand = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!brandDraft) return;
    setSavingBrand(true);
    try {
      const cleanedLinks = (brandDraft.footerLinks ?? []).filter(
        (l) => l.label.trim() && l.href.trim(),
      );
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_brand_theme",
          brandTheme: {
            ...brandDraft,
            footerLinks: cleanedLinks,
          },
        }),
      });
      const json = (await res.json()) as {
        brandTheme?: EmailBrandTheme;
        error?: string;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to save brand kit.");
        return;
      }
      if (json.brandTheme) {
        setBrandDraft(json.brandTheme);
        setData((prev) => (prev ? { ...prev, brandTheme: json.brandTheme! } : prev));
      }
      toast.success("Brand kit defaults saved to DynamoDB.");
    } catch {
      toast.error("Network error saving brand kit.");
    } finally {
      setSavingBrand(false);
    }
  };

  const handleSaveEnv = async (event: React.FormEvent) => {
    event.preventDefault();
    if (data?.mode !== "local") return;
    setSavingEnv(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_env", env: envDraft }),
      });
      const json = (await res.json()) as SettingsPayload & { error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Failed to update .env file.");
        return;
      }
      setData(json);
      hydrateForms(json);
      toast.success("Updated .env configuration.");
    } catch {
      toast.error("Network error saving .env.");
    } finally {
      setSavingEnv(false);
    }
  };

  const copySnippet = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied ${label} to clipboard.`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  const activeProviderMeta = data?.aiProviders.find((p) => p.id === aiProvider);
  const providerKeyName = getApiKeyEnvVarForProvider(aiProvider);
  const providerHasStoredKey = Boolean(providerKeyName && data?.envKeysPresent[providerKeyName]);

  const cloudAiEnvSnippet = React.useMemo(() => {
    const lines = [`AI_PROVIDER=${aiProvider}`];
    if (resolvedModel) lines.push(`AI_MODEL=${resolvedModel}`);
    if (aiProvider === "bedrock") {
      lines.push(`AWS_BEDROCK_REGION=${aiBedrockRegion || "us-east-1"}`);
      lines.push("AWS_ACCESS_KEY_ID=<your-iam-key>");
      lines.push("AWS_SECRET_ACCESS_KEY=<your-iam-secret>");
    } else if (aiProvider === "openai-compatible") {
      lines.push(`AI_BASE_URL=${aiBaseUrl || "https://ai-gateway.vercel.sh/v1"}`);
      lines.push("AI_API_KEY=<your-gateway-key>");
    } else if (providerKeyName) {
      lines.push(`${providerKeyName}=<your-api-key>`);
      if (aiBaseUrl) lines.push(`AI_BASE_URL=${aiBaseUrl}`);
    }
    return lines.join("\n");
  }, [aiProvider, resolvedModel, aiBedrockRegion, aiBaseUrl, providerKeyName]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Settings"
        description="Configure your AWS and SES connection, AI provider adapters, brand kit defaults, and environment variables."
        action={
          data && (
            <Badge tone={data.mode === "local" ? "accent" : "neutral"}>
              {data.mode === "local" ? "Local mode" : "Cloud mode"}
            </Badge>
          )
        }
      />

      {loading || !data ? (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_1fr]">
          <div className="flex flex-col gap-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>
          <div className="flex flex-col gap-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[220px_1fr]">
          {/* Grouped section navigation */}
          <nav aria-label="Settings sections" className="min-w-0">
            <ul
              role="list"
              className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"
            >
              {SECTION_NAV.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <li key={item.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setSection(item.id)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left select-none",
                        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                        active
                          ? "bg-surface-hover text-content-primary"
                          : "text-content-secondary hover:bg-surface-hover/60 hover:text-content-primary",
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-4 shrink-0",
                          active ? "text-accent" : "text-content-tertiary",
                        )}
                        aria-hidden={true}
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium">{item.label}</span>
                        <span className="hidden text-xs text-content-tertiary md:block">
                          {item.description}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Active section content */}
          <div className="flex min-w-0 flex-col gap-6">
            {/* 1. AWS & SES Connection */}
            {section === "aws" && (
              <section className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 hairline-b">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold tracking-tight text-content-primary">
                      AWS & SES connection
                    </h2>
                    <p className="text-sm text-content-secondary">
                      Verify STS identity, CloudFormation stack health, and SES sending capacity.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    iconSide="left"
                    loading={testingAws}
                    disabled={!data.awsConfigured}
                    onClick={() => void handleTestAws()}
                  >
                    {!testingAws && <RefreshCw className="size-4 shrink-0" aria-hidden="true" />}
                    Test connection
                  </Button>
                </div>

                {!data.awsConfigured && (
                  <div
                    role="alert"
                    className="rounded-xl border border-border-subtle bg-warning-soft px-4 py-3.5 text-sm text-warning"
                  >
                    Missing required stack variables:{" "}
                    <span className="font-mono">{data.missing.join(", ")}</span>. Configure them in
                    the Environment section.
                  </div>
                )}

                {/* Identity & Stack summary */}
                <dl className="grid grid-cols-1 gap-4 rounded-xl border border-border-subtle bg-surface-sunken p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-content-tertiary">Studio mode</dt>
                    <dd className="mt-1 flex items-center gap-2">
                      <Badge tone={data.mode === "local" ? "accent" : "neutral"}>
                        {data.mode === "local" ? "Local" : "Cloud"}
                      </Badge>
                      {data.projectDir && (
                        <span
                          title={data.projectDir}
                          className="truncate font-mono text-xs text-content-secondary"
                        >
                          {data.projectDir}
                        </span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-content-tertiary">
                      AWS caller identity
                    </dt>
                    <dd className="mt-1 flex flex-col gap-0.5">
                      {data.whoami ? (
                        <>
                          <span className="font-mono text-xs text-content-primary tabular-nums">
                            {data.whoami.account} ({data.whoami.region})
                          </span>
                          <span
                            title={data.whoami.arn}
                            className="truncate font-mono text-xs text-content-tertiary"
                          >
                            {data.whoami.arn}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-content-tertiary">
                          {data.awsErrors.whoami ?? "Not verified yet"}
                        </span>
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-content-tertiary">
                      CloudFormation stack
                    </dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-content-primary">
                        {data.stack?.stackName || data.config.stackName || "—"}
                      </span>
                      {data.stack ? (
                        <Badge
                          tone={
                            data.stack.status.includes("COMPLETE") &&
                            !data.stack.status.includes("ROLLBACK")
                              ? "success"
                              : "warning"
                          }
                        >
                          {data.stack.status}
                        </Badge>
                      ) : (
                        data.awsErrors.stack && (
                          <span className="text-xs text-danger">{data.awsErrors.stack}</span>
                        )
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs font-medium text-content-tertiary">SES sending mode</dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-2">
                      {data.ses ? (
                        <>
                          <Badge tone={data.ses.productionAccessEnabled ? "success" : "warning"}>
                            {data.ses.productionAccessEnabled ? "Production" : "Sandbox"}
                          </Badge>
                          <Badge tone={data.ses.sendingEnabled ? "neutral" : "danger"}>
                            {data.ses.sendingEnabled ? "Sending enabled" : "Sending paused"}
                          </Badge>
                        </>
                      ) : (
                        <span className="text-xs text-content-tertiary">
                          {data.awsErrors.ses ?? "Unavailable"}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {/* SES Quota StatStrip */}
                {data.ses && (
                  <StatStrip
                    items={[
                      {
                        label: "Sent (24h)",
                        value: formatNumber(data.ses.sentLast24Hours),
                      },
                      {
                        label: "24h send quota",
                        value: formatNumber(data.ses.max24HourSend),
                      },
                      {
                        label: "Max send rate",
                        value: `${formatNumber(data.ses.maxSendRate)}/s`,
                      },
                      {
                        label: "Verified identities",
                        value: formatNumber(
                          data.ses.identities.filter((i) => i.verificationStatus === "SUCCESS")
                            .length,
                        ),
                      },
                    ]}
                  />
                )}

                {/* Verified SES Identities Table */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium text-content-primary">
                      SES email identities
                    </h3>
                    {data.stack?.lastUpdatedTime && (
                      <span className="text-xs text-content-tertiary tabular-nums">
                        Stack updated {formatDateTime(data.stack.lastUpdatedTime)}
                      </span>
                    )}
                  </div>

                  {!data.ses || data.ses.identities.length === 0 ? (
                    <p className="rounded-lg border border-border-subtle bg-surface-sunken px-4 py-3 text-sm text-content-secondary">
                      No SES identities found in {data.config.region}. Verify a domain or email
                      address in the AWS SES console.
                    </p>
                  ) : (
                    <TableContainer>
                      <Table>
                        <TableHead>
                          <TableRow>
                            <TableHeaderCell>Identity</TableHeaderCell>
                            <TableHeaderCell>Type</TableHeaderCell>
                            <TableHeaderCell>Verification</TableHeaderCell>
                            <TableHeaderCell>Sending</TableHeaderCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {data.ses.identities.map((ident) => (
                            <TableRow key={ident.identityName}>
                              <TableCell className="font-mono text-xs text-content-primary">
                                {ident.identityName}
                              </TableCell>
                              <TableCell className="text-xs text-content-secondary">
                                {ident.identityType === "DOMAIN" ? "Domain" : "Email address"}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  tone={
                                    ident.verificationStatus === "SUCCESS"
                                      ? "success"
                                      : ident.verificationStatus === "PENDING"
                                        ? "warning"
                                        : "danger"
                                  }
                                >
                                  {ident.verificationStatus === "SUCCESS"
                                    ? "Verified"
                                    : ident.verificationStatus}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Badge tone={ident.sendingEnabled ? "success" : "neutral"}>
                                  {ident.sendingEnabled ? "Enabled" : "Disabled"}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </div>
              </section>
            )}

            {/* 2. AI Provider Adapters */}
            {section === "ai" && (
              <section className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 hairline-b">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold tracking-tight text-content-primary">
                      AI provider adapters
                    </h2>
                    <p className="text-sm text-content-secondary">
                      Choose which LLM adapter powers Email Studio generation. Mailshot uses a Ports
                      & Adapters registry so you can switch providers without code changes.
                    </p>
                  </div>
                  <Badge tone={data.aiValidation.valid ? "success" : "warning"}>
                    {data.aiValidation.valid
                      ? `Active: ${data.aiConfig.provider}`
                      : `Missing ${data.aiValidation.missing.join(", ")}`}
                  </Badge>
                </div>

                {/* 5 Provider Adapter Cards */}
                <div
                  role="radiogroup"
                  aria-label="AI provider"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  {data.aiProviders.map((provider) => {
                    const selected = aiProvider === provider.id;
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => handleSelectProvider(provider.id)}
                        className={cn(
                          "flex cursor-pointer flex-col gap-1.5 rounded-xl border p-4 text-left",
                          selected
                            ? "border-accent bg-accent-soft/45"
                            : "border-border-subtle bg-surface-page hover:border-border-strong hover:bg-surface-hover/50",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-content-primary">
                            {provider.label}
                          </span>
                          {selected && (
                            <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent text-accent-foreground">
                              <Check className="size-3 shrink-0" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-pretty text-content-secondary">
                          {provider.description}
                        </p>
                        <p className="mt-0.5 font-mono text-[0.6875rem] text-content-tertiary">
                          Default: {provider.defaultModel}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Provider configuration form */}
                <form onSubmit={handleSaveAi} className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="ai-model-select">Model</Label>
                      <Select
                        value={aiModel}
                        onValueChange={(val) => {
                          setAiModel(val);
                          setAiTestMessage(null);
                        }}
                      >
                        <SelectTrigger id="ai-model-select">
                          <SelectValue placeholder="Choose a model" />
                        </SelectTrigger>
                        <SelectContent>
                          {(activeProviderMeta?.models ?? []).map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.label}
                            </SelectItem>
                          ))}
                          <SelectItem value="__custom__">Custom model ID…</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label
                        htmlFor="ai-custom-model"
                        hint={
                          aiModel === "__custom__"
                            ? "Required"
                            : "Select Custom model ID to override"
                        }
                      >
                        Custom model override
                      </Label>
                      <Input
                        id="ai-custom-model"
                        value={aiModel === "__custom__" ? customModel : aiModel}
                        onChange={(e) => {
                          setAiModel("__custom__");
                          setCustomModel(e.target.value);
                        }}
                        placeholder={activeProviderMeta?.defaultModel ?? ""}
                        className="font-mono"
                      />
                    </div>
                  </div>

                  {/* Provider-specific credential fields */}
                  {aiProvider === "bedrock" ? (
                    <div className="grid grid-cols-1 gap-4 rounded-xl border border-border-subtle bg-surface-sunken p-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="ai-bedrock-region" required>
                          AWS Bedrock region
                        </Label>
                        <Input
                          id="ai-bedrock-region"
                          value={aiBedrockRegion}
                          onChange={(e) => setAiBedrockRegion(e.target.value)}
                          placeholder="us-east-1"
                          className="font-mono"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="ai-bedrock-profile" hint="Inherited from AWS_PROFILE">
                          IAM profile
                        </Label>
                        <Input
                          id="ai-bedrock-profile"
                          value={data.config.awsProfile || "Default credential chain"}
                          disabled
                          className="font-mono"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 sm:col-span-2">
                        <Label
                          htmlFor="ai-api-key"
                          hint={
                            providerHasStoredKey
                              ? "Configured (leave blank to keep)"
                              : "Optional — IAM credentials work without a bearer token"
                          }
                        >
                          Bedrock bearer token (AWS_BEARER_TOKEN_BEDROCK)
                        </Label>
                        <Input
                          id="ai-api-key"
                          type="password"
                          autoComplete="off"
                          value={aiApiKeyInput}
                          onChange={(e) => setAiApiKeyInput(e.target.value)}
                          placeholder={providerHasStoredKey ? "••••••••••••" : "Optional"}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 rounded-xl border border-border-subtle bg-surface-sunken p-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5 sm:col-span-2">
                        <Label
                          htmlFor="ai-api-key"
                          required={aiProvider !== "openai-compatible"}
                          hint={
                            providerHasStoredKey
                              ? "Stored in environment — leave blank to keep"
                              : `Sets ${providerKeyName}`
                          }
                        >
                          API key ({providerKeyName})
                        </Label>
                        <Input
                          id="ai-api-key"
                          type="password"
                          autoComplete="off"
                          value={aiApiKeyInput}
                          onChange={(e) => setAiApiKeyInput(e.target.value)}
                          placeholder={
                            providerHasStoredKey ? "•••••••••••• (already set)" : "Paste API key…"
                          }
                        />
                      </div>

                      {(aiProvider === "openai-compatible" ||
                        aiProvider === "anthropic" ||
                        aiProvider === "openai") && (
                        <div className="flex flex-col gap-1.5 sm:col-span-2">
                          <Label
                            htmlFor="ai-base-url"
                            required={aiProvider === "openai-compatible"}
                            hint={
                              aiProvider === "openai-compatible"
                                ? "Vercel AI Gateway, OpenRouter, LiteLLM, or Ollama"
                                : "Optional custom proxy endpoint"
                            }
                          >
                            Base URL (AI_BASE_URL)
                          </Label>
                          <Input
                            id="ai-base-url"
                            type="url"
                            value={aiBaseUrl}
                            onChange={(e) => setAiBaseUrl(e.target.value)}
                            placeholder="https://ai-gateway.vercel.sh/v1"
                            className="font-mono"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {aiTestMessage && (
                    <div
                      role="status"
                      className={cn(
                        "rounded-lg px-3.5 py-2.5 text-sm",
                        aiTestMessage.ok
                          ? "bg-success-soft text-success"
                          : "bg-danger-soft text-danger",
                      )}
                    >
                      {aiTestMessage.text}
                    </div>
                  )}

                  {data.mode === "cloud" ? (
                    <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-sunken p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-col gap-0.5">
                          <p className="text-sm font-medium text-content-primary">
                            Vercel / Cloud environment variables
                          </p>
                          <p className="text-xs text-content-secondary">
                            In Cloud mode, add these variables in your project settings and
                            redeploy.
                          </p>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          iconSide="left"
                          onClick={() =>
                            void copySnippet(cloudAiEnvSnippet, "AI environment variables")
                          }
                        >
                          <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                          Copy env vars
                        </Button>
                      </div>
                      <pre className="overflow-x-auto rounded-lg bg-surface-page p-3 font-mono text-xs text-content-primary ring-1 ring-inset ring-border-subtle">
                        {cloudAiEnvSnippet}
                      </pre>
                      <div className="flex justify-end">
                        <Button
                          variant="secondary"
                          loading={testingAi}
                          onClick={() => void handleTestAi()}
                        >
                          Validate active adapter
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                      <Button
                        variant="secondary"
                        loading={testingAi}
                        onClick={() => void handleTestAi()}
                      >
                        Validate adapter
                      </Button>
                      <Button type="submit" variant="primary" loading={savingAi}>
                        Save AI settings
                      </Button>
                    </div>
                  )}
                </form>
              </section>
            )}

            {/* 3. Brand Kit Defaults */}
            {section === "brand" && brandDraft && (
              <section className="flex flex-col gap-6">
                <div className="flex flex-col gap-1 pb-4 hairline-b">
                  <h2 className="text-lg font-semibold tracking-tight text-content-primary">
                    Brand kit defaults
                  </h2>
                  <p className="text-sm text-content-secondary">
                    Default company identity, accent color, border radius, and compliance footer
                    applied to Email Studio templates. Stored in DynamoDB so local and cloud Studio
                    stay in sync.
                  </p>
                </div>

                {!data.awsConfigured && (
                  <div
                    role="alert"
                    className="rounded-xl border border-border-subtle bg-warning-soft px-4 py-3 text-sm text-warning"
                  >
                    Connect your AWS stack first to persist Brand Kit changes to DynamoDB.
                  </div>
                )}

                {/* Compact live email brand preview */}
                <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-sunken p-4">
                  <div
                    className="mx-auto max-w-md border p-5"
                    style={{
                      backgroundColor: brandDraft.surfaceColor,
                      borderColor: brandDraft.borderColor,
                      borderRadius: `${brandDraft.borderRadius}px`,
                      color: brandDraft.textColor,
                    }}
                  >
                    <div className="flex items-center justify-between gap-3 pb-3">
                      <span className="text-sm font-semibold">
                        {brandDraft.companyName || "Your Company"}
                      </span>
                      <span
                        className="inline-flex px-3 py-1 text-xs font-medium"
                        style={{
                          backgroundColor: brandDraft.accentColor,
                          color: brandDraft.accentTextColor,
                          borderRadius: `${Math.max(0, brandDraft.borderRadius - 2)}px`,
                        }}
                      >
                        Primary CTA
                      </span>
                    </div>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: brandDraft.mutedTextColor }}
                    >
                      {brandDraft.physicalAddress || "123 Market Street, San Francisco, CA"}
                    </p>
                    {(brandDraft.footerLinks ?? []).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-3 text-xs">
                        {(brandDraft.footerLinks ?? []).map((link, idx) => (
                          <span key={idx} style={{ color: brandDraft.accentColor }}>
                            {link.label || "Link"}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <form onSubmit={handleSaveBrand} className="flex flex-col gap-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="brand-company" required>
                        Company name
                      </Label>
                      <Input
                        id="brand-company"
                        value={brandDraft.companyName}
                        onChange={(e) =>
                          setBrandDraft((prev) =>
                            prev ? { ...prev, companyName: e.target.value } : prev,
                          )
                        }
                        required
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="brand-logo" hint="Optional HTTPS image">
                        Logo URL
                      </Label>
                      <Input
                        id="brand-logo"
                        type="url"
                        value={brandDraft.logoUrl ?? ""}
                        onChange={(e) =>
                          setBrandDraft((prev) =>
                            prev ? { ...prev, logoUrl: e.target.value } : prev,
                          )
                        }
                        placeholder="https://example.com/logo.png"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="brand-accent" required>
                        Accent color
                      </Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Accent color picker"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(brandDraft.accentColor)
                              ? brandDraft.accentColor
                              : "#d95d16"
                          }
                          onChange={(e) =>
                            setBrandDraft((prev) =>
                              prev ? { ...prev, accentColor: e.target.value } : prev,
                            )
                          }
                          className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-border-strong bg-surface-page p-1"
                        />
                        <div className="flex-1">
                          <Input
                            id="brand-accent"
                            value={brandDraft.accentColor}
                            onChange={(e) =>
                              setBrandDraft((prev) =>
                                prev ? { ...prev, accentColor: e.target.value } : prev,
                              )
                            }
                            className="font-mono"
                            required
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="brand-radius" hint={`${brandDraft.borderRadius}px`}>
                        Border radius (px)
                      </Label>
                      <Input
                        id="brand-radius"
                        type="number"
                        min={0}
                        max={24}
                        value={brandDraft.borderRadius}
                        onChange={(e) =>
                          setBrandDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  borderRadius: Math.max(
                                    0,
                                    Math.min(24, Number.parseInt(e.target.value || "0", 10)),
                                  ),
                                }
                              : prev,
                          )
                        }
                        className="tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label
                      htmlFor="brand-address"
                      hint="Shown in email footers for CAN-SPAM compliance"
                    >
                      Physical mailing address
                    </Label>
                    <Textarea
                      id="brand-address"
                      value={brandDraft.physicalAddress ?? ""}
                      onChange={(e) =>
                        setBrandDraft((prev) =>
                          prev ? { ...prev, physicalAddress: e.target.value } : prev,
                        )
                      }
                      placeholder="Acme Inc., 123 Market St, Suite 400, San Francisco, CA 94105"
                      className="min-h-20"
                    />
                  </div>

                  {/* Footer links */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-content-primary">Footer links</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        iconSide="left"
                        onClick={() =>
                          setBrandDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  footerLinks: [
                                    ...(prev.footerLinks ?? []),
                                    { label: "", href: "" },
                                  ],
                                }
                              : prev,
                          )
                        }
                      >
                        <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                        Add link
                      </Button>
                    </div>

                    {(brandDraft.footerLinks ?? []).length === 0 ? (
                      <p className="text-xs text-content-tertiary">
                        No footer links configured yet.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {(brandDraft.footerLinks ?? []).map((link, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-[1fr_1.5fr_auto] items-end gap-2"
                          >
                            <div className="flex flex-col gap-1">
                              <Label htmlFor={`footer-label-${idx}`}>Label</Label>
                              <Input
                                id={`footer-label-${idx}`}
                                value={link.label}
                                onChange={(e) =>
                                  setBrandDraft((prev) => {
                                    if (!prev) return prev;
                                    const next = [...(prev.footerLinks ?? [])];
                                    next[idx] = {
                                      ...next[idx]!,
                                      label: e.target.value,
                                    };
                                    return { ...prev, footerLinks: next };
                                  })
                                }
                                placeholder="Privacy policy"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <Label htmlFor={`footer-href-${idx}`}>URL</Label>
                              <Input
                                id={`footer-href-${idx}`}
                                type="url"
                                value={link.href}
                                onChange={(e) =>
                                  setBrandDraft((prev) => {
                                    if (!prev) return prev;
                                    const next = [...(prev.footerLinks ?? [])];
                                    next[idx] = {
                                      ...next[idx]!,
                                      href: e.target.value,
                                    };
                                    return { ...prev, footerLinks: next };
                                  })
                                }
                                placeholder="https://example.com/privacy"
                                className="font-mono"
                              />
                            </div>
                            <Button
                              variant="ghost"
                              iconOnly
                              aria-label="Remove footer link"
                              onClick={() =>
                                setBrandDraft((prev) => {
                                  if (!prev) return prev;
                                  return {
                                    ...prev,
                                    footerLinks: (prev.footerLinks ?? []).filter(
                                      (_, i) => i !== idx,
                                    ),
                                  };
                                })
                              }
                            >
                              <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      loading={savingBrand}
                      disabled={!data.awsConfigured}
                    >
                      Save brand kit
                    </Button>
                  </div>
                </form>
              </section>
            )}

            {/* 4. Environment (.env) */}
            {section === "env" && (
              <section className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 hairline-b">
                  <div className="flex flex-col gap-1">
                    <h2 className="text-lg font-semibold tracking-tight text-content-primary">
                      Environment (.env)
                    </h2>
                    <p className="text-sm text-content-secondary">
                      {data.mode === "local"
                        ? "Manage Mailshot stack variables written directly to your project's .env file."
                        : "Read-only checklist of Mailshot stack environment variables configured in your cloud deployment."}
                    </p>
                  </div>
                  {data.projectDir && (
                    <Badge tone="neutral" className="font-mono">
                      .env
                    </Badge>
                  )}
                </div>

                {data.mode === "local" ? (
                  <form onSubmit={handleSaveEnv} className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {ENV_SCHEMA.map((field) => (
                        <div key={field.key} className="flex flex-col gap-1.5">
                          <Label htmlFor={`env-${field.key}`} required={field.required}>
                            {field.label}
                          </Label>
                          <Input
                            id={`env-${field.key}`}
                            value={envDraft[field.key] ?? ""}
                            onChange={(e) =>
                              setEnvDraft((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            placeholder={field.placeholder}
                            className="font-mono"
                          />
                          <p className="text-xs text-content-tertiary">
                            <code className="font-mono">{field.key}</code> — {field.hint}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end pt-3 hairline-t">
                      <Button type="submit" variant="primary" loading={savingEnv}>
                        Save environment
                      </Button>
                    </div>
                  </form>
                ) : (
                  <TableContainer>
                    <Table>
                      <TableHead>
                        <TableRow>
                          <TableHeaderCell>Variable</TableHeaderCell>
                          <TableHeaderCell>Status</TableHeaderCell>
                          <TableHeaderCell>Current value</TableHeaderCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {ENV_SCHEMA.map((field) => {
                          const present = Boolean(data.envKeysPresent[field.key]);
                          const value = data.envValues[field.key];
                          return (
                            <TableRow key={field.key}>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="font-mono text-xs font-medium text-content-primary">
                                    {field.key}
                                  </span>
                                  <span className="text-xs text-content-tertiary">
                                    {field.hint}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge
                                  tone={present ? "success" : field.required ? "danger" : "neutral"}
                                >
                                  {present ? "Configured" : field.required ? "Missing" : "Optional"}
                                </Badge>
                              </TableCell>
                              <TableCell className="font-mono text-xs text-content-secondary">
                                {value || "—"}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
