import { OpenAICompatibleProvider } from "./openai-compatible-base.js";

export class XAIProvider extends OpenAICompatibleProvider {
    constructor(apiKey: string, model: string) {
        super(apiKey, model, {
            name: "xai",
            baseURL: "https://api.x.ai/v1",
            tokenField: "max_tokens",
            capabilities: {
                structuredOutput: "json_schema_strict",
                toolCalling: true,
                canCombineToolsAndSchema: true,
                supportsThinking: true,
                promptCaching: false,
            },
        });
    }
}
