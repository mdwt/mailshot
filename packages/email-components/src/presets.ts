import type { Spec } from "@json-render/core";

export interface StarterTemplatePreset {
  id: string;
  name: string;
  category: "onboarding" | "newsletter" | "promotion" | "transactional";
  subject: string;
  previewText: string;
  spec: Spec;
}

const DEFAULT_BODY_STYLE = {
  backgroundColor: "#f5f5f4",
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  padding: "28px 16px",
  margin: "0",
};

const DEFAULT_CONTAINER_STYLE = {
  backgroundColor: "#ffffff",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  maxWidth: "600px",
  margin: "0 auto",
  padding: "28px 32px",
};

export const STARTER_EMAIL_SPECS: StarterTemplatePreset[] = [
  // 1. Welcome Onboarding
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
          props: { style: DEFAULT_BODY_STYLE },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: { style: DEFAULT_CONTAINER_STYLE },
          children: ["header", "hero", "steps", "callout", "signoff", "footer"],
        },
        header: {
          type: "BrandHeader",
          props: {
            tagline: "Serverless email infrastructure",
            links: [
              { label: "Documentation", href: "https://mailshot.dev/docs" },
              { label: "Studio", href: "https://mailshot.dev" },
            ],
          },
          children: [],
        },
        hero: {
          type: "HeroSection",
          props: {
            eyebrow: "Getting started",
            headline: "Welcome aboard, {{ firstName }}",
            subheadline:
              "Your email stack is ready inside your own AWS account. Design templates visually, personalize with Liquid variables, and monitor every open and click in real time.",
            ctaLabel: "Open dashboard",
            ctaHref: "https://mailshot.dev",
            secondaryLabel: "Read quickstart",
            secondaryHref: "https://mailshot.dev/docs",
          },
          children: [],
        },
        steps: {
          type: "TimelineSteps",
          props: {
            heading: "Your first three steps",
            steps: [
              {
                step: "1",
                title: "Verify your sending domain",
                description:
                  "Add DKIM and SPF records in Amazon SES to unlock high-deliverability production sends.",
              },
              {
                step: "2",
                title: "Configure your Brand Kit",
                description:
                  "Set your wordmark, surface palette, and legal address once so every template stays on-brand.",
              },
              {
                step: "3",
                title: "Launch a welcome sequence",
                description:
                  "Connect your signup event to a multi-step flow with wait delays, conditions, and A/B variants.",
              },
            ],
          },
          children: [],
        },
        callout: {
          type: "CalloutBox",
          props: {
            tone: "info",
            title: "Migrating from another provider?",
            body: "Reply directly to this email with your subscriber count and existing sequences. Our engineering team reviews every migration plan.",
            ctaLabel: "View migration guide",
            ctaHref: "https://mailshot.dev/docs/migration",
          },
          children: [],
        },
        signoff: {
          type: "SignatureBlock",
          props: {
            greeting: "Glad you are here,",
            name: "The Mailshot Team",
            role: "Engineering & Deliverability",
          },
          children: [],
        },
        footer: {
          type: "ComplianceFooter",
          props: {
            note: "You received this email because you created a Mailshot workspace.",
          },
          children: [],
        },
      },
    },
  },

  // 2. Weekly Newsletter
  {
    id: "weekly-newsletter",
    name: "Weekly Newsletter",
    category: "newsletter",
    subject: "The Dispatch #48: Dark-mode typography and SES warming",
    previewText: "Curated notes on deliverability, lifecycle architecture, and email craft.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: {
            text: "Curated notes on deliverability, lifecycle architecture, and email craft.",
          },
          children: [],
        },
        body: {
          type: "Body",
          props: { style: DEFAULT_BODY_STYLE },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: { style: DEFAULT_CONTAINER_STYLE },
          children: ["header", "masthead", "leadStory", "spotlight", "digest", "poll", "footer"],
        },
        header: {
          type: "HeaderWithBadge",
          props: {
            badge: "Issue 048",
            badgeTone: "subtle",
          },
          children: [],
        },
        masthead: {
          type: "NewsletterMasthead",
          props: {
            publicationTitle: "The Dispatch",
            issueNumber: "Weekly Edition",
            publishDate: "Thursday, May 14",
            subtitle:
              "Hi {{ firstName }} — practical lessons on lifecycle engineering, inbox placement, and readable HTML email.",
            authorLine: "Edited by Maya Chen",
          },
          children: [],
        },
        leadStory: {
          type: "ArticleCard",
          props: {
            thumbnailUrl: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1000&q=80",
            thumbnailAlt: "Email analytics dashboard",
            category: "Deep Dive",
            readTime: "5 min read",
            title: "How neutral stone palettes survive aggressive dark-mode inversion",
            excerpt:
              "Gmail on Android and Outlook on Windows rewrite background colors differently. Here is the exact contrast ladder we use to keep cards legible everywhere.",
            href: "https://mailshot.dev/blog/dark-mode-palettes",
            ctaLabel: "Read the deep dive",
          },
          children: [],
        },
        spotlight: {
          type: "MediaSplit",
          props: {
            imagePosition: "right",
            eyebrow: "Case study",
            title: "Warming a new SES domain in 14 days",
            description:
              "How Northwind moved 180,000 weekly subscribers onto dedicated SES sending without a single Gmail promotions tab regression.",
            imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800&q=80",
            imageAlt: "Deliverability chart",
            ctaLabel: "Read case study",
            ctaHref: "https://mailshot.dev/blog/ses-warming",
          },
          children: [],
        },
        digest: {
          type: "ArticleList",
          props: {
            heading: "Worth reading this week",
            items: [
              {
                category: "Deliverability",
                source: "Mailshot Docs",
                title: "One-click List-Unsubscribe headers explained",
                summary:
                  "Why RFC 8058 POST headers protect domain reputation and cut spam complaints in half.",
                href: "https://mailshot.dev/docs/unsubscribe",
              },
              {
                category: "Templates",
                source: "Engineering",
                title: "Preserving LiquidJS casing inside auto-generated plain text",
                summary:
                  "A small rendering pitfall that breaks {{ firstName }} fallbacks if headings are uppercased.",
                href: "https://mailshot.dev/blog/liquid-plain-text",
              },
              {
                category: "Automation",
                source: "Playbook",
                title: "Three activation triggers that outperform time-based drips",
                summary:
                  "Branching onboarding messages on real product milestones instead of arbitrary 3-day delays.",
                href: "https://mailshot.dev/blog/event-triggers",
              },
            ],
          },
          children: [],
        },
        poll: {
          type: "FeedbackPoll",
          props: {
            question: "How useful was today's edition?",
            subtext: "One click helps us shape next Thursday's issue.",
            options: [
              { label: "Loved it", href: "https://mailshot.dev/poll?issue=48&vote=great" },
              { label: "Solid read", href: "https://mailshot.dev/poll?issue=48&vote=good" },
              { label: "Too long", href: "https://mailshot.dev/poll?issue=48&vote=long" },
            ],
          },
          children: [],
        },
        footer: {
          type: "FooterNewsletter",
          props: {
            viewInBrowserUrl: "https://mailshot.dev/archive/48",
            forwardUrl: "mailto:?subject=Check%20out%20The%20Dispatch%20%2348",
            preferencesUrl: "https://mailshot.dev/preferences",
            note: "You are subscribed to The Dispatch weekly engineering newsletter.",
          },
          children: [],
        },
      },
    },
  },

  // 3. Product Launch Bento
  {
    id: "product-launch-bento",
    name: "Product Launch Bento",
    category: "promotion",
    subject: "Introducing Mailshot Studio 2.0, {{ firstName }}",
    previewText: "46 modular blocks, Bento grids, video cards, and scheduled broadcasts.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: {
            text: "46 modular blocks, Bento grids, video cards, and scheduled broadcasts.",
          },
          children: [],
        },
        body: {
          type: "Body",
          props: { style: DEFAULT_BODY_STYLE },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: { style: DEFAULT_CONTAINER_STYLE },
          children: ["announcement", "heroBg", "bento", "video", "stats", "ctaBanner", "footer"],
        },
        announcement: {
          type: "AnnouncementBar",
          props: {
            eyebrow: "Release 2.0",
            text: "Mailshot Studio is now available for local projects and Vercel.",
            linkLabel: "Read changelog",
            linkHref: "https://mailshot.dev/changelog",
            tone: "dark",
          },
          children: [],
        },
        heroBg: {
          type: "HeroBackground",
          props: {
            eyebrow: "Spring Launch",
            headline: "Build editorial-grade emails in minutes, {{ firstName }}",
            body: "Design with 46 email-client-safe blocks, preview real subscriber Liquid data side by side, and deploy straight to S3 or git.",
            ctaLabel: "Launch Studio 2.0",
            ctaHref: "https://mailshot.dev",
            backgroundColor: "#18181b",
            textColor: "#ffffff",
            align: "left",
          },
          children: [],
        },
        bento: {
          type: "BentoGrid",
          props: {
            heading: "Highlights of the release",
            featured: {
              eyebrow: "Design System",
              title: "Structured React Email components",
              description:
                "Every header, hero, gallery, receipt, and compliance footer compiles to rock-solid table HTML tested for Outlook, Gmail, and Apple Mail.",
              imageUrl: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=800&q=80",
              imageAlt: "Component catalog code preview",
              linkLabel: "Browse all components",
              linkHref: "https://mailshot.dev/components",
              tone: "dark",
            },
            tiles: [
              {
                eyebrow: "Scheduling",
                value: "UTC",
                title: "EventBridge Broadcasts",
                description: "Schedule campaigns days ahead with one-click cancel.",
                tone: "tinted",
              },
              {
                eyebrow: "Personalization",
                value: "100%",
                title: "Live Liquid Inspector",
                description: "Preview exact subscriber profiles before sending.",
                tone: "surface",
              },
            ],
          },
          children: [],
        },
        video: {
          type: "VideoEmbed",
          props: {
            thumbnailUrl:
              "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1000&q=80",
            thumbnailAlt: "Studio 2.0 walkthrough preview",
            videoUrl: "https://mailshot.dev/demo",
            title: "Watch the 2-minute Studio walkthrough",
            description:
              "See how to go from a short prompt to a tested, multi-section launch email ready for production.",
            duration: "2:14",
            ctaLabel: "Watch walkthrough",
          },
          children: [],
        },
        stats: {
          type: "StatsRow",
          props: {
            heading: "Built for scale",
            surface: "tinted",
            stats: [
              { label: "Cost per 10k", value: "$1.00", delta: "Raw AWS SES" },
              { label: "Inbox delivery", value: "99.5%", delta: "+0.4% QoQ" },
              { label: "Components", value: "46+", delta: "Outlook-safe" },
            ],
          },
          children: [],
        },
        ctaBanner: {
          type: "CtaBanner",
          props: {
            eyebrow: "Upgrade today",
            headline: "Ready to ship better campaigns?",
            body: "Update @mailshot/email-components to the latest release and open Mailshot Studio locally.",
            ctaLabel: "Get started",
            ctaHref: "https://mailshot.dev/docs",
            tone: "dark",
            align: "center",
          },
          children: [],
        },
        footer: {
          type: "FooterSocial",
          props: {
            socials: [
              { platform: "GitHub", href: "https://github.com/mdwt/mailshot" },
              { platform: "X", href: "https://x.com/mailshot" },
              { platform: "Docs", href: "https://mailshot.dev/docs" },
            ],
            note: "You received this product announcement because you opted in to Mailshot updates.",
          },
          children: [],
        },
      },
    },
  },

  // 4. Visual Gallery Showcase
  {
    id: "visual-gallery-showcase",
    name: "Visual Gallery Showcase",
    category: "promotion",
    subject: "Inside the new Studio collection, {{ firstName }}",
    previewText: "Explore our curated visual templates, gallery grids, and product spotlights.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: {
            text: "Explore our curated visual templates, gallery grids, and product spotlights.",
          },
          children: [],
        },
        body: {
          type: "Body",
          props: { style: DEFAULT_BODY_STYLE },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: { style: DEFAULT_CONTAINER_STYLE },
          children: ["header", "heroSplit", "gallery", "product", "testimonial", "footer"],
        },
        header: {
          type: "HeaderWithNav",
          props: {
            links: [
              { label: "Templates", href: "https://mailshot.dev/templates" },
              { label: "Showcase", href: "https://mailshot.dev/showcase" },
              { label: "Pricing", href: "https://mailshot.dev/pricing" },
            ],
          },
          children: [],
        },
        heroSplit: {
          type: "HeroSplit",
          props: {
            eyebrow: "Design Collection",
            headline: "Visual storytelling that fits every inbox",
            body: "Hi {{ firstName }}, showcase lookbooks, product drops, and visual case studies with responsive grids that stay sharp on mobile.",
            ctaLabel: "Explore gallery",
            ctaHref: "https://mailshot.dev/templates",
            imageUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&q=80",
            imageAlt: "Abstract editorial artwork",
            imagePosition: "right",
          },
          children: [],
        },
        gallery: {
          type: "ImageGallery",
          props: {
            heading: "Curated layouts",
            layout: "masonry-pair",
            items: [
              {
                imageUrl: "https://images.unsplash.com/photo-1557683316-973673baf926?w=1000&q=80",
                imageAlt: "Minimal editorial spread",
                title: "Editorial Feature Spread",
                caption: "Full-width lead image paired with balanced secondary tiles",
                href: "https://mailshot.dev/templates/editorial",
              },
              {
                imageUrl: "https://images.unsplash.com/photo-1558655146-d09347e92766?w=600&q=80",
                imageAlt: "Launch card layout",
                title: "Launch Card",
                caption: "Crisp borders and spacing",
                href: "https://mailshot.dev/templates/launch",
              },
              {
                imageUrl: "https://images.unsplash.com/photo-1545235617-9465d2a55698?w=600&q=80",
                imageAlt: "Digest grid layout",
                title: "Visual Digest",
                caption: "Two-column story cards",
                href: "https://mailshot.dev/templates/digest",
              },
            ],
          },
          children: [],
        },
        product: {
          type: "ProductShowcase",
          props: {
            badge: "Featured Release",
            title: "Complete Marketing & Editorial Kit",
            price: "Included Free",
            description:
              "Drop any gallery, split hero, or product card into your workspace and bind your Brand Kit tokens automatically.",
            imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1000&q=80",
            imageAlt: "Marketing kit preview",
            ctaLabel: "Open in Studio",
            ctaHref: "https://mailshot.dev",
          },
          children: [],
        },
        testimonial: {
          type: "TestimonialCard",
          props: {
            rating: 5,
            quote:
              "Our design team finally ships campaigns without asking engineering to hand-code nested tables.",
            author: "Clara Lindholm",
            role: "Design Director, Kestrel Labs",
          },
          children: [],
        },
        footer: {
          type: "FooterMultiColumn",
          props: {
            bio: "Open-source email automation and AI studio built on AWS.",
            column1Title: "Product",
            column1Links: [
              { label: "Email Studio", href: "https://mailshot.dev" },
              { label: "Sequences", href: "https://mailshot.dev/docs/sequences" },
              { label: "Broadcasts", href: "https://mailshot.dev/docs/broadcasts" },
            ],
            column2Title: "Company",
            column2Links: [
              { label: "Documentation", href: "https://mailshot.dev/docs" },
              { label: "Changelog", href: "https://mailshot.dev/changelog" },
              { label: "GitHub", href: "https://github.com/mdwt/mailshot" },
            ],
          },
          children: [],
        },
      },
    },
  },

  // 5. Founder Editorial Note
  {
    id: "founder-editorial-note",
    name: "Founder Editorial Note",
    category: "newsletter",
    subject: "A short note on why we built Mailshot, {{ firstName }}",
    previewText: "Plain-spoken thoughts on owning your email infrastructure and craft.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: { text: "Plain-spoken thoughts on owning your email infrastructure and craft." },
          children: [],
        },
        body: {
          type: "Body",
          props: { style: DEFAULT_BODY_STYLE },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: { style: DEFAULT_CONTAINER_STYLE },
          children: ["header", "hero", "bodyCopy", "quote", "checklist", "signoff", "footer"],
        },
        header: {
          type: "HeaderMinimal",
          props: { align: "left", showRule: true },
          children: [],
        },
        hero: {
          type: "HeroMinimal",
          props: {
            eyebrow: "Founder Letter",
            headline: "Why we keep email close to your code",
            body: "A quick reflection on the principles guiding our roadmap this quarter.",
          },
          children: [],
        },
        bodyCopy: {
          type: "EditorialParagraph",
          props: {
            variant: "body",
            paragraphs: [
              "Hi {{ firstName }},",
              "Most teams end up with two disconnected worlds: a tightly versioned application codebase and a sprawling third-party email dashboard where templates drift out of sync and bills climb with every new signup.",
              "We built Mailshot so lifecycle emails live right beside your product. Sequences are declarative, broadcasts run on your own AWS account, and every template renders cleanly to both HTML and plain text.",
            ],
          },
          children: [],
        },
        quote: {
          type: "PullQuote",
          props: {
            quote:
              "The best product emails read like a clear, respectful letter from the people building the tool.",
            author: "Samira Patel",
            role: "Co-founder, Mailshot",
          },
          children: [],
        },
        checklist: {
          type: "Checklist",
          props: {
            heading: "What we are focusing on next",
            style: "check",
            items: [
              {
                title: "Faster local workflows",
                description: "Zero-config previewing directly from your project directory.",
              },
              {
                title: "Richer reusable components",
                description: "Headers, galleries, receipts, and polls ready out of the box.",
              },
              {
                title: "Transparent deliverability",
                description:
                  "Clear open, click, bounce, and reply diagnostics without black boxes.",
              },
            ],
          },
          children: [],
        },
        signoff: {
          type: "SignatureBlock",
          props: {
            greeting: "Thanks for building with us,",
            name: "Samira Patel",
            role: "Co-founder, Mailshot",
            psNote: "Hit reply and tell me what email flow you want to automate next.",
          },
          children: [],
        },
        footer: {
          type: "FooterMinimal",
          props: {
            note: "Sent to {{ email }} as part of our occasional founder letters.",
          },
          children: [],
        },
      },
    },
  },

  // 6. Transactional Receipt
  {
    id: "transactional-receipt",
    name: "Transactional Receipt & Code",
    category: "transactional",
    subject: "Receipt for order INV-2026-0418",
    previewText: "Payment confirmed ($314.00) plus your workspace verification code.",
    spec: {
      root: "html",
      elements: {
        html: { type: "Html", props: { lang: "en" }, children: ["head", "preview", "body"] },
        head: { type: "Head", props: {}, children: [] },
        preview: {
          type: "Preview",
          props: { text: "Payment confirmed ($314.00) plus your workspace verification code." },
          children: [],
        },
        body: {
          type: "Body",
          props: { style: DEFAULT_BODY_STYLE },
          children: ["container"],
        },
        container: {
          type: "Container",
          props: { style: DEFAULT_CONTAINER_STYLE },
          children: ["header", "intro", "receipt", "codeBox", "footer"],
        },
        header: {
          type: "BrandHeader",
          props: {
            linkLabel: "Billing portal",
            linkHref: "https://mailshot.dev/billing",
          },
          children: [],
        },
        intro: {
          type: "EditorialParagraph",
          props: {
            variant: "body",
            kicker: "Payment confirmed",
            heading: "Thank you for your payment, {{ firstName }}",
            paragraphs: [
              "We have processed your annual workspace renewal and attached your itemized receipt below. Your team seats and sending limits remain uninterrupted.",
            ],
          },
          children: [],
        },
        receipt: {
          type: "ReceiptSummary",
          props: {
            title: "Invoice summary",
            orderNumber: "INV-2026-0418",
            date: "May 14, 2026",
            items: [
              {
                description: "Mailshot Studio Pro (Annual)",
                detail: "Unlimited sequences and team members",
                amount: "$290.00",
              },
              {
                description: "Dedicated Sending IP",
                detail: "us-east-1 managed warm-up",
                amount: "$24.00",
              },
            ],
            subtotal: "$314.00",
            tax: "$0.00",
            totalLabel: "Total paid",
            totalAmount: "$314.00",
            ctaLabel: "Download PDF invoice",
            ctaHref: "https://mailshot.dev/invoices/INV-2026-0418",
          },
          children: [],
        },
        codeBox: {
          type: "CodeOtpBox",
          props: {
            label: "Billing verification code",
            code: "849 210",
            expiryNote:
              "Enter this code if prompted while downloading tax documents. Expires in 15 minutes.",
          },
          children: [],
        },
        footer: {
          type: "FooterMinimal",
          props: {
            note: "This is a transactional receipt sent to {{ email }}. Need help? Reply to this message.",
          },
          children: [],
        },
      },
    },
  },
];

/** Alias for STARTER_EMAIL_SPECS for convenient discovery. */
export const EMAIL_PRESETS: StarterTemplatePreset[] = STARTER_EMAIL_SPECS;
