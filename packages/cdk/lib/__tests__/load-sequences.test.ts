import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, it, expect } from "vitest";
import type { SequenceDefinition } from "@mailshot/shared";
import { loadSequenceConfigs, validateSequenceDefinition } from "../load-sequences.js";

function baseSequence(overrides: Partial<SequenceDefinition> = {}): SequenceDefinition {
  return {
    id: "onboarding",
    sender: {
      fromEmail: "hi@example.com",
      fromName: "Example",
    },
    trigger: {
      detailType: "user.signed_up",
      subscriberMapping: {
        email: "$.detail.email",
        firstName: "$.detail.firstName",
      },
    },
    timeoutMinutes: 60,
    steps: [
      {
        type: "send",
        templateKey: "onboarding/welcome",
        subject: "Welcome!",
      },
    ],
    ...overrides,
  };
}

describe("validateSequenceDefinition", () => {
  it("accepts valid single-send, variant-send, wait, condition, and choice steps", () => {
    const def = baseSequence({
      steps: [
        { type: "send", templateKey: "onboarding/welcome", subject: "Welcome!" },
        { type: "wait", days: 1, hours: 2 },
        {
          type: "send",
          variants: [
            { templateKey: "onboarding/v1", subject: "Variant A" },
            { templateKey: "onboarding/v2", subject: "Variant B" },
          ],
        },
        {
          type: "condition",
          check: "subscriber_field_exists",
          field: "plan",
          then: [
            {
              type: "condition",
              check: "subscriber_field_equals",
              field: "plan",
              value: "pro",
              then: [{ type: "send", templateKey: "onboarding/pro", subject: "Pro tips" }],
              else: [
                {
                  type: "condition",
                  check: "has_been_sent",
                  templateKey: "onboarding/welcome",
                  then: [{ type: "wait", minutes: 30 }],
                },
              ],
            },
          ],
        },
        {
          type: "choice",
          field: "$.subscriber.attributes.role",
          branches: [
            {
              value: "admin",
              steps: [{ type: "send", templateKey: "onboarding/admin", subject: "Admin guide" }],
            },
          ],
          default: [{ type: "wait", hours: 1 }],
        },
      ],
    });

    expect(() => validateSequenceDefinition(def, "test.ts")).not.toThrow();
  });

  it("rejects send steps with invalid direct or variant fields", () => {
    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "send",
              templateKey: "a",
              subject: "s",
              variants: [
                { templateKey: "v1", subject: "s1" },
                { templateKey: "v2", subject: "s2" },
              ],
            } as unknown as SequenceDefinition["steps"][number],
          ],
        }),
        "test.ts",
      ),
    ).toThrow("cannot have both");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [{ type: "send", variants: [{ templateKey: "v1", subject: "s1" }] }],
        }),
        "test.ts",
      ),
    ).toThrow("at least 2 entries");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "send",
              variants: [
                { templateKey: "v1", subject: "s1" },
                { templateKey: "", subject: "s2" },
              ],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("each variant must have 'templateKey' and 'subject'");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [{ type: "send", templateKey: "a", subject: "" }],
        }),
        "test.ts",
      ),
    ).toThrow("must have either 'templateKey'+'subject' or 'variants'");
  });

  it("rejects wait steps with zero or negative duration", () => {
    expect(() =>
      validateSequenceDefinition(baseSequence({ steps: [{ type: "wait" }] }), "test.ts"),
    ).toThrow("positive duration");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({ steps: [{ type: "wait", days: 0, hours: 0, minutes: 0 }] }),
        "test.ts",
      ),
    ).toThrow("positive duration");

    expect(() =>
      validateSequenceDefinition(baseSequence({ steps: [{ type: "wait", hours: -2 }] }), "test.ts"),
    ).toThrow("non-negative number");
  });

  it("validates condition steps and recurses into then/else", () => {
    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "condition",
              check: "subscriber_field_exists",
              field: "",
              then: [],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("requires 'field'");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "condition",
              check: "subscriber_field_equals",
              field: "plan",
              value: "",
              then: [],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("requires 'value'");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "condition",
              check: "has_been_sent",
              templateKey: "",
              then: [],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("requires 'templateKey'");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "condition",
              check: "subscriber_field_exists",
              field: "plan",
              then: [],
              else: [{ type: "wait", minutes: 0 }],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("positive duration");
  });

  it("validates choice steps and recurses into branches and default", () => {
    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "choice",
              field: "",
              branches: [{ value: "pro", steps: [] }],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("non-empty 'field'");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [{ type: "choice", field: "$.subscriber.attributes.plan", branches: [] }],
        }),
        "test.ts",
      ),
    ).toThrow("at least one branch");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "choice",
              field: "$.subscriber.attributes.plan",
              branches: [{ value: "pro", steps: [{ type: "wait" }] }],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("positive duration");

    expect(() =>
      validateSequenceDefinition(
        baseSequence({
          steps: [
            {
              type: "choice",
              field: "$.subscriber.attributes.plan",
              branches: [{ value: "pro", steps: [] }],
              default: [{ type: "wait", days: -1 }],
            },
          ],
        }),
        "test.ts",
      ),
    ).toThrow("non-negative number");
  });
});

describe("loadSequenceConfigs", () => {
  it("returns empty array when sequences directory does not exist", () => {
    const missing = path.join(os.tmpdir(), `mailshot-missing-${Date.now()}`);
    expect(loadSequenceConfigs(missing)).toEqual([]);
  });

  it("loads and validates sequence.config.ts files from directory", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mailshot-seq-"));
    try {
      const seqDir = path.join(tmpDir, "welcome");
      fs.mkdirSync(seqDir, { recursive: true });
      fs.writeFileSync(
        path.join(seqDir, "sequence.config.ts"),
        `module.exports = {
          default: {
            id: "welcome",
            sender: { fromEmail: "hi@example.com", fromName: "Example" },
            trigger: {
              detailType: "user.created",
              subscriberMapping: { email: "$.detail.email", firstName: "$.detail.firstName" }
            },
            timeoutMinutes: 30,
            steps: [{ type: "send", templateKey: "welcome/day1", subject: "Hello" }]
          }
        };`,
      );

      const defs = loadSequenceConfigs(tmpDir);
      expect(defs).toHaveLength(1);
      expect(defs[0].id).toBe("welcome");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
