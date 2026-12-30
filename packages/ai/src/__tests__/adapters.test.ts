import { describe, it, expect } from "vitest";
import { createDefaultAiRegistry, resolveAiConfigFromEnv } from "../index.js";

describe("@mailshot/ai Ports & Adapters", () => {
  it("registers all five default provider adapters", () => {
    const registry = createDefaultAiRegistry();
    const ids = registry.list().map((p) => p.id);
    expect(ids).toEqual(["anthropic", "bedrock", "openai", "google", "openai-compatible"]);
  });

  it("validates Anthropic config and rejects missing key cleanly", () => {
    const registry = createDefaultAiRegistry();
    const prev = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    try {
      const adapter = registry.get("anthropic");
      expect(adapter.validateConfig({ provider: "anthropic", model: "claude-sonnet-4-5" })).toEqual(
        {
          valid: false,
          missing: ["ANTHROPIC_API_KEY"],
        },
      );
      expect(
        adapter.validateConfig({
          provider: "anthropic",
          model: "claude-sonnet-4-5",
          apiKey: "sk-ant-test",
        }),
      ).toEqual({ valid: true, missing: [] });
    } finally {
      if (prev !== undefined) process.env.ANTHROPIC_API_KEY = prev;
    }
  });

  it("validates AWS Bedrock config using awsRegion", () => {
    const registry = createDefaultAiRegistry();
    const adapter = registry.get("bedrock");
    expect(
      adapter.validateConfig({
        provider: "bedrock",
        model: adapter.defaultModel,
        awsRegion: "us-east-1",
      }),
    ).toEqual({ valid: true, missing: [] });
  });

  it("resolves provider config from overrides deterministically", () => {
    const cfg = resolveAiConfigFromEnv({
      provider: "bedrock",
      awsRegion: "eu-west-1",
    });
    expect(cfg.provider).toBe("bedrock");
    expect(cfg.awsRegion).toBe("eu-west-1");
    expect(cfg.model).toContain("claude");
  });

  it("auto-detects providers in anthropic -> openai -> google -> openai-compatible -> bedrock order", () => {
    const keys = [
      "AI_PROVIDER",
      "ANTHROPIC_API_KEY",
      "OPENAI_API_KEY",
      "GOOGLE_GENERATIVE_AI_API_KEY",
      "AI_BASE_URL",
    ] as const;
    const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    try {
      for (const k of keys) delete process.env[k];
      expect(resolveAiConfigFromEnv().provider).toBe("bedrock");

      process.env.AI_BASE_URL = "http://localhost:11434/v1";
      expect(resolveAiConfigFromEnv().provider).toBe("openai-compatible");

      process.env.GOOGLE_GENERATIVE_AI_API_KEY = "g-key";
      expect(resolveAiConfigFromEnv().provider).toBe("google");

      process.env.OPENAI_API_KEY = "o-key";
      expect(resolveAiConfigFromEnv().provider).toBe("openai");

      process.env.ANTHROPIC_API_KEY = "a-key";
      expect(resolveAiConfigFromEnv().provider).toBe("anthropic");
    } finally {
      for (const k of keys) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
    }
  });
});
