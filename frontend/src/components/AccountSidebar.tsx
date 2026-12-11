"use client";

import { useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  LifeBuoy,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Users,
  Webhook,
  X,
} from "lucide-react";
import type { AccountSummaryResponse } from "@/lib/types";
import {
  clampPercentage,
  formatCompactNumber,
  formatCurrencyCents,
  formatShortDate,
} from "@/lib/format";

interface AccountSidebarProps {
  summary: AccountSummaryResponse | null;
  loading: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  onRefresh: () => void;
  onCloseMobile?: () => void;
}

type SidebarTab = "invoices" | "keys" | "webhooks" | "tickets";

function getStatusPillStyle(status: string): string {
  const s = status.toLowerCase();
  if (
    s === "paid" ||
    s === "active" ||
    s === "healthy" ||
    s === "resolved" ||
    s === "closed"
  ) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (
    s === "overdue" ||
    s === "past_due" ||
    s === "unpaid" ||
    s === "paused" ||
    s === "failing" ||
    s === "degraded" ||
    s === "revoked" ||
    s === "urgent" ||
    s === "high"
  ) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  if (
    s === "open" ||
    s === "pending" ||
    s === "in_progress" ||
    s === "warning" ||
    s === "medium"
  ) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export function AccountSidebar({
  summary,
  loading,
  error,
  lastSyncedAt,
  onRefresh,
  onCloseMobile,
}: AccountSidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>("invoices");

  const apiPct = summary
    ? clampPercentage(
        summary.metrics.api_calls_used,
        summary.metrics.api_calls_limit
      )
    : 0;
  const storagePct = summary
    ? clampPercentage(
        summary.metrics.storage_gb_used,
        summary.metrics.storage_gb_limit
      )
    : 0;
  const seatPct = summary
    ? clampPercentage(summary.org.seats_used, summary.org.seat_limit)
    : 0;

  const hasUnpaid = (summary?.metrics.unpaid_invoices_total_cents ?? 0) > 0;

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-white">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Live Account Snapshot
          </h2>
          <p className="text-[11px] text-slate-500">
            {lastSyncedAt ? `Synced ${lastSyncedAt}` : "Server-scoped tenant view"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh account summary"
            title="Refresh account snapshot"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          {onCloseMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 lg:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {error && !summary ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-700">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Unable to load account
            </div>
            <p className="mt-1 text-rose-600/90">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-2.5 inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : !summary ? (
          <div className="space-y-3 animate-pulse">
            <div className="h-32 rounded-xl bg-slate-100" />
            <div className="h-24 rounded-xl bg-slate-100" />
            <div className="h-44 rounded-xl bg-slate-100" />
          </div>
        ) : (
          <>
            {/* Org Plan Card */}
            <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-900">
                    {summary.org.name}
                  </h3>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                    {summary.org.org_id}
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 capitalize">
                  {summary.org.plan_tier}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">{summary.org.region}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate">
                    Renews {formatShortDate(summary.org.renewal_date)}
                  </span>
                </div>
              </div>

              {/* Seats bar */}
              <div className="mt-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 font-medium text-slate-600">
                    <Users className="h-3 w-3 text-slate-400" />
                    Seats
                  </span>
                  <span className="font-mono font-medium text-slate-800">
                    {summary.org.seats_used} / {summary.org.seat_limit}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-slate-800 transition-all duration-300"
                    style={{ width: `${seatPct}%` }}
                  />
                </div>
              </div>

              {/* Active Signed-in User */}
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-[11px]">
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-800">
                    {summary.user.name}
                  </div>
                  <div className="truncate text-[10px] text-slate-500">
                    {summary.user.email}
                  </div>
                </div>
                <span className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 uppercase">
                  {summary.user.role}
                </span>
              </div>
            </section>

            {/* Unpaid Invoice Alert */}
            {hasUnpaid ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="min-w-0">
                  <div className="font-semibold">
                    Unpaid Balance:{" "}
                    {formatCurrencyCents(
                      summary.metrics.unpaid_invoices_total_cents
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-rose-700/90">
                    Ask AccountCopilot to explain invoice charges or overages.
                  </p>
                </div>
              </div>
            ) : null}

            {/* Pending Actions Badge */}
            {summary.pending_actions.length > 0 ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <div className="flex items-center gap-1.5 font-medium">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    {summary.pending_actions.length} pending confirmation
                    {summary.pending_actions.length > 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            ) : null}

            {/* Usage & Quotas */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">API Calls</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-900">
                    {formatCompactNumber(summary.metrics.api_calls_used)} /{" "}
                    {formatCompactNumber(summary.metrics.api_calls_limit)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      apiPct >= 95
                        ? "bg-rose-500"
                        : apiPct >= 80
                          ? "bg-amber-500"
                          : "bg-indigo-600"
                    }`}
                    style={{ width: `${apiPct}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                  <span>{apiPct}% of monthly quota</span>
                  {apiPct >= 90 ? (
                    <span className="font-medium text-rose-600">
                      Near / over limit
                    </span>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-medium text-slate-700">
                    <Database className="h-3 w-3 text-slate-400" />
                    Storage
                  </span>
                  <span className="font-mono text-[11px] font-medium text-slate-800">
                    {summary.metrics.storage_gb_used} /{" "}
                    {summary.metrics.storage_gb_limit} GB
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-sky-500 transition-all duration-300"
                    style={{ width: `${storagePct}%` }}
                  />
                </div>
              </div>

              {/* Compact KPI Strip */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-center">
                  <div className="font-mono text-xs font-semibold text-slate-900">
                    {summary.metrics.active_api_keys}
                  </div>
                  <div className="text-[10px] text-slate-500">Active Keys</div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-center">
                  <div
                    className={`font-mono text-xs font-semibold ${
                      summary.metrics.unhealthy_webhooks > 0
                        ? "text-rose-600"
                        : "text-emerald-600"
                    }`}
                  >
                    {summary.metrics.unhealthy_webhooks}
                  </div>
                  <div className="text-[10px] text-slate-500">Hook Alerts</div>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-center">
                  <div className="font-mono text-xs font-semibold text-slate-900">
                    {summary.metrics.open_tickets}
                  </div>
                  <div className="text-[10px] text-slate-500">Open Tickets</div>
                </div>
              </div>
            </section>

            {/* Compact Tabbed Resource Preview */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div
                className="grid grid-cols-4 border-b border-slate-200 bg-slate-50/80 p-1"
                role="tablist"
                aria-label="Account resources"
              >
                {(
                  [
                    {
                      id: "invoices",
                      label: "Billing",
                      icon: Receipt,
                      count: summary.invoices.length,
                    },
                    {
                      id: "keys",
                      label: "Keys",
                      icon: KeyRound,
                      count: summary.api_keys.length,
                    },
                    {
                      id: "webhooks",
                      label: "Hooks",
                      icon: Webhook,
                      count: summary.webhooks.length,
                    },
                    {
                      id: "tickets",
                      label: "Tickets",
                      icon: LifeBuoy,
                      count: summary.tickets.length,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition-colors ${
                        isActive
                          ? "bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200/80"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <Icon className="h-3 w-3" />
                        <span>{tab.count}</span>
                      </div>
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="divide-y divide-slate-100">
                {activeTab === "invoices" ? (
                  summary.invoices.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">
                      No invoices found.
                    </p>
                  ) : (
                    summary.invoices.map((inv) => (
                      <div
                        key={inv.invoice_id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900">
                            {inv.period}
                          </div>
                          <div className="truncate font-mono text-[10px] text-slate-500">
                            {inv.invoice_id} · Due {formatShortDate(inv.due_at)}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono font-semibold text-slate-900">
                            {formatCurrencyCents(inv.amount_cents)}
                          </div>
                          <span
                            className={`mt-0.5 inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize ${getStatusPillStyle(
                              inv.status
                            )}`}
                          >
                            {inv.status}
                          </span>
                        </div>
                      </div>
                    ))
                  )
                ) : null}

                {activeTab === "keys" ? (
                  summary.api_keys.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">
                      No API keys configured.
                    </p>
                  ) : (
                    summary.api_keys.map((key) => (
                      <div
                        key={key.key_id}
                        className="space-y-1 px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-slate-900">
                            {key.name}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize ${getStatusPillStyle(
                              key.status
                            )}`}
                          >
                            {key.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
                            {key.key_prefix}•••
                          </code>
                          <span>{key.key_id}</span>
                        </div>
                        {key.scopes.length > 0 ? (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {key.scopes.slice(0, 3).map((scope) => (
                              <span
                                key={scope}
                                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-600"
                              >
                                {scope}
                              </span>
                            ))}
                            {key.scopes.length > 3 ? (
                              <span className="text-[9px] text-slate-400">
                                +{key.scopes.length - 3}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ))
                  )
                ) : null}

                {activeTab === "webhooks" ? (
                  summary.webhooks.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">
                      No webhook endpoints configured.
                    </p>
                  ) : (
                    summary.webhooks.map((wh) => (
                      <div
                        key={wh.webhook_id}
                        className="space-y-1 px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px] font-medium text-slate-800">
                            {wh.url.replace(/^https?:\/\//, "")}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize ${getStatusPillStyle(
                              wh.status
                            )}`}
                          >
                            {wh.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>{wh.events.join(", ")}</span>
                          {wh.failure_count > 0 ? (
                            <span className="font-semibold text-rose-600">
                              {wh.failure_count} failures
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-emerald-600">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              OK
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )
                ) : null}

                {activeTab === "tickets" ? (
                  summary.tickets.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-500">
                      No support tickets yet.
                    </p>
                  ) : (
                    summary.tickets.map((ticket) => (
                      <div
                        key={ticket.ticket_id}
                        className="space-y-1 px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2 font-medium text-slate-900">
                            {ticket.subject}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize ${getStatusPillStyle(
                              ticket.status
                            )}`}
                          >
                            {ticket.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span className="font-mono">{ticket.ticket_id}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="capitalize">{ticket.category}</span>
                            <span>·</span>
                            <span
                              className={`font-semibold uppercase ${
                                ticket.priority === "high" ||
                                ticket.priority === "urgent"
                                  ? "text-rose-600"
                                  : "text-slate-600"
                              }`}
                            >
                              {ticket.priority}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )
                ) : null}
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
