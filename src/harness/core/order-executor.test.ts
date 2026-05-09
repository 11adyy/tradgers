import { describe, test, expect } from "bun:test";
import { convertToAlpacaOrder } from "./order-executor";
import type { TradeOrder } from "./order-executor";

function makeOrder(overrides: Partial<TradeOrder> = {}): TradeOrder {
    return {
        order_sequence: 1,
        phase: "open",
        ticker: "AAPL",
        side: "BUY",
        order_type: "MARKET",
        sizing: { method: "QTY", qty: 10 },
        time_in_force: "DAY",
        rationale: "test",
        ...overrides,
    };
}

describe("convertToAlpacaOrder", () => {
    test("BUY + QTY maps to alpaca buy/market/day with stringified qty", () => {
        const out = convertToAlpacaOrder(makeOrder());
        expect(out).toEqual({
            symbol: "AAPL",
            side: "buy",
            type: "market",
            time_in_force: "day",
            qty: "10",
        });
        expect(out.notional).toBeUndefined();
    });

    test("SELL side lowercases to sell", () => {
        const out = convertToAlpacaOrder(makeOrder({ side: "SELL" }));
        expect(out.side).toBe("sell");
    });

    test("mixed-case side `Buy` lowercases to buy", () => {
        const out = convertToAlpacaOrder(makeOrder({ side: "Buy" as TradeOrder["side"] }));
        expect(out.side).toBe("buy");
    });

    test("NOTIONAL method emits notional only, no qty", () => {
        const out = convertToAlpacaOrder(makeOrder({
            sizing: { method: "NOTIONAL", notional: 500 },
        }));
        expect(out.notional).toBe("500");
        expect(out.qty).toBeUndefined();
    });

    test("qty stringified (Alpaca expects string)", () => {
        const out = convertToAlpacaOrder(makeOrder({
            sizing: { method: "QTY", qty: 7 },
        }));
        expect(out.qty).toBe("7");
        expect(typeof out.qty).toBe("string");
    });

    test("notional stringified (Alpaca expects string)", () => {
        const out = convertToAlpacaOrder(makeOrder({
            sizing: { method: "NOTIONAL", notional: 1234.56 },
        }));
        expect(out.notional).toBe("1234.56");
        expect(typeof out.notional).toBe("string");
    });

    test("ticker maps directly to symbol", () => {
        const out = convertToAlpacaOrder(makeOrder({ ticker: "MSFT" }));
        expect(out.symbol).toBe("MSFT");
    });

    test("type and time_in_force are hardcoded market/day", () => {
        const out = convertToAlpacaOrder(makeOrder({ order_type: "LIMIT", time_in_force: "GTC" }));
        expect(out.type).toBe("market");
        expect(out.time_in_force).toBe("day");
    });

    test("QTY method with null qty throws", () => {
        expect(() => convertToAlpacaOrder(makeOrder({
            sizing: { method: "QTY", qty: null },
        }))).toThrow(/Invalid sizing for AAPL/);
    });

    test("QTY method with undefined qty throws", () => {
        expect(() => convertToAlpacaOrder(makeOrder({
            sizing: { method: "QTY" },
        }))).toThrow(/Invalid sizing for AAPL/);
    });

    test("NOTIONAL method with null notional throws", () => {
        expect(() => convertToAlpacaOrder(makeOrder({
            sizing: { method: "NOTIONAL", notional: null },
        }))).toThrow(/Invalid sizing for AAPL/);
    });

    test("unknown sizing method throws", () => {
        expect(() => convertToAlpacaOrder(makeOrder({
            sizing: { method: "UNKNOWN" as "QTY", qty: 5 },
        }))).toThrow(/Invalid sizing for AAPL/);
    });

    test("QTY=0 currently treated as invalid (falsy guard)", () => {
        // Documents existing behavior: `tradeOrder.sizing.qty` truthy check rejects 0.
        // If this changes, update test or fix conversion.
        expect(() => convertToAlpacaOrder(makeOrder({
            sizing: { method: "QTY", qty: 0 },
        }))).toThrow(/Invalid sizing for AAPL/);
    });
});
