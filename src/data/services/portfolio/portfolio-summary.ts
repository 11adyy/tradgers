/**
 * @fileoverview Pure portfolio-summary math.
 * Extracted from portfolio-state.ts so unit tests can import without pulling
 * in client modules that load native libcurl bindings.
 */

import type { AlpacaPosition, PortfolioSummary } from "../../types";

export function calculateSummary(
    equity: string,
    cash: string,
    positions: AlpacaPosition[],
): PortfolioSummary {
    const totalEquity = parseFloat(equity) || 0;
    const cashValue = parseFloat(cash) || 0;
    const investedValue = positions.reduce(
        (sum, p) => sum + (parseFloat(p.market_value) || 0),
        0,
    );

    const totalUnrealizedPl = positions.reduce(
        (sum, p) => sum + (parseFloat(p.unrealized_pl) || 0),
        0,
    );

    const totalCostBasis = positions.reduce(
        (sum, p) => sum + (parseFloat(p.cost_basis) || 0),
        0,
    );

    const totalUnrealizedPlpc =
        totalCostBasis > 0 ? (totalUnrealizedPl / totalCostBasis) * 100 : 0;

    return {
        total_equity: totalEquity,
        cash: cashValue,
        invested_value: investedValue,
        invested_pct: totalEquity > 0 ? (investedValue / totalEquity) * 100 : 0,
        position_count: positions.length,
        total_unrealized_pl: totalUnrealizedPl,
        total_unrealized_plpc: totalUnrealizedPlpc,
    };
}
