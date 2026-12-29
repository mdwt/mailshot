export interface CatalogComponentMeta {
  type: string;
  category: "standard" | "marketing" | "primitive";
  label: string;
  description: string;
}

export const MAILSHOT_CATALOG_META: CatalogComponentMeta[] = [
  {
    type: "BrandHeader",
    category: "standard",
    label: "Brand Header",
    description: "Logo or wordmark with optional link",
  },
  {
    type: "CtaButton",
    category: "standard",
    label: "CTA Button",
    description: "Primary, secondary, or outline action button",
  },
  {
    type: "Callout",
    category: "standard",
    label: "Callout",
    description: "Tinted note box (neutral, info, success, warning)",
  },
  {
    type: "KeyValueList",
    category: "standard",
    label: "Key-Value List",
    description: "Structured summary rows for receipts & details",
  },
  {
    type: "CodeBox",
    category: "standard",
    label: "Code Box",
    description: "Monospace box for OTP, invite, or promo codes",
  },
  {
    type: "Spacer",
    category: "standard",
    label: "Spacer",
    description: "Vertical spacing block",
  },
  {
    type: "EmailFooter",
    category: "standard",
    label: "Compliance Footer",
    description: "Address, footer links, and {{ unsubscribeUrl }}",
  },
  {
    type: "AnnouncementBanner",
    category: "marketing",
    label: "Announcement Banner",
    description: "Top ribbon for launches and updates",
  },
  {
    type: "Hero",
    category: "marketing",
    label: "Hero",
    description: "Headline, lead copy, optional image, and CTA",
  },
  {
    type: "FeatureGrid",
    category: "marketing",
    label: "Feature Grid",
    description: "1- or 2-column feature highlight cards",
  },
  {
    type: "StatsStrip",
    category: "marketing",
    label: "Stats Strip",
    description: "2–3 KPI callout metrics for digests & recaps",
  },
  {
    type: "Testimonial",
    category: "marketing",
    label: "Testimonial",
    description: "Editorial quote with author attribution",
  },
  {
    type: "OfferCard",
    category: "marketing",
    label: "Offer Card",
    description: "Promo / upgrade offer with optional code & CTA",
  },
  {
    type: "ProductShowcase",
    category: "marketing",
    label: "Product Showcase",
    description: "Image + description + CTA spotlight",
  },
  {
    type: "AuthorSignoff",
    category: "marketing",
    label: "Author Signoff",
    description: "Founder signature and optional P.S. note",
  },
];
