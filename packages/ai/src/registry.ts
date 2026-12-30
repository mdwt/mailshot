import { AI_PROVIDER_IDS, type AiProviderConfig, type AiProviderId } from "@mailshot/shared";
import { AiAdapterRegistry } from "./port.js";
import { anthropicAdapter } from "./adapters/anthropic.js";
import { bedrockAdapter } from "./adapters/bedrock.js";
import { openaiAdapter } from "./adapters/openai.js";
import { googleAdapter } from "./adapters/google.js";
import { openaiCompatibleAdapter } from "./adapters/openai-compatible.js";

export function createDefaultAiRegistry(): AiAdapterRegistry {
  return new AiAdapterRegistry()
    .register(anthropicAdapter)
    .register(bedrockAdapter)
    .register(openaiAdapter)
    .register(googleAdapter)
    .register(openaiCompatibleAdapter);
}

const VALID_PROVIDERS: ReadonlySet<string> = new Set(AI_PROVIDER_IDS);

function isAiProviderId(value: string): value is AiProviderId {
  return VALID_PROVIDERS.has(value);
}

/**
 * Resolve AiProviderConfig from environment variables with optional runtime overrides.
 * Auto-detects provider in order: anthropic (ANTHROPIC_API_KEY), openai (OPENAI_API_KEY),
 * google (GOOGLE_GENERATIVE_AI_API_KEY), openai-compatible (AI_BASE_URL), then bedrock.
 */
export function resolveAiConfigFromEnv(overrides?: Partial<AiProviderConfig>): AiProviderConfig {
  const registry = createDefaultAiRegistry();

  const rawProvider = overrides?.provider ?? process.env.AI_PROVIDER;
  let provider: AiProviderId;
  if (rawProvider && isAiProviderId(rawProvider)) {
    provider = rawProvider;
  } else if (process.env.ANTHROPIC_API_KEY) {
    provider = "anthropic";
  } else if (process.env.OPENAI_API_KEY) {
    provider = "openai";
  } else if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    provider = "google";
  } else if (process.env.AI_BASE_URL) {
    provider = "openai-compatible";
  } else {
    provider = "bedrock";
  }

  const adapter = registry.get(provider);

  return {
    provider,
    model: overrides?.model ?? process.env.AI_MODEL ?? adapter.defaultModel,
    apiKey: overrides?.apiKey ?? process.env.AI_API_KEY,
    baseUrl: overrides?.baseUrl ?? process.env.AI_BASE_URL,
    awsRegion:
      overrides?.awsRegion ??
      process.env.AWS_BEDROCK_REGION ??
      process.env.AWS_REGION ??
      process.env.REGION,
    awsProfile: overrides?.awsProfile ?? process.env.AWS_PROFILE,
    awsAccessKeyId: overrides?.awsAccessKeyId,
    awsSecretAccessKey: overrides?.awsSecretAccessKey,
    awsSessionToken: overrides?.awsSessionToken,
  };
}
