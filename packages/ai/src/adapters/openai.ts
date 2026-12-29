import { createOpenAI } from "@ai-sdk/openai";
import type { AiProviderConfig } from "@mailshot/shared";
import type { AiProviderAdapter } from "../port.js";

export const openaiAdapter: AiProviderAdapter = {
  id: "openai",
  label: "OpenAI",
  description: "Connect to OpenAI models via OPENAI_API_KEY.",
  defaultModel: "gpt-4.1",
  models: [
    { id: "gpt-4.1", label: "GPT-4.1", notes: "Strong structured output" },
    { id: "gpt-4.1-mini", label: "GPT-4.1 Mini", notes: "Fast & economical" },
    { id: "o4-mini", label: "o4-mini", notes: "Reasoning model" },
  ],
  validateConfig(config: AiProviderConfig) {
    const key = config.apiKey ?? process.env.OPENAI_API_KEY;
    return key ? { valid: true, missing: [] } : { valid: false, missing: ["OPENAI_API_KEY"] };
  },
  createModel(config: AiProviderConfig) {
    const provider = createOpenAI({
      apiKey: config.apiKey ?? process.env.OPENAI_API_KEY,
      ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
    });
    return provider(config.model || this.defaultModel);
  },
};
