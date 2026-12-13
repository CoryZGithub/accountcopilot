import type { InvoiceItem } from "./types";

export function formatCurrencyCents(cents: number): string {
  const dollars = cents / 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(dollars);
}

export function formatInvoiceCharges(invoice: InvoiceItem): string {
  const base = formatCurrencyCents(Math.round(invoice.base_amount_usd * 100));
  const subscription = `${base} for monthly data processing and storage`;
  const calls = invoice.overage_requests;
  if (!calls) return subscription + ". No extra usage charges.";
  const overageCents = Math.round(invoice.overage_amount_usd * 100);
  const rate = formatCurrencyCents(Math.round(overageCents * 1000 / calls));
  return `${subscription} plus ${formatCurrencyCents(overageCents)} for ${calls.toLocaleString("en-US")} extra requests at ${rate} per 1,000.`;
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return value.toLocaleString("en-US");
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "Never";
  // Date-only billing fields represent calendar days in every time zone.
  const parsed = new Date(/^\d{4}-\d\d-\d\d$/.test(iso) ? iso + "T00:00:00" : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(parsed);
}

export function formatLatencyMs(ms: number | undefined): string {
  if (ms === undefined || Number.isNaN(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatCostUsd(usd: number | undefined): string {
  if (usd === undefined || Number.isNaN(usd)) return "$0.0000";
  return `$${usd.toFixed(4)}`;
}

export function formatScore(score: number): string {
  if (!Number.isFinite(score)) return "0.00";
  if (score < 0.01 && score > 0) return score.toFixed(4);
  return score.toFixed(3);
}

export function clampPercentage(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((used / limit) * 100)));
}
