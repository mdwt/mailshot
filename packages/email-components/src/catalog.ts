import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react-email/server";
import { standardComponentDefinitions } from "@json-render/react-email/catalog";
import { z } from "zod";

const linkItemSchema = z.object({
  label: z.string(),
  href: z.string(),
});

const brandHeaderProps = z.object({
  companyName: z.string().optional(),
  logoUrl: z.string().optional(),
  tagline: z.string().optional(),
  align: z.enum(["left", "center"]).optional(),
  linkLabel: z.string().optional(),
  linkHref: z.string().optional(),
  links: z.array(linkItemSchema).optional(),
});

const announcementProps = z.object({
  eyebrow: z.string().optional(),
  text: z.string(),
  linkLabel: z.string().optional(),
  linkHref: z.string().optional(),
  tone: z.enum(["dark", "accent", "subtle"]).optional(),
});

const heroSectionProps = z.object({
  eyebrow: z.string().optional(),
  headline: z.string(),
  subheadline: z.string().optional(),
  body: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
  secondaryLabel: z.string().optional(),
  secondaryHref: z.string().optional(),
  imageUrl: z.string().optional(),
  imageAlt: z.string().optional(),
  align: z.enum(["left", "center"]).optional(),
});

const calloutBoxProps = z.object({
  title: z.string().optional(),
  body: z.string(),
  tone: z.enum(["info", "tip", "success", "warning", "neutral"]).optional(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
});

const signatureBlockProps = z.object({
  greeting: z.string().optional(),
  name: z.string(),
  role: z.string().optional(),
  avatarUrl: z.string().optional(),
  psNote: z.string().optional(),
});

const statsRowProps = z.object({
  heading: z.string().optional(),
  stats: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      delta: z.string().optional(),
    }),
  ),
  surface: z.enum(["plain", "tinted"]).optional(),
});

const testimonialCardProps = z.object({
  quote: z.string(),
  author: z.string(),
  role: z.string().optional(),
  avatarUrl: z.string().optional(),
  rating: z.number().min(1).max(5).optional(),
});

const codeOtpBoxProps = z.object({
  label: z.string().optional(),
  code: z.string(),
  expiryNote: z.string().optional(),
  helperText: z.string().optional(),
});

const complianceFooterProps = z.object({
  companyName: z.string().optional(),
  physicalAddress: z.string().optional(),
  unsubscribeLabel: z.string().optional(),
  unsubscribeUrl: z.string().optional(),
  note: z.string().optional(),
  links: z.array(linkItemSchema).optional(),
  align: z.enum(["left", "center"]).optional(),
});

export const mailshotCustomDefinitions = {
  // ── 1. Headers ───────────────────────────────────────────────────────────
  BrandHeader: {
    props: brandHeaderProps,
    description:
      "Top brand header with logo or wordmark (left or centered), optional tagline, and optional inline links.",
  },
  HeaderWithNav: {
    props: z.object({
      companyName: z.string().optional(),
      logoUrl: z.string().optional(),
      links: z.array(linkItemSchema),
    }),
    description: "Left brand logo/wordmark paired with a right horizontal navigation link bar.",
  },
  HeaderWithBadge: {
    props: z.object({
      companyName: z.string().optional(),
      logoUrl: z.string().optional(),
      badge: z.string(),
      badgeTone: z.enum(["neutral", "accent", "subtle"]).optional(),
    }),
    description:
      "Brand header paired with a right-aligned edition, issue, date, or status pill badge.",
  },
  HeaderMinimal: {
    props: z.object({
      companyName: z.string().optional(),
      align: z.enum(["left", "center"]).optional(),
      showRule: z.boolean().optional(),
    }),
    description: "Understated uppercase wordmark with an optional crisp hairline divider.",
  },
  AnnouncementBar: {
    props: announcementProps,
    description:
      "Slim full-width top banner strip with short announcement text, optional eyebrow badge, and link.",
  },
  AnnouncementBanner: {
    props: announcementProps,
    description: "Alias of AnnouncementBar for compact top release or alert ribbons.",
  },

  // ── 2. Heroes & Backgrounds ──────────────────────────────────────────────
  HeroSection: {
    props: heroSectionProps,
    description:
      "Classic editorial hero with eyebrow, headline, subheadline/body, primary CTA, optional secondary link, and optional hero image.",
  },
  Hero: {
    props: heroSectionProps,
    description: "Alias of HeroSection for classic editorial email hero headers.",
  },
  HeroBackground: {
    props: z.object({
      eyebrow: z.string().optional(),
      headline: z.string(),
      body: z.string(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
      backgroundColor: z.string().optional(),
      backgroundImage: z.string().optional(),
      textColor: z.string().optional(),
      align: z.enum(["left", "center"]).optional(),
    }),
    description:
      "Full-bleed colored, dark, or image-backed hero with Outlook-safe backgroundColor fallback, high-contrast headline, body, and CTA.",
  },
  HeroSplit: {
    props: z.object({
      eyebrow: z.string().optional(),
      headline: z.string(),
      body: z.string(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
      imageUrl: z.string(),
      imageAlt: z.string(),
      imagePosition: z.enum(["left", "right"]).optional(),
    }),
    description: "Two-column split hero pairing headline copy and CTA with a product visual.",
  },
  HeroImageBanner: {
    props: z.object({
      imageUrl: z.string(),
      imageAlt: z.string(),
      caption: z.string().optional(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
    }),
    description: "Full-width banner graphic with an optional caption and action bar underneath.",
  },
  NewsletterMasthead: {
    props: z.object({
      publicationTitle: z.string(),
      issueNumber: z.string().optional(),
      publishDate: z.string().optional(),
      subtitle: z.string().optional(),
      authorLine: z.string().optional(),
    }),
    description:
      "Editorial newsletter masthead displaying publication title, issue number, publish date, subtitle, and author line.",
  },
  HeroMinimal: {
    props: z.object({
      eyebrow: z.string().optional(),
      headline: z.string(),
      body: z.string().optional(),
      showAccentRule: z.boolean().optional(),
    }),
    description: "Typography-focused minimal hero with a top accent rule and zero visual clutter.",
  },

  // ── 3. Editorial & Text Layouts ──────────────────────────────────────────
  EditorialParagraph: {
    props: z.object({
      variant: z.enum(["lead", "body", "note"]).optional(),
      kicker: z.string().optional(),
      heading: z.string().optional(),
      paragraphs: z.array(z.string()),
      accentBorder: z.boolean().optional(),
      dropCap: z.boolean().optional(),
    }),
    description:
      "Flexible prose block with lead/body/note variants, optional kicker, heading, left accent border, or drop cap.",
  },
  TwoColumnText: {
    props: z.object({
      heading: z.string().optional(),
      leftTitle: z.string(),
      leftBody: z.string(),
      rightTitle: z.string(),
      rightBody: z.string(),
      surface: z.enum(["plain", "tinted"]).optional(),
    }),
    description: "Side-by-side two-column prose or comparison text blocks.",
  },
  CalloutBox: {
    props: calloutBoxProps,
    description:
      "Highlighted callout panel supporting info, tip, success, warning, and neutral tones with optional CTA link.",
  },
  Callout: {
    props: calloutBoxProps,
    description: "Alias of CalloutBox for tinted highlight notes and reminders.",
  },
  PullQuote: {
    props: z.object({
      quote: z.string(),
      author: z.string().optional(),
      role: z.string().optional(),
      align: z.enum(["left", "center"]).optional(),
    }),
    description: "Large editorial pull-quote with accent bar, author, and role.",
  },
  Checklist: {
    props: z.object({
      heading: z.string().optional(),
      style: z.enum(["check", "numbered", "bullet"]).optional(),
      items: z.array(
        z.object({
          title: z.string(),
          description: z.string().optional(),
        }),
      ),
    }),
    description: "Styled check, numbered, or bulleted list with bold lead-in titles.",
  },
  SignatureBlock: {
    props: signatureBlockProps,
    description:
      "Personal founder or editor sign-off with optional avatar, greeting, name, role, and P.S. note.",
  },
  AuthorSignoff: {
    props: signatureBlockProps,
    description: "Alias of SignatureBlock for personal founder sign-offs.",
  },

  // ── 4. Media, Galleries & Bento ──────────────────────────────────────────
  VideoEmbed: {
    props: z.object({
      thumbnailUrl: z.string(),
      thumbnailAlt: z.string(),
      videoUrl: z.string(),
      title: z.string().optional(),
      description: z.string().optional(),
      duration: z.string().optional(),
      ctaLabel: z.string().optional(),
    }),
    description:
      "Email-safe clickable video block with thumbnail, integrated play button bar, optional duration pill, title, and link.",
  },
  ImageWithCaption: {
    props: z.object({
      imageUrl: z.string(),
      imageAlt: z.string(),
      eyebrow: z.string().optional(),
      caption: z.string().optional(),
      attribution: z.string().optional(),
      href: z.string().optional(),
    }),
    description: "Rounded image with optional eyebrow, caption, attribution, and link.",
  },
  ImageGallery: {
    props: z.object({
      heading: z.string().optional(),
      columns: z.enum(["2", "3"]).optional(),
      layout: z.enum(["grid", "masonry-pair"]).optional(),
      items: z.array(
        z.object({
          imageUrl: z.string(),
          imageAlt: z.string(),
          title: z.string().optional(),
          caption: z.string().optional(),
          href: z.string().optional(),
        }),
      ),
    }),
    description: "Multi-image 2-column, 3-column, or masonry-pair gallery with titles and links.",
  },
  BentoGrid: {
    props: z.object({
      heading: z.string().optional(),
      featured: z.object({
        eyebrow: z.string().optional(),
        title: z.string(),
        description: z.string(),
        imageUrl: z.string().optional(),
        imageAlt: z.string().optional(),
        linkLabel: z.string().optional(),
        linkHref: z.string().optional(),
        tone: z.enum(["dark", "tinted", "surface"]).optional(),
      }),
      tiles: z.array(
        z.object({
          eyebrow: z.string().optional(),
          title: z.string(),
          value: z.string().optional(),
          description: z.string().optional(),
          imageUrl: z.string().optional(),
          imageAlt: z.string().optional(),
          linkLabel: z.string().optional(),
          linkHref: z.string().optional(),
          tone: z.enum(["tinted", "surface", "accent"]).optional(),
        }),
      ),
    }),
    description:
      "Modern asymmetric Bento layout with a wide top featured tile and 2+ balanced bottom feature/metric tiles.",
  },
  MediaSplit: {
    props: z.object({
      imagePosition: z.enum(["left", "right"]).optional(),
      eyebrow: z.string().optional(),
      title: z.string(),
      description: z.string(),
      imageUrl: z.string(),
      imageAlt: z.string(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
    }),
    description: "Repeatable 2-column image and text spotlight with configurable image side.",
  },
  ProductShowcase: {
    props: z.object({
      badge: z.string().optional(),
      title: z.string(),
      description: z.string(),
      imageUrl: z.string(),
      imageAlt: z.string(),
      price: z.string().optional(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
    }),
    description:
      "Product or release spotlight card with image, optional badge/price, copy, and CTA.",
  },

  // ── 5. Content & Newsletters ─────────────────────────────────────────────
  ArticleCard: {
    props: z.object({
      thumbnailUrl: z.string().optional(),
      thumbnailAlt: z.string().optional(),
      category: z.string().optional(),
      title: z.string(),
      excerpt: z.string(),
      readTime: z.string().optional(),
      href: z.string(),
      ctaLabel: z.string().optional(),
    }),
    description:
      "Curated newsletter article block with optional thumbnail, category, title, excerpt, read time, and link.",
  },
  ArticleList: {
    props: z.object({
      heading: z.string().optional(),
      items: z.array(
        z.object({
          category: z.string().optional(),
          title: z.string(),
          summary: z.string().optional(),
          source: z.string().optional(),
          href: z.string(),
        }),
      ),
    }),
    description: "Compact stacked digest of curated links separated by crisp hairlines.",
  },
  FeatureGrid: {
    props: z.object({
      heading: z.string().optional(),
      columns: z.enum(["1", "2", "3"]).optional(),
      items: z.array(
        z.object({
          badge: z.string().optional(),
          title: z.string(),
          description: z.string(),
          linkLabel: z.string().optional(),
          linkHref: z.string().optional(),
        }),
      ),
    }),
    description: "1-, 2-, or 3-column structured feature cards with optional badges and links.",
  },
  StatsRow: {
    props: statsRowProps,
    description: "2 to 4 big tabular KPI callout figures with labels and optional trend deltas.",
  },
  StatsStrip: {
    props: statsRowProps,
    description: "Alias of StatsRow for horizontal KPI metric callouts.",
  },
  TimelineSteps: {
    props: z.object({
      heading: z.string().optional(),
      steps: z.array(
        z.object({
          step: z.string().optional(),
          title: z.string(),
          description: z.string(),
        }),
      ),
    }),
    description: "Numbered step-by-step onboarding or process sequence.",
  },
  ChangelogEntry: {
    props: z.object({
      version: z.string().optional(),
      releaseDate: z.string().optional(),
      category: z.enum(["New", "Improved", "Fixed"]).optional(),
      headline: z.string(),
      summary: z.string(),
      imageUrl: z.string().optional(),
      imageAlt: z.string().optional(),
      linkLabel: z.string().optional(),
      linkHref: z.string().optional(),
    }),
    description:
      "Product release update block with version badge, date, New/Improved/Fixed tag, summary, optional screenshot, and link.",
  },

  // ── 6. Conversion & Transactional ────────────────────────────────────────
  CtaBanner: {
    props: z.object({
      eyebrow: z.string().optional(),
      headline: z.string(),
      body: z.string().optional(),
      ctaLabel: z.string(),
      ctaHref: z.string(),
      tone: z.enum(["dark", "accent", "tinted"]).optional(),
      align: z.enum(["left", "center"]).optional(),
    }),
    description:
      "Full-width dark, accent, or tinted conversion banner with headline, copy, and CTA.",
  },
  ButtonGroup: {
    props: z.object({
      primaryLabel: z.string(),
      primaryHref: z.string(),
      secondaryLabel: z.string().optional(),
      secondaryHref: z.string().optional(),
      align: z.enum(["left", "center"]).optional(),
    }),
    description: "Primary and optional secondary CTA button pair with left or center alignment.",
  },
  CtaButton: {
    props: z.object({
      label: z.string(),
      href: z.string(),
      variant: z.enum(["primary", "secondary", "outline"]).optional(),
      align: z.enum(["left", "center"]).optional(),
      fullWidth: z.boolean().optional(),
    }),
    description: "Single branded email-safe call-to-action button.",
  },
  TestimonialCard: {
    props: testimonialCardProps,
    description: "Customer quote card with optional avatar, author, role, and 1 to 5 star rating.",
  },
  Testimonial: {
    props: testimonialCardProps,
    description: "Alias of TestimonialCard for customer quote blocks.",
  },
  PricingCard: {
    props: z.object({
      planName: z.string(),
      badge: z.string().optional(),
      price: z.string(),
      cadence: z.string().optional(),
      description: z.string().optional(),
      features: z.array(z.string()),
      ctaLabel: z.string(),
      ctaHref: z.string(),
      highlighted: z.boolean().optional(),
    }),
    description:
      "Plan card with name, badge, price, billing cadence, checklist highlights, and CTA.",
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
    description: "Promotional offer or upgrade card with optional discount code, expiry, and CTA.",
  },
  CodeOtpBox: {
    props: codeOtpBoxProps,
    description: "Verification code, OTP, or promo coupon box with large spaced monospace text.",
  },
  CodeBox: {
    props: codeOtpBoxProps,
    description: "Alias of CodeOtpBox for verification or promo codes.",
  },
  ReceiptSummary: {
    props: z.object({
      title: z.string().optional(),
      orderNumber: z.string().optional(),
      date: z.string().optional(),
      items: z.array(
        z.object({
          description: z.string(),
          amount: z.string(),
          detail: z.string().optional(),
        }),
      ),
      subtotal: z.string().optional(),
      tax: z.string().optional(),
      totalLabel: z.string().optional(),
      totalAmount: z.string(),
      ctaLabel: z.string().optional(),
      ctaHref: z.string().optional(),
    }),
    description:
      "Itemized order or invoice table with line items, optional subtotal/tax, bold total row, and invoice link.",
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
    description: "Two-column tabular key-value summary list for account or order details.",
  },
  FeedbackPoll: {
    props: z.object({
      question: z.string(),
      subtext: z.string().optional(),
      options: z.array(linkItemSchema),
    }),
    description: "One-click email survey, NPS, or rating row with clickable button links.",
  },
  EventInviteCard: {
    props: z.object({
      month: z.string(),
      day: z.string(),
      title: z.string(),
      description: z.string().optional(),
      time: z.string(),
      location: z.string().optional(),
      host: z.string().optional(),
      ctaLabel: z.string(),
      ctaHref: z.string(),
    }),
    description:
      "Webinar or event invitation card with date block, time, host/location, and RSVP button.",
  },

  // ── 7. Footers & Compliance ──────────────────────────────────────────────
  ComplianceFooter: {
    props: complianceFooterProps,
    description:
      "Compliance footer with brand name, physical address, links, and required Liquid {{ unsubscribeUrl }}.",
  },
  EmailFooter: {
    props: complianceFooterProps,
    description: "Alias of ComplianceFooter with address, links, and {{ unsubscribeUrl }}.",
  },
  FooterMultiColumn: {
    props: z.object({
      companyName: z.string().optional(),
      bio: z.string().optional(),
      column1Title: z.string().optional(),
      column1Links: z.array(linkItemSchema).optional(),
      column2Title: z.string().optional(),
      column2Links: z.array(linkItemSchema).optional(),
      physicalAddress: z.string().optional(),
      unsubscribeLabel: z.string().optional(),
      unsubscribeUrl: z.string().optional(),
    }),
    description:
      "Three-column footer with brand bio, two link columns, and bottom legal + {{ unsubscribeUrl }} strip.",
  },
  FooterSocial: {
    props: z.object({
      companyName: z.string().optional(),
      socials: z.array(
        z.object({
          platform: z.string(),
          href: z.string(),
        }),
      ),
      physicalAddress: z.string().optional(),
      note: z.string().optional(),
      unsubscribeLabel: z.string().optional(),
      unsubscribeUrl: z.string().optional(),
    }),
    description: "Social channel pill links row with physical address and {{ unsubscribeUrl }}.",
  },
  FooterMinimal: {
    props: z.object({
      companyName: z.string().optional(),
      note: z.string().optional(),
      physicalAddress: z.string().optional(),
      unsubscribeLabel: z.string().optional(),
      unsubscribeUrl: z.string().optional(),
    }),
    description:
      "Plain-text feel single-column footer for founder notes and transactional emails with {{ unsubscribeUrl }}.",
  },
  FooterNewsletter: {
    props: z.object({
      companyName: z.string().optional(),
      viewInBrowserUrl: z.string().optional(),
      forwardUrl: z.string().optional(),
      preferencesUrl: z.string().optional(),
      physicalAddress: z.string().optional(),
      note: z.string().optional(),
      unsubscribeLabel: z.string().optional(),
      unsubscribeUrl: z.string().optional(),
    }),
    description:
      "Newsletter footer with View in browser, Forward to a friend, Manage preferences, address, and {{ unsubscribeUrl }}.",
  },

  // ── 8. Layout & Surfaces ─────────────────────────────────────────────────
  SectionWrapper: {
    props: z.object({
      surface: z.enum(["page", "surface", "sunken", "dark", "accent"]).optional(),
      backgroundColor: z.string().optional(),
      backgroundImage: z.string().optional(),
      padding: z.enum(["none", "sm", "md", "lg"]).optional(),
      rounded: z.boolean().optional(),
      border: z.boolean().optional(),
    }),
    slots: ["default"],
    description:
      "Container section wrapping child elements with surface variants (page, surface, sunken, dark, accent), padding, optional border/radius, or custom backgroundColor/backgroundImage.",
  },
  DividerBlock: {
    props: z.object({
      variant: z.enum(["hairline", "labeled", "accent"]).optional(),
      label: z.string().optional(),
    }),
    description: "Horizontal divider supporting hairline, labeled, or accent styles.",
  },
  SpacerBlock: {
    props: z.object({
      size: z.enum(["xs", "sm", "md", "lg", "xl"]).optional(),
      height: z.number().min(4).max(96).optional(),
    }),
    description:
      "Explicit email-safe vertical spacer supporting xs/sm/md/lg/xl sizes or pixel height.",
  },
  Spacer: {
    props: z.object({
      height: z.number().min(4).max(96),
    }),
    description: "Alias of SpacerBlock accepting an explicit pixel height.",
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
