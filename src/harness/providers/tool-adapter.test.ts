import { describe, test, expect } from "bun:test";
import { executeRegistryTool } from "./tool-adapter";
import { makeMockRegistry } from "../agents/test-utils";
import type { ToolRegistry } from "@tools/types";

describe("executeRegistryTool", () => {
    test("returns isError=false and concatenated text on success", async () => {
        const registry = makeMockRegistry({
            handlers: { ping: async () => ({ pong: 1 }) },
        });
        const result = await executeRegistryTool(registry, "ping", {});
        expect(result.isError).toBe(false);
        expect(JSON.parse(result.text)).toEqual({ pong: 1 });
    });

    test("propagates isError=true from registry", async () => {
        const registry = makeMockRegistry({
            handlers: { ping: async () => "tool blew up" },
            isError: { ping: true },
        });
        const result = await executeRegistryTool(registry, "ping", {});
        expect(result.isError).toBe(true);
        expect(result.text).toBe("tool blew up");
    });

    test("converts thrown registry exception to isError=true", async () => {
        const throwing: ToolRegistry = {
            callTool: async () => {
                throw new Error("registry exploded");
            },
            listTools: async () => ({ tools: [] }),
            has: () => false,
            names: () => [],
        };
        const result = await executeRegistryTool(throwing, "ping", {});
        expect(result.isError).toBe(true);
        expect(result.text).toBe("registry exploded");
    });

    test("joins multiple text content entries with newline", async () => {
        const multi: ToolRegistry = {
            callTool: async () => ({
                content: [
                    { type: "text", text: "line 1" },
                    { type: "text", text: "line 2" },
                ],
            }),
            listTools: async () => ({ tools: [] }),
            has: () => false,
            names: () => [],
        };
        const result = await executeRegistryTool(multi, "any", {});
        expect(result.isError).toBe(false);
        expect(result.text).toBe("line 1\nline 2");
    });
});
