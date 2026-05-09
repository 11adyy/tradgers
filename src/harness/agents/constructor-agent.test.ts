import { describe, test, expect } from "bun:test";
import { parseConstructorResult } from "./constructor-agent";

function validResult() {
    return {
        constructor_timestamp: "2026-05-08T00:00:00Z",
        construction_id: "ctor-1",
        portfolio_state_before: {
            total_equity: 100000,
            cash: 50000,
            positions: [],
        },
        target_allocations: [
            { ticker: "AAPL", target_weight_pct: 50, conviction: "HIGH" },
        ],
        trade_orders: [
            {
                order_sequence: 1,
                phase: "open",
                ticker: "AAPL",
                side: "BUY",
                order_type: "MARKET",
                sizing: { method: "QTY", qty: 10 },
                time_in_force: "DAY",
                rationale: "buy aapl",
            },
        ],
        compliance_check: {
            all_constraints_met: true,
            violations: [],
            warnings: [],
        },
        ready_for_execution: true,
    };
}

describe("parseConstructorResult", () => {
    test("valid full object round-trips", () => {
        const raw = JSON.stringify(validResult());
        const out = parseConstructorResult(raw);
        expect(out.construction_id).toBe("ctor-1");
        expect(out.trade_orders.length).toBe(1);
        expect(out.ready_for_execution).toBe(true);
    });

    test("malformed JSON throws with JSON prefix", () => {
        expect(() => parseConstructorResult("{not json")).toThrow(/Invalid constructor result JSON:/);
    });

    test("missing compliance_check throws with field path", () => {
        const obj = validResult() as Partial<ReturnType<typeof validResult>>;
        delete obj.compliance_check;
        expect(() => parseConstructorResult(JSON.stringify(obj)))
            .toThrow(/compliance_check/);
    });

    test("trade_orders[0].sizing.qty wrong type throws with path + Expected number", () => {
        const obj = validResult();
        (obj.trade_orders[0].sizing as { qty: unknown }).qty = "10";
        expect(() => parseConstructorResult(JSON.stringify(obj)))
            .toThrow(/trade_orders\.0\.sizing\.qty.*Expected number/);
    });
});
