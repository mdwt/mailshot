import { defineRegistry, renderToHtml, renderToPlainText } from "@json-render/react-email";
import type { Spec } from "@json-render/core";
import type { EmailBrandTheme } from "@mailshot/shared";
import { mailshotCustomCatalog, mailshotEmailCatalog } from "./catalog.js";
import { createHeaderComponents } from "./components/headers.js";
import { createHeroComponents } from "./components/heroes.js";
import { createEditorialComponents } from "./components/editorial.js";
import { createMediaComponents } from "./components/media.js";
import { createNewsletterComponents } from "./components/newsletter.js";
import { createConversionComponents } from "./components/conversion.js";
import { createFooterComponents } from "./components/footers.js";
import { createLayoutComponents } from "./components/layout.js";
import { resolveEmailTheme } from "./theme.js";

export function createEmailRegistry(themeOverrides?: Partial<EmailBrandTheme>) {
  const theme = resolveEmailTheme(themeOverrides);
  const components = {
    ...createHeaderComponents(theme),
    ...createHeroComponents(theme),
    ...createEditorialComponents(theme),
    ...createMediaComponents(theme),
    ...createNewsletterComponents(theme),
    ...createConversionComponents(theme),
    ...createFooterComponents(theme),
    ...createLayoutComponents(theme),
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
      "Always root the spec in Html -> Head + Preview + Body -> Container (maxWidth: 600px, centered, clean padding).",
      `Use the brand theme defaults: companyName="${theme.companyName}", backgroundColor="${theme.backgroundColor}", surfaceColor="${theme.surfaceColor}", accentColor="${theme.accentColor}", textColor="${theme.textColor}".`,
      "Choose high-level Mailshot components across Headers (BrandHeader, HeaderWithNav, HeaderWithBadge, HeaderMinimal, AnnouncementBar), Heroes (HeroSection, HeroBackground, HeroSplit, HeroImageBanner, NewsletterMasthead, HeroMinimal), Editorial (EditorialParagraph, TwoColumnText, CalloutBox, PullQuote, Checklist, SignatureBlock), Media (VideoEmbed, ImageWithCaption, ImageGallery, BentoGrid, MediaSplit, ProductShowcase), Newsletter (ArticleCard, ArticleList, FeatureGrid, StatsRow, TimelineSteps, ChangelogEntry), Conversion (CtaBanner, ButtonGroup, TestimonialCard, PricingCard, OfferCard, CodeOtpBox, ReceiptSummary, FeedbackPoll, EventInviteCard), Layout (SectionWrapper, DividerBlock, SpacerBlock), and Footers (ComplianceFooter, FooterMultiColumn, FooterSocial, FooterMinimal, FooterNewsletter).",
      "Preserve Mailshot LiquidJS placeholders verbatim where personalization fits: {{ firstName }}, {{ email }}, {{ unsubscribeUrl }}, {{ currentYear }}.",
      "Every marketing or newsletter email MUST end with a compliance footer (ComplianceFooter, FooterMultiColumn, FooterSocial, FooterMinimal, or FooterNewsletter) containing {{ unsubscribeUrl }}.",
      "Never use emojis as icons, middle-dot separators, or generic buzzwords. Write crisp, clear, human email copy.",
    ],
  });
}
