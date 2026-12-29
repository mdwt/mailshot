import { streamText, generateText, tool, type ModelMessage, type ToolSet } from "ai";
import type { Spec } from "@json-render/core";
import { getEmailCatalogPrompt, renderEmailSpec } from "@mailshot/email-components";
import type { AiProviderConfig, EmailBrandTheme } from "@mailshot/shared";
import { z } from "zod";
import type { AiAdapterRegistry } from "./port.js";
import { createDefaultAiRegistry } from "./registry.js";

const elementSchema = z.object({
  type: z.string(),
  props: z.record(z.unknown()),
  children: z.array(z.string()).default([]),
});

export const emailSpecSchema = z.object({
  root: z.string(),
  elements: z.record(elementSchema),
});

export const updateEmailInputSchema = z.object({
  subject: z.string().describe("Email subject line (may include LiquidJS like {{ firstName }})"),
  previewText: z.string().optional().describe("Short inbox preheader text"),
  spec: emailSpecSchema.describe(
    "Complete @json-render/react-email Spec rooted in Html -> Head + Preview + Body -> Container",
  ),
  summary: z.string().describe("Brief one-sentence explanation of what changed in the email"),
});

export interface AttachedMediaAsset {
  name: string;
  url: string;
  mediaType: string;
  kind: "image" | "gif";
}

export interface EmailStudioChatOptions {
  config: AiProviderConfig;
  messages: ModelMessage[];
  currentSpec?: Spec | null;
  currentSubject?: string;
  theme?: Partial<EmailBrandTheme>;
  attachedMedia?: AttachedMediaAsset[];
  registry?: AiAdapterRegistry;
}

export function buildEmailStudioSystemPrompt(options: {
  theme?: Partial<EmailBrandTheme>;
  currentSpec?: Spec | null;
  currentSubject?: string;
  attachedMedia?: AttachedMediaAsset[];
}): string {
  const catalogPrompt = getEmailCatalogPrompt(options.theme);
  const currentContext = options.currentSpec
    ? `\n\nCurrent email subject: ${JSON.stringify(options.currentSubject ?? "")}\nCurrent email JSON spec:\n\`\`\`json\n${JSON.stringify(options.currentSpec, null, 2)}\n\`\`\``
    : "\n\nNo email spec exists yet — create a complete email from scratch.";

  const mediaContext =
    options.attachedMedia && options.attachedMedia.length > 0
      ? `\n\nAttached media from the user (use these exact URLs when embedding images or GIFs into components like HeroImageBanner, ImageWithCaption, HeroSplit, MediaSplit, ImageGallery, BentoGrid, or ProductShowcase; if the user shared a design screenshot as inspiration, recreate its layout using Mailshot components):\n${options.attachedMedia
          .map(
            (m, idx) =>
              `${idx + 1}. [${m.kind.toUpperCase()}] ${m.name} (${m.mediaType}): ${m.url}`,
          )
          .join("\n")}`
      : "";

  return [
    "You are Mailshot Studio's email design partner. You help users craft clear, high-converting, accessible emails using the Mailshot React Email component catalog.",
    "Whenever the user asks to create, revise, restyle, shorten, or refine an email, ALWAYS call the `update_email_spec` tool with the complete updated `@json-render/react-email` spec and subject line.",
    "After calling `update_email_spec`, briefly explain the key design or copy choices you made in 2–4 concise bullet points.",
    "Never output raw HTML in chat text — always use the `update_email_spec` tool with structured components from the catalog below.",
    "",
    catalogPrompt,
    currentContext,
    mediaContext,
  ].join("\n");
}

/**
 * Stream an interactive AI Email Design Studio chat turn through the configured provider adapter.
 */
export function streamEmailDesignChat(
  options: EmailStudioChatOptions,
): ReturnType<typeof streamText> {
  const registry = options.registry ?? createDefaultAiRegistry();
  const model = registry.resolveModel(options.config);

  const system = buildEmailStudioSystemPrompt({
    theme: options.theme,
    currentSpec: options.currentSpec,
    currentSubject: options.currentSubject,
    attachedMedia: options.attachedMedia,
  });

  const tools: ToolSet = {
    update_email_spec: tool({
      description:
        "Update the live email preview with a validated @json-render/react-email specification and subject line.",
      inputSchema: updateEmailInputSchema,
      execute: async ({ subject, previewText, spec, summary }) => {
        const rendered = await renderEmailSpec(spec as Spec, options.theme);
        return {
          ok: true,
          subject,
          previewText: previewText ?? "",
          spec,
          html: rendered.html,
          text: rendered.text,
          summary,
        };
      },
    }),
  };

  return streamText({
    model,
    system,
    messages: options.messages,
    tools,
  });
}

/**
 * Non-streaming email generation helper (for CLI, scripts, or batch automation).
 */
export async function generateEmailSpec(options: {
  config: AiProviderConfig;
  prompt: string;
  theme?: Partial<EmailBrandTheme>;
  registry?: AiAdapterRegistry;
}): Promise<{
  subject: string;
  previewText: string;
  spec: Spec;
  html: string;
  text: string;
  summary: string;
}> {
  const registry = options.registry ?? createDefaultAiRegistry();
  const model = registry.resolveModel(options.config);

  let produced: {
    subject: string;
    previewText: string;
    spec: Spec;
    html: string;
    text: string;
    summary: string;
  } | null = null;

  await generateText({
    model,
    system: buildEmailStudioSystemPrompt({ theme: options.theme }),
    prompt: options.prompt,
    toolChoice: { type: "tool", toolName: "update_email_spec" },
    tools: {
      update_email_spec: tool({
        description: "Generate a complete @json-render/react-email email spec.",
        inputSchema: updateEmailInputSchema,
        execute: async ({ subject, previewText, spec, summary }) => {
          const rendered = await renderEmailSpec(spec as Spec, options.theme);
          produced = {
            subject,
            previewText: previewText ?? "",
            spec: spec as Spec,
            html: rendered.html,
            text: rendered.text,
            summary,
          };
          return { ok: true, summary };
        },
      }),
    },
  });

  if (!produced) {
    throw new Error("Model did not return an email specification via update_email_spec");
  }

  return produced;
}
