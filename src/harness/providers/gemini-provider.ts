import {
    GoogleGenAI,
    FunctionCallingConfigMode,
    ThinkingLevel,
    type Content,
    type FunctionDeclaration,
    type Part,
} from "@google/genai";
import {
    LLMProvider,
    type GenerateRequest,
    type ProviderCapabilities,
} from "./base-provider.js";
import {
    sleep,
    logInfo,
    logError,
    sanitizeJsonText,
    withTimeout,
} from "../core/utils.js";
import { DEFAULT_GENERATION_CONFIG } from "../core/types.js";
import { executeRegistryTool } from "./tool-adapter.js";
import { runWithOuterRetries, withApiRetries } from "./loop-retry.js";
import type { ToolRegistry } from "@tools/types";

interface CachedContent {
    name: string;
    model: string;
    expireTime: Date;
}

export class GeminiProvider extends LLMProvider {
    readonly name = "gemini";
    readonly model: string;
    readonly capabilities: ProviderCapabilities = {
        structuredOutput: "json_schema_strict",
        toolCalling: true,
        canCombineToolsAndSchema: false,
        supportsThinking: true,
        promptCaching: true,
    };
    private ai: GoogleGenAI;
    private promptCache: Map<string, CachedContent> = new Map();
    private readonly CACHE_TTL_MINUTES = 60;

    constructor(apiKey: string, model: string) {
        super();
        this.model = model;
        this.ai = new GoogleGenAI({ apiKey });
    }

    private getCacheKey(systemPrompt: string): string {
        let hash = 0;
        for (let i = 0; i < systemPrompt.length; i++) {
            const char = systemPrompt.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return `cache_${this.model}_${hash}`;
    }

    private async getOrCreateCache(systemPrompt: string): Promise<string | null> {
        const cacheKey = this.getCacheKey(systemPrompt);

        const cached = this.promptCache.get(cacheKey);
        if (cached && cached.expireTime > new Date()) {
            logInfo("Using cached system prompt", { cacheKey, model: this.model });
            return cached.name;
        }

        try {
            logInfo("Creating context cache for system prompt", { model: this.model });

            const cache = await this.ai.caches.create({
                model: this.model,
                config: {
                    contents: [{
                        role: "user",
                        parts: [{ text: "You are initialized with the following system instructions." }]
                    }],
                    systemInstruction: systemPrompt,
                    ttl: `${this.CACHE_TTL_MINUTES * 60}s`,
                    displayName: cacheKey,
                },
            });

            if (cache.name) {
                const expireTime = new Date();
                expireTime.setMinutes(expireTime.getMinutes() + this.CACHE_TTL_MINUTES);

                this.promptCache.set(cacheKey, {
                    name: cache.name,
                    model: this.model,
                    expireTime,
                });

                logInfo("Context cache created", { cacheName: cache.name, ttlMinutes: this.CACHE_TTL_MINUTES });
                return cache.name;
            }
        } catch (error) {
            logInfo("Context caching not available, using standard generation", {
                error: error instanceof Error ? error.message : String(error)
            });
        }

        return null;
    }

    private async buildFunctionDeclarations(
        registry: ToolRegistry,
        allowedTools?: string[],
    ): Promise<FunctionDeclaration[]> {
        const { tools } = await registry.listTools();
        const filtered = allowedTools
            ? tools.filter((t) => allowedTools.includes(t.name))
            : tools;
        return filtered.map((t) => ({
            name: t.name,
            description: t.description ?? "",
            parametersJsonSchema: t.inputSchema ?? {
                type: "object",
                properties: {},
            },
        }));
    }

    private parseToolResponse(raw: string): Record<string, unknown> {
        try {
            const parsed = JSON.parse(raw) as unknown;
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                return parsed as Record<string, unknown>;
            }
            return { output: parsed };
        } catch {
            return { output: raw };
        }
    }

    private async callGenerateContent(
        params: Record<string, unknown>,
        timeoutMs: number,
    ) {
        const promise = this.ai.models.generateContent(
            params as unknown as Parameters<typeof this.ai.models.generateContent>[0],
        );
        return withTimeout(promise, timeoutMs, `${this.name} generation`);
    }

    private async generateWithToolLoop(
        request: GenerateRequest,
        registry: ToolRegistry,
    ): Promise<string> {
        const config = request.config || DEFAULT_GENERATION_CONFIG;
        const maxIterations = config.maxToolCallRounds || 20;
        const functionDeclarations = await this.buildFunctionDeclarations(
            registry,
            request.allowedTools,
        );
        logInfo(`Loaded ${functionDeclarations.length} tools for Gemini`, {
            filtered: !!request.allowedTools,
        });

        return runWithOuterRetries(
            {
                providerLabel: this.name,
                maxRetries: config.maxRetries,
                retryDelayMs: config.retryDelayMs,
            },
            async () => {
                const contents: Content[] = [
                    { role: "user", parts: [{ text: request.userPrompt }] },
                ];

                for (let iteration = 1; iteration <= maxIterations; iteration++) {
                    logInfo(`Tool calling round ${iteration}/${maxIterations}`);

                    const generateParams: Record<string, unknown> = {
                        model: this.model,
                        contents,
                        config: {
                            systemInstruction: request.systemPrompt,
                            tools: [{ functionDeclarations }],
                            toolConfig: {
                                functionCallingConfig: {
                                    mode: FunctionCallingConfigMode.AUTO,
                                },
                            },
                            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
                        },
                    };

                    const response = await withApiRetries(this.name, () =>
                        this.callGenerateContent(generateParams, config.timeoutMs),
                    );

                    const candidate = response.candidates?.[0];
                    const modelParts: Part[] = candidate?.content?.parts ?? [];
                    const functionCalls = response.functionCalls ?? [];

                    logInfo("Response received", {
                        finishReason: candidate?.finishReason,
                        toolCallCount: functionCalls.length,
                    });

                    if (functionCalls.length > 0) {
                        contents.push({
                            role: "model",
                            parts: modelParts.length > 0
                                ? modelParts
                                : functionCalls.map((fc) => ({ functionCall: fc })),
                        });

                        const responseParts: Part[] = [];
                        for (const fc of functionCalls) {
                            const name = fc.name ?? "";
                            const args = (fc.args ?? {}) as Record<string, unknown>;
                            logInfo(`Calling tool ${name}`);
                            const toolResult = await executeRegistryTool(registry, name, args);
                            const responsePayload = toolResult.isError
                                ? { error: toolResult.text }
                                : this.parseToolResponse(toolResult.text);
                            if (toolResult.isError) {
                                logError(
                                    `[tool error] ${name}`,
                                    new Error(toolResult.text),
                                );
                            } else {
                                logInfo(`Tool ${name} completed`, {
                                    responseLength: toolResult.text.length,
                                    preview:
                                        toolResult.text.length > 2000
                                            ? `${toolResult.text.slice(0, 2000)}…`
                                            : toolResult.text,
                                });
                            }
                            responseParts.push({
                                functionResponse: {
                                    id: fc.id,
                                    name,
                                    response: responsePayload,
                                },
                            });
                        }

                        contents.push({ role: "user", parts: responseParts });
                        continue;
                    }

                    const text = response.text;
                    if (!text) {
                        throw new Error("Empty response from Gemini");
                    }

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
                    logInfo("Generation successful", { rounds: iteration });
                    return sanitized;
                }

                throw new Error(
                    `Maximum iterations (${maxIterations}) reached without final response`,
                );
            },
        );
    }

    private async generateWithoutTools(request: GenerateRequest): Promise<string> {
        const config = request.config || DEFAULT_GENERATION_CONFIG;
        const cacheName = await this.getOrCreateCache(request.systemPrompt);
        let lastError: Error | null = null;

        for (let attempt = 1; attempt <= config.maxRetries; attempt++) {
            try {
                logInfo(`Generating content (attempt ${attempt}/${config.maxRetries})`, {
                    model: this.model,
                });

                const thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };

                const generateParams: Record<string, unknown> = cacheName
                    ? {
                        model: this.model,
                        contents: request.userPrompt,
                        config: {
                            cachedContent: cacheName,
                            thinkingConfig,
                            ...(request.jsonSchema ? {
                                responseMimeType: "application/json",
                                responseSchema: request.jsonSchema,
                            } : {}),
                        },
                    }
                    : {
                        model: this.model,
                        contents: request.userPrompt,
                        config: {
                            systemInstruction: request.systemPrompt,
                            thinkingConfig,
                            ...(request.jsonSchema ? {
                                responseMimeType: "application/json",
                                responseSchema: request.jsonSchema,
                            } : {}),
                        },
                    };

                const response = await this.callGenerateContent(generateParams, config.timeoutMs);

                if (!response.text) {
                    throw new Error("Empty response from Gemini");
                }

                logInfo("Content generation successful", { model: this.model });
                return sanitizeJsonText(response.text);
            } catch (error) {
                lastError = error instanceof Error ? error : new Error(String(error));
                logError(`Generation attempt ${attempt} failed`, lastError);

                if (cacheName && lastError.message.includes("cache")) {
                    const cacheKey = this.getCacheKey(request.systemPrompt);
                    this.promptCache.delete(cacheKey);
                    logInfo("Invalidated cache due to error, will retry without cache");
                }

                if (attempt < config.maxRetries) {
                    const delay = config.retryDelayMs * attempt;
                    logInfo(`Waiting ${delay / 1000}s before retry`);
                    await sleep(delay);
                }
            }
        }

        throw lastError || new Error("Failed to generate content");
    }

    async generateWithRetry(request: GenerateRequest): Promise<string> {
        if (request.toolRegistry) {
            return this.generateWithToolLoop(request, request.toolRegistry);
        }
        return this.generateWithoutTools(request);
    }

    async clearCache(): Promise<void> {
        for (const [, cached] of this.promptCache.entries()) {
            try {
                await this.ai.caches.delete({ name: cached.name });
                logInfo("Deleted cache", { cacheName: cached.name });
            } catch (error) {
                logError("Failed to delete cache", error);
            }
        }
        this.promptCache.clear();
    }
}
