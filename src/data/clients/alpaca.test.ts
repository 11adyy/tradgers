/**
 * Pins error-wrapping behavior in AlpacaClient.
 * BUG: alpaca.ts catches ExternalAPIError from resilient-client but re-wraps as
 * APIError using `error instanceof APIError ? error.statusCode : undefined` —
 * the underlying error is ExternalAPIError, not APIError, so providerStatusCode
 * is silently dropped and `cause` is never propagated. These tests pin current
 * behavior so a future fix (preserve cause chain + statusCode) is an obvious diff.
 */
import { describe, test, expect, beforeAll } from "bun:test";
import { mock } from "bun:test";

mock.module("dotenv/config", () => ({}));
mock.module("../config", () => ({
    getConfig: () => ({
        ALPACA_API_KEY: "test",
        ALPACA_SECRET_KEY: "test",
        FRED_API_KEY: "test",
        TAVILY_API_KEY: "test",
    }),
    ALPACA_DATA_URL: "https://data.test",
    ALPACA_TRADING_API_URL: "https://trading.test",
}));

const fetchMock = mock(async (_url: string) => {
    throw new Error("override per test");
});

mock.module("../http/resilient-client", () => ({
    alpacaClient: { fetch: fetchMock },
    alpacaOptionsClient: { fetch: fetchMock },
    fredHttpClient: { fetch: fetchMock },
    tavilyHttpClient: { fetch: fetchMock },
}));

let AlpacaClient: typeof import("./alpaca").AlpacaClient;
let APIError: typeof import("../errors").APIError;
let ExternalAPIError: typeof import("../errors").ExternalAPIError;

beforeAll(async () => {
    ({ AlpacaClient } = await import("./alpaca"));
    ({ APIError, ExternalAPIError } = await import("../errors"));
});

describe("AlpacaClient error wrapping", () => {
    test("getAccount: wraps ExternalAPIError as APIError but loses providerStatusCode (BUG)", async () => {
        fetchMock.mockImplementationOnce(async () => {
            throw new ExternalAPIError("alpaca", 503, "service unavailable");
        });
        const client = new AlpacaClient();
        try {
            await client.getAccount();
            throw new Error("expected throw");
        } catch (err) {
            expect(err).toBeInstanceOf(APIError);
            const apiErr = err as InstanceType<typeof APIError>;
            expect(apiErr.service).toBe("Alpaca");
            // BUG: ExternalAPIError is not instanceof APIError, so statusCode falls back to default 500.
            expect(apiErr.statusCode).toBe(500);
            // Provider context survives only inside the message string, not as structured data.
            expect(apiErr.message).toContain("alpaca API error (503)");
            // BUG: cause chain is broken — APIError constructor is called without `cause`.
            expect(apiErr.cause).toBeUndefined();
        }
    });

    test("getLatestQuote: same wrapping pattern, same lost context", async () => {
        fetchMock.mockImplementationOnce(async () => {
            throw new ExternalAPIError("alpaca", 429, "rate limited");
        });
        const client = new AlpacaClient();
        try {
            await client.getLatestQuote("AAPL");
            throw new Error("expected throw");
        } catch (err) {
            expect(err).toBeInstanceOf(APIError);
            const apiErr = err as InstanceType<typeof APIError>;
            expect(apiErr.statusCode).toBe(500);
            expect(apiErr.cause).toBeUndefined();
            expect(apiErr.message).toContain("AAPL");
            expect(apiErr.message).toContain("rate limited");
        }
    });

    test("getBars: same pattern", async () => {
        fetchMock.mockImplementationOnce(async () => {
            throw new ExternalAPIError("alpaca", 502, "bad gateway");
        });
        const client = new AlpacaClient();
        try {
            await client.getBars("MSFT");
            throw new Error("expected throw");
        } catch (err) {
            expect(err).toBeInstanceOf(APIError);
            expect((err as InstanceType<typeof APIError>).message).toContain("MSFT");
        }
    });

    test("APIError thrown by fetch survives statusCode through the wrap path", async () => {
        fetchMock.mockImplementationOnce(async () => {
            throw new APIError("inner failure", "Alpaca", 418);
        });
        const client = new AlpacaClient();
        try {
            await client.getAccount();
            throw new Error("expected throw");
        } catch (err) {
            expect(err).toBeInstanceOf(APIError);
            // When the inner error IS APIError, `error instanceof APIError` is true → statusCode preserved.
            expect((err as InstanceType<typeof APIError>).statusCode).toBe(418);
        }
    });
});
