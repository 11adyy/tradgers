import type { LLMProvider } from "./providers/base-provider.js";
import { resolveModelSpec, type ProviderId } from "./model-registry.js";

export interface ProviderResolution {
  provider: LLMProvider;
  providerId: ProviderId;
  modelId: string;
  apiKeyEnv: string;
}

async function createProviderInstance(
  providerId: ProviderId,
  apiKey: string,
  modelId: string,
): Promise<LLMProvider> {
  switch (providerId) {
    case "openai": {
      const { OpenAIProvider } = await import("./providers/openai-provider.js");
      return new OpenAIProvider(apiKey, modelId);
    }
    case "gemini": {
      const { GeminiProvider } = await import("./providers/gemini-provider.js");
      return new GeminiProvider(apiKey, modelId);
    }
    case "xai": {
      const { XAIProvider } = await import("./providers/xai-provider.js");
      return new XAIProvider(apiKey, modelId);
    }
    case "deepseek": {
      const { DeepSeekProvider } = await import("./providers/deepseek-provider.js");
      return new DeepSeekProvider(apiKey, modelId);
    }
    case "glm": {
      const { GLMProvider } = await import("./providers/glm-provider.js");
      return new GLMProvider(apiKey, modelId);
    }
    case "openrouter": {
      const { OpenRouterProvider } = await import("./providers/openrouter-provider.js");
      return new OpenRouterProvider(apiKey, modelId);
    }
    case "anthropic": {
      const { AnthropicProvider } = await import("./providers/anthropic-provider.js");
      return new AnthropicProvider(apiKey, modelId);
    }
  }
}

export async function createProviderFromModel(
  modelId: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ProviderResolution> {
  const spec = resolveModelSpec(modelId);
  const apiKey = env[spec.apiKeyEnv];
  if (!apiKey) {
    throw new Error(`${spec.apiKeyEnv} environment variable is required`);
  }

  return {
    provider: await createProviderInstance(spec.provider, apiKey, spec.modelId),
    providerId: spec.provider,
    modelId: spec.modelId,
    apiKeyEnv: spec.apiKeyEnv,
  };
}
