export type EmailComponentCategory =
  | "standard"
  | "headers"
  | "heroes"
  | "editorial"
  | "media"
  | "newsletter"
  | "conversion"
  | "footers"
  | "layout"
  | "marketing"
  | "primitive";

export interface EmailComponentCategoryMeta {
  id: EmailComponentCategory;
  label: string;
  description: string;
}

export const EMAIL_COMPONENT_CATEGORIES: EmailComponentCategoryMeta[] = [
  {
    id: "headers",
    label: "Headers & Announcements",
    description: "Brand headers, navigation bars, edition badges, and top announcements",
  },
  {
    id: "heroes",
    label: "Heroes & Mastheads",
    description: "Editorial heroes, full-bleed backgrounds, split heroes, and newsletter mastheads",
  },
  {
    id: "editorial",
    label: "Editorial & Copy",
    description:
      "Rich text layouts, two-column prose, callouts, pull quotes, checklists, and sign-offs",
  },
  {
    id: "media",
    label: "Media, Galleries & Bento",
    description:
      "Video embeds, image galleries, asymmetric bento grids, split spotlights, and product cards",
  },
  {
    id: "newsletter",
    label: "Content & Newsletters",
    description:
      "Curated article cards, link digests, feature grids, KPI stats, timelines, and changelogs",
  },
  {
    id: "conversion",
    label: "Conversion & Transactional",
    description:
      "CTA banners, pricing cards, testimonials, OTP codes, receipts, polls, and event invites",
  },
  {
    id: "footers",
    label: "Footers & Compliance",
    description:
      "Compliance footers, multi-column sitemaps, social rows, minimal and newsletter footers",
  },
  {
    id: "layout",
    label: "Layout & Surfaces",
    description: "Themed section wrappers, labeled dividers, and explicit email-safe spacers",
  },
  {
    id: "standard",
    label: "React Email Primitives",
    description:
      "Core structural primitives (Container, Section, Row, Column, Text, Heading, Image, Button)",
  },
];

export interface CatalogComponentMeta {
  /** Component type name matching the JSON spec `type` field */
  name: string;
  /** Alias of `name` for backward compatibility */
  type: string;
  category: EmailComponentCategory;
  /** Human-readable display title */
  title: string;
  /** Alias of `title` for backward compatibility */
  label: string;
  description: string;
  exampleProps?: Record<string, unknown>;
}

function defineMeta(
  name: string,
  category: EmailComponentCategory,
  title: string,
  description: string,
  exampleProps?: Record<string, unknown>,
): CatalogComponentMeta {
  return {
    name,
    type: name,
    category,
    title,
    label: title,
    description,
    exampleProps,
  };
}

export const EMAIL_COMPONENT_CATALOG_META: CatalogComponentMeta[] = [
  // ── 1. Headers (5) ───────────────────────────────────────────────────────
  defineMeta(
    "BrandHeader",
    "headers",
    "Brand Header",
    "Logo or wordmark (left or centered) with optional tagline and inline links",
    { tagline: "Email infrastructure for developers", align: "left" },
  ),
  defineMeta(
    "HeaderWithNav",
    "headers",
    "Header with Navigation",
    "Left brand wordmark paired with a right horizontal navigation bar",
    {
      links: [
        { label: "Features", href: "https://mailshot.dev" },
        { label: "Docs", href: "https://mailshot.dev/docs" },
        { label: "Pricing", href: "https://mailshot.dev/pricing" },
      ],
    },
  ),
  defineMeta(
    "HeaderWithBadge",
    "headers",
    "Header with Badge",
    "Brand wordmark paired with an edition, issue, or status pill badge",
    { badge: "Issue #42", badgeTone: "subtle" },
  ),
  defineMeta(
    "HeaderMinimal",
    "headers",
    "Minimal Header",
    "Understated uppercase wordmark with a crisp hairline rule",
    { align: "left", showRule: true },
  ),
  defineMeta(
    "AnnouncementBar",
    "headers",
    "Announcement Bar",
    "Full-width top banner strip with short message, eyebrow badge, and link",
    {
      eyebrow: "New",
      text: "Mailshot Studio 2.0 is live with 46 email components.",
      linkLabel: "See what changed",
      linkHref: "https://mailshot.dev/changelog",
      tone: "dark",
    },
  ),

  // ── 2. Heroes & Backgrounds (6) ──────────────────────────────────────────
  defineMeta(
    "HeroSection",
    "heroes",
    "Editorial Hero",
    "Classic hero with eyebrow, headline, subheadline, primary/secondary CTA, and optional image",
    {
      eyebrow: "Product update",
      headline: "Welcome aboard, {{ firstName }}",
      subheadline: "Design, automate, and send emails directly from your own infrastructure.",
      ctaLabel: "Open workspace",
      ctaHref: "https://mailshot.dev",
    },
  ),
  defineMeta(
    "HeroBackground",
    "heroes",
    "Full-Bleed Background Hero",
    "High-contrast hero with solid dark/brand or image background, headline, body, and CTA",
    {
      eyebrow: "Spring Release",
      headline: "Ship campaigns twice as fast",
      body: "Build structured React Email templates with live Liquid previews and scheduled sends.",
      ctaLabel: "Explore release",
      ctaHref: "https://mailshot.dev",
      backgroundColor: "#18181b",
    },
  ),
  defineMeta(
    "HeroSplit",
    "heroes",
    "Split Hero",
    "Two-column hero pairing headline copy and CTA alongside a product image",
    {
      eyebrow: "Visual Studio",
      headline: "Craft emails without fighting tables",
      body: "Compose responsive blocks that render reliably in Gmail, Apple Mail, and Outlook.",
      ctaLabel: "Try Studio",
      ctaHref: "https://mailshot.dev",
      imageUrl: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&q=80",
      imageAlt: "Product preview",
      imagePosition: "right",
    },
  ),
  defineMeta(
    "HeroImageBanner",
    "heroes",
    "Hero Image Banner",
    "Edge-to-edge feature graphic with an attached caption and action bar below",
    {
      imageUrl: "https://images.unsplash.com/photo-1557683316-973673baf926?w=1200&q=80",
      imageAlt: "Campaign banner",
      caption: "Introducing our seasonal lookbook and template collection.",
      ctaLabel: "View collection",
      ctaHref: "https://mailshot.dev",
    },
  ),
  defineMeta(
    "NewsletterMasthead",
    "heroes",
    "Newsletter Masthead",
    "Publication masthead with title, issue number, date, subtitle, and editor line",
    {
      publicationTitle: "The Dispatch",
      issueNumber: "Issue 048",
      publishDate: "Thursday, May 14",
      subtitle: "Weekly notes on deliverability, lifecycle engineering, and product craft.",
      authorLine: "Edited by Maya Chen",
    },
  ),
  defineMeta(
    "HeroMinimal",
    "heroes",
    "Minimal Typography Hero",
    "Bold typography-first hero with top accent rule and zero visual clutter",
    {
      eyebrow: "Founder note",
      headline: "Why we rebuilt our email engine from scratch",
      body: "A short note on the architectural decisions behind our latest release.",
    },
  ),

  // ── 3. Editorial & Text Layouts (6) ──────────────────────────────────────
  defineMeta(
    "EditorialParagraph",
    "editorial",
    "Editorial Paragraph",
    "Flexible prose block with lead/body/note variants, optional kicker, heading, drop-cap, or accent bar",
    {
      variant: "body",
      heading: "What changed this quarter",
      paragraphs: [
        "Hi {{ firstName }}, thanks for being an early reader.",
        "We spent the past six weeks refining our rendering pipeline so every block stays crisp across desktop and mobile clients.",
      ],
    },
  ),
  defineMeta(
    "TwoColumnText",
    "editorial",
    "Two-Column Text",
    "Side-by-side two-column prose or comparison text blocks with plain or tinted surfaces",
    {
      heading: "Before and after",
      leftTitle: "Manual HTML tables",
      leftBody: "Hours of nested table debugging and broken dark-mode overrides.",
      rightTitle: "Structured components",
      rightBody: "Composable, theme-aware blocks rendered into tested HTML and plain text.",
      surface: "tinted",
    },
  ),
  defineMeta(
    "CalloutBox",
    "editorial",
    "Callout Box",
    "Highlighted note panel (info, tip, success, warning, neutral) with optional CTA link",
    {
      tone: "tip",
      title: "Pro tip",
      body: "Use Liquid variables like {{ firstName }} to personalize headings and CTAs automatically.",
    },
  ),
  defineMeta(
    "PullQuote",
    "editorial",
    "Pull Quote",
    "Large editorial pull-quote with accent bar, author name, and role",
    {
      quote: "Great lifecycle email feels like a thoughtful note from a teammate, not a billboard.",
      author: "Elena Rostova",
      role: "Head of Lifecycle, Northwind",
    },
  ),
  defineMeta(
    "Checklist",
    "editorial",
    "Checklist",
    "Styled check, numbered, or bulleted list with bold lead-in titles and descriptions",
    {
      heading: "Pre-launch checklist",
      style: "check",
      items: [
        { title: "Verify DKIM & SPF", description: "Confirm green status in your SES console." },
        { title: "Preview plain text", description: "Ensure Liquid variables remain intact." },
      ],
    },
  ),
  defineMeta(
    "SignatureBlock",
    "editorial",
    "Signature Block",
    "Personal founder or editor sign-off with optional avatar, title, and P.S. note",
    {
      greeting: "Warmly,",
      name: "Alex Rivera",
      role: "Co-founder, Mailshot",
      psNote: "Hit reply anytime — every response lands directly in my inbox.",
    },
  ),

  // ── 4. Media, Galleries & Bento (6) ──────────────────────────────────────
  defineMeta(
    "VideoEmbed",
    "media",
    "Video Embed",
    "Email-safe clickable video card with thumbnail, play bar, duration pill, and description",
    {
      thumbnailUrl: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1000&q=80",
      thumbnailAlt: "Product walkthrough video thumbnail",
      videoUrl: "https://mailshot.dev/demo",
      title: "Walkthrough: Designing a launch email in 90 seconds",
      description: "See how brand themes, Bento grids, and Liquid previews work together.",
      duration: "2:45",
      ctaLabel: "Watch walkthrough",
    },
  ),
  defineMeta(
    "ImageWithCaption",
    "media",
    "Image with Caption",
    "Rounded full-width image with optional eyebrow, caption, attribution, and link",
    {
      imageUrl: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=1000&q=80",
      imageAlt: "Workspace snapshot",
      caption: "Live preview rendering alongside the JSON specification editor.",
      attribution: "Mailshot Studio",
    },
  ),
  defineMeta(
    "ImageGallery",
    "media",
    "Image Gallery",
    "Multi-image 2-column, 3-column, or masonry-pair gallery with optional titles and captions",
    {
      heading: "Highlights from the studio",
      columns: "2",
      layout: "grid",
      items: [
        {
          imageUrl: "https://images.unsplash.com/photo-1558655146-d09347e92766?w=600&q=80",
          imageAlt: "Template one",
          title: "Editorial Digest",
          caption: "Built for weekly newsletters",
        },
        {
          imageUrl: "https://images.unsplash.com/photo-1545235617-9465d2a55698?w=600&q=80",
          imageAlt: "Template two",
          title: "Product Spotlight",
          caption: "High-contrast visual cards",
        },
      ],
    },
  ),
  defineMeta(
    "BentoGrid",
    "media",
    "Bento Grid",
    "Asymmetric bento showcase with a wide featured tile on top and balanced bottom tiles",
    {
      heading: "Built for modern email teams",
      featured: {
        eyebrow: "Flagship",
        title: "AI Email Studio",
        description:
          "Generate on-brand layouts from a prompt and inspect every Liquid variable live.",
        tone: "dark",
        linkLabel: "Try Studio",
        linkHref: "https://mailshot.dev",
      },
      tiles: [
        {
          eyebrow: "Deliverability",
          value: "99.6%",
          title: "Inbox placement",
          description: "Direct AWS SES sending with automatic bounce handling.",
          tone: "tinted",
        },
        {
          eyebrow: "Economics",
          value: "$1 / 10k",
          title: "Zero markup pricing",
          description: "Pay only raw SES rates with unlimited subscribers.",
          tone: "surface",
        },
      ],
    },
  ),
  defineMeta(
    "MediaSplit",
    "media",
    "Media Split",
    "Repeatable 2-column image and copy spotlight with configurable left or right image position",
    {
      imagePosition: "left",
      eyebrow: "Deep dive",
      title: "Version-controlled templates",
      description:
        "Keep every campaign spec in git alongside your application code for effortless reviews.",
      imageUrl: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&q=80",
      imageAlt: "Code editor preview",
      ctaLabel: "Read the guide",
      ctaHref: "https://mailshot.dev/docs",
    },
  ),
  defineMeta(
    "ProductShowcase",
    "media",
    "Product Showcase",
    "Product or release spotlight card with hero image, badge, price, description, and CTA",
    {
      badge: "New release",
      title: "Mailshot Studio Pro Kit",
      price: "$49",
      description: "46 modular React Email blocks plus dark-mode tested starter presets.",
      imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1000&q=80",
      imageAlt: "Product showcase image",
      ctaLabel: "Explore kit",
      ctaHref: "https://mailshot.dev",
    },
  ),

  // ── 5. Content & Newsletters (6) ─────────────────────────────────────────
  defineMeta(
    "ArticleCard",
    "newsletter",
    "Article Card",
    "Featured newsletter story card with optional thumbnail, category, read time, excerpt, and link",
    {
      category: "Engineering",
      readTime: "4 min read",
      title: "Designing dark-mode resilient HTML emails",
      excerpt:
        "How to pick neutral surfaces and contrast tokens that hold up across Apple Mail and Gmail.",
      href: "https://mailshot.dev/blog/dark-mode",
      ctaLabel: "Read article",
    },
  ),
  defineMeta(
    "ArticleList",
    "newsletter",
    "Article List",
    "Compact hairline-separated digest of curated links and summaries",
    {
      heading: "Worth reading this week",
      items: [
        {
          category: "Deliverability",
          source: "Mailshot Blog",
          title: "DMARC alignment in 2026: a practical checklist",
          summary: "Everything you need to satisfy Gmail and Yahoo bulk sender policies.",
          href: "https://mailshot.dev/blog/dmarc",
        },
        {
          category: "Design",
          source: "Email Craft",
          title: "Why single-column layouts still win on mobile",
          summary: "Benchmarks from 500k newsletter opens across iOS and Android.",
          href: "https://mailshot.dev/blog/mobile-layouts",
        },
      ],
    },
  ),
  defineMeta(
    "FeatureGrid",
    "newsletter",
    "Feature Grid",
    "1-, 2-, or 3-column structured feature cards with optional badges and links",
    {
      heading: "Included out of the box",
      columns: "2",
      items: [
        {
          badge: "Automation",
          title: "Event-driven sequences",
          description: "Trigger multi-step drips directly from AWS EventBridge events.",
        },
        {
          badge: "Analytics",
          title: "Real-time engagement",
          description: "Track opens, clicks, bounces, and replies in DynamoDB.",
        },
      ],
    },
  ),
  defineMeta(
    "StatsRow",
    "newsletter",
    "Stats Row",
    "2 to 4 big tabular KPI callout figures with labels and optional trend deltas",
    {
      heading: "Weekly snapshot",
      stats: [
        { label: "Delivered", value: "48,920", delta: "+14% WoW" },
        { label: "Open rate", value: "46.2%", delta: "+2.1 pts" },
        { label: "Click rate", value: "6.8%", delta: "+0.9 pts" },
      ],
    },
  ),
  defineMeta(
    "TimelineSteps",
    "newsletter",
    "Timeline Steps",
    "Numbered step-by-step onboarding or process sequence",
    {
      heading: "Get started in three steps",
      steps: [
        { step: "1", title: "Verify your domain", description: "Add DKIM records in AWS SES." },
        {
          step: "2",
          title: "Customize your brand kit",
          description: "Set colors, logo, and footer links.",
        },
        {
          step: "3",
          title: "Publish your first sequence",
          description: "Deploy to S3 or local templates.",
        },
      ],
    },
  ),
  defineMeta(
    "ChangelogEntry",
    "newsletter",
    "Changelog Entry",
    "Product update block with version badge, date, New/Improved/Fixed tag, summary, and link",
    {
      version: "v2.4.0",
      releaseDate: "May 14, 2026",
      category: "New",
      headline: "Scheduled broadcasts with timezone preview",
      summary:
        "Queue any campaign for a future UTC timestamp and cancel or reschedule with one click.",
      linkLabel: "Read full release notes",
      linkHref: "https://mailshot.dev/changelog",
    },
  ),

  // ── 6. Conversion & Transactional (9) ────────────────────────────────────
  defineMeta(
    "CtaBanner",
    "conversion",
    "CTA Banner",
    "Full-width dark, accent, or tinted conversion block with headline, copy, and primary button",
    {
      eyebrow: "Ready to ship",
      headline: "Launch your next campaign in minutes",
      body: "Start with a battle-tested preset and tailor every block to your brand.",
      ctaLabel: "Open Mailshot Studio",
      ctaHref: "https://mailshot.dev",
      tone: "dark",
    },
  ),
  defineMeta(
    "ButtonGroup",
    "conversion",
    "Button Group",
    "Primary and optional secondary CTA button pair with left or center alignment",
    {
      primaryLabel: "Get started",
      primaryHref: "https://mailshot.dev",
      secondaryLabel: "Read docs",
      secondaryHref: "https://mailshot.dev/docs",
      align: "left",
    },
  ),
  defineMeta(
    "TestimonialCard",
    "conversion",
    "Testimonial Card",
    "Customer quote card with optional avatar, role, and 1 to 5 star rating",
    {
      rating: 5,
      quote: "We replaced our legacy ESP in an afternoon and cut our email spend by 85%.",
      author: "Jordan Lee",
      role: "CTO, Northwind SaaS",
    },
  ),
  defineMeta(
    "PricingCard",
    "conversion",
    "Pricing Card",
    "Plan card with badge, price, billing cadence, checklist highlights, and full-width CTA",
    {
      planName: "Pro Plan",
      badge: "Most popular",
      price: "$29",
      cadence: "/ month",
      description: "Everything growing teams need for lifecycle and broadcast campaigns.",
      features: ["Unlimited subscribers", "AI Email Studio", "Scheduled broadcasts"],
      ctaLabel: "Upgrade to Pro",
      ctaHref: "https://mailshot.dev/billing",
      highlighted: true,
    },
  ),
  defineMeta(
    "OfferCard",
    "conversion",
    "Offer Card",
    "Promotional offer or upgrade card with optional discount code, expiry note, and CTA",
    {
      badge: "Limited offer",
      title: "Save 25% on Annual Billing",
      description: "Lock in annual pricing before Friday and get priority onboarding.",
      code: "ANNUAL25",
      expiresText: "Expires Friday at 23:59 UTC.",
      ctaLabel: "Claim discount",
      ctaHref: "https://mailshot.dev/billing",
    },
  ),
  defineMeta(
    "CodeOtpBox",
    "conversion",
    "OTP / Promo Code Box",
    "Large spaced monospace code box for verification codes, OTPs, or promo coupons",
    {
      label: "Verification code",
      code: "849 210",
      expiryNote: "This code expires in 10 minutes. Never share it with anyone.",
    },
  ),
  defineMeta(
    "ReceiptSummary",
    "conversion",
    "Receipt Summary",
    "Itemized order or invoice table with line items, subtotal, tax, bold total, and invoice link",
    {
      title: "Order receipt",
      orderNumber: "INV-2026-0418",
      date: "May 14, 2026",
      items: [
        { description: "Mailshot Pro (Annual)", detail: "1 workspace", amount: "$290.00" },
        { description: "Dedicated IP Add-on", detail: "us-east-1", amount: "$24.00" },
      ],
      subtotal: "$314.00",
      tax: "$0.00",
      totalLabel: "Total paid",
      totalAmount: "$314.00",
      ctaLabel: "Download PDF invoice",
      ctaHref: "https://mailshot.dev/invoices/0418",
    },
  ),
  defineMeta(
    "FeedbackPoll",
    "conversion",
    "Feedback Poll",
    "One-click email survey or rating row with clickable buttons linked to tracked URLs",
    {
      question: "How useful was today's issue?",
      subtext: "One click — no form required.",
      options: [
        { label: "Loved it", href: "https://mailshot.dev/poll?vote=great" },
        { label: "Good", href: "https://mailshot.dev/poll?vote=good" },
        { label: "Could improve", href: "https://mailshot.dev/poll?vote=improve" },
      ],
    },
  ),
  defineMeta(
    "EventInviteCard",
    "conversion",
    "Event Invite Card",
    "Webinar or live event card with calendar date block, time, host/location, and RSVP button",
    {
      month: "JUN",
      day: "12",
      title: "Live Workshop: Deliverability & Lifecycle Architecture",
      time: "11:00 AM – 12:00 PM PT",
      location: "Online Livestream",
      host: "Mailshot Engineering",
      ctaLabel: "Reserve your spot",
      ctaHref: "https://mailshot.dev/events/deliverability",
    },
  ),

  // ── 7. Footers & Compliance (5) ──────────────────────────────────────────
  defineMeta(
    "ComplianceFooter",
    "footers",
    "Compliance Footer",
    "Classic centered or left-aligned footer with brand, physical address, links, and {{ unsubscribeUrl }}",
    {
      note: "You received this email because you subscribed to updates.",
      align: "left",
    },
  ),
  defineMeta(
    "FooterMultiColumn",
    "footers",
    "Multi-Column Footer",
    "Three-column footer with brand bio, two link columns, and bottom legal + {{ unsubscribeUrl }} strip",
    {
      bio: "Serverless email automation running inside your own AWS account.",
      column1Title: "Product",
      column1Links: [
        { label: "Sequences", href: "https://mailshot.dev" },
        { label: "Studio", href: "https://mailshot.dev" },
      ],
      column2Title: "Resources",
      column2Links: [
        { label: "Documentation", href: "https://mailshot.dev/docs" },
        { label: "Status", href: "https://mailshot.dev/status" },
      ],
    },
  ),
  defineMeta(
    "FooterSocial",
    "footers",
    "Social Footer",
    "Centered social channel pill links with address and {{ unsubscribeUrl }}",
    {
      socials: [
        { platform: "X", href: "https://x.com/mailshot" },
        { platform: "GitHub", href: "https://github.com/mdwt/mailshot" },
        { platform: "LinkedIn", href: "https://linkedin.com" },
      ],
    },
  ),
  defineMeta(
    "FooterMinimal",
    "footers",
    "Minimal Footer",
    "Plain-text feel single-column footer for founder letters and transactional emails",
    {
      note: "Sent to {{ email }}. Reply directly if you have any questions.",
    },
  ),
  defineMeta(
    "FooterNewsletter",
    "footers",
    "Newsletter Footer",
    "Newsletter footer with View in browser, Forward to a friend, Manage preferences, and {{ unsubscribeUrl }}",
    {
      viewInBrowserUrl: "https://mailshot.dev/archive/latest",
      forwardUrl: "mailto:?subject=Thought%20you%20might%20like%20this",
      preferencesUrl: "https://mailshot.dev/preferences",
    },
  ),

  // ── 8. Layout & Surfaces (3) ─────────────────────────────────────────────
  defineMeta(
    "SectionWrapper",
    "layout",
    "Section Wrapper",
    "Container section with surface theme (page, surface, sunken, dark, accent), padding, and optional background image",
    {
      surface: "sunken",
      padding: "md",
      rounded: true,
      border: true,
    },
  ),
  defineMeta(
    "DividerBlock",
    "layout",
    "Divider Block",
    "Horizontal rule supporting hairline, labeled, or accent variants",
    { variant: "labeled", label: "Featured" },
  ),
  defineMeta(
    "SpacerBlock",
    "layout",
    "Spacer Block",
    "Explicit email-safe vertical spacing in xs, sm, md, lg, or xl sizes",
    { size: "md" },
  ),

  // ── 9. Standard React Email Primitives (10) ──────────────────────────────
  defineMeta(
    "Container",
    "standard",
    "Container",
    "Centered email width wrapper (typically 600px)",
  ),
  defineMeta("Section", "standard", "Section", "Table-based vertical layout section"),
  defineMeta("Row", "standard", "Row", "Horizontal table row for multi-column layouts"),
  defineMeta("Column", "standard", "Column", "Table cell column inside a Row"),
  defineMeta("Heading", "standard", "Heading", "Semantic h1-h6 heading primitive"),
  defineMeta("Text", "standard", "Text", "Body text paragraph primitive"),
  defineMeta("Link", "standard", "Link", "Inline hyperlink primitive"),
  defineMeta("Button", "standard", "Button", "Raw styled link button primitive"),
  defineMeta("Image", "standard", "Image", "Responsive email image primitive"),
  defineMeta("Hr", "standard", "Horizontal Rule", "Simple horizontal divider primitive"),
];

/** Backward-compatible export pointing to the full component metadata catalog. */
export const MAILSHOT_CATALOG_META: CatalogComponentMeta[] = EMAIL_COMPONENT_CATALOG_META;
