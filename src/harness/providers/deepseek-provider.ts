import { OpenAICompatibleProvider } from "./openai-compatible-base.js";

export class DeepSeekProvider extends OpenAICompatibleProvider {
    constructor(apiKey: string, model: string) {
        super(apiKey, model, {
            name: "deepseek",
            baseURL: "https://api.deepseek.com",
            tokenField: "max_tokens",
            capabilities: {
                structuredOutput: "json_object",
                toolCalling: true,
                canCombineToolsAndSchema: true,
                supportsThinking: true,
                promptCaching: true,
            },
            extraBodyParams: {
                thinking: { type: "enabled" },
            },
        });
    }
}
