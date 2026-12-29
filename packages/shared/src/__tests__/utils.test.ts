import { describe, it, expect } from "vitest";
import {
  extractAttributes,
  pascalCase,
  unpascalCase,
  sequenceStateMachineName,
  durationToSeconds,
  secondsToDuration,
  htmlToPlainText,
} from "../utils.js";

describe("extractAttributes", () => {
  it("strips system columns and keeps custom attributes", () => {
    const attrs = extractAttributes({
      PK: "SUB#a@example.com",
      SK: "PROFILE",
      email: "a@example.com",
      firstName: "Alice",
      unsubscribed: false,
      suppressed: false,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-02T00:00:00Z",
      tags: ["vip"],
      plan: "pro",
      country: "ZA",
    });

    expect(attrs).toEqual({ plan: "pro", country: "ZA" });
  });
});

describe("case helpers", () => {
  it("converts kebab/snake to PascalCase and back", () => {
    expect(pascalCase("trial-expiring")).toBe("TrialExpiring");
    expect(pascalCase("welcome_series")).toBe("WelcomeSeries");
    expect(unpascalCase("TrialExpiring")).toBe("trial-expiring");
    expect(sequenceStateMachineName("mailshot-prod", "trial-expiring")).toBe(
      "mailshot-prod-TrialExpiringSequence",
    );
  });
});

describe("duration helpers", () => {
  it("converts between WaitStep and seconds", () => {
    expect(durationToSeconds({ days: 2, hours: 3, minutes: 15 })).toBe(
      2 * 86400 + 3 * 3600 + 15 * 60,
    );
    expect(secondsToDuration(172800)).toEqual({ days: 2 });
    expect(secondsToDuration(7200)).toEqual({ hours: 2 });
    expect(secondsToDuration(900)).toEqual({ minutes: 15 });
    expect(secondsToDuration(90060)).toEqual({ days: 1, hours: 1, minutes: 1 });
  });
});

describe("htmlToPlainText", () => {
  it("converts HTML email markup to readable plain text with links", () => {
    const html = `
      <style>body { color: #000; }</style>
      <h1>Hello {{ firstName }}</h1>
      <p>Welcome to <strong>Mailshot</strong>.</p>
      <p><a href="https://mailshot.dev/start">Get started</a></p>
      <hr />
      <p><a href="{{ unsubscribeUrl }}">Unsubscribe</a></p>
    `;
    const text = htmlToPlainText(html);
    expect(text).toContain("Hello {{ firstName }}");
    expect(text).toContain("Welcome to Mailshot.");
    expect(text).toContain("Get started (https://mailshot.dev/start)");
    expect(text).toContain("Unsubscribe ({{ unsubscribeUrl }})");
    expect(text).not.toContain("<style>");
    expect(text).not.toContain("<strong>");
  });
});
