import { defineRegistry, renderToHtml, renderToPlainText } from "@json-render/react-email";
import type { Spec } from "@json-render/core";
import type { EmailBrandTheme } from "@mailshot/shared";
import { mailshotCustomCatalog, mailshotEmailCatalog } from "./catalog.js";
import { createStandardComponents } from "./components/standard.js";
import { createMarketingComponents } from "./components/marketing.js";
import { resolveEmailTheme } from "./theme.js";

export function createEmailRegistry(themeOverrides?: Partial<EmailBrandTheme>) {
  const theme = resolveEmailTheme(themeOverrides);
  const components = {
    ...createStandardComponents(theme),
    ...createMarketingComponents(theme),
  };
  return defineRegistry(mailshotCustomCatalog, {
    components: components as unknown as Parameters<
      typeof defineRegistry<typeof mailshotCustomCatalog>
    >[1]["components"],
  });
}

export interface RenderedEmailOutput {
  html: string;
  text: string;
}

/**
 * html-to-text uppercases heading text, which would corrupt case-sensitive
 * LiquidJS tags like {{ firstName }} into {{ FIRSTNAME }}. Restore exact casing from HTML.
 */
function preserveLiquidCasing(html: string, text: string): string {
  const originals = new Map<string, string>();
  for (const match of html.matchAll(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g)) {
    originals.set(match[0].toLowerCase(), match[0]);
  }
  return text.replace(
    /\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g,
    (token) => originals.get(token.toLowerCase()) ?? token,
  );
}

/**
 * Render a @json-render/react-email Spec into production-ready HTML + plain-text email strings.
 * Preserves LiquidJS template expressions ({{ firstName }}, {{ unsubscribeUrl }}, {% if ... %}).
 */
export async function renderEmailSpec(
  spec: Spec,
  themeOverrides?: Partial<EmailBrandTheme>,
): Promise<RenderedEmailOutput> {
  const { registry } = createEmailRegistry(themeOverrides);
  const [html, rawText] = await Promise.all([
    renderToHtml(spec, { registry, includeStandard: true }),
    renderToPlainText(spec, { registry, includeStandard: true }),
  ]);
  return { html, text: preserveLiquidCasing(html, rawText) };
}

/**
 * Generate a complete LLM system prompt describing every Mailshot React Email component,
 * LiquidJS variable conventions, and the active BrandTheme.
 */
export function getEmailCatalogPrompt(themeOverrides?: Partial<EmailBrandTheme>): string {
  const theme = resolveEmailTheme(themeOverrides);
  return mailshotEmailCatalog.prompt({
    customRules: [
      "Always root the spec in Html -> Head + Body -> Container (maxWidth: 600px, centered, crisp padding).",
      `Use the brand theme defaults: companyName="${theme.companyName}", backgroundColor="${theme.backgroundColor}", surfaceColor="${theme.surfaceColor}", accentColor="${theme.accentColor}", textColor="${theme.textColor}".`,
      "Prefer high-level Mailshot components (BrandHeader, Hero, FeatureGrid, StatsStrip, OfferCard, Callout, KeyValueList, CodeBox, Testimonial, ProductShowcase, AuthorSignoff, CtaButton, EmailFooter) over raw unstyled markup.",
      "Preserve Mailshot LiquidJS placeholders verbatim where personalization fits: {{ firstName }}, {{ email }}, {{ unsubscribeUrl }}, {{ currentYear }}.",
      "Every marketing email MUST end with an EmailFooter containing {{ unsubscribeUrl }}.",
      "Never use emojis as icons or generic buzzwords. Write crisp, clear, human email copy.",
    ],
  });
}
