import { describe, test, expect } from "bun:test";
import { runToolLoop, type LLMCall, type LoopMessage, type LoopResponseChoice } from "./tool-loop";
import { makeMockRegistry } from "../agents/test-utils";

function scriptedLLM(responses: LoopResponseChoice[]): { call: LLMCall; seen: LoopMessage[][] } {
    const seen: LoopMessage[][] = [];
    let i = 0;
    const call: LLMCall = async (messages) => {
        seen.push(messages.map((m) => ({ ...m })));
        const next = responses[i++];
        if (!next) throw new Error("scriptedLLM: out of responses");
        return next;
    };
    return { call, seen };
}

describe("runToolLoop isError handling", () => {
    test("wraps tool error result as JSON {error} for OpenAI tool message", async () => {
        const registry = makeMockRegistry({
            handlers: { broken: async () => "kaboom" },
            isError: { broken: true },
        });

        const { call, seen } = scriptedLLM([
            {
                content: null,
                toolCalls: [
                    { id: "call_1", name: "broken", argumentsJson: "{}" },
                ],
                finishReason: "tool_calls",
            },
            {
                content: '{"ok":true}',
                finishReason: "stop",
            },
        ]);

        const out = await runToolLoop({
            providerLabel: "test",
            systemPrompt: "sys",
            userPrompt: "user",
            tools: [{ name: "broken", description: "", parameters: {} }],
            toolRegistry: registry,
            llmCall: call,
            maxRetries: 1,
            retryDelayMs: 0,
            maxIterations: 4,
            jsonMode: true,
        });

        expect(out).toBe('{"ok":true}');

        const secondCallMessages = seen[1]!;
        const toolMessage = secondCallMessages.find((m) => m.role === "tool");
        expect(toolMessage).toBeDefined();
        expect(toolMessage!.toolCallId).toBe("call_1");
        const parsed = JSON.parse(toolMessage!.content!);
        expect(parsed).toEqual({ error: "kaboom" });
    });

    test("passes plain text content when tool succeeds", async () => {
        const registry = makeMockRegistry({
            handlers: { ok: async () => ({ data: 1 }) },
        });

        const { call, seen } = scriptedLLM([
            {
                content: null,
                toolCalls: [{ id: "c1", name: "ok", argumentsJson: "{}" }],
                finishReason: "tool_calls",
            },
            { content: '{"done":true}', finishReason: "stop" },
        ]);

        await runToolLoop({
            providerLabel: "test",
            systemPrompt: "sys",
            userPrompt: "user",
            tools: [{ name: "ok", description: "", parameters: {} }],
            toolRegistry: registry,
            llmCall: call,
            maxRetries: 1,
            retryDelayMs: 0,
            maxIterations: 4,
            jsonMode: true,
        });

        const toolMessage = seen[1]!.find((m) => m.role === "tool");
        expect(toolMessage).toBeDefined();
        const parsed = JSON.parse(toolMessage!.content!);
        expect(parsed).toEqual({ data: 1 });
    });
});
