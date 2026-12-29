import { convertToModelMessages, type UIMessage } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { createDefaultAiRegistry, streamEmailDesignChat } from "@mailshot/ai";
import type { AiProviderConfig, EmailBrandTheme } from "@mailshot/shared";
import { getAiConfig } from "@/lib/studio-context";

export const runtime = "nodejs";
export const maxDuration = 60;

const aiConfigOverrideSchema = z
  .object({
    provider: z.enum(["anthropic", "bedrock", "openai", "google", "openai-compatible"]).optional(),
    model: z.string().min(1).optional(),
    baseUrl: z.string().optional(),
    awsRegion: z.string().optional(),
  })
  .optional();

const chatRequestSchema = z.object({
  messages: z.array(z.unknown()),
  currentSpec: z.record(z.unknown()).nullable().optional(),
  currentSubject: z.string().optional(),
  theme: z.record(z.unknown()).optional(),
  aiConfig: aiConfigOverrideSchema,
});

function formatMissingConfigMessage(providerLabel: string, missing: string[]): string {
  const vars = missing.join(", ");
  return `${providerLabel} is not configured yet. Set ${vars} in your environment or configure an AI provider in /settings.`;
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid chat request payload.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { messages, currentSpec, currentSubject, theme, aiConfig } = parsed.data;
  const config: AiProviderConfig = getAiConfig(aiConfig);
  const registry = createDefaultAiRegistry();

  let adapter;
  try {
    adapter = registry.get(config.provider);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unknown AI provider. Select a supported provider in /settings.",
      },
      { status: 400 },
    );
  }

  const validation = adapter.validateConfig(config);
  if (!validation.valid) {
    return NextResponse.json(
      {
        error: formatMissingConfigMessage(adapter.label, validation.missing),
        provider: config.provider,
        missing: validation.missing,
      },
      { status: 400 },
    );
  }

  try {
    const modelMessages = await convertToModelMessages(messages as Array<Omit<UIMessage, "id">>);

    const result = streamEmailDesignChat({
      config,
      messages: modelMessages,
      currentSpec: (currentSpec ?? null) as Spec | null,
      currentSubject,
      theme: theme as Partial<EmailBrandTheme> | undefined,
      registry,
    });

    return result.toUIMessageStreamResponse();
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to start AI design stream.";
    const isConfigError = /missing|api key|credential|unauthorized|not configured/i.test(message);

    return NextResponse.json(
      {
        error: isConfigError ? `${message} Check your AI provider settings in /settings.` : message,
      },
      { status: isConfigError ? 400 : 500 },
    );
  }
}
