import type { EmailBrandTheme } from "@mailshot/shared";

export const DEFAULT_EMAIL_THEME: EmailBrandTheme = {
  companyName: "Mailshot",
  accentColor: "#18181b",
  accentTextColor: "#ffffff",
  backgroundColor: "#f5f5f4",
  surfaceColor: "#ffffff",
  textColor: "#18181b",
  mutedTextColor: "#52525b",
  borderColor: "#e4e4e7",
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  borderRadius: 8,
  physicalAddress: "123 Market St, San Francisco, CA 94105",
  footerLinks: [
    { label: "Website", href: "https://mailshot.dev" },
    { label: "Help center", href: "https://mailshot.dev/docs" },
  ],
};

export function resolveEmailTheme(overrides?: Partial<EmailBrandTheme>): EmailBrandTheme {
  if (!overrides) return DEFAULT_EMAIL_THEME;
  return {
    ...DEFAULT_EMAIL_THEME,
    ...overrides,
    footerLinks: overrides.footerLinks ?? DEFAULT_EMAIL_THEME.footerLinks,
  };
}
