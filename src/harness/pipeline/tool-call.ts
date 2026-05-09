import type { ToolCallResult, ToolRegistry } from "@tools/types";
import { logWarn } from "../core/utils.js";

function getToolText(result: ToolCallResult): string | null {
    if (!Array.isArray(result.content) || result.content.length === 0) {
        return null;
    }
    const textContent = result.content.find((entry) => entry.type === "text");
    return textContent?.text ?? null;
}

export async function callToolJson<T>(
    toolRegistry: ToolRegistry,
    name: string,
    args: Record<string, unknown> = {},
): Promise<T | null> {
    const result = await toolRegistry.callTool({ name, arguments: args });
    const rawText = getToolText(result);

    if (result.isError) {
        logWarn(`Inline tool returned error`, { tool: name, error: rawText ?? "Unknown tool error" });
        return null;
    }

    if (!rawText) {
        logWarn(`Inline tool returned empty content`, { tool: name });
        return null;
    }

    try {
        return JSON.parse(rawText) as T;
    } catch (error) {
        logWarn(`Failed to parse inline tool response`, {
            tool: name,
            error: error instanceof Error ? error.message : String(error),
            preview: rawText.slice(0, 400),
        });
        return null;
    }
}
