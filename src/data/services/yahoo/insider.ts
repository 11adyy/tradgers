/**
 * @fileoverview Insider trading data service.
 * Fetches insider trading data from Yahoo Finance.
 * Provides recent insider transactions and analysis.
 */

import { yahooFinanceService } from "./finance";

interface YahooInsiderTransaction {
  transactionText?: string;
  startDate?: { fmt: string };
  filerName?: string;
  filerRelation?: string;
  shares?: { raw: number };
  value?: { raw: number };
  ownership?: string;
}

export interface InsiderTransaction {
  date: string;
  filer_name: string;
  filer_relation: string;
  transaction_type: string;
  shares: number;
  value_usd: number | null;
  ownership_type: "direct" | "indirect";
}

export interface InsiderActivityResult {
  symbol: string;
  transactions: InsiderTransaction[];
  net_activity: {
    period: string;
    shares_bought: number;
    shares_sold: number;
    net_shares: number;
    total_insider_shares: number;
  } | null;
  summary: {
    total_transactions: number;
    buys: number;
    sells: number;
    gifts: number;
    other: number;
    net_sentiment: "buying" | "selling" | "neutral";
  };
}

function parseTransactionType(txText: string): string {
  const lowerText = txText.toLowerCase();
  if (lowerText.includes("sale")) return "Sale";
  if (lowerText.includes("gift")) return "Gift";
  if (lowerText.includes("purchase") || lowerText.includes("buy"))
    return "Purchase";
  if (lowerText.includes("exercise")) return "Option Exercise";
  if (lowerText.includes("conversion")) return "Conversion";
  return "Other";
}

export async function getInsiderActivity(
  symbol: string,
  limit: number = 25
): Promise<InsiderActivityResult> {
  const normalizedSymbol = symbol.toUpperCase();

  const data = await yahooFinanceService.fetchQuoteSummary<{
    insiderTransactions?: { transactions: YahooInsiderTransaction[] };
    netSharePurchaseActivity?: {
      period?: string;
      buyInfoShares?: { raw: number };
      sellInfoShares?: { raw: number };
      netInfoShares?: { raw: number };
      totalInsiderShares?: { raw: number };
    };
  }>(normalizedSymbol, ["insiderTransactions", "netSharePurchaseActivity"]);

  const txList = data.insiderTransactions?.transactions ?? [];
  const netActivity = data.netSharePurchaseActivity;

  const transactions: InsiderTransaction[] = txList.slice(0, limit).map(tx => {
    const txText = tx.transactionText ?? "";
    const transactionType = parseTransactionType(txText);
    const ownershipType: "direct" | "indirect" = tx.ownership
      ?.toLowerCase()
      ?.includes("indirect")
      ? "indirect"
      : "direct";

    return {
      date: tx.startDate?.fmt ?? "Unknown",
      filer_name: tx.filerName ?? "Unknown",
      filer_relation: tx.filerRelation ?? "Unknown",
      transaction_type: transactionType,
      shares: tx.shares?.raw ?? 0,
      value_usd: tx.value?.raw ?? null,
      ownership_type: ownershipType,
    };
  });

  let buys = 0;
  let sells = 0;
  let gifts = 0;
  let other = 0;

  for (const tx of transactions) {
    if (tx.transaction_type === "Purchase") buys++;
    else if (tx.transaction_type === "Sale") sells++;
    else if (tx.transaction_type === "Gift") gifts++;
    else other++;
  }

  let netSentiment: "buying" | "selling" | "neutral" = "neutral";
  if (buys > sells) netSentiment = "buying";
  else if (sells > buys) netSentiment = "selling";

  const netActivityResult = netActivity
    ? {
        period: netActivity.period ?? "6m",
        shares_bought: netActivity.buyInfoShares?.raw ?? 0,
        shares_sold: netActivity.sellInfoShares?.raw ?? 0,
        net_shares: netActivity.netInfoShares?.raw ?? 0,
        total_insider_shares: netActivity.totalInsiderShares?.raw ?? 0,
      }
    : null;

  return {
    symbol: normalizedSymbol,
    transactions,
    net_activity: netActivityResult,
    summary: {
      total_transactions: txList.length,
      buys,
      sells,
      gifts,
      other,
      net_sentiment: netSentiment,
    },
  };
}
