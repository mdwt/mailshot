import type { Spec } from "@json-render/core";

export interface StarterTemplatePreset {
  id: string;
  name: string;
  category: "onboarding" | "newsletter" | "promotion" | "transactional";
  subject: string;
  previewText: string;
  spec: Spec;
}

export const STARTER_EMAIL_SPECS: StarterTemplatePreset[] = [
  {
    id: "welcome-onboarding",
    name: "Welcome Onboarding",
    category: "onboarding",
    subject: "Welcome to Mailshot, {{ firstName }}",
    previewText: "Three quick steps to ship your first automated email sequence.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: { text: "Three quick steps to ship your first automated email sequence." },
          children: [],
        },
        body: {
          type: "Body",
          props: {
            style: {
              backgroundColor: "#f5f5f4",
              fontFamily:
                "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
              padding: "28px 16px",
              margin: "0",
            },
          },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: {
            style: {
              backgroundColor: "#ffffff",
              border: "1px solid #e4e4e7",
              borderRadius: "10px",
              maxWidth: "600px",
              margin: "0 auto",
              padding: "28px 32px",
            },
          },
          children: ["header", "hero", "features", "callout", "signoff", "footer"],
        },
        header: {
          type: "BrandHeader",
          props: { linkLabel: "Documentation", linkHref: "https://mailshot.dev/docs" },
          children: [],
        },
        hero: {
          type: "Hero",
          props: {
            eyebrow: "Getting started",
            headline: "Welcome aboard, {{ firstName }}",
            body: "Your serverless email infrastructure is ready. Create sequences, personalize with Liquid templates, and track every open and click from your own AWS account.",
            ctaLabel: "Open dashboard",
            ctaHref: "https://mailshot.dev",
          },
          children: [],
        },
        features: {
          type: "FeatureGrid",
          props: {
            heading: "First three steps",
            columns: "2",
            items: [
              {
                title: "Verify your sending domain",
                description: "Add DKIM and SPF records in SES to unlock production sending.",
              },
              {
                title: "Launch a welcome drip",
                description:
                  "Connect your signup event to a multi-step sequence with delays and branching.",
              },
            ],
          },
          children: [],
        },
        callout: {
          type: "Callout",
          props: {
            tone: "info",
            title: "Need a hand migrating?",
            body: "Reply directly to this email with your current list size and sequence structure — we read every message.",
          },
          children: [],
        },
        signoff: {
          type: "AuthorSignoff",
          props: {
            greeting: "Glad you're here,",
            name: "The Mailshot Team",
            role: "Founders",
          },
          children: [],
        },
        footer: {
          type: "EmailFooter",
          props: {
            note: "You received this email because you signed up for Mailshot.",
          },
          children: [],
        },
      },
    },
  },
  {
    id: "product-release",
    name: "Product Release Update",
    category: "newsletter",
    subject: "What's new this month, {{ firstName }}",
    previewText: "Scheduled broadcasts, AI email studio, and plain-text fallbacks.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: { text: "Scheduled broadcasts, AI email studio, and plain-text fallbacks." },
          children: [],
        },
        body: {
          type: "Body",
          props: {
            style: {
              backgroundColor: "#f5f5f4",
              fontFamily:
                "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
              padding: "28px 16px",
              margin: "0",
            },
          },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: {
            style: {
              backgroundColor: "#ffffff",
              border: "1px solid #e4e4e7",
              borderRadius: "10px",
              maxWidth: "600px",
              margin: "0 auto",
              padding: "28px 32px",
            },
          },
          children: ["header", "banner", "hero", "stats", "features", "testimonial", "footer"],
        },
        header: {
          type: "BrandHeader",
          props: { linkLabel: "Changelog", linkHref: "https://mailshot.dev/changelog" },
          children: [],
        },
        banner: {
          type: "AnnouncementBanner",
          props: {
            eyebrow: "Release 2.0",
            text: "Mailshot Studio is now available for local and Vercel deployments.",
            linkLabel: "Read notes",
            linkHref: "https://mailshot.dev",
          },
          children: [],
        },
        hero: {
          type: "Hero",
          props: {
            headline: "A faster way to ship campaigns",
            body: "Design emails with structured React Email blocks, schedule broadcasts in advance, and monitor deliverability from a single dashboard.",
            ctaLabel: "Explore release",
            ctaHref: "https://mailshot.dev",
          },
          children: [],
        },
        stats: {
          type: "StatsStrip",
          props: {
            heading: "Platform highlights",
            stats: [
              { label: "Cost per 10k sends", value: "$1.00", delta: "SES pay-per-use" },
              { label: "Avg delivery", value: "99.4%", delta: "+0.3% MoM" },
              { label: "Setup time", value: "4 min", delta: "Single CDK deploy" },
            ],
          },
          children: [],
        },
        features: {
          type: "FeatureGrid",
          props: {
            heading: "What shipped",
            columns: "1",
            items: [
              {
                title: "AI Email Design Studio",
                description:
                  "Generate brand-consistent HTML and plain-text emails from structured React Email components.",
              },
              {
                title: "Scheduled Broadcasts",
                description:
                  "Queue campaigns for any UTC timestamp using AWS EventBridge Scheduler with one-click cancellation.",
              },
            ],
          },
          children: [],
        },
        testimonial: {
          type: "Testimonial",
          props: {
            quote:
              "We cut our monthly email bill by 90% and kept every sequence version-controlled in git.",
            author: "Jordan Lee",
            role: "CTO, Northwind SaaS",
          },
          children: [],
        },
        footer: {
          type: "EmailFooter",
          props: {},
          children: [],
        },
      },
    },
  },
  {
    id: "promotional-offer",
    name: "Promotional Offer",
    category: "promotion",
    subject: "Save 25% on your annual plan, {{ firstName }}",
    previewText: "Lock in annual pricing before Friday at midnight.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: { text: "Lock in annual pricing before Friday at midnight." },
          children: [],
        },
        body: {
          type: "Body",
          props: {
            style: {
              backgroundColor: "#f5f5f4",
              fontFamily:
                "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
              padding: "28px 16px",
              margin: "0",
            },
          },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: {
            style: {
              backgroundColor: "#ffffff",
              border: "1px solid #e4e4e7",
              borderRadius: "10px",
              maxWidth: "600px",
              margin: "0 auto",
              padding: "28px 32px",
            },
          },
          children: ["header", "hero", "offer", "summary", "footer"],
        },
        header: { type: "BrandHeader", props: {}, children: [] },
        hero: {
          type: "Hero",
          props: {
            eyebrow: "Limited-time upgrade",
            headline: "Switch to annual billing and save 25%",
            body: "Hi {{ firstName }}, upgrade before Friday to lock in 25% off your first year with unlimited sequences and team seats included.",
          },
          children: [],
        },
        offer: {
          type: "OfferCard",
          props: {
            badge: "25% off annual",
            title: "Pro Annual Plan",
            description:
              "Full access to automation workflows, A/B testing, and priority deliverability support.",
            code: "ANNUAL25",
            expiresText: "Offer ends Friday at 23:59 UTC.",
            ctaLabel: "Claim 25% discount",
            ctaHref: "https://mailshot.dev/billing",
          },
          children: [],
        },
        summary: {
          type: "KeyValueList",
          props: {
            title: "What's included",
            items: [
              { label: "Sequences & broadcasts", value: "Unlimited" },
              { label: "A/B variant testing", value: "Included" },
              { label: "Custom domains", value: "Unlimited" },
            ],
          },
          children: [],
        },
        footer: { type: "EmailFooter", props: {}, children: [] },
      },
    },
  },
];
