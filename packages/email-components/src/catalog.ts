import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react-email/server";
import { standardComponentDefinitions } from "@json-render/react-email/catalog";
import { z } from "zod";
import type { CatalogComponentMeta } from "./meta.js";

export type { CatalogComponentMeta };
export { MAILSHOT_CATALOG_META } from "./meta.js";

export const mailshotCustomDefinitions = {
  // ── Standard / Structural & Transactional ────────────────────────────────
  BrandHeader: {
    props: z.object({
      companyName: z.string().optional(),
      logoUrl: z.string().optional(),
      tagline: z.string().optional(),
      linkLabel: z.string().optional(),
      linkHref: z.string().optional(),
    }),
    description:
      "Top brand header with logo or company wordmark and an optional right-aligned link.",
  },
  CtaButton: {
    props: z.object({
      label: z.string(),
      href: z.string(),
      variant: z.enum(["primary", "secondary", "outline"]).optional(),
      align: z.enum(["left", "center"]).optional(),
      fullWidth: z.boolean().optional(),
    }),
    description:
      "Branded email-safe call-to-action button supporting primary, secondary, and outline variants.",
  },
  Callout: {
    props: z.object({
      title: z.string().optional(),
      body: z.string(),
      tone: z.enum(["neutral", "info", "success", "warning"]).optional(),
    }),
    description:
      "Highlighted note or callout block for important tips, reminders, or status updates.",
  },
  KeyValueList: {
    props: z.object({
      title: z.string().optional(),
      items: z.array(
        z.object({
          label: z.string(),
          value: z.string(),
        }),
      ),
    }),
    description:
      "Two-column tabular summary list for receipts, account details, billing summaries, or event info.",
  },
  CodeBox: {
    props: z.object({
      label: z.string().optional(),
      code: z.string(),
      helperText: z.string().optional(),
    }),
    description:
      "Monospace highlight box for OTP verification codes, invite codes, or discount codes.",
  },
  Spacer: {
    props: z.object({
      height: z.number().min(4).max(64),
    }),
    description: "Vertical spacing block in pixels.",
  },
  EmailFooter: {
    props: z.object({
      companyName: z.string().optional(),
      physicalAddress: z.string().optional(),
      unsubscribeLabel: z.string().optional(),
      unsubscribeUrl: z.string().optional(),
      note: z.string().optional(),
      links: z
        .array(
          z.object({
            label: z.string(),
            href: z.string(),
          }),
        )
        .optional(),
    }),
    description:
      "Compliance-ready footer with physical address, optional links, and Liquid {{ unsubscribeUrl }} link.",
  },

  // ── Marketing / Design Blocks ────────────────────────────────────────────
  AnnouncementBanner: {
    props: z.object({
      eyebrow: z.string().optional(),
      text: z.string(),
      linkLabel: z.string().optional(),
      linkHref: z.string().optional(),
    }),
    description:
      "Compact tinted top banner for launches, changelog releases, or time-sensitive alerts.",
  },
  Hero: {
    props: z.object({
      eyebrow: z.string().optional(),
      headline: z.string(),
      body: z.string(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
      secondaryLabel: z.string().optional(),
      secondaryHref: z.string().optional(),
      imageUrl: z.string().optional(),
      imageAlt: z.string().optional(),
      align: z.enum(["left", "center"]).optional(),
    }),
    description:
      "Editorial hero section with optional eyebrow, headline, lead paragraph, primary CTA, and optional banner image.",
  },
  FeatureGrid: {
    props: z.object({
      heading: z.string().optional(),
      columns: z.enum(["1", "2"]).optional(),
      items: z.array(
        z.object({
          title: z.string(),
          description: z.string(),
          linkLabel: z.string().optional(),
          linkHref: z.string().optional(),
        }),
      ),
    }),
    description:
      "Clean 1- or 2-column grid highlighting product features, benefits, or release items.",
  },
  StatsStrip: {
    props: z.object({
      heading: z.string().optional(),
      stats: z.array(
        z.object({
          label: z.string(),
          value: z.string(),
          delta: z.string().optional(),
        }),
      ),
    }),
    description: "Horizontal metric strip for weekly digests, usage recaps, or proof points.",
  },
  Testimonial: {
    props: z.object({
      quote: z.string(),
      author: z.string(),
      role: z.string().optional(),
    }),
    description: "Customer quote block with left accent rule and author attribution.",
  },
  OfferCard: {
    props: z.object({
      badge: z.string().optional(),
      title: z.string(),
      description: z.string(),
      code: z.string().optional(),
      expiresText: z.string().optional(),
      ctaLabel: z.string(),
      ctaHref: z.string(),
    }),
    description:
      "Promotional offer or upgrade card with optional discount code, expiry note, and CTA.",
  },
  ProductShowcase: {
    props: z.object({
      title: z.string(),
      description: z.string(),
      imageUrl: z.string(),
      imageAlt: z.string(),
      price: z.string().optional(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
    }),
    description:
      "Visual product or feature spotlight pairing an image with copy, optional price, and CTA.",
  },
  AuthorSignoff: {
    props: z.object({
      greeting: z.string().optional(),
      name: z.string(),
      role: z.string().optional(),
      psNote: z.string().optional(),
    }),
    description:
      "Personal sign-off block for founder letters, onboarding notes, and lifecycle emails.",
  },
};

export const mailshotCustomCatalog = defineCatalog(schema, {
  components: mailshotCustomDefinitions,
});

export const mailshotEmailCatalog = defineCatalog(schema, {
  components: {
    ...standardComponentDefinitions,
    ...mailshotCustomDefinitions,
  },
});
