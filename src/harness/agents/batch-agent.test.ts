import { describe, test, expect } from "bun:test";
import { z, type ZodType } from "zod";
import { BatchAgent } from "./base-agent";
import type { AgentContext } from "../core/types";
import { FakeProvider, stubRegistry } from "./test-utils";

const itemSchema = z.object({ ticker: z.string(), score: z.number() });
const batchSchema = z.array(itemSchema);

class TestBatchAgent extends BatchAgent {
    public systemPromptText = "system prompt";

    get name() { return "test-batch"; }
    getZodSchema(): ZodType { return batchSchema; }
    getSchemaName() { return "BatchResult"; }
    getSystemPromptFile() { return "noop.md"; }
    getAllowedTools() { return []; }

    protected loadSystemPrompt(): string { return this.systemPromptText; }

    buildUserPrompt(_context: AgentContext): string { return "ignored — batch agent uses buildBatchPrompt"; }
    parseResponse(raw: string): unknown { return JSON.parse(raw); }

    getItemsToProcess(context: AgentContext): string[] {
        return context.tickers ?? [];
    }
    buildBatchPrompt(tickers: string[]): string {
        return `process: ${tickers.join(",")}`;
    }
    parseBatchResponse(raw: string): unknown[] {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) throw new Error("Expected JSON array");
        return parsed;
    }
}

function makeAgent(responses: string[], batchSize = 2) {
    const provider = new FakeProvider(responses);
    const agent = new TestBatchAgent(provider, stubRegistry, "/tmp", batchSize);
    return { agent, provider };
}

describe("BatchAgent — happy path", () => {
    test("merges valid batches flat into allResults, success: true", async () => {
        const batch1 = JSON.stringify([{ ticker: "AAPL", score: 1 }, { ticker: "MSFT", score: 2 }]);
        const batch2 = JSON.stringify([{ ticker: "GOOG", score: 3 }]);
        const { agent } = makeAgent([batch1, batch2]);

        const result = await agent.run({ tickers: ["AAPL", "MSFT", "GOOG"] });

        expect(result.success).toBe(true);
        expect(Array.isArray(result.data)).toBe(true);
        expect((result.data as unknown[]).length).toBe(3);
    });

    test("empty items list returns success with empty data, no provider calls", async () => {
        const { agent, provider } = makeAgent([]);
        const result = await agent.run({ tickers: [] });
        expect(result).toEqual({ success: true, data: [] });
        expect(provider.generateWithRetry).not.toHaveBeenCalled();
    });
});

describe("BatchAgent — partial-failure surfaces success: false", () => {
    test("garbage JSON across all 3 retries: success: false, empty data, error names batch", async () => {
        const garbage = "this is not json at all !!!";
        const { agent, provider } = makeAgent([garbage, garbage, garbage]);

        const result = await agent.run({ tickers: ["AAPL"] });

        expect(result.success).toBe(false);
        expect(result.data).toEqual([]);
        expect(result.error).toMatch(/^1\/1 batches failed: batch 1 \(/);
        expect(provider.generateWithRetry).toHaveBeenCalledTimes(3);
    });

    test("batch 1 valid, batch 2 garbage: success: false, partial data preserved", async () => {
        const valid = JSON.stringify([{ ticker: "AAPL", score: 1 }, { ticker: "MSFT", score: 2 }]);
        const garbage = "totally not json $$$";
        const { agent } = makeAgent([valid, garbage, garbage, garbage], 2);

        const result = await agent.run({ tickers: ["AAPL", "MSFT", "GOOG"] });

        expect(result.success).toBe(false);
        const data = result.data as Array<{ ticker: string }>;
        expect(data.length).toBe(2);
        expect(data.map(d => d.ticker)).toEqual(["AAPL", "MSFT"]);
        expect(result.error).toMatch(/^1\/2 batches failed: batch 2 \(/);
    });

    test("non-JSON parse error after retries: success: false, error includes parse message", async () => {
        // parseBatchResponse throws "Expected JSON array" — message includes "JSON"
        // so isJsonError is true and BatchAgent retries up to MAX_BATCH_RETRIES.
        const objectResponse = JSON.stringify({ not: "an array" });
        const { agent } = makeAgent([objectResponse, objectResponse, objectResponse]);

        const result = await agent.run({ tickers: ["AAPL"] });

        expect(result.success).toBe(false);
        expect(result.data).toEqual([]);
        expect(result.error).toMatch(/Expected JSON array/);
    });

    test("all batches succeed: success: true, full data, no error", async () => {
        const batch1 = JSON.stringify([{ ticker: "AAPL", score: 1 }, { ticker: "MSFT", score: 2 }]);
        const batch2 = JSON.stringify([{ ticker: "GOOG", score: 3 }]);
        const { agent } = makeAgent([batch1, batch2], 2);

        const result = await agent.run({ tickers: ["AAPL", "MSFT", "GOOG"] });

        expect(result.success).toBe(true);
        expect((result.data as unknown[]).length).toBe(3);
        expect(result.error).toBeUndefined();
    });
});
