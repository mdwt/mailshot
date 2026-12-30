import type { Spec } from "@json-render/core";
import { createDefaultAiRegistry } from "@mailshot/ai";
import {
  DEFAULT_EMAIL_THEME,
  renderEmailSpec,
  resolveEmailTheme,
  STARTER_EMAIL_SPECS,
} from "@mailshot/email-components";
import { renderLiquid } from "@mailshot/sdk/admin";
import type { EmailBrandTheme, EmailTemplateSpecDocument } from "@mailshot/shared";
import type { StudioInitialData, StudioTemplateSummary } from "@/components/studio/types";
import { listLocalSequences } from "@/lib/local-project";
import {
  collectStandaloneLocalTemplates,
  parseSafeTemplateKey,
  readLocalTemplateFiles,
} from "@/lib/local-templates";
import { getAiConfig, getProjectDir, tryGetAdmin } from "@/lib/studio-context";

const DEFAULT_SAMPLE_DATA: Record<string, unknown> = {
  firstName: "Alex",
  email: "alex@example.com",
  company: "Northwind",
  plan: "Pro",
  unsubscribeUrl: "https://example.com/unsubscribe?token=preview",
};

export async function loadStudioInitialData(requestedKey?: string): Promise<StudioInitialData> {
  const safeRequestedKey = requestedKey ? parseSafeTemplateKey(requestedKey) : null;
  const { admin } = tryGetAdmin();
  const projectDir = getProjectDir();
  const registry = createDefaultAiRegistry();
  const aiConfig = getAiConfig();
  const providers = registry.list();
  const adapter = registry.get(aiConfig.provider);
  const aiConfigured = adapter.validateConfig(aiConfig).valid;

  let theme: EmailBrandTheme = DEFAULT_EMAIL_THEME;
  if (admin) {
    try {
      const stored = await admin.brand.getTheme();
      theme = resolveEmailTheme({
        ...stored,
        physicalAddress:
          stored.physicalAddress !== undefined && stored.physicalAddress !== ""
            ? stored.physicalAddress
            : DEFAULT_EMAIL_THEME.physicalAddress,
        footerLinks:
          stored.footerLinks && stored.footerLinks.length > 0
            ? stored.footerLinks
            : DEFAULT_EMAIL_THEME.footerLinks,
      });
    } catch {
      theme = DEFAULT_EMAIL_THEME;
    }
  }

  const mergedTemplates = new Map<string, StudioTemplateSummary>();
  if (admin) {
    try {
      const s3List = await admin.templates.list();
      for (const item of s3List) {
        mergedTemplates.set(item.templateKey, {
          templateKey: item.templateKey,
          inS3: true,
          inLocal: false,
          hasHtml: item.hasHtml,
          hasText: item.hasText,
          hasSpec: item.hasSpec,
          updatedAt: item.lastModified,
        });
      }
    } catch {
      // Non-fatal S3 list error.
    }
  }

  if (projectDir) {
    try {
      const sequences = await listLocalSequences(projectDir);
      const localEntries = [
        ...sequences.flatMap((s) => s.templates),
        ...collectStandaloneLocalTemplates(projectDir),
      ];
      for (const item of localEntries) {
        const existing = mergedTemplates.get(item.key);
        if (existing) {
          existing.inLocal = true;
          existing.hasHtml = existing.hasHtml || item.hasHtml;
          existing.hasText = existing.hasText || Boolean(item.textPath);
          existing.hasSpec = existing.hasSpec || item.hasSpec;
        } else {
          mergedTemplates.set(item.key, {
            templateKey: item.key,
            inS3: false,
            inLocal: true,
            hasHtml: item.hasHtml,
            hasText: Boolean(item.textPath),
            hasSpec: item.hasSpec,
            updatedAt: item.updatedAt,
          });
        }
      }
    } catch {
      // Non-fatal local scan error.
    }
  }

  const defaultPreset = STARTER_EMAIL_SPECS[0]!;
  let templateKey = safeRequestedKey || `broadcasts/${defaultPreset.id}`;
  let subject = defaultPreset.subject;
  let previewText = defaultPreset.previewText;
  let spec: Spec | null = defaultPreset.spec;
  let rawHtml = "";
  let rawText = "";
  let loadedSource: StudioInitialData["loadedSource"] = "preset";
  let loadedSpecDoc: EmailTemplateSpecDocument | null = null;
  let initialNotice: string | undefined;

  if (safeRequestedKey) {
    let foundHtml: string | null = null;
    let foundText: string | null = null;
    let foundSpec: EmailTemplateSpecDocument | null = null;
    let foundFrom: "s3" | "local" | null = null;

    if (admin) {
      try {
        const [s3Html, s3Text, s3Spec] = await Promise.all([
          admin.templates.getHtml(safeRequestedKey).catch(() => null),
          admin.templates.getText(safeRequestedKey).catch(() => null),
          admin.templates.getSpec(safeRequestedKey).catch(() => null),
        ]);
        if (s3Html !== null || s3Text !== null || s3Spec !== null) {
          foundHtml = s3Html;
          foundText = s3Text;
          foundSpec = s3Spec;
          foundFrom = "s3";
        }
      } catch {
        // Try local disk fallback below.
      }
    }

    if (projectDir && (foundFrom === null || !foundSpec)) {
      const local = readLocalTemplateFiles(projectDir, safeRequestedKey);
      if (local) {
        if (foundFrom === null) {
          foundHtml = local.html;
          foundText = local.text;
          foundSpec = local.spec;
          foundFrom = "local";
        } else if (!foundSpec && local.spec) {
          foundSpec = local.spec;
        }
      }
    }

    if (foundFrom) {
      templateKey = safeRequestedKey;
      loadedSource = foundFrom;
      loadedSpecDoc = foundSpec;
      if (foundSpec && foundSpec.spec) {
        subject = foundSpec.subject ?? "";
        previewText = foundSpec.previewText ?? "";
        spec = foundSpec.spec as unknown as Spec;
      } else {
        spec = null;
        subject = "";
        previewText = "";
        rawHtml = foundHtml ?? "";
        rawText = foundText ?? "";
        initialNotice = `Loaded HTML-only template "${safeRequestedKey}". Ask the AI designer to convert it into structured blocks.`;
      }
    } else {
      templateKey = safeRequestedKey;
      loadedSource = "new";
      initialNotice = `Template "${safeRequestedKey}" does not exist yet — starting from the Welcome Onboarding preset.`;
    }
  }

  if (spec) {
    const renderedSpec = await renderEmailSpec(spec, theme);
    rawHtml = renderedSpec.html;
    rawText = renderedSpec.text;
  }

  const vars = {
    ...DEFAULT_SAMPLE_DATA,
    currentYear: new Date().getFullYear(),
  };

  const [previewHtml, renderedPlainText, renderedSubject] = await Promise.all([
    renderLiquid(rawHtml, vars),
    renderLiquid(rawText, vars),
    renderLiquid(subject, vars),
  ]);

  return {
    templateKey,
    subject,
    previewText,
    spec,
    theme,
    rendered: {
      rawHtml,
      rawText,
      previewHtml,
      previewText: renderedPlainText,
      renderedSubject,
    },
    templates: [...mergedTemplates.values()].sort((a, b) =>
      a.templateKey.localeCompare(b.templateKey),
    ),
    presets: STARTER_EMAIL_SPECS.map((preset) => ({
      id: preset.id,
      name: preset.name,
      category: preset.category,
      subject: preset.subject,
      previewText: preset.previewText,
    })),
    aiSelection: {
      provider: aiConfig.provider,
      model: aiConfig.model,
      isConfigured: aiConfigured,
    },
    providers,
    awsConfigured: admin !== null,
    localAvailable: projectDir !== null,
    loadedSource,
    loadedSpecDoc,
    initialNotice,
  };
}
