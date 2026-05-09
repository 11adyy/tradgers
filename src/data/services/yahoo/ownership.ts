/**
 * @fileoverview Ownership data service.
 * Fetches institutional and insider ownership data from Yahoo Finance.
 * Provides ownership analysis and major holders information.
 */

import { yahooFinanceService } from "./finance";

interface YahooInstitutionalHolder {
  organization?: string;
  position?: { raw: number };
  pctHeld?: { raw: number };
  value?: { raw: number };
  reportDate?: { fmt: string };
}

interface YahooInsiderHolder {
  name?: string;
  relation?: string;
  positionDirect?: { raw: number };
  latestTransDate?: { fmt: string };
}

export interface InstitutionalHolder {
  name: string;
  shares: number;
  percent_held: number;
  value_usd: number;
  report_date?: string;
}

export interface InsiderHolder {
  name: string;
  relation: string;
  shares: number;
  latest_transaction_date?: string;
}

export interface InstitutionalOwnershipResult {
  symbol: string;
  ownership_breakdown: {
    insider_percent: number;
    institution_percent: number;
    institution_float_percent: number;
    institution_count: number;
  };
  top_institutional_holders: InstitutionalHolder[];
  top_insider_holders: InsiderHolder[];
  summary: {
    largest_holder: string;
    top_5_concentration: number;
    ownership_type:
      | "institution_heavy"
      | "insider_heavy"
      | "balanced"
      | "retail_heavy";
  };
}

export async function getInstitutionalOwnership(
  symbol: string,
  topN: number = 10
): Promise<InstitutionalOwnershipResult> {
  const normalizedSymbol = symbol.toUpperCase();

  const data = await yahooFinanceService.fetchQuoteSummary<{
    institutionOwnership?: { ownershipList: YahooInstitutionalHolder[] };
    majorHoldersBreakdown?: {
      insidersPercentHeld?: { raw: number };
      institutionsPercentHeld?: { raw: number };
      institutionsFloatPercentHeld?: { raw: number };
      institutionsCount?: { raw: number };
    };
    insiderHolders?: { holders: YahooInsiderHolder[] };
  }>(normalizedSymbol, [
    "institutionOwnership",
    "majorHoldersBreakdown",
    "insiderHolders",
  ]);

  const institutionList = data.institutionOwnership?.ownershipList ?? [];
  const breakdown = data.majorHoldersBreakdown;
  const insiderList = data.insiderHolders?.holders ?? [];

  const topInstitutionalHolders: InstitutionalHolder[] = institutionList
    .slice(0, topN)
    .map(holder => ({
      name: holder.organization ?? "Unknown",
      shares: holder.position?.raw ?? 0,
      percent_held: holder.pctHeld?.raw
        ? parseFloat((holder.pctHeld.raw * 100).toFixed(2))
        : 0,
      value_usd: holder.value?.raw ?? 0,
      report_date: holder.reportDate?.fmt,
    }));

  const sortedInsiders = [...insiderList].sort(
    (a, b) => (b.positionDirect?.raw ?? 0) - (a.positionDirect?.raw ?? 0)
  );
  const topInsiderHolders: InsiderHolder[] = sortedInsiders
    .slice(0, topN)
    .map(holder => ({
      name: holder.name ?? "Unknown",
      relation: holder.relation ?? "Unknown",
      shares: holder.positionDirect?.raw ?? 0,
      latest_transaction_date: holder.latestTransDate?.fmt,
    }));

  const insiderPercent = breakdown?.insidersPercentHeld?.raw
    ? parseFloat((breakdown.insidersPercentHeld.raw * 100).toFixed(2))
    : 0;
  const institutionPercent = breakdown?.institutionsPercentHeld?.raw
    ? parseFloat((breakdown.institutionsPercentHeld.raw * 100).toFixed(2))
    : 0;
  const institutionFloatPercent = breakdown?.institutionsFloatPercentHeld?.raw
    ? parseFloat((breakdown.institutionsFloatPercentHeld.raw * 100).toFixed(2))
    : 0;
  const institutionCount = breakdown?.institutionsCount?.raw ?? 0;

  const top5Shares = topInstitutionalHolders
    .slice(0, 5)
    .reduce((sum, h) => sum + h.percent_held, 0);

  let ownershipType:
    | "institution_heavy"
    | "insider_heavy"
    | "balanced"
    | "retail_heavy";
  if (institutionPercent >= 60) {
    ownershipType = "institution_heavy";
  } else if (insiderPercent >= 30) {
    ownershipType = "insider_heavy";
  } else if (institutionPercent >= 30 && institutionPercent < 60) {
    ownershipType = "balanced";
  } else {
    ownershipType = "retail_heavy";
  }

  return {
    symbol: normalizedSymbol,
    ownership_breakdown: {
      insider_percent: insiderPercent,
      institution_percent: institutionPercent,
      institution_float_percent: institutionFloatPercent,
      institution_count: institutionCount,
    },
    top_institutional_holders: topInstitutionalHolders,
    top_insider_holders: topInsiderHolders,
    summary: {
      largest_holder: topInstitutionalHolders[0]?.name ?? "N/A",
      top_5_concentration: parseFloat(top5Shares.toFixed(2)),
      ownership_type: ownershipType,
    },
  };
}
