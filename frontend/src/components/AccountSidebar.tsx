import { ChevronDown, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AccountSection, AccountSummaryResponse } from "@/lib/types";
import { formatCurrencyCents, formatShortDate } from "@/lib/format";
import { InvoiceButton } from "./InvoiceButton";

interface AccountSidebarProps {
  initialSection?: AccountSection;
  summary: AccountSummaryResponse | null;
  loading: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  onRefresh?: () => void;
  onClose: () => void;
  onSwitch: () => void;
}

export function AccountSidebar({
  initialSection,
  summary,
  loading,
  error,
  lastSyncedAt,
  onRefresh,
  onClose,
  onSwitch,
}: AccountSidebarProps) {
  return (
    <aside className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 className="text-lg font-bold">Demo account</h2>
        <button className="icon-button" aria-label="Close account" onClick={onClose}>
          <X size={18} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5 text-sm">
        {error && (
          <p role="alert" className="mb-4 text-red-700">
            Couldn’t refresh account data. Please try again.
          </p>
        )}
        {summary ? (
          <AccountDetails {...summary} initialSection={initialSection} onSwitch={onSwitch} />
        ) : (
          loading && <p>Loading account…</p>
        )}
      </div>
      <footer className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
        <span>{lastSyncedAt && "Updated " + lastSyncedAt}</span>
        {onRefresh ? <button className="text-button" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button> : "Sample account snapshot"}
      </footer>
    </aside>
  );
}

function AccountDetails({
  org,
  user,
  metrics,
  invoices,
  api_keys,
  webhooks,
  tickets,
  pending_actions,
  onSwitch,
  initialSection,
}: AccountSummaryResponse & Pick<AccountSidebarProps, "onSwitch" | "initialSection">) {
  const target = useRef<HTMLDetailsElement>(null);
  const [showInvoices, setShowInvoices] = useState(initialSection === "Invoices");
  useEffect(() => {
    const section = target.current;
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: "start" });
  }, [initialSection]);
  const groups = [
    {
      title: "Invoices",
      rows: invoices.map((i) => [
        i.invoice_id + " · " + formatCurrencyCents(i.amount_cents),
        i.status,
        "Due " + formatShortDate(i.due_at),
      ]),
    },
    {
      title: "API keys",
      rows: api_keys.map((k) => [
        k.name,
        k.status,
        k.key_id + " · " + k.key_prefix,
        k.scopes.join(", "),
      ]),
    },
    {
      title: "Webhooks",
      rows: webhooks.map((w) => [
        w.webhook_id,
        w.status,
        w.url,
        w.failure_count + " consecutive failures",
      ]),
    },
    {
      title: "Support tickets",
      rows: tickets.map((t) => [
        t.ticket_id + " · " + t.priority,
        t.status,
        t.subject,
        formatShortDate(t.created_at),
      ]),
    },
    {
      title: "Pending approvals",
      rows: pending_actions.map((a) => [a.resource_id, a.status, a.summary]),
    },
  ];
  return (
    <>
      <button
        onClick={onSwitch}
        className="flex items-center gap-2 text-xl font-bold tracking-tight hover:text-blue-600"
      >
        {org.name} <ChevronDown size={18} />
      </button>
      <p className="mt-1 text-slate-600">
        {user.name} · <span className="capitalize">{user.role}</span> · {user.email}
      </p>
      <dl className="my-5 space-y-3 rounded-2xl bg-blue-50/70 p-4 text-slate-600">
        {[
          ["Plan", org.plan_tier + " · " + org.status.replaceAll("_", " ")],
          ["Renews", formatShortDate(org.renewal_date)],
          ["Region", org.region],
          ["Billing email", org.billing_email],
          ["Outstanding", formatCurrencyCents(metrics.unpaid_invoices_total_cents)],
          ["Seats", org.seats_used + " of " + org.seat_limit],
          [
            "API calls",
            metrics.api_calls_used.toLocaleString("en-US") +
              " of " +
              metrics.api_calls_limit.toLocaleString("en-US"),
          ],
          ["Storage", metrics.storage_gb_used + " of " + metrics.storage_gb_limit + " GB"],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-2">
            <dt>{label}</dt>
            <dd className="font-semibold text-slate-800">{value}</dd>
          </div>
        ))}
      </dl>
      {groups
        .filter((group) => group.rows.length || group.title !== "Pending approvals")
        .map((group) => (
          <details key={group.title} className="group border-b border-slate-200"
            onToggle={group.title === "Invoices" ? event => setShowInvoices(event.currentTarget.open) : undefined}
            ref={group.title === initialSection ? target : undefined}>
            <summary className="flex cursor-pointer items-center justify-between py-4 font-semibold">
              {group.title} ({group.rows.length}){" "}
              <ChevronDown size={16} className="group-open:rotate-180" />
            </summary>
            {!group.rows.length && <p className="pb-4 text-slate-500">No records found.</p>}
            {group.rows.map(([name, status, ...details], row) => (
              <div key={name} className="mb-3 rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap justify-between gap-1 font-semibold">
                  {name}{" "}
                  <span className="text-blue-700 capitalize">{status.replaceAll("_", " ")}</span>
                </div>
                {details.map((line, index) => (
                  <p key={index} className="mt-1 text-[13px] text-slate-600">
                    {line}
                  </p>
                ))}
                {group.title === "Invoices" && showInvoices && (
                  <div className="mt-2">
                    <InvoiceButton org={org} invoice={invoices[row]} apiLimit={metrics.api_calls_limit} />
                  </div>
                )}
              </div>
            ))}
          </details>
        ))}
    </>
  );
}
