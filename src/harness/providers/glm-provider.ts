import { OpenAICompatibleProvider } from "./openai-compatible-base.js";
import type { StructuredOutputMode } from "./base-provider.js";

function structuredOutputModeFor(model: string): StructuredOutputMode {
    // GLM-5 and GLM-5.1 support strict json_schema; GLM-4.7 does not.
    return model.startsWith("glm-5") ? "json_schema_strict" : "json_object";
}

export class GLMProvider extends OpenAICompatibleProvider {
    constructor(apiKey: string, model: string) {
        super(apiKey, model, {
            name: "glm",
            baseURL: "https://api.z.ai/api/paas/v4/",
            tokenField: "max_tokens",
            capabilities: {
                structuredOutput: structuredOutputModeFor(model),
                toolCalling: true,
                canCombineToolsAndSchema: true,
                supportsThinking: true,
                promptCaching: false,
            },
            extraBodyParams: {
                thinking: { type: "enabled" },
            },
        });
    }
}
