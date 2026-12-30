import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import type { Spec } from "@json-render/core";
import { DEFAULT_BRAND_THEME } from "@mailshot/shared";
import {
  renderEmailSpec,
  DEFAULT_EMAIL_THEME,
  STARTER_EMAIL_SPECS,
  EMAIL_PRESETS,
  getEmailCatalogPrompt,
  MAILSHOT_CATALOG_META,
  EMAIL_COMPONENT_CATALOG_META,
  EMAIL_COMPONENT_CATEGORIES,
  mailshotCustomDefinitions,
} from "../index.js";

function wrapInEmail(
  children: Record<string, { type: string; props: Record<string, unknown>; children: string[] }>,
): Spec {
  const childIds = Object.keys(children);
  return {
    root: "html",
    elements: {
      html: { type: "Html", props: { lang: "en" }, children: ["head", "body"] },
      head: { type: "Head", props: {}, children: [] },
      body: {
        type: "Body",
        props: { style: { backgroundColor: "#f5f5f4", padding: "24px 16px", margin: "0" } },
        children: ["container"],
      },
      container: {
        type: "Container",
        props: {
          style: {
            backgroundColor: "#ffffff",
            maxWidth: "600px",
            margin: "0 auto",
            padding: "24px",
          },
        },
        children: childIds,
      },
      ...children,
    },
  };
}

describe("@mailshot/email-components", () => {
  it("exports 6 rich presets with zero middle-dot separators or legacy rusty orange", () => {
    expect(STARTER_EMAIL_SPECS).toHaveLength(6);
    expect(EMAIL_PRESETS).toBe(STARTER_EMAIL_SPECS);

    const ids = STARTER_EMAIL_SPECS.map((p) => p.id);
    expect(ids).toEqual([
      "welcome-onboarding",
      "weekly-newsletter",
      "product-launch-bento",
      "visual-gallery-showcase",
      "founder-editorial-note",
      "transactional-receipt",
    ]);

    for (const preset of STARTER_EMAIL_SPECS) {
      const serialized = JSON.stringify(preset);
      expect(serialized).not.toContain("·");
      expect(serialized.toLowerCase()).not.toContain("#d95d16");
    }
  });

  it("renders all 6 presets to HTML and plain text while preserving LiquidJS casing", async () => {
    const results = await Promise.all(
      STARTER_EMAIL_SPECS.map((preset) =>
        renderEmailSpec(preset.spec, { companyName: "Acme Corp" }).then((output) => ({
          preset,
          output,
        })),
      ),
    );

    for (const { preset, output } of results) {
      expect(output.html, `Preset ${preset.id} HTML`).toContain("<!DOCTYPE html");
      expect(output.html, `Preset ${preset.id} brand`).toContain("Acme Corp");
      expect(output.html, `Preset ${preset.id} Liquid firstName`).toContain("{{ firstName }}");
      expect(output.html, `Preset ${preset.id} Liquid unsubscribeUrl`).toContain(
        "{{ unsubscribeUrl }}",
      );
      expect(output.text, `Preset ${preset.id} plain text firstName`).toContain("{{ firstName }}");
      expect(output.text, `Preset ${preset.id} plain text not uppercased`).not.toContain(
        "{{ FIRSTNAME }}",
      );
      expect(output.text, `Preset ${preset.id} plain text unsubscribeUrl`).toContain(
        "{{ unsubscribeUrl }}",
      );
      expect(output.text.length).toBeGreaterThan(80);
    }
  });

  it("renders key new visual, editorial, transactional, and layout components including SectionWrapper children", async () => {
    const spec = wrapInEmail({
      masthead: {
        type: "NewsletterMasthead",
        props: {
          publicationTitle: "Signal Weekly",
          issueNumber: "Issue 99",
          publishDate: "May 14, 2026",
          subtitle: "Hello {{ firstName }}",
          authorLine: "Edited by Dana Park",
        },
        children: [],
      },
      heroBg: {
        type: "HeroBackground",
        props: {
          eyebrow: "Launch",
          headline: "Hello {{ firstName }} from HeroBackground",
          body: "Full-bleed dark hero with Outlook-safe fallback.",
          ctaLabel: "Launch app",
          ctaHref: "https://mailshot.dev",
          backgroundColor: "#18181b",
          backgroundImage: "https://images.unsplash.com/photo-1557683316-973673baf926?w=1000",
        },
        children: [],
      },
      bento: {
        type: "BentoGrid",
        props: {
          heading: "Bento Highlights",
          featured: {
            eyebrow: "Featured",
            title: "Asymmetric Hero Tile",
            description: "Spans full width across the top of the Bento grid.",
            tone: "dark",
            linkLabel: "Explore",
            linkHref: "https://mailshot.dev/bento",
          },
          tiles: [
            {
              eyebrow: "Uptime",
              value: "99.98%",
              title: "Deliverability",
              description: "Monitored globally",
              tone: "tinted",
            },
            {
              eyebrow: "Speed",
              value: "42ms",
              title: "Render latency",
              description: "Pure React Email HTML",
              tone: "surface",
            },
          ],
        },
        children: [],
      },
      video: {
        type: "VideoEmbed",
        props: {
          thumbnailUrl: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800",
          thumbnailAlt: "Walkthrough thumbnail",
          videoUrl: "https://mailshot.dev/video",
          title: "Platform Demo Video",
          description: "Watch the full product walkthrough.",
          duration: "3:20",
        },
        children: [],
      },
      gallery: {
        type: "ImageGallery",
        props: {
          heading: "Studio Gallery",
          columns: "3",
          items: [
            { imageUrl: "https://example.com/1.png", imageAlt: "One", title: "Tile One" },
            { imageUrl: "https://example.com/2.png", imageAlt: "Two", title: "Tile Two" },
            { imageUrl: "https://example.com/3.png", imageAlt: "Three", title: "Tile Three" },
          ],
        },
        children: [],
      },
      wrapper: {
        type: "SectionWrapper",
        props: {
          surface: "sunken",
          padding: "md",
          rounded: true,
          border: true,
        },
        children: ["wrappedText", "wrappedDivider", "wrappedSpacer"],
      },
      wrappedText: {
        type: "TwoColumnText",
        props: {
          leftTitle: "Left Column",
          leftBody: "Wrapped inside SectionWrapper.",
          rightTitle: "Right Column",
          rightBody: "Also wrapped inside SectionWrapper.",
        },
        children: [],
      },
      wrappedDivider: {
        type: "DividerBlock",
        props: { variant: "labeled", label: "Details" },
        children: [],
      },
      wrappedSpacer: {
        type: "SpacerBlock",
        props: { size: "sm" },
        children: [],
      },
      receipt: {
        type: "ReceiptSummary",
        props: {
          title: "Order Receipt",
          orderNumber: "ORD-7712",
          date: "May 14, 2026",
          items: [{ description: "Studio Pro", amount: "$99.00" }],
          subtotal: "$99.00",
          tax: "$0.00",
          totalAmount: "$99.00",
          ctaLabel: "View invoice",
          ctaHref: "https://mailshot.dev/inv",
        },
        children: [],
      },
      poll: {
        type: "FeedbackPoll",
        props: {
          question: "How did we do?",
          options: [
            { label: "Great", href: "https://mailshot.dev/poll?v=1" },
            { label: "Okay", href: "https://mailshot.dev/poll?v=2" },
          ],
        },
        children: [],
      },
      pricing: {
        type: "PricingCard",
        props: {
          planName: "Scale",
          badge: "Popular",
          price: "$49",
          cadence: "/ mo",
          features: ["Unlimited sends", "Custom domains"],
          ctaLabel: "Choose Scale",
          ctaHref: "https://mailshot.dev/scale",
          highlighted: true,
        },
        children: [],
      },
      event: {
        type: "EventInviteCard",
        props: {
          month: "JUL",
          day: "08",
          title: "Deliverability Office Hours",
          time: "10:00 AM PT",
          host: "Mailshot Team",
          ctaLabel: "RSVP now",
          ctaHref: "https://mailshot.dev/rsvp",
        },
        children: [],
      },
      changelog: {
        type: "ChangelogEntry",
        props: {
          version: "v2.5.0",
          releaseDate: "May 2026",
          category: "Improved",
          headline: "Faster plain-text rendering",
          summary: "Cuts preview latency in half.",
        },
        children: [],
      },
      footer: {
        type: "FooterMultiColumn",
        props: {
          bio: "Built for developers.",
          column1Title: "Product",
          column1Links: [{ label: "Docs", href: "https://mailshot.dev/docs" }],
          column2Title: "Social",
          column2Links: [{ label: "GitHub", href: "https://github.com/mdwt/mailshot" }],
        },
        children: [],
      },
    });

    const out = await renderEmailSpec(spec, { companyName: "Northwind" });
    expect(out.html).toContain("Signal Weekly");
    expect(out.html).toContain("Hello {{ firstName }} from HeroBackground");
    expect(out.html).toContain("Asymmetric Hero Tile");
    expect(out.html).toContain("99.98%");
    expect(out.html).toContain("Platform Demo Video");
    expect(out.html).toContain("3:20");
    expect(out.html).toContain("Tile Three");
    expect(out.html).toContain("Wrapped inside SectionWrapper.");
    expect(out.html).toContain("ORD-7712");
    expect(out.html).toContain("$99.00");
    expect(out.html).toContain("How did we do?");
    expect(out.html).toContain("Deliverability Office Hours");
    expect(out.html).toContain("v2.5.0");
    expect(out.html).toContain("{{ unsubscribeUrl }}");
    expect(out.text).toContain("{{ firstName }}");
    expect(out.text).not.toContain("{{ FIRSTNAME }}");
    expect(out.text).toContain("{{ unsubscribeUrl }}");
  });

  it("maintains full backward compatibility with legacy component names", async () => {
    const legacySpec = wrapInEmail({
      header: {
        type: "BrandHeader",
        props: { linkLabel: "Docs", linkHref: "https://mailshot.dev" },
        children: [],
      },
      banner: {
        type: "AnnouncementBanner",
        props: { eyebrow: "Legacy", text: "Banner works" },
        children: [],
      },
      hero: {
        type: "Hero",
        props: { headline: "Legacy Hero {{ firstName }}", body: "Still works." },
        children: [],
      },
      callout: {
        type: "Callout",
        props: { tone: "success", title: "Legacy Callout", body: "All clear." },
        children: [],
      },
      stats: {
        type: "StatsStrip",
        props: { stats: [{ label: "Users", value: "10k" }] },
        children: [],
      },
      testimonial: {
        type: "Testimonial",
        props: { quote: "Reliable.", author: "Pat" },
        children: [],
      },
      offer: {
        type: "OfferCard",
        props: {
          title: "Annual",
          description: "Save",
          code: "SAVE20",
          ctaLabel: "Go",
          ctaHref: "https://mailshot.dev",
        },
        children: [],
      },
      kv: {
        type: "KeyValueList",
        props: { title: "Summary", items: [{ label: "Plan", value: "Pro" }] },
        children: [],
      },
      code: { type: "CodeBox", props: { code: "123456" }, children: [] },
      btn: {
        type: "CtaButton",
        props: { label: "Click me", href: "https://mailshot.dev" },
        children: [],
      },
      spacer: { type: "Spacer", props: { height: 16 }, children: [] },
      signoff: { type: "AuthorSignoff", props: { name: "Alex" }, children: [] },
      footer: { type: "EmailFooter", props: {}, children: [] },
    });

    const out = await renderEmailSpec(legacySpec);
    expect(out.html).toContain("Legacy Hero {{ firstName }}");
    expect(out.html).toContain("SAVE20");
    expect(out.html).toContain("123456");
    expect(out.html).toContain("{{ unsubscribeUrl }}");
    expect(out.text).toContain("{{ firstName }}");
  });

  it("exposes 42+ custom components in catalog & metadata and keeps ./client strictly browser-safe", () => {
    const customMeta = EMAIL_COMPONENT_CATALOG_META.filter((m) => m.category !== "standard");
    expect(customMeta.length).toBeGreaterThanOrEqual(42);
    expect(EMAIL_COMPONENT_CATALOG_META.length).toBeGreaterThanOrEqual(50);
    expect(MAILSHOT_CATALOG_META).toBe(EMAIL_COMPONENT_CATALOG_META);
    expect(EMAIL_COMPONENT_CATEGORIES.length).toBeGreaterThanOrEqual(8);

    // Every non-standard component in metadata must exist in mailshotCustomDefinitions
    for (const meta of customMeta) {
      expect(meta.name).toBe(meta.type);
      expect(meta.title).toBe(meta.label);
      expect(mailshotCustomDefinitions).toHaveProperty(meta.name);
    }

    // Verify browser-safe modules have zero runtime @react-email or @json-render/react-email imports
    const srcDir = path.resolve(__dirname, "..");
    for (const file of ["client.ts", "meta.ts", "theme.ts", "presets.ts"]) {
      const content = fs.readFileSync(path.join(srcDir, file), "utf-8");
      expect(content, `${file} must not import @react-email`).not.toContain("@react-email/");
      expect(content, `${file} must not import @json-render/react-email`).not.toContain(
        "@json-render/react-email",
      );
    }

    const prompt = getEmailCatalogPrompt({ companyName: "Northwind" });
    expect(prompt).toContain("Northwind");
    expect(prompt).toContain("BentoGrid");
    expect(prompt).toContain("VideoEmbed");
    expect(prompt).toContain("HeroBackground");
    expect(prompt).toContain("ComplianceFooter");
    expect(prompt).toContain("SectionWrapper");
    expect(DEFAULT_EMAIL_THEME.accentColor).toBe(DEFAULT_BRAND_THEME.accentColor);
    expect(DEFAULT_EMAIL_THEME.fontFamily).toBe(DEFAULT_BRAND_THEME.fontFamily);
  });
});
