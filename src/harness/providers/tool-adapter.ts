/**
 * @fileoverview Tool adapter — converts the inline ToolRegistry into the
 * OpenAI-compatible `ChatCompletionTool[]` shape and executes tools through
 * the registry. Shared by every OpenAI-compatible provider
 * (OpenAI/DeepSeek/GLM/XAI/OpenRouter/AI-Gateway).
 */

import type { ChatCompletionTool } from "openai/resources/chat/completions";
import type { ToolRegistry } from "@tools/types";
import { logError } from "../core/utils";

export async function registryToolsToOpenAI(
    registry: ToolRegistry
): Promise<ChatCompletionTool[]> {
    const { tools } = await registry.listTools();
    return tools.map((tool) => ({
        type: "function" as const,
        function: {
            name: tool.name,
            description: tool.description ?? "",
            parameters: (tool.inputSchema ?? {
                type: "object",
                properties: {},
            }) as Record<string, unknown>,
        },
    }));
}

export interface ToolExecutionResult {
    text: string;
    isError: boolean;
}

export async function executeRegistryTool(
    registry: ToolRegistry,
    toolName: string,
    toolArgs: Record<string, unknown>
): Promise<ToolExecutionResult> {
    try {
        const result = await registry.callTool({
            name: toolName,
            arguments: toolArgs,
        });

        const isError = result.isError === true;
        const text = Array.isArray(result.content)
            ? result.content
                  .filter((c) => c.type === "text")
                  .map((c) => c.text)
                  .join("\n")
            : JSON.stringify(result);

        return { text, isError };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        logError(`Tool ${toolName} failed`, error);
        return { text: message, isError: true };
    }
}
