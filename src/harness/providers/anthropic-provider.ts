/**
 * @fileoverview Anthropic Claude provider built on @anthropic-ai/claude-agent-sdk.
 */

import {
    query,
    tool,
    createSdkMcpServer,
    type McpSdkServerConfigWithInstance,
    type SDKMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { z, type ZodTypeAny } from "zod";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import {
    LLMProvider,
    type GenerateRequest,
    type ProviderCapabilities,
} from "./base-provider.js";
import {
    logInfo,
    logError,
    sanitizeJsonText,
} from "../core/utils.js";
import { DEFAULT_GENERATION_CONFIG } from "../core/types.js";
import { runWithOuterRetries } from "./loop-retry.js";
import type { ToolRegistry, ToolDescriptor } from "@tools/types";

const MCP_SERVER_NAME = "tradgers";

// claude-agent-sdk's platform auto-detection picks the wrong variant on
// aarch64-glibc systems (chooses -musl). Resolve the binary explicitly from
// the installed optional dependency so we don't depend on its detection.
function resolveClaudeBinary(): string | undefined {
    const override = process.env.CLAUDE_CODE_EXECUTABLE;
    if (override && existsSync(override)) return override;

    const candidates: string[] = [];
    if (process.platform === "linux") {
        if (process.arch === "arm64") {
            candidates.push(
                "@anthropic-ai/claude-agent-sdk-linux-arm64",
                "@anthropic-ai/claude-agent-sdk-linux-arm64-musl",
            );
        } else if (process.arch === "x64") {
            candidates.push(
                "@anthropic-ai/claude-agent-sdk-linux-x64",
                "@anthropic-ai/claude-agent-sdk-linux-x64-musl",
            );
        }
    } else if (process.platform === "darwin") {
        candidates.push(
            process.arch === "arm64"
                ? "@anthropic-ai/claude-agent-sdk-darwin-arm64"
                : "@anthropic-ai/claude-agent-sdk-darwin-x64",
        );
    } else if (process.platform === "win32") {
        candidates.push(
            process.arch === "arm64"
                ? "@anthropic-ai/claude-agent-sdk-win32-arm64"
                : "@anthropic-ai/claude-agent-sdk-win32-x64",
        );
    }

    const binaryName = process.platform === "win32" ? "claude.exe" : "claude";
    const req = createRequire(import.meta.url);
    for (const pkg of candidates) {
        try {
            const pkgPath = req.resolve(`${pkg}/package.json`);
            const binary = join(dirname(pkgPath), binaryName);
            if (existsSync(binary)) return binary;
        } catch {
            // package not installed — try next
        }
    }
    return undefined;
}

const CLAUDE_BINARY_PATH = resolveClaudeBinary();

const REASONING_EFFORTS = ["low", "medium", "high", "max"] as const;
type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

function parseModelId(modelId: string): {
    baseModel: string;
    effort: ReasoningEffort | null;
} {
    for (const effort of REASONING_EFFORTS) {
        const suffix = `-${effort}`;
        if (modelId.endsWith(suffix)) {
            return { baseModel: modelId.slice(0, -suffix.length), effort };
        }
    }
    return { baseModel: modelId, effort: null };
}

// ─── JSON Schema → Zod ────────────────────────────────────────────────────────
//
// claude-agent-sdk's `tool()` helper takes a ZodRawShape and derives the
// JSON schema sent to Claude from it. Our ToolRegistry exposes JSON schemas
// (produced by zod-to-json-schema), so we go the other direction here.
// The conversion is narrow on purpose — only the shapes our registry emits.

type JsonSchema = Record<string, unknown>;

function jsonSchemaTypeToZod(schema: JsonSchema): ZodTypeAny {
    if (schema.enum && Array.isArray(schema.enum)) {
        const values = schema.enum as unknown[];
        const stringValues = values.filter(
            (v): v is string => typeof v === "string",
        );
        if (stringValues.length === values.length && stringValues.length > 0) {
            return z.enum(stringValues as [string, ...string[]]);
        }
        return z.union(
            values.map((v) =>
                z.literal(v as string | number | boolean),
            ) as unknown as [ZodTypeAny, ZodTypeAny, ...ZodTypeAny[]],
        );
    }

    if (Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf)) {
        const variants = (schema.anyOf ?? schema.oneOf) as JsonSchema[];
        const nullable = variants.some((v) => v.type === "null");
        const nonNull = variants.filter((v) => v.type !== "null");
        const built =
            nonNull.length === 1
                ? jsonSchemaTypeToZod(nonNull[0]!)
                : z.union(
                      nonNull.map((v) => jsonSchemaTypeToZod(v)) as [
                          ZodTypeAny,
                          ZodTypeAny,
                          ...ZodTypeAny[],
                      ],
                  );
        return nullable ? built.nullable() : built;
    }

    const rawType = schema.type;
    const type = Array.isArray(rawType)
        ? rawType.filter((t) => t !== "null")[0]
        : rawType;
    const nullable = Array.isArray(rawType) && rawType.includes("null");

    let zod: ZodTypeAny;
    switch (type) {
        case "string":
            zod = z.string();
            break;
        case "integer":
            zod = z.number().int();
            break;
        case "number":
            zod = z.number();
            break;
        case "boolean":
            zod = z.boolean();
            break;
        case "array": {
            const items = (schema.items as JsonSchema | undefined) ?? {};
            zod = z.array(jsonSchemaTypeToZod(items));
            break;
        }
        case "object": {
            const shape = buildShape(schema);
            zod = z.object(shape);
            break;
        }
        case "null":
            zod = z.null();
            break;
        default:
            zod = z.any();
    }

    if (typeof schema.description === "string") {
        zod = zod.describe(schema.description);
    }
    return nullable ? zod.nullable() : zod;
}

function buildShape(schema: JsonSchema): Record<string, ZodTypeAny> {
    const properties = (schema.properties as Record<string, JsonSchema>) ?? {};
    const required = new Set(
        Array.isArray(schema.required) ? (schema.required as string[]) : [],
    );
    const shape: Record<string, ZodTypeAny> = {};
    for (const [key, propSchema] of Object.entries(properties)) {
        let zod = jsonSchemaTypeToZod(propSchema);
        if (!required.has(key)) zod = zod.optional();
        shape[key] = zod;
    }
    return shape;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export class AnthropicProvider extends LLMProvider {
    readonly name = "anthropic";
    readonly model: string;
    readonly capabilities: ProviderCapabilities = {
        structuredOutput: "none",
        toolCalling: true,
        canCombineToolsAndSchema: false,
        supportsThinking: true,
        promptCaching: true,
    };

    private readonly apiKey: string;
    private readonly baseModel: string;
    private readonly effort: ReasoningEffort | null;

    constructor(apiKey: string, model: string) {
        super();
        this.apiKey = apiKey;
        this.model = model;
        const { baseModel, effort } = parseModelId(model);
        this.baseModel = baseModel;
        this.effort = effort;
    }

    private buildMcpServer(
        descriptors: ToolDescriptor[],
        registry: ToolRegistry,
    ): McpSdkServerConfigWithInstance {
        const tools = descriptors.map((descriptor) => {
            const shape = buildShape(descriptor.inputSchema);
            return tool(
                descriptor.name,
                descriptor.description,
                shape,
                async (args) => {
                    logInfo(`Calling tool ${descriptor.name}`);
                    const result = await registry.callTool({
                        name: descriptor.name,
                        arguments: args as Record<string, unknown>,
                    });
                    const text = result.content
                        .filter((c) => c.type === "text")
                        .map((c) => c.text)
                        .join("\n");
                    if (result.isError) {
                        logError(
                            `[tool error] ${descriptor.name}`,
                            new Error(text),
                        );
                    } else {
                        logInfo(`Tool ${descriptor.name} completed`, {
                            responseLength: text.length,
                            preview:
                                text.length > 2000
                                    ? `${text.slice(0, 2000)}…`
                                    : text,
                        });
                    }
                    return {
                        content: [{ type: "text", text }],
                        isError: result.isError ?? false,
                    };
                },
            );
        });
        return createSdkMcpServer({
            name: MCP_SERVER_NAME,
            version: "1.0.0",
            tools,
        });
    }

    private async drainQuery(
        prompt: string,
        systemPrompt: string,
        maxTurns: number,
        mcpServers?: Record<string, McpSdkServerConfigWithInstance>,
        allowedTools?: string[],
    ): Promise<string> {
        // claude-agent-sdk reads ANTHROPIC_API_KEY from env when spawning the
        // underlying CLI. Inject it for the duration of this call without
        // mutating outer env beyond the scoped restore.
        const previousKey = process.env.ANTHROPIC_API_KEY;
        process.env.ANTHROPIC_API_KEY = this.apiKey;

        try {
            const stream = query({
                prompt,
                options: {
                    model: this.baseModel,
                    systemPrompt,
                    maxTurns,
                    permissionMode: "bypassPermissions",
                    // settingSources omitted (defaults to none) so we don't
                    // inherit Claude Code's user/project config.
                    settingSources: [],
                    ...(CLAUDE_BINARY_PATH
                        ? { pathToClaudeCodeExecutable: CLAUDE_BINARY_PATH }
                        : {}),
                    ...(mcpServers ? { mcpServers } : {}),
                    ...(allowedTools ? { allowedTools } : {}),
                    ...(this.effort ? { effort: this.effort } : {}),
                },
            });

            let finalText = "";
            for await (const message of stream as AsyncIterable<SDKMessage>) {
                if (message.type === "assistant") {
                    for (const block of message.message.content) {
                        if (block.type === "text") {
                            // Latest assistant text becomes the final answer
                            // when no tool_use follows.
                            finalText = block.text;
                        }
                    }
                } else if (message.type === "result") {
                    if (message.subtype === "success") {
                        if (
                            typeof message.result === "string" &&
                            message.result.length > 0
                        ) {
                            return message.result;
                        }
                    } else {
                        const errs = message.errors?.join("; ") ?? "unknown";
                        throw new Error(
                            `Claude session ended (${message.subtype}): ${errs}`,
                        );
                    }
                }
            }

            if (!finalText) {
                throw new Error("Empty response from Claude");
            }
            return finalText;
        } finally {
            if (previousKey === undefined) {
                delete process.env.ANTHROPIC_API_KEY;
            } else {
                process.env.ANTHROPIC_API_KEY = previousKey;
            }
        }
    }

    async generateWithRetry(request: GenerateRequest): Promise<string> {
        const config = request.config || DEFAULT_GENERATION_CONFIG;
        const maxTurns = config.maxToolCallRounds || 20;

        // Combine system + user prompt. claude-agent-sdk's `prompt` is the
        // initial user turn; the systemPrompt option fills the system slot.
        const userPrompt = request.userPrompt;
        const systemPrompt = request.jsonSchema
            ? `${request.systemPrompt}\n\nReturn ONLY a JSON object matching the requested schema. No markdown fences, no commentary.`
            : request.systemPrompt;

        let mcpServers: Record<string, McpSdkServerConfigWithInstance> | undefined;
        let allowedTools: string[] | undefined;
        if (request.toolRegistry) {
            const { tools } = await request.toolRegistry.listTools();
            const filtered = request.allowedTools
                ? tools.filter((t) => request.allowedTools!.includes(t.name))
                : tools;
            logInfo(`Loaded ${filtered.length} tools for Claude`, {
                filtered: !!request.allowedTools,
            });
            mcpServers = {
                [MCP_SERVER_NAME]: this.buildMcpServer(
                    filtered,
                    request.toolRegistry,
                ),
            };
            allowedTools = filtered.map(
                (t) => `mcp__${MCP_SERVER_NAME}__${t.name}`,
            );
        }

        return runWithOuterRetries(
            {
                providerLabel: this.name,
                maxRetries: config.maxRetries,
                retryDelayMs: config.retryDelayMs,
            },
            async () => {
                const text = await this.drainQuery(
                    userPrompt,
                    systemPrompt,
                    maxTurns,
                    mcpServers,
                    allowedTools,
                );
                const sanitized = sanitizeJsonText(text);
                if (request.jsonSchema) {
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
                return sanitized;
            },
        );
    }
}
