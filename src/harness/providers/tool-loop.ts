import type { ToolRegistry } from "@tools/types";
import { executeRegistryTool } from "./tool-adapter.js";
import { sanitizeJsonText, logInfo, logError } from "../core/utils.js";
import { runWithOuterRetries, withApiRetries } from "./loop-retry.js";

export interface LoopTool {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
}

export interface LoopToolCall {
    id: string;
    name: string;
    argumentsJson: string;
}

export interface LoopMessage {
    role: "system" | "user" | "assistant" | "tool";
    content?: string;
    toolCalls?: LoopToolCall[];
    toolCallId?: string;
}

export interface LoopResponseChoice {
    content: string | null;
    toolCalls?: LoopToolCall[];
    finishReason: string;
}

export type LLMCall = (
    messages: LoopMessage[],
    tools: LoopTool[],
) => Promise<LoopResponseChoice>;

export interface ToolLoopOptions {
    providerLabel: string;
    systemPrompt: string;
    userPrompt: string;
    tools: LoopTool[];
    toolRegistry: ToolRegistry | null;
    llmCall: LLMCall;
    maxRetries: number;
    retryDelayMs: number;
    maxIterations: number;
    jsonMode: boolean;
}

export async function runToolLoop(opts: ToolLoopOptions): Promise<string> {
    const label = opts.providerLabel;

    return runWithOuterRetries(
        {
            providerLabel: label,
            maxRetries: opts.maxRetries,
            retryDelayMs: opts.retryDelayMs,
        },
        async () => {
            const messages: LoopMessage[] = [
                { role: "system", content: opts.systemPrompt },
                { role: "user", content: opts.userPrompt },
            ];

            for (let iteration = 1; iteration <= opts.maxIterations; iteration++) {
                logInfo(`Tool calling round ${iteration}/${opts.maxIterations}`);

                const choice = await withApiRetries(label, () =>
                    opts.llmCall(messages, opts.tools),
                );

                messages.push({
                    role: "assistant",
                    content: choice.content ?? undefined,
                    toolCalls: choice.toolCalls,
                });

                const toolCallCount = choice.toolCalls?.length || 0;
                logInfo("Response received", {
                    finishReason: choice.finishReason,
                    toolCallCount,
                });

                if (
                    choice.toolCalls &&
                    choice.toolCalls.length > 0 &&
                    opts.toolRegistry
                ) {
                    logInfo(`Processing ${choice.toolCalls.length} tool call(s)`);
                    for (const toolCall of choice.toolCalls) {
                        let toolArgs: Record<string, unknown>;
                        try {
                            toolArgs = JSON.parse(toolCall.argumentsJson) as Record<
                                string,
                                unknown
                            >;
                        } catch (parseError) {
                            const msg =
                                parseError instanceof Error
                                    ? parseError.message
                                    : String(parseError);
                            logError(
                                `Failed to parse args for ${toolCall.name}`,
                                parseError instanceof Error
                                    ? parseError
                                    : new Error(msg),
                                { argumentsJson: toolCall.argumentsJson },
                            );
                            messages.push({
                                role: "tool",
                                toolCallId: toolCall.id,
                                content: `Error: invalid tool arguments JSON for ${toolCall.name}: ${msg}. Re-issue the call with valid JSON arguments.`,
                            });
                            continue;
                        }
                        logInfo(`Calling tool ${toolCall.name}`, { args: toolArgs });
                        const toolResult = await executeRegistryTool(
                            opts.toolRegistry,
                            toolCall.name,
                            toolArgs,
                        );
                        const messageContent = toolResult.isError
                            ? JSON.stringify({ error: toolResult.text })
                            : toolResult.text;
                        if (toolResult.isError) {
                            logError(
                                `[tool error] ${toolCall.name}`,
                                new Error(toolResult.text),
                            );
                        } else {
                            logInfo(`Tool ${toolCall.name} completed`, {
                                responseLength: toolResult.text.length,
                                preview:
                                    toolResult.text.length > 2000
                                        ? `${toolResult.text.slice(0, 2000)}…`
                                        : toolResult.text,
                            });
                        }
                        messages.push({
                            role: "tool",
                            toolCallId: toolCall.id,
                            content: messageContent,
                        });
                    }
                    continue;
                }

                if (
                    choice.finishReason === "stop" ||
                    choice.finishReason === "length"
                ) {
                    if (!choice.content) {
                        throw new Error("Empty content in final response");
                    }
                    const sanitized = sanitizeJsonText(choice.content);
                    if (opts.jsonMode) {
                        try {
                            JSON.parse(sanitized);
                        } catch (parseError) {
                            const msg =
                                parseError instanceof Error
                                    ? parseError.message
                                    : String(parseError);
                            logError("JSON parse error", parseError, {
                                preview: sanitized.slice(0, 200),
                            });
                            throw new Error(`JSON Parse error: ${msg}`);
                        }
                    }
                    logInfo("Generation successful", { rounds: iteration });
                    return sanitized;
                }

                if (choice.finishReason === "tool_calls") {
                    logInfo(
                        "Finish reason is tool_calls but no tool calls found, continuing",
                    );
                    continue;
                }

                throw new Error(`Unexpected finish_reason: ${choice.finishReason}`);
            }

            throw new Error(
                `Maximum iterations (${opts.maxIterations}) reached without final response`,
            );
        },
    );
}
