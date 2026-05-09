import { OpenAICompatibleProvider } from "./openai-compatible-base.js";

const REASONING_EFFORTS = ["none", "low", "medium", "high", "xhigh"] as const;
type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

function parseModelId(modelId: string): {
    baseModel: string;
    effort: ReasoningEffort;
} {
    for (const effort of REASONING_EFFORTS) {
        const suffix = `-${effort}`;
        if (modelId.endsWith(suffix)) {
            return { baseModel: modelId.slice(0, -suffix.length), effort };
        }
    }
    throw new Error(
        `OpenAI model '${modelId}' missing reasoning effort suffix. ` +
            `Append one of: ${REASONING_EFFORTS.map((e) => `-${e}`).join(", ")}. ` +
            `Example: '${modelId}-medium'.`,
    );
}

export class OpenAIProvider extends OpenAICompatibleProvider {
    constructor(apiKey: string, model: string) {
        const { baseModel, effort } = parseModelId(model);
        super(apiKey, baseModel, {
            name: "openai",
            tokenField: "max_completion_tokens",
            capabilities: {
                structuredOutput: "json_schema_strict",
                toolCalling: true,
                canCombineToolsAndSchema: true,
                supportsThinking: true,
                promptCaching: false,
            },
            extraBodyParams: { reasoning_effort: effort },
        });
    }
}
