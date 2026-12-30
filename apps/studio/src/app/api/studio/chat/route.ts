import { convertToModelMessages, type ModelMessage, type UIMessage } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Spec } from "@json-render/core";
import { createDefaultAiRegistry, streamEmailDesignChat } from "@mailshot/ai";
import { AI_PROVIDER_IDS, type AiProviderConfig, type EmailBrandTheme } from "@mailshot/shared";
import { toFriendlyError } from "@/lib/errors";
import { getAiConfig } from "@/lib/studio-context";

export const runtime = "nodejs";
export const maxDuration = 60;

const DATA_IMAGE_URL_REGEX = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i;
const ALLOWED_VISION_MEDIA_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
]);

function isPrivateOrReservedIpv4(octets: [number, number, number, number]): boolean {
  const [a, b] = octets;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function parseIpv4Literal(host: string): [number, number, number, number] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const parts = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (parts.some((n) => n > 255)) return null;
  return parts as [number, number, number, number];
}

function isBlockedIpv6(rawHost: string): boolean {
  const normalized = rawHost.toLowerCase();
  if (normalized === "::" || normalized === "::1" || normalized === "0:0:0:0:0:0:0:1") {
    return true;
  }

  // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  if (
    /^f[cd][0-9a-f]{0,2}:/.test(normalized) ||
    /^fe[89ab][0-9a-f]?:/.test(normalized) ||
    /^ff[0-9a-f]{0,2}:/.test(normalized)
  ) {
    return true;
  }

  // IPv4-mapped IPv6 addresses (dotted or WHATWG-normalized hex pairs like ::ffff:7f00:1)
  const v4MappedDotted = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(normalized);
  if (v4MappedDotted) {
    const octets = parseIpv4Literal(v4MappedDotted[1]!);
    return !octets || isPrivateOrReservedIpv4(octets);
  }

  const v4MappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(normalized);
  if (v4MappedHex) {
    const hi = Number.parseInt(v4MappedHex[1]!, 16);
    const lo = Number.parseInt(v4MappedHex[2]!, 16);
    return isPrivateOrReservedIpv4([(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff]);
  }

  return false;
}

function parseAllowedMediaUrl(
  raw: string,
): { kind: "data"; value: string } | { kind: "https"; url: URL } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("data:")) {
    return DATA_IMAGE_URL_REGEX.test(trimmed) ? { kind: "data", value: trimmed } : null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();
  if (!host) return null;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata"
  ) {
    return null;
  }

  const ipv4 = parseIpv4Literal(host);
  if (ipv4) {
    return isPrivateOrReservedIpv4(ipv4) ? null : { kind: "https", url: parsed };
  }

  if (host.includes(":")) {
    return isBlockedIpv6(host) ? null : { kind: "https", url: parsed };
  }

  if (!host.includes(".")) {
    return null;
  }

  return { kind: "https", url: parsed };
}

const aiConfigOverrideSchema = z
  .object({
    provider: z.enum(AI_PROVIDER_IDS).optional(),
    model: z.string().trim().min(1).optional(),
  })
  .optional();

const allowedMediaUrlSchema = z
  .string()
  .min(1)
  .refine((val) => parseAllowedMediaUrl(val) !== null, {
    message: "Media URL must be a valid base64 raster data URL or a public HTTPS URL.",
  });

const attachedMediaSchema = z.object({
  name: z.string().min(1),
  url: allowedMediaUrlSchema,
  previewUrl: allowedMediaUrlSchema.optional(),
  mediaType: z.string().refine((val) => ALLOWED_VISION_MEDIA_TYPES.has(val.toLowerCase()), {
    message: "Only PNG, JPEG, GIF, and WebP images are supported.",
  }),
  kind: z.enum(["image", "gif"]),
});

const uiMessageSchema = z
  .object({
    id: z.string().optional(),
    role: z.enum(["user", "assistant", "system"]),
    parts: z.array(z.record(z.unknown())).optional(),
    content: z.union([z.string(), z.array(z.unknown())]).optional(),
  })
  .passthrough()
  .refine((msg) => msg.parts !== undefined || msg.content !== undefined, {
    message: "Each message must include parts or content.",
  });

const chatRequestSchema = z.object({
  messages: z.array(uiMessageSchema).min(1, "At least one chat message is required."),
  currentSpec: z.record(z.unknown()).nullable().optional(),
  currentSubject: z.string().optional(),
  theme: z.record(z.unknown()).optional(),
  aiConfig: aiConfigOverrideSchema,
  attachedMedia: z.array(attachedMediaSchema).max(8).optional(),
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

  const imageParts: Array<{ type: "image"; image: string | URL; mediaType: string }> = [];
  for (const item of attachedMedia) {
    if (!ALLOWED_VISION_MEDIA_TYPES.has(item.mediaType.toLowerCase())) continue;
    const validated = parseAllowedMediaUrl(item.previewUrl || item.url);
    if (!validated) continue;
    imageParts.push({
      type: "image",
      image: validated.kind === "https" ? validated.url : validated.value,
      mediaType: item.mediaType,
    });
  }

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
        error:
          parsed.error.issues[0]?.message ??
          "Please refresh the studio and try sending your prompt again.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { messages, currentSpec, currentSubject, theme, aiConfig, attachedMedia } = parsed.data;
  const config: AiProviderConfig = getAiConfig(
    aiConfig
      ? {
          ...(aiConfig.provider ? { provider: aiConfig.provider } : {}),
          ...(aiConfig.model ? { model: aiConfig.model } : {}),
        }
      : undefined,
  );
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
