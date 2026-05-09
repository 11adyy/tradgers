import * as fs from "fs";
import * as path from "path";
import type { ZodType } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import type { LLMProvider } from "../providers/base-provider.js";
import type { ToolRegistry } from "@tools/types";
import { createBatches, logInfo, logError, logWarn, DEFAULT_BATCH_SIZE, getESTTimestamp, repairTruncatedJson } from "../core/utils.js";
import { DEFAULT_GENERATION_CONFIG, type GenerationConfig, type AgentContext, type AgentResult } from "../core/types.js";

const MAX_BATCH_RETRIES = 3;

export abstract class BaseAgent {
    protected provider: LLMProvider;
    protected toolRegistry: ToolRegistry;
    protected promptsDir: string;

    constructor(
        provider: LLMProvider,
        toolRegistry: ToolRegistry,
        promptsDir: string = "../prompts"
    ) {
        this.provider = provider;
        this.toolRegistry = toolRegistry;
        this.promptsDir = promptsDir;
    }

    abstract get name(): string;
    abstract getZodSchema(): ZodType;
    abstract getSchemaName(): string;
    abstract getSystemPromptFile(): string;
    abstract getAllowedTools(): string[];
    abstract buildUserPrompt(context: AgentContext): string;
    abstract parseResponse(rawResponse: string): unknown;

    protected getGenerationConfig(): GenerationConfig {
        return DEFAULT_GENERATION_CONFIG;
    }

    protected getJsonSchema(): Record<string, unknown> {
        const zodSchema = this.getZodSchema();
        const jsonSchema = zodToJsonSchema(zodSchema, { $refStrategy: "none" });
        const { $schema, ...schemaWithout$Schema } = jsonSchema as Record<string, unknown>;
        return schemaWithout$Schema;
    }

    protected loadSystemPrompt(): string {
        const promptPath = path.join(this.promptsDir, this.getSystemPromptFile());
        if (!fs.existsSync(promptPath)) {
            throw new Error(`System prompt not found at ${promptPath}`);
        }
        return fs.readFileSync(promptPath, "utf-8");
    }

    async run(context: AgentContext): Promise<AgentResult> {
        logInfo(`Running ${this.name} agent`, { provider: this.provider.name });

        const SCHEMA_RETRIES = 2;
        let lastSchemaError: Error | null = null;

        try {
            const systemPrompt = this.loadSystemPrompt();
            const baseUserPrompt = this.buildUserPrompt(context);

            const economicCalendarSection = context.economicCalendar
                ? `\n\n**Economic Calendar**:\n${context.economicCalendar}`
                : "";
            const userPrompt = `**Timestamp**: ${getESTTimestamp()}${economicCalendarSection}\n\n${baseUserPrompt}`;

            const schema = this.getZodSchema();

            for (let attempt = 1; attempt <= SCHEMA_RETRIES; attempt++) {
                const rawResponse = await this.provider.generateWithRetry({
                    systemPrompt,
                    userPrompt,
                    toolRegistry: this.toolRegistry,
                    jsonSchema: this.getJsonSchema(),
                    schemaName: this.getSchemaName(),
                    allowedTools: this.getAllowedTools(),
                    config: this.getGenerationConfig(),
                });

                let responseToParse = rawResponse;
                try {
                    JSON.parse(rawResponse);
                } catch {
                    const repaired = repairTruncatedJson(rawResponse);
                    if (repaired) {
                        logInfo(`${this.name}: Repaired truncated JSON`);
                        responseToParse = repaired;
                    }
                }

                const parsed = this.parseResponse(responseToParse);
                const validation = schema.safeParse(parsed);
                if (!validation.success) {
                    lastSchemaError = new Error(
                        `Zod validation failed: ${validation.error.issues
                            .slice(0, 5)
                            .map((i) => `${i.path.join(".")} — ${i.message}`)
                            .join("; ")}`,
                    );
                    logWarn(
                        `${this.name}: Schema validation failed (attempt ${attempt}/${SCHEMA_RETRIES})`,
                        {
                            issues: validation.error.issues.slice(0, 5),
                            preview: JSON.stringify(parsed).slice(0, 300),
                        },
                    );
                    if (attempt < SCHEMA_RETRIES) continue;
                    throw lastSchemaError;
                }

                logInfo(`${this.name} agent completed successfully`);
                return { success: true, data: validation.data };
            }

            throw lastSchemaError ?? new Error(`${this.name}: exhausted schema retries`);
        } catch (error) {
            logError(`${this.name} agent failed`, error);
            return {
                success: false,
                data: null,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }
}

export abstract class BatchAgent extends BaseAgent {
    protected batchSize: number;

    constructor(
        provider: LLMProvider,
        toolRegistry: ToolRegistry,
        promptsDir: string = "../prompts",
        batchSize: number = DEFAULT_BATCH_SIZE
    ) {
        super(provider, toolRegistry, promptsDir);
        this.batchSize = batchSize;
    }

    abstract getItemsToProcess(context: AgentContext): string[];
    abstract buildBatchPrompt(
        tickers: string[],
        context: AgentContext,
        batchNumber: number,
        totalBatches: number
    ): string;
    abstract parseBatchResponse(rawResponse: string, batchNumber: number): unknown[];

    async run(context: AgentContext): Promise<AgentResult> {
        logInfo(`Running ${this.name} batch agent`, { provider: this.provider.name });

        const items = this.getItemsToProcess(context);
        if (items.length === 0) {
            logInfo(`${this.name}: No items to process`);
            return { success: true, data: [] };
        }

        const batches = createBatches(items, this.batchSize);
        logInfo(`${this.name}: Processing ${batches.length} batches of up to ${this.batchSize} items`);

        const allResults: unknown[] = [];
        const failedBatches: Array<{ batch: number; error: string }> = [];

        try {
            const systemPrompt = this.loadSystemPrompt();

            for (let i = 0; i < batches.length; i++) {
                const batch = batches[i];
                const batchNumber = i + 1;

                logInfo(`Processing batch ${batchNumber}/${batches.length}`, { tickers: batch });

                const baseUserPrompt = this.buildBatchPrompt(batch, context, batchNumber, batches.length);
                const economicCalendarSection = context.economicCalendar
                    ? `\n\n**Economic Calendar**:\n${context.economicCalendar}`
                    : "";
                const userPrompt = `**Timestamp**: ${getESTTimestamp()}${economicCalendarSection}\n\n${baseUserPrompt}`;

                let batchResults: unknown[] | null = null;
                let lastError: Error | null = null;

                for (let attempt = 1; attempt <= MAX_BATCH_RETRIES; attempt++) {
                    try {
                        const rawResponse = await this.provider.generateWithRetry({
                            systemPrompt,
                            userPrompt,
                            toolRegistry: this.toolRegistry,
                            jsonSchema: this.getJsonSchema(),
                            schemaName: this.getSchemaName(),
                            allowedTools: this.getAllowedTools(),
                        });

                        let responseToParse = rawResponse;
                        try {
                            JSON.parse(rawResponse);
                        } catch {
                            const repaired = repairTruncatedJson(rawResponse);
                            if (repaired) {
                                logInfo(`Repaired truncated JSON for batch ${batchNumber}`);
                                responseToParse = repaired;
                            }
                        }

                        batchResults = this.parseBatchResponse(responseToParse, batchNumber);
                        break;
                    } catch (error) {
                        lastError = error instanceof Error ? error : new Error(String(error));
                        const isJsonError = lastError.message.includes("JSON") ||
                            lastError.message.includes("Unexpected token") ||
                            lastError.message.includes("Unexpected end");

                        if (isJsonError && attempt < MAX_BATCH_RETRIES) {
                            logWarn(`Batch ${batchNumber} JSON parse failed (attempt ${attempt}/${MAX_BATCH_RETRIES}), retrying...`, {
                                error: lastError.message,
                            });
                            continue;
                        }

                        // For any error (JSON or non-JSON) after retries exhausted,
                        // log and skip this batch instead of throwing
                        logError(`Batch ${batchNumber} failed permanently, skipping`, lastError, {
                            isJsonError,
                            attempt,
                        });
                        failedBatches.push({ batch: batchNumber, error: lastError.message });
                        batchResults = [];
                        break;
                    }
                }

                if (batchResults === null) {
                    // This shouldn't happen now, but handle defensively
                    logError(`Batch ${batchNumber} returned null after ${MAX_BATCH_RETRIES} attempts, skipping`,
                        lastError ?? new Error("Unknown error"));
                    failedBatches.push({
                        batch: batchNumber,
                        error: lastError?.message ?? "Unknown error",
                    });
                    batchResults = [];
                }

                allResults.push(...batchResults);
            }

            if (failedBatches.length > 0) {
                const summary = failedBatches
                    .map((f) => `batch ${f.batch} (${f.error.slice(0, 80)})`)
                    .join("; ");
                const error = `${failedBatches.length}/${batches.length} batches failed: ${summary}`;
                logWarn(`${this.name} agent completed with partial failures`, {
                    totalResults: allResults.length,
                    failedBatches: failedBatches.length,
                });
                return { success: false, data: allResults, error };
            }

            logInfo(`${this.name} agent completed successfully`, { totalResults: allResults.length });
            return { success: true, data: allResults };

        } catch (error) {
            logError(`${this.name} agent failed`, error);
            return {
                success: false,
                data: allResults,
                error: error instanceof Error ? error.message : String(error),
            };
        }
    }
}
