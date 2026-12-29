import { createGoogleGenerativeAI } from "@ai-sdk/google";
import type { AiProviderConfig } from "@mailshot/shared";
import type { AiProviderAdapter } from "../port.js";

export const googleAdapter: AiProviderAdapter = {
  id: "google",
  label: "Google Gemini",
  description: "Connect to Google Gemini via GOOGLE_GENERATIVE_AI_API_KEY.",
  defaultModel: "gemini-2.5-flash",
  models: [
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", notes: "Fast structured generation" },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", notes: "Deep reasoning & copy quality" },
  ],
  validateConfig(config: AiProviderConfig) {
    const key = config.apiKey ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    return key
      ? { valid: true, missing: [] }
      : { valid: false, missing: ["GOOGLE_GENERATIVE_AI_API_KEY"] };
  },
  createModel(config: AiProviderConfig) {
    const provider = createGoogleGenerativeAI({
      apiKey: config.apiKey ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY,
      ...(config.baseUrl ? { baseURL: config.baseUrl } : {}),
    });
    return provider(config.model || this.defaultModel);
  },
};
