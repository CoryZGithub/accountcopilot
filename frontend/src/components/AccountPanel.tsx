import { useState } from "react";
import {
  ArrowRight, Building2, ChevronDown, KeyRound, LayoutGrid, LifeBuoy,
  ReceiptText, RefreshCw, Webhook, X,
} from "lucide-react";
import { accountSections, type AccountSection, type AccountSummaryResponse } from "@/lib/types";
import { formatCurrencyCents, formatInvoiceCharges, formatShortDate } from "@/lib/format";
import { ApiKeys, Invoices, Status, Tickets, Webhooks } from "./AccountRecords";
import { UsagePanel } from "./UsagePanel";

type Section = "Overview" | AccountSection;

const icons = {
  Overview: LayoutGrid,
  Invoices: ReceiptText,
  "API keys": KeyRound,
  Webhooks: Webhook,
  "Support tickets": LifeBuoy,
};

interface AccountPanelProps {
  initialSection?: AccountSection;
  summary: AccountSummaryResponse | null;
  loading: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  onRefresh?: () => void;
  onClose: () => void;
  onSwitch: () => void;
}

function Overview({ summary, open }: { summary: AccountSummaryResponse; open: (section: Section) => void }) {
  const { org, metrics, invoices, pending_actions } = summary;
  const latest = invoices[0];
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl bg-blue-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold">NimbusCloud {org.plan_tier}</h3>
            <Status value={org.status} />
          </div>
          <p className="mt-2 leading-relaxed text-slate-700">
            {org.service_description ?? "NimbusCloud processes your app’s data and stores the results."}
          </p>
          <dl className="mt-4 space-y-2 border-t border-blue-200 pt-4 text-[13px] text-slate-600">
            {[
              ["Renews", formatShortDate(org.renewal_date)],
              ["Data region", org.region],
              ["Billing email", org.billing_email],
              ["Outstanding balance", formatCurrencyCents(metrics.unpaid_invoices_total_cents)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-2">
                <dt>{label}</dt>
                <dd className="font-semibold text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <UsagePanel plan={org.plan_tier} metrics={metrics} seats={org} />
      </div>
      {latest && (
        <button className="account-shortcut" onClick={() => open("Invoices")}>
          <ReceiptText size={19} className="text-blue-700" />
          <span>
            <strong>Latest invoice · {formatCurrencyCents(latest.amount_cents)}</strong>
            <span className="mt-1 block text-[13px] text-slate-600">
              {formatInvoiceCharges(latest)}
            </span>
          </span>
          <ArrowRight className="ml-auto text-blue-700" size={17} />
        </button>
      )}
      {metrics.unhealthy_webhooks > 0 && (
        <button className="account-shortcut" onClick={() => open("Webhooks")}>
          <Webhook size={19} className="text-amber-700" />
          <strong>{metrics.unhealthy_webhooks} {metrics.unhealthy_webhooks === 1 ? "webhook is" : "webhooks are"} paused</strong>
          <ArrowRight className="ml-auto text-blue-700" size={17} />
        </button>
      )}
      {pending_actions.length > 0 && (
        <section className="mt-4 rounded-xl bg-amber-50 p-4">
          <h3 className="font-bold">Awaiting approval in chat</h3>
          {pending_actions.map(action => <p className="mt-2" key={action.action_id}>{action.summary} · {action.resource_id}</p>)}
        </section>
      )}
    </>
  );
}

export function AccountPanel({
  initialSection, summary, loading, error, lastSyncedAt, onRefresh, onClose, onSwitch,
}: AccountPanelProps) {
  const [section, open] = useState<Section>(initialSection ?? "Overview");
  return (
    <>
      <header className="flex items-center gap-3 px-4 py-4 sm:px-6 sm:py-5">
        <span className="tile-icon blue"><Building2 size={20} /></span>
        <div className="min-w-0">
          <h2>
            <button type="button" className="flex items-center gap-2 text-left text-lg font-bold tracking-tight hover:text-blue-600"
              title="Switch demo account" onClick={onSwitch}>
              {summary?.org.name ?? "Demo account"} <ChevronDown size={17} />
            </button>
          </h2>
          {summary && <p className="text-xs text-slate-600 sm:text-sm">
            {summary.user.name} · <span className="capitalize">{summary.user.role}</span> · {summary.user.email}
          </p>}
        </div>
        <button className="icon-button ml-auto" aria-label="Close account" onClick={onClose}><X size={19} /></button>
      </header>
      <nav aria-label="Account sections" className="account-nav">
        {(["Overview", ...accountSections] as const).map(name => {
          const Icon = icons[name];
          return (
            <button key={name} aria-current={section === name ? "page" : undefined}
              aria-label={name} onClick={() => open(name)}>
              <Icon size={17} />
              {name === "Support tickets" ? <><span className="hidden md:inline">{name}</span><span className="md:hidden">Tickets</span></> : name}
            </button>
          );
        })}
      </nav>
      <div key={section} className="min-h-0 flex-1 overflow-y-auto p-4 text-sm sm:p-6">
        {error && <p role="alert" className="mb-4 text-red-700">Couldn’t refresh account data. Please try again.</p>}
        {!summary && loading && <p role="status">Loading account…</p>}
        {summary && (
          <>
            {section === "Overview" && <Overview summary={summary} open={open} />}
            {section === "Invoices" && <Invoices summary={summary} />}
            {section === "API keys" && <ApiKeys keys={summary.api_keys} />}
            {section === "Webhooks" && <Webhooks hooks={summary.webhooks} />}
            {section === "Support tickets" && <Tickets tickets={summary.tickets} />}
          </>
        )}
      </div>
      <footer className="flex items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:px-6">
        <span>Demo account{lastSyncedAt && " · Updated " + lastSyncedAt}</span>
        {onRefresh ? (
          <button className="text-button" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        ) : "Sample account snapshot"}
      </footer>
    </>
  );
}
