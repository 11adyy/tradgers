/**
 * Pins synthetic bid/ask fallback behavior in stock-data fetchSingleStockDetails.
 * TODO: heuristic ±0.1% spread is fabricated; future fix should mark synthetic
 * quotes so downstream consumers don't trust them as real liquidity signals.
 */
import { describe, test, expect } from "bun:test";
import { synthesizeBidAsk } from "./quote-synth";

describe("synthesizeBidAsk", () => {
    test("returns Alpaca bp/ap when both present", () => {
        const result = synthesizeBidAsk(100, { bp: 99.5, ap: 100.5 });
        expect(result.bid).toBe(99.5);
        expect(result.ask).toBe(100.5);
    });

    test("fabricates bid at price * 0.999 when bp missing", () => {
        const result = synthesizeBidAsk(100, { ap: 100.5 });
        expect(result.bid).toBeCloseTo(99.9, 6);
        expect(result.ask).toBe(100.5);
    });

    test("fabricates ask at price * 1.001 when ap missing", () => {
        const result = synthesizeBidAsk(100, { bp: 99.5 });
        expect(result.bid).toBe(99.5);
        expect(result.ask).toBeCloseTo(100.1, 6);
    });

    test("fabricates both when alpacaQuote is null", () => {
        const result = synthesizeBidAsk(100, null);
        expect(result.bid).toBeCloseTo(99.9, 6);
        expect(result.ask).toBeCloseTo(100.1, 6);
    });

    test("fabricates both at zero when currentPrice is 0 (DOCUMENTS BUG: undetectable invalid quote)", () => {
        const result = synthesizeBidAsk(0, null);
        expect(result.bid).toBe(0);
        expect(result.ask).toBe(0);
    });

    test("propagates negative currentPrice into negative spread (DOCUMENTS BUG: no validation)", () => {
        const result = synthesizeBidAsk(-50, null);
        expect(result.bid).toBeCloseTo(-49.95, 6);
        expect(result.ask).toBeCloseTo(-50.05, 6);
    });
});
