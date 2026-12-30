import { DEFAULT_BRAND_THEME, type EmailBrandTheme } from "@mailshot/shared";

export const DEFAULT_EMAIL_THEME: EmailBrandTheme = {
  ...DEFAULT_BRAND_THEME,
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
