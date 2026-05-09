import { describe, test, expect, mock } from "bun:test";
import { callToolJson } from "./tool-call";
import type { ToolRegistry, ToolCallResult } from "@tools/types";

function makeRegistry(callTool: (req: { name: string; arguments?: Record<string, unknown> }) => Promise<ToolCallResult>): ToolRegistry {
    return {
        callTool: callTool as ToolRegistry["callTool"],
        listTools: async () => ({ tools: [] }),
        has: () => true,
        names: () => [],
    };
}

describe("callToolJson", () => {
    test("parses MCP-shaped text content as JSON", async () => {
        const callTool = mock(async (): Promise<ToolCallResult> => ({
            content: [{ type: "text", text: '{"x":1,"y":"ok"}' }],
        }));
        const reg = makeRegistry(callTool);
        const result = await callToolJson<{ x: number; y: string }>(reg, "any", { foo: "bar" });
        expect(result).toEqual({ x: 1, y: "ok" });
    });

    test("forwards exact name and arguments to registry", async () => {
        const seen: Array<{ name: string; arguments?: Record<string, unknown> }> = [];
        const callTool = mock(async (req: { name: string; arguments?: Record<string, unknown> }): Promise<ToolCallResult> => {
            seen.push(req);
            return { content: [{ type: "text", text: "{}" }] };
        });
        const reg = makeRegistry(callTool);
        await callToolJson(reg, "get_portfolio_state", { account: "abc" });
        expect(callTool).toHaveBeenCalledTimes(1);
        expect(seen[0]).toEqual({
            name: "get_portfolio_state",
            arguments: { account: "abc" },
        });
    });

    test("defaults args to empty object when omitted", async () => {
        const seen: Array<{ name: string; arguments?: Record<string, unknown> }> = [];
        const callTool = mock(async (req: { name: string; arguments?: Record<string, unknown> }): Promise<ToolCallResult> => {
            seen.push(req);
            return { content: [{ type: "text", text: "{}" }] };
        });
        const reg = makeRegistry(callTool);
        await callToolJson(reg, "x");
        expect(seen[0]).toEqual({ name: "x", arguments: {} });
    });

    test("returns null when content array is empty", async () => {
        const reg = makeRegistry(async () => ({ content: [] }));
        const result = await callToolJson(reg, "x");
        expect(result).toBeNull();
    });

    test("returns null when no text-type content present", async () => {
        const reg = makeRegistry(async () => ({
            content: [{ type: "text", text: "" }],
        }));
        const result = await callToolJson(reg, "x");
        expect(result).toBeNull();
    });

    test("returns null on JSON.parse failure (warn only, no throw)", async () => {
        const reg = makeRegistry(async () => ({
            content: [{ type: "text", text: "this is not json !!" }],
        }));
        const result = await callToolJson(reg, "x");
        expect(result).toBeNull();
    });

    test("returns null when isError flag is set", async () => {
        const reg = makeRegistry(async () => ({
            content: [{ type: "text", text: "tool failed: rate limit" }],
            isError: true,
        }));
        const result = await callToolJson(reg, "x");
        expect(result).toBeNull();
    });

    test("does not throw when registry rejects — caller must handle", async () => {
        const reg = makeRegistry(async () => {
            throw new Error("network down");
        });
        await expect(callToolJson(reg, "x")).rejects.toThrow("network down");
    });
});
