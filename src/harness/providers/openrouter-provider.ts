import { OpenRouter } from "@openrouter/sdk";
import type {
    SystemMessage,
    UserMessage,
    AssistantMessage,
    ToolResponseMessage,
    Message,
    ChatMessageToolCall,
} from "@openrouter/sdk/models";
import {
    LLMProvider,
    type GenerateRequest,
    type ProviderCapabilities,
} from "./base-provider.js";
import { DEFAULT_GENERATION_CONFIG } from "../core/types.js";
import { registryToolsToOpenAI } from "./tool-adapter.js";
import { logInfo } from "../core/utils.js";
import { injectSchemaIntoSystemPrompt } from "./schema-prompt.js";
import {
    runToolLoop,
    type LoopMessage,
    type LoopResponseChoice,
    type LoopTool,
} from "./tool-loop.js";

interface OpenRouterChatResponse {
    choices?: Array<{
        message?: {
            content?: string | null;
            toolCalls?: ChatMessageToolCall[];
        };
        finishReason?: string;
    }>;
    usage?: {
        totalTokens?: number;
    };
}

export class OpenRouterProvider extends LLMProvider {
    readonly name = "openrouter";
    readonly model: string;
    readonly capabilities: ProviderCapabilities = {
        // Kimi/MiniMax via OpenRouter do not reliably honor strict json_schema.
        // Stick with json_object + schema-in-prompt + Zod post-parse.
        structuredOutput: "json_object",
        toolCalling: true,
        canCombineToolsAndSchema: true,
        supportsThinking: false,
        promptCaching: false,
    };
    private readonly client: OpenRouter;

    constructor(apiKey: string, model: string) {
        super();
        this.model = model;
        this.client = new OpenRouter({ apiKey });
    }

    async generateWithRetry(request: GenerateRequest): Promise<string> {
        const config = request.config || DEFAULT_GENERATION_CONFIG;
        const maxIterations = config.maxToolCallRounds || 20;

        let tools: LoopTool[] = [];
        if (request.toolRegistry) {
            const all = await registryToolsToOpenAI(request.toolRegistry);
            const filtered = request.allowedTools
                ? all.filter((t) => request.allowedTools!.includes(t.function.name))
                : all;
            tools = filtered.map((t) => ({
                name: t.function.name,
                description: t.function.description ?? "",
                parameters: (t.function.parameters ?? {}) as Record<string, unknown>,
            }));
            logInfo(`Loaded ${tools.length} tools`, {
                filtered: !!request.allowedTools,
                total: all.length,
            });
        }

        const systemPromptWithSchema = injectSchemaIntoSystemPrompt(
            request.systemPrompt,
            request.jsonSchema,
            this.capabilities.structuredOutput,
        );

        const client = this.client;
        const model = this.model;

        const llmCall = async (
            messages: LoopMessage[],
            loopTools: LoopTool[],
        ): Promise<LoopResponseChoice> => {
            const orMessages: Message[] = messages.map((m): Message => {
                if (m.role === "assistant") {
                    return {
                        role: "assistant",
                        content: m.content ?? undefined,
                        toolCalls: m.toolCalls?.map((tc) => ({
                            id: tc.id,
                            type: "function" as const,
                            function: {
                                name: tc.name,
                                arguments: tc.argumentsJson,
                            },
                        })),
                    } as AssistantMessage;
                }
                if (m.role === "tool") {
                    return {
                        role: "tool",
                        toolCallId: m.toolCallId ?? "",
                        content: m.content ?? "",
                    } as ToolResponseMessage;
                }
                if (m.role === "system") {
                    return { role: "system", content: m.content ?? "" } as SystemMessage;
                }
                return { role: "user", content: m.content ?? "" } as UserMessage;
            });

            const orTools = loopTools.map((t) => ({
                type: "function" as const,
                function: {
                    name: t.name,
                    description: t.description,
                    parameters: t.parameters,
                },
            }));

            const response = (await client.chat.send({
                model,
                messages: orMessages,
                tools: orTools.length > 0 ? orTools : undefined,
                toolChoice: orTools.length > 0 ? "auto" : undefined,
                responseFormat: request.jsonSchema ? { type: "json_object" } : undefined,
            } as unknown as Parameters<typeof client.chat.send>[0])) as OpenRouterChatResponse;

            logInfo(`API call successful`, { tokens: response?.usage?.totalTokens });

            const choice = response.choices?.[0];
            if (!choice) throw new Error("Empty response from OpenRouter");
            const msg = choice.message;
            if (!msg) throw new Error("No message in response from OpenRouter");

            const toolCalls = msg.toolCalls?.map((tc) => ({
                id: tc.id,
                name: tc.function.name,
                argumentsJson: tc.function.arguments,
            }));

            return {
                content: msg.content ?? null,
                toolCalls: toolCalls && toolCalls.length > 0 ? toolCalls : undefined,
                finishReason: choice.finishReason ?? "stop",
            };
        };

        return runToolLoop({
            providerLabel: this.name,
            systemPrompt: systemPromptWithSchema,
            userPrompt: request.userPrompt,
            tools,
            toolRegistry: request.toolRegistry,
            llmCall,
            maxRetries: config.maxRetries,
            retryDelayMs: config.retryDelayMs,
            maxIterations,
            jsonMode: !!request.jsonSchema,
        });
    }
}
