import { describe, it, expect } from "vitest";
import {
  renderEmailSpec,
  STARTER_EMAIL_SPECS,
  getEmailCatalogPrompt,
  MAILSHOT_CATALOG_META,
} from "../index.js";

describe("@mailshot/email-components", () => {
  it("renders starter preset specs to HTML and plain text preserving Liquid placeholders", async () => {
    const preset = STARTER_EMAIL_SPECS[0];
    const output = await renderEmailSpec(preset.spec, { companyName: "Acme Corp" });

    expect(output.html).toContain("<!DOCTYPE html");
    expect(output.html).toContain("Acme Corp");
    expect(output.html).toContain("{{ firstName }}");
    expect(output.html).toContain("{{ unsubscribeUrl }}");
    expect(output.text).toContain("{{ firstName }}");
    expect(output.text.length).toBeGreaterThan(50);
  });

  it("renders marketing blocks including StatsStrip, OfferCard, and Testimonial", async () => {
    const release = STARTER_EMAIL_SPECS[1];
    const promo = STARTER_EMAIL_SPECS[2];

    const [relOut, promoOut] = await Promise.all([
      renderEmailSpec(release.spec),
      renderEmailSpec(promo.spec),
    ]);

    expect(relOut.html).toContain("Release 2.0");
    expect(relOut.html).toContain("Jordan Lee");
    expect(promoOut.html).toContain("ANNUAL25");
  });

  it("generates an AI catalog prompt referencing standard and marketing components", () => {
    const prompt = getEmailCatalogPrompt({ companyName: "Northwind" });
    expect(prompt).toContain("Northwind");
    expect(prompt).toContain("Hero");
    expect(prompt).toContain("EmailFooter");
    expect(MAILSHOT_CATALOG_META.length).toBeGreaterThanOrEqual(15);
  });
});
