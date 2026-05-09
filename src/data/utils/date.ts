/**
 * @fileoverview Date formatting utilities.
 * Provides ISO date formatting and date range calculations.
 * Used throughout application for consistent date handling.
 */

export function formatDateISO(date: Date): string {
  return date.toISOString().split("T")[0] ?? "";
}

export const formatDate = formatDateISO;

export function getStartDateStr(monthsBack: number = 13): string {
  const now = new Date();
  const startDate = new Date(now);
  startDate.setMonth(startDate.getMonth() - monthsBack);
  return startDate.toISOString().split("T")[0] ?? "";
}
