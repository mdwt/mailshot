import { describe, it, expect } from "vitest";
import {
  extractAttributes,
  pascalCase,
  unpascalCase,
  sequenceStateMachineName,
  formatFromAddress,
  emptyCounters,
  parsePositiveInt,
  isValidEnvKey,
  formatEnvValue,
  parseEnvContent,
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

describe("formatFromAddress", () => {
  it("formats name and email and quotes special display names", () => {
    expect(formatFromAddress("Mailshot", "hi@mailshot.dev")).toBe("Mailshot <hi@mailshot.dev>");
    expect(formatFromAddress("Acme, Inc.", "hi@acme.com")).toBe('"Acme, Inc." <hi@acme.com>');
    expect(formatFromAddress("", "hi@mailshot.dev")).toBe("hi@mailshot.dev");
    expect(formatFromAddress("Bad\r\nName", "hi@mailshot.dev\n")).toBe("BadName <hi@mailshot.dev>");
  });
});

describe("emptyCounters", () => {
  it("returns zeroed counters for all engagement metrics", () => {
    expect(emptyCounters()).toEqual({
      deliveryCount: 0,
      openCount: 0,
      clickCount: 0,
      bounceCount: 0,
      complaintCount: 0,
      replyCount: 0,
      unsubscribeCount: 0,
    });
  });
});

describe("parsePositiveInt", () => {
  it("parses strictly positive base-10 integers only", () => {
    expect(parsePositiveInt("30")).toBe(30);
    expect(parsePositiveInt(" 10 ")).toBe(10);
    expect(parsePositiveInt("0")).toBeUndefined();
    expect(parsePositiveInt("-5")).toBeUndefined();
    expect(parsePositiveInt("30days")).toBeUndefined();
    expect(parsePositiveInt("1.5")).toBeUndefined();
    expect(parsePositiveInt("")).toBeUndefined();
    expect(parsePositiveInt(undefined)).toBeUndefined();
  });
});

describe("env helpers", () => {
  it("validates env keys and roundtrips special characters", () => {
    expect(isValidEnvKey("STACK_NAME")).toBe(true);
    expect(isValidEnvKey("AWS_REGION_2")).toBe(true);
    expect(isValidEnvKey("bad-key")).toBe(false);
    expect(isValidEnvKey("KEY\nINJECT=1")).toBe(false);

    const values = {
      SIMPLE: "us-east-1",
      WITH_SPACES: "Acme Corp",
      WITH_QUOTES: 'He said "hello" \\ world',
      WITH_HASH: "foo#bar",
      EMPTY: "",
    };
    const serialized = Object.entries(values)
      .map(([k, v]) => `${k}=${formatEnvValue(v)}`)
      .join("\n");
    expect(parseEnvContent(`# comment\n${serialized}\nSINGLE='a b'\n`)).toEqual({
      ...values,
      SINGLE: "a b",
    });
  });
});
