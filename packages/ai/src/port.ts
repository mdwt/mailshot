import type { LanguageModel } from "ai";
import type { AiProviderConfig, AiProviderId } from "@mailshot/shared";

export interface AiModelOption {
  id: string;
  label: string;
  notes?: string;
}

export type AiValidationResult = { valid: true; missing: [] } | { valid: false; missing: string[] };

/**
 * Port interface for any LLM provider adapter.
 * Application code (Studio chat routes, CLI generators) depends strictly on this port.
 */
export interface AiProviderAdapter {
  readonly id: AiProviderId;
  readonly label: string;
  readonly description: string;
  readonly defaultModel: string;
  readonly models: AiModelOption[];

  validateConfig(config: AiProviderConfig): AiValidationResult;
  createModel(config: AiProviderConfig): LanguageModel;
}

export interface AiProviderSummary {
  id: AiProviderId;
  label: string;
  description: string;
  defaultModel: string;
  models: AiModelOption[];
}

/**
 * Registry of provider adapters enabling runtime/config-driven provider switching.
 */
export class AiAdapterRegistry {
  private readonly adapters = new Map<AiProviderId, AiProviderAdapter>();

  register(adapter: AiProviderAdapter): this {
    this.adapters.set(adapter.id, adapter);
    return this;
  }

  get(id: AiProviderId): AiProviderAdapter {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(
        `Unknown AI provider adapter "${id}". Registered adapters: ${[...this.adapters.keys()].join(", ")}`,
      );
    }
    return adapter;
  }

  list(): AiProviderSummary[] {
    return [...this.adapters.values()].map((a) => ({
      id: a.id,
      label: a.label,
      description: a.description,
      defaultModel: a.defaultModel,
      models: a.models,
    }));
  }

  resolveModel(config: AiProviderConfig): LanguageModel {
    const adapter = this.get(config.provider);
    const check = adapter.validateConfig(config);
    if (!check.valid) {
      throw new Error(
        `AI provider "${adapter.label}" is missing required configuration: ${check.missing.join(", ")}`,
      );
    }
    return adapter.createModel(config);
  }
}
