import type { ToolRegistry } from "@tools/types";
import type { GenerationConfig } from "../core/types";

export interface GenerateRequest {
    systemPrompt: string;
    userPrompt: string;
    toolRegistry: ToolRegistry | null;
    jsonSchema?: Record<string, unknown>;
    schemaName?: string;
    config?: GenerationConfig;
    allowedTools?: string[];
}

export type StructuredOutputMode =
    | "json_schema_strict"
    | "json_object"
    | "none";

export interface ProviderCapabilities {
    structuredOutput: StructuredOutputMode;
    toolCalling: boolean;
    canCombineToolsAndSchema: boolean;
    supportsThinking: boolean;
    promptCaching: boolean;
}

export abstract class LLMProvider {
    abstract readonly name: string;
    abstract readonly model: string;
    abstract readonly capabilities: ProviderCapabilities;

    abstract generateWithRetry(request: GenerateRequest): Promise<string>;
}
