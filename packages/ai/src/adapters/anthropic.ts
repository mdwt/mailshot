import { createAnthropic } from "@ai-sdk/anthropic";
import type { AiProviderConfig } from "@mailshot/shared";
import type { AiProviderAdapter } from "../port.js";

export const anthropicAdapter: AiProviderAdapter = {
  id: "anthropic",
  label: "Anthropic (Direct)",
  description: "Connect directly to Anthropic Claude via ANTHROPIC_API_KEY.",
  defaultModel: "claude-sonnet-4-5",
  models: [
    { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", notes: "Recommended for email design" },
    { id: "claude-opus-4-1", label: "Claude Opus 4.1", notes: "Highest copy & layout nuance" },
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", notes: "Fastest iterations" },
  ],
  validateConfig(config: AiProviderConfig) {
    const key = config.apiKey ?? process.env.ANTHROPIC_API_KEY;
    return key ? { valid: true, missing: [] } : { valid: false, missing: ["ANTHROPIC_API_KEY"] };
  },
  createModel(config: AiProviderConfig) {
    const provider = createAnthropic({
      apiKey: config.apiKey ?? process.env.ANTHROPIC_API_KEY,
      ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
    });
    return provider(config.model || this.defaultModel);
  },
};
