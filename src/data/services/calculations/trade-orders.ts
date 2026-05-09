/**
 * @fileoverview Trade orders calculation service.
 * Generates exact trade orders to transition from current positions to target allocations.
 * Provides SELL and BUY order suggestions with proper sequencing.
 */

import type {
  TradeOrdersInput,
  TradeOrdersResult,
  SellOrder,
  BuyOrder,
  CurrentPosition,
  TargetAllocation,
  PortfolioAfterPosition,
  PortfolioAfterState,
} from "../../types/calculations";
import { round2, round4 } from "../../utils/indicators";

function validateInput(input: TradeOrdersInput): string[] {
  const errors: string[] = [];

  if (input.total_equity <= 0) {
    errors.push("Total equity must be positive");
  }

  for (const pos of input.current_positions) {
    if (!pos.ticker || pos.ticker.trim() === "") {
      errors.push("All positions must have a ticker symbol");
    }
    if (pos.shares < 0) {
      errors.push(`Invalid shares for ${pos.ticker}: cannot be negative`);
    }
    if (Number.isNaN(pos.shares)) {
      errors.push(`Invalid shares for ${pos.ticker}: NaN`);
    }
  }

  for (const target of input.target_allocations) {
    if (!target.ticker || target.ticker.trim() === "") {
      errors.push("All target allocations must have a ticker symbol");
    }
    if (target.target_weight_pct < 0 || target.target_weight_pct > 100) {
      errors.push(
        `Invalid target_weight_pct for ${target.ticker}: must be 0-100`
      );
    }
  }

  const targetWeightSum = input.target_allocations.reduce(
    (sum, t) => sum + t.target_weight_pct,
    0
  );
  if (targetWeightSum > 100) {
    errors.push(
      `Target weights sum to ${round2(targetWeightSum)}%, which exceeds 100%`
    );
  }

  const neededSymbols = new Set<string>();
  input.current_positions.forEach(p =>
    neededSymbols.add(p.ticker.toUpperCase())
  );
  input.target_allocations.forEach(t =>
    neededSymbols.add(t.ticker.toUpperCase())
  );

  for (const symbol of neededSymbols) {
    const price =
      input.current_prices[symbol] ??
      input.current_prices[symbol.toUpperCase()];

    if (price === undefined || price === null) {
      errors.push(`Missing price for ${symbol}`);
    } else if (price <= 0) {
      errors.push(`Invalid price for ${symbol}: must be positive (got ${price})`);
    }
  }

  return errors;
}

function getPrice(prices: Record<string, number>, ticker: string): number {
  return prices[ticker] ?? prices[ticker.toUpperCase()] ?? 0;
}

function emptyResult(warnings: string[]): TradeOrdersResult {
  return {
    sells: [],
    buys: [],
    execution_sequence: [],
    net_cash_flow: 0,
    summary: {
      total_sells: 0,
      total_buys: 0,
      sell_proceeds: 0,
      buy_cost: 0,
    },
    portfolio_after: {
      positions: [],
      estimated_cash: 0,
      cash_weight_pct: 0,
      total_equity: 0,
    },
    warnings,
  };
}

function computePortfolioAfter(
  input: TradeOrdersInput,
  sells: SellOrder[],
  buys: BuyOrder[],
  sellProceeds: number,
  buyCost: number
): PortfolioAfterState {
  const currentPositions = new Map<string, CurrentPosition>();
  for (const pos of input.current_positions) {
    currentPositions.set(pos.ticker.toUpperCase(), {
      ...pos,
      ticker: pos.ticker.toUpperCase(),
    });
  }

  const sellMap = new Map<string, SellOrder>();
  for (const s of sells) {
    sellMap.set(s.ticker.toUpperCase(), s);
  }

  const buyMap = new Map<string, BuyOrder>();
  for (const b of buys) {
    buyMap.set(b.ticker.toUpperCase(), b);
  }

  const allTickers = new Set<string>();
  for (const pos of currentPositions.values()) allTickers.add(pos.ticker);
  for (const b of buys) allTickers.add(b.ticker.toUpperCase());

  const positions: PortfolioAfterPosition[] = [];

  for (const ticker of allTickers) {
    const currentPos = currentPositions.get(ticker);
    const sell = sellMap.get(ticker);
    const buy = buyMap.get(ticker);
    const price = getPrice(input.current_prices, ticker);

    let shares = currentPos?.shares ?? 0;

    if (sell) {
      shares = sell.isSellAll ? 0 : shares - sell.qty;
    }
    if (buy) {
      shares = round4(shares + buy.estimated_shares);
    }

    if (shares <= 0) continue;

    const marketValue = round2(shares * price);
    positions.push({ ticker, shares, market_value: marketValue, weight_pct: 0 });
  }

  const estimatedCash =
    input.cash_available !== undefined
      ? round2(input.cash_available + sellProceeds - buyCost)
      : round2(sellProceeds - buyCost);

  const positionValue = positions.reduce((s, p) => s + p.market_value, 0);
  const totalEquity = round2(
    positionValue + (estimatedCash > 0 ? estimatedCash : 0)
  );

  if (totalEquity > 0) {
    for (const pos of positions) {
      pos.weight_pct = round2((pos.market_value / totalEquity) * 100);
    }
  }

  const cashWeightPct =
    totalEquity > 0 ? round2((Math.max(0, estimatedCash) / totalEquity) * 100) : 0;

  positions.sort((a, b) => b.weight_pct - a.weight_pct);

  return {
    positions,
    estimated_cash: estimatedCash,
    cash_weight_pct: cashWeightPct,
    total_equity: totalEquity,
  };
}

export function calculateTradeOrders(
  input: TradeOrdersInput
): TradeOrdersResult {
  const warnings: string[] = [];

  const validationErrors = validateInput(input);
  if (validationErrors.length > 0) {
    return emptyResult(validationErrors);
  }

  const currentPositions = new Map<string, CurrentPosition>();
  for (const pos of input.current_positions) {
    const ticker = pos.ticker.toUpperCase();
    currentPositions.set(ticker, { ...pos, ticker });
  }

  const targetAllocations = new Map<string, TargetAllocation>();
  for (const target of input.target_allocations) {
    const ticker = target.ticker.toUpperCase();
    targetAllocations.set(ticker, { ...target, ticker });
  }

  const sells: SellOrder[] = [];
  const buys: BuyOrder[] = [];
  const executionSequence: string[] = [];

  for (const [ticker, position] of currentPositions) {
    const target = targetAllocations.get(ticker);
    const price = getPrice(input.current_prices, ticker);

    if (!target || target.target_weight_pct === 0) {
      const proceeds = round2(position.shares * price);
      sells.push({
        ticker,
        qty: position.shares,
        isSellAll: true,
        estimated_proceeds: proceeds,
        rationale: target
          ? "Target weight is 0% - full exit"
          : "Not in target portfolio - full exit",
      });
      executionSequence.push(`SELL ALL ${ticker}`);
    } else {
      const targetValue = (target.target_weight_pct / 100) * input.total_equity;
      const currentValue = position.market_value;

      if (targetValue < currentValue) {
        const sellValue = currentValue - targetValue;
        const qtyToSell = Math.floor(sellValue / price);

        if (qtyToSell > 0) {
          const proceeds = round2(qtyToSell * price);
          sells.push({
            ticker,
            qty: qtyToSell,
            isSellAll: false,
            estimated_proceeds: proceeds,
            rationale: `Reducing position from ${round2((currentValue / input.total_equity) * 100)}% to ${round2(target.target_weight_pct)}%`,
          });
          executionSequence.push(`SELL ${qtyToSell} ${ticker}`);
        }
      }
    }
  }

  for (const [ticker, target] of targetAllocations) {
    if (target.target_weight_pct === 0) continue;

    const position = currentPositions.get(ticker);
    const price = getPrice(input.current_prices, ticker);
    const targetValue = round2(
      (target.target_weight_pct / 100) * input.total_equity
    );

    if (!position) {
      const estimatedShares = round4(targetValue / price);
      buys.push({
        ticker,
        notional: targetValue,
        estimated_shares: estimatedShares,
        rationale: `New position at ${round2(target.target_weight_pct)}%`,
      });
      executionSequence.push(`BUY $${targetValue} ${ticker}`);
    } else {
      const currentValue = position.market_value;
      if (targetValue > currentValue) {
        const buyValue = round2(targetValue - currentValue);
        const estimatedShares = round4(buyValue / price);
        buys.push({
          ticker,
          notional: buyValue,
          estimated_shares: estimatedShares,
          rationale: `Increasing position from ${round2((currentValue / input.total_equity) * 100)}% to ${round2(target.target_weight_pct)}%`,
        });
        executionSequence.push(`BUY $${buyValue} ${ticker}`);
      }
    }
  }

  const sellSequence = executionSequence.filter(s => s.startsWith("SELL"));
  const buySequence = executionSequence.filter(s => s.startsWith("BUY"));
  const orderedSequence = [...sellSequence, ...buySequence];

  const sellProceeds = round2(
    sells.reduce((sum, s) => sum + s.estimated_proceeds, 0)
  );
  const buyCost = round2(buys.reduce((sum, b) => sum + b.notional, 0));
  const netCashFlow = round2(sellProceeds - buyCost);

  if (input.cash_available !== undefined) {
    if (input.cash_available < 0) {
      const deficit = round2(Math.abs(input.cash_available));
      const netAfterSells = round2(input.cash_available + sellProceeds);
      if (netAfterSells < 0) {
        warnings.push(
          `Cash balance is -$${deficit}. Current sells only recover $${sellProceeds}, leaving -$${round2(Math.abs(netAfterSells))}. Increase sells to bring cash positive before placing buys.`
        );
      } else {
        warnings.push(
          `Cash balance is -$${deficit}. Sell proceeds of $${sellProceeds} cover the deficit, leaving $${netAfterSells} available.`
        );
      }
    }

    const availableFunds = round2(input.cash_available + sellProceeds);
    if (buyCost > availableFunds) {
      const shortfall = round2(buyCost - availableFunds);
      warnings.push(
        `Insufficient cash: need $${buyCost} for buys but only $${availableFunds} available (cash $${round2(input.cash_available)} + sell proceeds $${sellProceeds}). Shortfall: $${shortfall}`
      );
    }
  } else if (buyCost > sellProceeds) {
    const cashNeeded = buyCost - sellProceeds;
    warnings.push(
      `Net cash outflow of $${round2(cashNeeded)} required. Ensure sufficient cash available.`
    );
  }

  const portfolioAfter = computePortfolioAfter(
    input,
    sells,
    buys,
    sellProceeds,
    buyCost
  );

  if (
    input.cash_available !== undefined &&
    portfolioAfter.estimated_cash < 0
  ) {
    const deficit = round2(Math.abs(portfolioAfter.estimated_cash));
    warnings.push(
      `Post-trade cash would be -$${deficit}. Reduce buy notional or increase sells by at least $${deficit} to keep cash non-negative.`
    );
  }

  return {
    sells,
    buys,
    execution_sequence: orderedSequence,
    net_cash_flow: netCashFlow,
    summary: {
      total_sells: sells.length,
      total_buys: buys.length,
      sell_proceeds: sellProceeds,
      buy_cost: buyCost,
    },
    portfolio_after: portfolioAfter,
    warnings,
  };
}

export const tradeOrdersService = {
  calculateTradeOrders,
};
