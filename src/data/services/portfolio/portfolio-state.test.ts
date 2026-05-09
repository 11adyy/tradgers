/**
 * Pins current `parseFloat(...) || 0` silent-coerce behavior.
 * TODO: future fix should propagate parse failure (throw or return null) so upstream
 * Alpaca API corruption is visible instead of silently treated as 0.
 */
import { describe, test, expect } from "bun:test";
import { calculateSummary } from "./portfolio-summary";
import type { AlpacaPosition } from "../../types";

function position(overrides: Partial<AlpacaPosition>): AlpacaPosition {
    return {
        asset_id: "id",
        symbol: "AAPL",
        exchange: "NASDAQ",
        asset_class: "us_equity",
        asset_marginable: true,
        qty: "10",
        avg_entry_price: "100",
        side: "long",
        market_value: "1000",
        cost_basis: "1000",
        unrealized_pl: "0",
        unrealized_plpc: "0",
        unrealized_intraday_pl: "0",
        unrealized_intraday_plpc: "0",
        current_price: "100",
        lastday_price: "100",
        change_today: "0",
        qty_available: "10",
        ...overrides,
    };
}

describe("calculateSummary — happy path", () => {
    test("computes totals from valid string numbers", () => {
        const summary = calculateSummary("100000", "50000", [
            position({ market_value: "30000", unrealized_pl: "1000", cost_basis: "29000" }),
            position({ market_value: "20000", unrealized_pl: "-500", cost_basis: "20500" }),
        ]);
        expect(summary.total_equity).toBe(100000);
        expect(summary.cash).toBe(50000);
        expect(summary.invested_value).toBe(50000);
        expect(summary.position_count).toBe(2);
        expect(summary.total_unrealized_pl).toBe(500);
        expect(summary.total_unrealized_plpc).toBeCloseTo((500 / 49500) * 100, 4);
        expect(summary.invested_pct).toBe(50);
    });
});

describe("calculateSummary — silent failure on bad inputs (DOCUMENTS BUG, TODO: fix)", () => {
    test("treats undefined/null-ish equity strings as 0", () => {
        const summary = calculateSummary(undefined as unknown as string, "1000", []);
        expect(summary.total_equity).toBe(0);
    });

    test('treats "NaN" string as 0 instead of erroring', () => {
        const summary = calculateSummary("NaN", "0", []);
        expect(summary.total_equity).toBe(0);
    });

    test('treats non-numeric "abc" as 0 instead of erroring', () => {
        const summary = calculateSummary("abc", "0", []);
        expect(summary.total_equity).toBe(0);
    });

    test("position with corrupted market_value silently contributes 0", () => {
        const summary = calculateSummary("100", "0", [
            position({ market_value: "garbage", cost_basis: "100", unrealized_pl: "5" }),
        ]);
        expect(summary.invested_value).toBe(0);
        expect(summary.total_unrealized_pl).toBe(5);
    });

    test("zero cost basis avoids divide-by-zero, returns 0%", () => {
        const summary = calculateSummary("100", "0", [
            position({ cost_basis: "0", unrealized_pl: "10", market_value: "10" }),
        ]);
        expect(summary.total_unrealized_plpc).toBe(0);
    });

    test("zero equity avoids divide-by-zero in invested_pct", () => {
        const summary = calculateSummary("0", "0", [
            position({ market_value: "100" }),
        ]);
        expect(summary.invested_pct).toBe(0);
    });
});
