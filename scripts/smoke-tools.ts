/**
 * Smoke test all 32 inline tools.
 * Calls each with realistic args, records PASS/FAIL + truncated payload size + error.
 */

import "dotenv/config";
import { InlineToolRegistry } from "../src/tools/registry";
import { ALL_TOOLS } from "../src/tools/definitions";
import type { ToolCallResult } from "../src/tools/types";

const SYMBOLS = ["AAPL", "MSFT"];
const SINGLE = ["AAPL"];

interface Case {
  name: string;
  args: Record<string, unknown>;
}

const CASES: Case[] = [
  { name: "get_market_indices", args: {} },
  { name: "get_sector_performance", args: {} },
  { name: "get_interest_rates", args: {} },
  { name: "get_commodity_currency_data", args: {} },
  { name: "get_economic_calendar", args: { days_ahead: 7, countries: ["US"] } },
  { name: "get_correlation_matrix", args: { symbols: SYMBOLS, period: "1mo" } },
  { name: "get_stock_details", args: { symbols: SINGLE } },
  { name: "get_company_profile", args: { symbols: SINGLE } },
  { name: "get_financial_statements", args: { symbols: SINGLE } },
  {
    name: "get_screener",
    args: {
      query: {
        operator: "AND",
        operands: [
          { operator: "GT", operands: ["intradaymarketcap", 10000000000] },
          { operator: "GT", operands: ["dayvolume", 1000000] },
        ],
      },
      offset: 0,
      size: 5,
    },
  },
  {
    name: "get_etf_screener",
    args: {
      query: {
        operator: "AND",
        operands: [
          { operator: "GT", operands: ["fundnetassets", 1000000000] },
          { operator: "GT", operands: ["dayvolume", 100000] },
        ],
      },
      offset: 0,
      size: 5,
    },
  },
  { name: "get_peer_group", args: { symbol: "AAPL" } },
  { name: "search_symbol", args: { query: "Apple", quotes_only: true } },
  { name: "get_stock_news", args: { symbols: SINGLE } },
  { name: "get_analyst_recommendations", args: { symbols: SINGLE } },
  { name: "get_insider_activity", args: { symbols: SINGLE } },
  { name: "get_institutional_ownership", args: { symbols: SINGLE } },
  { name: "get_technical_indicators", args: { symbols: SINGLE } },
  { name: "get_stock_momentum", args: { symbols: SINGLE } },
  { name: "get_short_interest", args: { symbols: SINGLE } },
  { name: "get_support_resistance", args: { symbols: SINGLE } },
  { name: "get_next_earnings", args: { symbols: SINGLE } },
  { name: "get_options_chain", args: { symbols: SINGLE, option_type: "all" } },
  { name: "get_put_call_ratio", args: { symbols: SINGLE } },
  { name: "get_iv_analysis", args: { symbols: SINGLE } },
  { name: "get_portfolio_state", args: {} },
  {
    name: "calculate_portfolio_allocation",
    args: {
      recommendations: [
        { ticker: "AAPL", conviction: "HIGH", weighted_score: 85 },
        { ticker: "MSFT", conviction: "MEDIUM", weighted_score: 70 },
      ],
      total_equity: 100000,
      max_position_pct: 40,
      min_invested_pct: 85,
      max_positions: 8,
    },
  },
  {
    name: "calculate_trade_orders",
    args: {
      current_positions: [{ ticker: "AAPL", shares: 10, market_value: 2000 }],
      target_allocations: [
        { ticker: "AAPL", target_weight_pct: 50 },
        { ticker: "MSFT", target_weight_pct: 50 },
      ],
      total_equity: 10000,
      current_prices: { AAPL: 200, MSFT: 400 },
      cash_available: 8000,
    },
  },
  {
    name: "tavily_search",
    args: { query: "AAPL earnings", max_results: 3 },
  },
  {
    name: "tavily_extract",
    args: { urls: ["https://example.com"], format: "text" },
  },
  {
    name: "tavily_crawl",
    args: { url: "https://example.com", max_depth: 1, limit: 3 },
  },
  {
    name: "tavily_map",
    args: { url: "https://example.com", max_depth: 1, limit: 3 },
  },
];

const TIMEOUT_MS = 60_000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms
    );
    p.then((v) => {
      clearTimeout(t);
      resolve(v);
    }).catch((e) => {
      clearTimeout(t);
      reject(e);
    });
  });
}

interface Row {
  name: string;
  status: "PASS" | "FAIL" | "EMPTY";
  ms: number;
  bytes: number;
  detail: string;
}

function summarize(name: string, ms: number, res: ToolCallResult): Row {
  const text = res.content?.[0]?.text ?? "";
  const bytes = text.length;
  if (res.isError) {
    return { name, status: "FAIL", ms, bytes, detail: text.slice(0, 240) };
  }
  if (bytes < 20 || text === "[]" || text === "{}" || text === "null") {
    return { name, status: "EMPTY", ms, bytes, detail: text.slice(0, 120) };
  }
  return { name, status: "PASS", ms, bytes, detail: "" };
}

async function main(): Promise<void> {
  const filter = process.argv[2];
  const registry = new InlineToolRegistry();
  registry.registerMany(ALL_TOOLS);

  const cases = filter ? CASES.filter((c) => c.name.includes(filter)) : CASES;
  console.log(`Smoke testing ${cases.length} tools (timeout ${TIMEOUT_MS}ms each)\n`);

  const rows: Row[] = [];
  for (const c of cases) {
    process.stdout.write(`▶ ${c.name.padEnd(38)} `);
    const start = Date.now();
    try {
      const res = await withTimeout(
        registry.callTool({ name: c.name, arguments: c.args }),
        TIMEOUT_MS,
        c.name
      );
      const row = summarize(c.name, Date.now() - start, res);
      rows.push(row);
      const tag =
        row.status === "PASS" ? "PASS" : row.status === "EMPTY" ? "EMPTY" : "FAIL";
      console.log(`${tag.padEnd(5)} ${row.ms}ms ${row.bytes}B`);
      if (row.detail) console.log(`     ↳ ${row.detail}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      rows.push({
        name: c.name,
        status: "FAIL",
        ms: Date.now() - start,
        bytes: 0,
        detail: msg.slice(0, 240),
      });
      console.log(`FAIL  ${Date.now() - start}ms`);
      console.log(`     ↳ ${msg.slice(0, 240)}`);
    }
  }

  const pass = rows.filter((r) => r.status === "PASS").length;
  const empty = rows.filter((r) => r.status === "EMPTY").length;
  const fail = rows.filter((r) => r.status === "FAIL").length;
  console.log(`\n=== Summary ===`);
  console.log(`PASS  ${pass}/${rows.length}`);
  console.log(`EMPTY ${empty}/${rows.length}`);
  console.log(`FAIL  ${fail}/${rows.length}`);

  if (fail > 0 || empty > 0) {
    console.log(`\n=== Issues ===`);
    for (const r of rows.filter((x) => x.status !== "PASS")) {
      console.log(`[${r.status}] ${r.name}: ${r.detail}`);
    }
  }

  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(2);
});
