import type { Spec } from "@json-render/core";
import type { AiProviderSummary } from "@mailshot/ai";
import type { AiProviderId, EmailBrandTheme, EmailTemplateSpecDocument } from "@mailshot/shared";

export interface StudioTemplateSummary {
  templateKey: string;
  inS3: boolean;
  inLocal: boolean;
  hasHtml: boolean;
  hasText: boolean;
  hasSpec: boolean;
  updatedAt?: string;
}

export interface StudioPresetSummary {
  id: string;
  name: string;
  category: "onboarding" | "newsletter" | "promotion" | "transactional";
  subject: string;
  previewText: string;
}

export interface StudioAiSelection {
  provider: AiProviderId;
  model: string;
  isConfigured: boolean;
}

export interface StudioRenderResult {
  rawHtml: string;
  rawText: string;
  previewHtml: string;
  previewText: string;
  renderedSubject: string;
  subscriberFound?: boolean;
  subscriberWarning?: string;
  subscriberData?: Record<string, unknown>;
}

export interface UpdateEmailSpecToolArgs {
  subject: string;
  previewText?: string;
  spec: Spec;
  summary: string;
}

export interface UpdateEmailSpecToolResult {
  ok: boolean;
  subject: string;
  previewText: string;
  spec: Spec;
  html: string;
  text: string;
  summary: string;
}

export interface StudioInitialData {
  templateKey: string;
  subject: string;
  previewText: string;
  spec: Spec | null;
  theme: EmailBrandTheme;
  rendered: StudioRenderResult;
  templates: StudioTemplateSummary[];
  presets: StudioPresetSummary[];
  aiSelection: StudioAiSelection;
  providers: AiProviderSummary[];
  awsConfigured: boolean;
  localAvailable: boolean;
  loadedSource?: "preset" | "s3" | "local" | "new";
  loadedSpecDoc?: EmailTemplateSpecDocument | null;
  initialNotice?: string;
}
