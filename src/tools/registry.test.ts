import { describe, test, expect } from "bun:test";
import { z } from "zod";
import { InlineToolRegistry } from "./registry";
import type { ToolDefinition } from "./types";

const echoTool: ToolDefinition<{ a: number }, { doubled: number }> = {
    name: "echo",
    title: "Echo",
    description: "Doubles a number",
    schema: z.object({ a: z.number() }),
    handler: async ({ a }) => ({ doubled: a * 2 }),
};

const throwingTool: ToolDefinition<{}, never> = {
    name: "boom",
    title: "Boom",
    description: "Throws",
    schema: z.object({}),
    handler: async () => {
        throw new Error("kaboom");
    },
};

describe("InlineToolRegistry.register", () => {
    test("returns this for chaining", () => {
        const r = new InlineToolRegistry();
        expect(r.register(echoTool)).toBe(r);
    });

    test("throws on duplicate tool name", () => {
        const r = new InlineToolRegistry();
        r.register(echoTool);
        expect(() => r.register(echoTool)).toThrow("Tool already registered: echo");
    });

    test("has() and names() reflect registry state", () => {
        const r = new InlineToolRegistry();
        expect(r.has("echo")).toBe(false);
        r.register(echoTool);
        expect(r.has("echo")).toBe(true);
        expect(r.names()).toEqual(["echo"]);
    });
});

describe("InlineToolRegistry.callTool", () => {
    test("returns toError ToolCallResult for unknown tool (no throw)", async () => {
        const r = new InlineToolRegistry();
        const result = await r.callTool({ name: "missing" });
        expect(result.isError).toBe(true);
        expect(result.content[0]?.text).toContain("Unknown tool: missing");
    });

    test("rejects invalid args via safeParse — returns error, never throws", async () => {
        const r = new InlineToolRegistry().register(echoTool);
        const result = await r.callTool({ name: "echo", arguments: { a: "not-a-number" } });
        expect(result.isError).toBe(true);
        expect(result.content[0]?.text).toContain("Invalid arguments for echo");
    });

    test("captures handler throw as toError ToolCallResult", async () => {
        const r = new InlineToolRegistry().register(throwingTool);
        const result = await r.callTool({ name: "boom", arguments: {} });
        expect(result.isError).toBe(true);
        expect(result.content[0]?.text).toContain("boom failed: kaboom");
    });

    test("happy path returns serialized JSON text", async () => {
        const r = new InlineToolRegistry().register(echoTool);
        const result = await r.callTool({ name: "echo", arguments: { a: 21 } });
        expect(result.isError).toBeUndefined();
        expect(result.content[0]?.type).toBe("text");
        expect(JSON.parse(result.content[0]!.text)).toEqual({ doubled: 42 });
    });

    test("treats missing arguments as empty object via safeParse default", async () => {
        const r = new InlineToolRegistry();
        r.register({
            name: "noargs",
            title: "NoArgs",
            description: "",
            schema: z.object({}),
            handler: async () => ({ ok: true }),
        });
        const result = await r.callTool({ name: "noargs" });
        expect(result.isError).toBeUndefined();
        expect(JSON.parse(result.content[0]!.text)).toEqual({ ok: true });
    });
});

describe("InlineToolRegistry.listTools", () => {
    test("returns descriptors with JSON schema (no $schema, no $ref)", async () => {
        const r = new InlineToolRegistry().register(echoTool);
        const { tools } = await r.listTools();
        expect(tools).toHaveLength(1);
        const t = tools[0]!;
        expect(t.name).toBe("echo");
        expect(t.description).toBe("Doubles a number");
        expect(t.inputSchema).toBeDefined();
        expect((t.inputSchema as Record<string, unknown>).$schema).toBeUndefined();
    });

    test("descriptor cache returns identical object on repeat calls", async () => {
        const r = new InlineToolRegistry().register(echoTool);
        const a = await r.listTools();
        const b = await r.listTools();
        expect(a.tools[0]).toBe(b.tools[0]);
    });
});
