import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { AiProviderConfig } from "@mailshot/shared";
import type { AiProviderAdapter } from "../port.js";

export const openaiCompatibleAdapter: AiProviderAdapter = {
  id: "openai-compatible",
  label: "OpenAI-Compatible Gateway",
  description:
    "Connect to Vercel AI Gateway, OpenRouter, LiteLLM, Ollama, or any OpenAI-compatible API endpoint via AI_BASE_URL.",
  defaultModel: "anthropic/claude-sonnet-4-5",
  models: [
    { id: "anthropic/claude-sonnet-4-5", label: "Claude Sonnet 4.5 (Gateway)" },
    { id: "openai/gpt-4.1", label: "GPT-4.1 (Gateway)" },
    { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash (Gateway)" },
  ],
  validateConfig(config: AiProviderConfig) {
    const baseUrl = config.baseUrl ?? process.env.AI_BASE_URL;
    if (!baseUrl) {
      return { valid: false, missing: ["AI_BASE_URL"] };
    }
    return { valid: true, missing: [] };
  },
  createModel(config: AiProviderConfig) {
    const baseURL = config.baseUrl ?? process.env.AI_BASE_URL ?? "";
    const apiKey = config.apiKey ?? process.env.AI_API_KEY;
    const provider = createOpenAICompatible({
      name: "mailshot-gateway",
      baseURL,
      ...(apiKey ? { apiKey } : {}),
    });
    return provider(config.model || this.defaultModel);
  },
};
