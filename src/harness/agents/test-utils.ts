import { mock } from "bun:test";
import {
    LLMProvider,
    type GenerateRequest,
    type ProviderCapabilities,
} from "../providers/base-provider";
import type {
    ToolRegistry,
    ToolCallResult,
    CallToolRequest,
} from "@tools/types";

export class FakeProvider extends LLMProvider {
    readonly name = "fake";
    readonly model = "fake-1";
    readonly capabilities: ProviderCapabilities = {
        structuredOutput: "json_object",
        toolCalling: false,
        canCombineToolsAndSchema: false,
        supportsThinking: false,
        promptCaching: false,
    };

    public requests: GenerateRequest[] = [];

    constructor(public responses: string[]) {
        super();
    }

    generateWithRetry = mock(async (req: GenerateRequest): Promise<string> => {
        this.requests.push(req);
        const next = this.responses.shift();
        if (next === undefined) throw new Error("FakeProvider: out of canned responses");
        return next;
    });
}

export const stubRegistry: ToolRegistry = {
    callTool: async () => ({ content: [] }),
    listTools: async () => ({ tools: [] }),
    has: () => false,
    names: () => [],
};

type ToolHandler = (
    args: Record<string, unknown> | undefined,
) => unknown | Promise<unknown>;

export interface MockRegistryOptions {
    handlers?: Record<string, ToolHandler>;
    isError?: Record<string, boolean>;
}

export function makeMockRegistry(options: MockRegistryOptions = {}): ToolRegistry {
    const { handlers = {}, isError = {} } = options;
    return {
        async callTool(request: CallToolRequest): Promise<ToolCallResult> {
            const handler = handlers[request.name];
            if (!handler) {
                return { content: [], isError: false };
            }
            const value = await handler(request.arguments);
            const text = typeof value === "string" ? value : JSON.stringify(value);
            return {
                content: [{ type: "text", text }],
                isError: isError[request.name] ?? false,
            };
        },
        async listTools() {
            return {
                tools: Object.keys(handlers).map((name) => ({
                    name,
                    description: name,
                    inputSchema: {},
                })),
            };
        },
        has(name) {
            return name in handlers;
        },
        names() {
            return Object.keys(handlers);
        },
    };
}
