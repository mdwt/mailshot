import { convertToModelMessages, type ModelMessage, type UIMessage } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { createDefaultAiRegistry, streamEmailDesignChat } from "@mailshot/ai";
import type { AiProviderConfig, EmailBrandTheme } from "@mailshot/shared";
import { toFriendlyError } from "@/lib/errors";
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

const attachedMediaSchema = z.object({
  name: z.string(),
  url: z.string(),
  previewUrl: z.string().optional(),
  mediaType: z.string(),
  kind: z.enum(["image", "gif"]),
});

const chatRequestSchema = z.object({
  messages: z.array(z.unknown()),
  currentSpec: z.record(z.unknown()).nullable().optional(),
  currentSubject: z.string().optional(),
  theme: z.record(z.unknown()).optional(),
  aiConfig: aiConfigOverrideSchema,
  attachedMedia: z.array(attachedMediaSchema).optional(),
});

function formatMissingConfigMessage(providerLabel: string, missing: string[]): string {
  const vars = missing.join(", ");
  return `${providerLabel} isn't configured yet. Set ${vars} or choose a connected provider in Settings.`;
}

function attachVisionImagesToLastUserMessage(
  messages: ModelMessage[],
  attachedMedia: Array<z.infer<typeof attachedMediaSchema>>,
): ModelMessage[] {
  if (attachedMedia.length === 0) return messages;
  const lastUserIndex = [...messages].reverse().findIndex((m) => m.role === "user");
  if (lastUserIndex === -1) return messages;
  const targetIdx = messages.length - 1 - lastUserIndex;
  const target = messages[targetIdx];
  if (!target || target.role !== "user") return messages;

  const imageParts = attachedMedia
    .filter((item) => item.mediaType !== "image/svg+xml")
    .map((item) => {
      const source = item.previewUrl || item.url;
      return {
        type: "image" as const,
        image:
          source.startsWith("http://") || source.startsWith("https://") ? new URL(source) : source,
        mediaType: item.mediaType,
      };
    });

  if (imageParts.length === 0) return messages;

  const existingParts =
    typeof target.content === "string"
      ? [{ type: "text" as const, text: target.content }]
      : [...target.content];

  const updated: ModelMessage = {
    ...target,
    content: [...existingParts, ...imageParts],
  };

  return messages.map((msg, idx) => (idx === targetIdx ? updated : msg));
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        title: "Invalid request",
        error: "We couldn't read the chat message sent to the server.",
      },
      { status: 400 },
    );
  }

  const parsed = chatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        title: "Invalid chat request",
        error: "Please refresh the studio and try sending your prompt again.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { messages, currentSpec, currentSubject, theme, aiConfig, attachedMedia } = parsed.data;
  const config: AiProviderConfig = getAiConfig(aiConfig);
  const registry = createDefaultAiRegistry();

  let adapter;
  try {
    adapter = registry.get(config.provider);
  } catch (err) {
    const friendly = toFriendlyError(err, "select the AI provider");
    return NextResponse.json(
      {
        title: friendly.title,
        error: friendly.message,
        action: friendly.action ?? "Choose a supported provider in Settings.",
      },
      { status: 400 },
    );
  }

  const validation = adapter.validateConfig(config);
  if (!validation.valid) {
    return NextResponse.json(
      {
        title: "AI provider not configured",
        error: formatMissingConfigMessage(adapter.label, validation.missing),
        action: "Open Settings to configure your AI provider and credentials.",
        provider: config.provider,
        missing: validation.missing,
      },
      { status: 400 },
    );
  }

  try {
    const baseModelMessages = await convertToModelMessages(
      messages as Array<Omit<UIMessage, "id">>,
    );
    const modelMessages = attachVisionImagesToLastUserMessage(
      baseModelMessages,
      attachedMedia ?? [],
    );

    const promptMedia = (attachedMedia ?? []).map((item) => ({
      name: item.name,
      url: item.url.startsWith("data:")
        ? "(attached inline image — inspect visually; ask the user for a public URL if hosting externally)"
        : item.url,
      mediaType: item.mediaType,
      kind: item.kind,
    }));

    const result = streamEmailDesignChat({
      config,
      messages: modelMessages,
      currentSpec: (currentSpec ?? null) as Spec | null,
      currentSubject,
      theme: theme as Partial<EmailBrandTheme> | undefined,
      attachedMedia: promptMedia,
      registry,
    });

    return result.toUIMessageStreamResponse();
  } catch (err) {
    const friendly = toFriendlyError(err, "generate email updates");
    const raw = err instanceof Error ? err.message : "";
    const isConfigError = /missing|api key|credential|unauthorized|not configured/i.test(raw);

    return NextResponse.json(
      {
        title: friendly.title,
        error: friendly.message,
        action: friendly.action,
      },
      { status: isConfigError ? 400 : 500 },
    );
  }
}
