/**
 * Confirms batch-processor retry semantics.
 * Goal of these tests: pin the *single* retry layer at the batch level so that
 * any future "double retry" regression (e.g. wrapping a client method that
 * itself already retries) is visible. Retry-eligibility is driven by
 * isRetryableError; non-retryable errors must short-circuit on attempt 1.
 */
import { describe, test, expect } from "bun:test";
import { batchProcessSymbols } from "./batch-processor";
import { ExternalAPIRateLimitError } from "../errors";

describe("batchProcessSymbols retry semantics", () => {
    test("retryable error: processor invoked maxRetries+1 times before giving up", async () => {
        let calls = 0;
        const processor = async () => {
            calls++;
            throw new ExternalAPIRateLimitError("alpaca");
        };

        const results = await batchProcessSymbols(["AAPL"], processor, {
            concurrency: 1,
            maxRetries: 2,
            retryDelayMs: 1,
            delayBetweenMs: 0,
        });

        expect(calls).toBe(3);
        expect(results[0]?.success).toBe(false);
        if (!results[0]?.success) {
            expect(results[0]?.retryable).toBe(true);
        }
    });

    test("non-retryable error: processor invoked exactly once", async () => {
        let calls = 0;
        const processor = async () => {
            calls++;
            throw new Error("invalid argument");
        };

        const results = await batchProcessSymbols(["AAPL"], processor, {
            concurrency: 1,
            maxRetries: 5,
            retryDelayMs: 1,
            delayBetweenMs: 0,
        });

        expect(calls).toBe(1);
        expect(results[0]?.success).toBe(false);
    });

    test("succeeds on retry: processor invoked until success, no further calls", async () => {
        let calls = 0;
        const processor = async () => {
            calls++;
            if (calls < 2) throw new ExternalAPIRateLimitError("alpaca");
            return { ok: true };
        };

        const results = await batchProcessSymbols(["AAPL"], processor, {
            concurrency: 1,
            maxRetries: 3,
            retryDelayMs: 1,
            delayBetweenMs: 0,
        });

        expect(calls).toBe(2);
        expect(results[0]?.success).toBe(true);
    });

    test("recognizes string-pattern retryable errors (rate limit, 429, 503, timeout, network)", async () => {
        for (const pattern of ["rate limit", "429", "503", "502", "network", "timeout"]) {
            let calls = 0;
            const processor = async () => {
                calls++;
                throw new Error(`upstream said ${pattern}`);
            };
            await batchProcessSymbols(["X"], processor, {
                concurrency: 1,
                maxRetries: 1,
                retryDelayMs: 1,
                delayBetweenMs: 0,
            });
            expect(calls).toBe(2);
        }
    });
});
