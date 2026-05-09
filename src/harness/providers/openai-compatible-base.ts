import OpenAI from "openai";
import type {
    ChatCompletionMessageParam,
    ChatCompletionTool,
} from "openai/resources/chat/completions";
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
    type LoopTool,
    type LoopMessage,
    type LoopResponseChoice,
} from "./tool-loop.js";

export interface OpenAICompatConfig {
    name: string;
    baseURL?: string;
    tokenField: "max_completion_tokens" | "max_tokens";
    capabilities: ProviderCapabilities;
    extraBodyParams?: Record<string, unknown>;
    jsonModeMaxTokens?: number;
}

type ResponseFormat =
    | {
          type: "json_schema";
          json_schema: {
              name: string;
              strict: boolean;
              schema: Record<string, unknown>;
          };
      }
    | { type: "json_object" }
    | undefined;

function buildResponseFormat(
    capabilities: ProviderCapabilities,
    jsonSchema: Record<string, unknown> | undefined,
    schemaName: string | undefined,
    toolsActive: boolean,
): ResponseFormat {
    if (!jsonSchema) return undefined;
    const mode = capabilities.structuredOutput;
    if (mode === "none") return undefined;
    if (toolsActive && !capabilities.canCombineToolsAndSchema) return undefined;

    if (mode === "json_schema_strict") {
        return {
            type: "json_schema",
            json_schema: {
                name: schemaName || "structured_output",
                strict: true,
                schema: jsonSchema,
            },
        };
    }
    return { type: "json_object" };
}

export abstract class OpenAICompatibleProvider extends LLMProvider {
    readonly name: string;
    readonly model: string;
    readonly capabilities: ProviderCapabilities;
    protected readonly client: OpenAI;
    protected readonly cfg: OpenAICompatConfig;

    constructor(apiKey: string, model: string, cfg: OpenAICompatConfig) {
        super();
        this.name = cfg.name;
        this.model = model;
        this.capabilities = cfg.capabilities;
        this.cfg = cfg;
        this.client = new OpenAI({ apiKey, baseURL: cfg.baseURL });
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
        const capabilities = this.capabilities;
        const tokenField = this.cfg.tokenField;
        const jsonModeTokens = this.cfg.jsonModeMaxTokens ?? 32000;
        const extra = this.cfg.extraBodyParams;

        const llmCall = async (
            messages: LoopMessage[],
            loopTools: LoopTool[],
        ): Promise<LoopResponseChoice> => {
            const openaiTools: ChatCompletionTool[] = loopTools.map((t) => ({
                type: "function",
                function: {
                    name: t.name,
                    description: t.description,
                    parameters: t.parameters,
                },
            }));

            const openaiMessages: ChatCompletionMessageParam[] = messages.map(
                (m): ChatCompletionMessageParam => {
                    if (m.role === "assistant") {
                        return {
                            role: "assistant",
                            content: m.content ?? null,
                            tool_calls: m.toolCalls?.map((tc) => ({
                                id: tc.id,
                                type: "function" as const,
                                function: {
                                    name: tc.name,
                                    arguments: tc.argumentsJson,
                                },
                            })),
                        };
                    }
                    if (m.role === "tool") {
                        return {
                            role: "tool",
                            tool_call_id: m.toolCallId ?? "",
                            content: m.content ?? "",
                        };
                    }
                    if (m.role === "system") {
                        return { role: "system", content: m.content ?? "" };
                    }
                    return { role: "user", content: m.content ?? "" };
                },
            );

            const responseFormat = buildResponseFormat(
                capabilities,
                request.jsonSchema,
                request.schemaName,
                openaiTools.length > 0,
            );

            const body: Record<string, unknown> = {
                model,
                messages: openaiMessages,
                tools: openaiTools.length > 0 ? openaiTools : undefined,
                tool_choice: openaiTools.length > 0 ? "auto" : undefined,
                response_format: responseFormat,
                ...(extra ?? {}),
            };
            if (request.jsonSchema) {
                body[tokenField] = jsonModeTokens;
            }

            const response = await client.chat.completions.create(
                body as unknown as Parameters<
                    typeof client.chat.completions.create
                >[0],
            );
            const completion = response as OpenAI.Chat.Completions.ChatCompletion;
            logInfo(`API call successful`, {
                tokens: completion.usage?.total_tokens,
            });

            const choice = completion.choices?.[0];
            if (!choice) throw new Error("Empty response");

            const msg = choice.message;
            const toolCalls = msg.tool_calls
                ?.map((tc) => {
                    if (tc.type !== "function") return null;
                    return {
                        id: tc.id,
                        name: tc.function.name,
                        argumentsJson: tc.function.arguments,
                    };
                })
                .filter((x): x is NonNullable<typeof x> => x !== null);

            return {
                content: msg.content ?? null,
                toolCalls: toolCalls && toolCalls.length > 0 ? toolCalls : undefined,
                finishReason: choice.finish_reason ?? "stop",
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
