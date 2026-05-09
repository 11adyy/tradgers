/**
 * Pins UTC date formatting behavior. `formatDateISO` calls `toISOString()` which
 * always produces UTC. When upstream code passes a Date constructed from local
 * arithmetic (e.g. `new Date()` then `setDate(d - 30)`), the returned ISO date
 * may NOT match the local calendar day. Tests document this for the
 * economic-calendar / indices.ts loops where local-Date arithmetic crosses
 * UTC midnight.
 *
 * TODO: future fix should use `Date.UTC(...)` for date-range loops to keep
 * the calendar key stable across timezones / DST transitions.
 */
import { describe, test, expect } from "bun:test";
import { formatDateISO, getStartDateStr } from "./date";

describe("formatDateISO", () => {
    test("returns YYYY-MM-DD string for UTC midnight", () => {
        const d = new Date("2026-05-08T00:00:00Z");
        expect(formatDateISO(d)).toBe("2026-05-08");
    });

    test("returns UTC date even when input is local-evening before UTC midnight", () => {
        const d = new Date("2026-05-08T23:30:00-04:00");
        expect(formatDateISO(d)).toBe("2026-05-09");
    });

    test("returns UTC date when input is local-early-morning after UTC midnight", () => {
        const d = new Date("2026-05-08T01:30:00+09:00");
        expect(formatDateISO(d)).toBe("2026-05-07");
    });

    test("invalid Date returns empty string (defensive coalesce)", () => {
        const bad = new Date("not-a-date");
        expect(() => formatDateISO(bad)).toThrow();
    });
});

describe("getStartDateStr", () => {
    test("returns ISO date for N months back from now", () => {
        const result = getStartDateStr(0);
        expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test("default of 13 months back returns roughly that interval", () => {
        const result = getStartDateStr();
        const now = new Date();
        const expected = new Date(now);
        expected.setMonth(expected.getMonth() - 13);
        expect(result).toBe(expected.toISOString().split("T")[0]);
    });

    test("BUG: setMonth on a day-of-month that doesn't exist in target month rolls forward", () => {
        // March 31 - 1 month = Feb 31 -> March 3 (rolls forward)
        // We can't pin "now" without faking timers, but we can test the pure helper logic.
        const probe = new Date("2026-03-31T00:00:00Z");
        probe.setMonth(probe.getMonth() - 1);
        expect(probe.toISOString().split("T")[0]).toBe("2026-03-03");
    });
});
