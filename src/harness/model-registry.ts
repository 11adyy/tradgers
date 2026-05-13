export type ProviderId =
  | "openai"
  | "gemini"
  | "xai"
  | "deepseek"
  | "glm"
  | "openrouter"
  | "anthropic";

export interface ModelSpec {
  modelId: string;
  provider: ProviderId;
  apiKeyEnv: string;
  displayName: string;
}

const MODEL_SPECS: ReadonlyArray<ModelSpec> = [
  {
    modelId: "gpt-5.2-none",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.2 (none)",
  },
  {
    modelId: "gpt-5.2-low",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.2 (low)",
  },
  {
    modelId: "gpt-5.2-medium",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.2 (medium)",
  },
  {
    modelId: "gpt-5.2-high",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.2 (high)",
  },
  {
    modelId: "gpt-5.2-xhigh",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.2 (xhigh)",
  },
  {
    modelId: "gpt-5.5-none",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.5 (none)",
  },
  {
    modelId: "gpt-5.5-low",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.5 (low)",
  },
  {
    modelId: "gpt-5.5-medium",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.5 (medium)",
  },
  {
    modelId: "gpt-5.5-high",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.5 (high)",
  },
  {
    modelId: "gpt-5.5-xhigh",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.5 (xhigh)",
  },
  {
    modelId: "gpt-5.4-none",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.4 (none)",
  },
  {
    modelId: "gpt-5.4-low",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.4 (low)",
  },
  {
    modelId: "gpt-5.4-medium",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.4 (medium)",
  },
  {
    modelId: "gpt-5.4-high",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.4 (high)",
  },
  {
    modelId: "gpt-5.4-xhigh",
    provider: "openai",
    apiKeyEnv: "OPENAI_API_KEY",
    displayName: "GPT-5.4 (xhigh)",
  },
  {
    modelId: "gemini-3-flash-preview",
    provider: "gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    displayName: "Gemini 3 Flash Preview",
  },
  {
    modelId: "gemini-3.1-pro-preview",
    provider: "gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    displayName: "Gemini 3.1 Pro Preview",
  },
  {
    modelId: "gemini-3-pro-preview",
    provider: "gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    displayName: "Gemini 3 Pro Preview",
  },
  {
    modelId: "grok-4-1-fast-reasoning-latest",
    provider: "xai",
    apiKeyEnv: "XAI_API_KEY",
    displayName: "Grok 4.1 Fast Reasoning",
  },
  {
    modelId: "deepseek-v4-pro",
    provider: "deepseek",
    apiKeyEnv: "DEEPSEEK_API_KEY",
    displayName: "DeepSeek V4 Pro",
  },
  {
    modelId: "deepseek-v4-flash",
    provider: "deepseek",
    apiKeyEnv: "DEEPSEEK_API_KEY",
    displayName: "DeepSeek V4 Flash",
  },
  {
    modelId: "glm-4.7",
    provider: "glm",
    apiKeyEnv: "GLM_API_KEY",
    displayName: "GLM 4.7",
  },
  {
    modelId: "glm-5",
    provider: "glm",
    apiKeyEnv: "GLM_API_KEY",
    displayName: "GLM 5",
  },
  {
    modelId: "glm-5.1",
    provider: "glm",
    apiKeyEnv: "GLM_API_KEY",
    displayName: "GLM 5.1",
  },
  {
    modelId: "moonshotai/kimi-k2.5",
    provider: "openrouter",
    apiKeyEnv: "OPENROUTER_API_KEY",
    displayName: "MoonshotAI Kimi K2.5 (OpenRouter)",
  },
  {
    modelId: "moonshotai/kimi-k2-thinking",
    provider: "openrouter",
    apiKeyEnv: "OPENROUTER_API_KEY",
    displayName: "MoonshotAI Kimi K2 Thinking (OpenRouter)",
  },
  {
    modelId: "minimax/minimax-m2.7",
    provider: "openrouter",
    apiKeyEnv: "OPENROUTER_API_KEY",
    displayName: "MiniMax M2.7 (OpenRouter)",
  },
  {
    modelId: "minimax/minimax-m2.5",
    provider: "openrouter",
    apiKeyEnv: "OPENROUTER_API_KEY",
    displayName: "MiniMax M2.5 (OpenRouter)",
  },
  {
    modelId: "minimax/minimax-m2",
    provider: "openrouter",
    apiKeyEnv: "OPENROUTER_API_KEY",
    displayName: "MiniMax M2 (OpenRouter)",
  },
  {
    modelId: "claude-opus-4-7",
    provider: "anthropic",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    displayName: "Claude Opus 4.7",
  },
  {
    modelId: "claude-opus-4-7-high",
    provider: "anthropic",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    displayName: "Claude Opus 4.7 (high)",
  },
  {
    modelId: "claude-opus-4-7-max",
    provider: "anthropic",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    displayName: "Claude Opus 4.7 (max)",
  },
  {
    modelId: "claude-sonnet-4-6",
    provider: "anthropic",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    displayName: "Claude Sonnet 4.6",
  },
  {
    modelId: "claude-haiku-4-5",
    provider: "anthropic",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    displayName: "Claude Haiku 4.5",
  },
] as const;

export const PROVIDER_DEFAULT_MODELS: Record<ProviderId, string> = {
  openai: "gpt-5.5-medium",
  gemini: "gemini-3-flash-preview",
  xai: "grok-4-1-fast-reasoning-latest",
  deepseek: "deepseek-v4-flash",
  glm: "glm-4.7",
  openrouter: "minimax/minimax-m2",
  anthropic: "claude-opus-4-7",
};

const modelLookup = new Map<string, ModelSpec>(
  MODEL_SPECS.map((spec) => [spec.modelId, spec]),
);

export function resolveModelSpec(modelId: string): ModelSpec {
  const spec = modelLookup.get(modelId.trim());
  if (!spec) {
    const available = [...modelLookup.keys()].sort().join(", ");
    throw new Error(
      `Unknown model '${modelId}'. Available models: ${available}`,
    );
  }
  return spec;
}

export function modelIdToPathSegment(modelId: string): string {
  return modelId.replace(/[/\\:]/g, "-");
}

export function findModelIdByPathSegment(
  provider: ProviderId,
  segment: string,
): string | null {
  const spec = MODEL_SPECS.find(
    (s) => s.provider === provider && modelIdToPathSegment(s.modelId) === segment,
  );
  return spec?.modelId ?? null;
}
