import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { AccountSummaryResponse, ApiKeyItem, TicketItem, WebhookItem } from "@/lib/types";
import { formatCurrencyCents, formatInvoiceCharges, formatShortDate } from "@/lib/format";
import { InvoiceButton } from "./InvoiceButton";

const statusStyles: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  paid: "bg-emerald-50 text-emerald-700",
  resolved: "bg-emerald-50 text-emerald-700",
  auto_paused: "bg-amber-50 text-amber-800",
  paused: "bg-amber-50 text-amber-800",
  past_due: "bg-rose-50 text-rose-700",
  revoked: "bg-slate-100 text-slate-600",
};

export function Status({ value }: { value: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[value] ?? "bg-blue-50 text-blue-700"}`}>
      <span className="size-1.5 rounded-full bg-current" />
      {value === "auto_paused" ? "Paused automatically" : value[0].toUpperCase() + value.slice(1).replaceAll("_", " ")}
    </span>
  );
}

function Records({ intro, children }: { intro: string; children: ReactNode[] }) {
  return (
    <div className="space-y-3">
      <p className="mb-4 text-slate-600">{intro}</p>
      {children.length ? children : <p>No records found.</p>}
    </div>
  );
}

function RecordCard({ title, status, children }: { title: string; status: string; children: ReactNode }) {
  return (
    <article className="rounded-2xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">{title}</h3>
        <Status value={status} />
      </div>
      {children}
    </article>
  );
}

const dateTime = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

function timestamp(value: string | null) {
  return value ? dateTime.format(new Date(value)) : "Never";
}

function Fields({ rows, layout = "" }: { rows: [string, string][]; layout?: string }) {
  return (
    <dl className={`mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px] ${layout}`}>
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="mt-0.5 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function TechnicalDetails({ rows }: { rows: [string, string][] }) {
  return (
    <details className="group mt-3">
      <summary className="flex w-fit cursor-pointer items-center gap-1 text-[13px] font-semibold text-blue-700">
        Technical details <ChevronDown size={14} className="group-open:rotate-180" />
      </summary>
      <Fields rows={rows} />
    </details>
  );
}

export function Invoices({ summary }: { summary: AccountSummaryResponse }) {
  return (
    <Records intro="Your subscription covers data processing, storage and a monthly allowance of data API requests.">
      {summary.invoices.map(invoice => (
        <RecordCard key={invoice.invoice_id} title={`${formatCurrencyCents(invoice.amount_cents)} · ${invoice.invoice_id}`} status={invoice.status}>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1 text-[13px] text-slate-600">
              <p>Service period · {invoice.period.split(" to ").map(formatShortDate).join(" – ")}</p>
              <p>Issued {formatShortDate(invoice.issued_at)}{invoice.status !== "paid" && " · Due " + formatShortDate(invoice.due_at)}</p>
              {invoice.overage_requests > 0 && <p className="max-w-md text-slate-800">{formatInvoiceCharges(invoice)}</p>}
            </div>
            <InvoiceButton org={summary.org} invoice={invoice} apiLimit={summary.metrics.api_calls_limit} />
          </div>
        </RecordCard>
      ))}
    </Records>
  );
}

const permissions: Record<string, string> = {
  read: "Read data", write: "Change data", webhooks: "Manage webhooks", billing: "View billing",
};

export function ApiKeys({ keys }: { keys: ApiKeyItem[] }) {
  return (
    <Records intro="API keys let apps connect to NimbusCloud. Test keys use sample data and don’t incur charges.">
      {keys.map(key => (
        <RecordCard key={key.key_id} title={key.name} status={key.status}>
          {key.purpose && <p className="mt-1 text-slate-600">{key.purpose}</p>}
          <Fields layout="md:grid md:grid-cols-[1fr_2.5fr_1.7fr]" rows={[
            ["Environment", key.key_prefix.startsWith("nc_test_") ? "Test" : key.key_prefix.startsWith("nc_live_") ? "Production" : "Unknown"],
            ["Permissions", key.scopes.map(scope => permissions[scope] ?? scope).join(" · ") || "None"],
            ["Last used", timestamp(key.last_used_at)],
          ]} />
          <TechnicalDetails rows={[
            ["Key ID", key.key_id], ["Masked prefix", key.key_prefix], ["Created", formatShortDate(key.created_at)],
          ]} />
        </RecordCard>
      ))}
    </Records>
  );
}

const eventLabels: Record<string, string> = {
  "invoice.issued": "Invoice issued",
  "invoice.paid": "Invoice paid",
  "invoice.payment_failed": "Payment failed",
  "usage.threshold": "Usage threshold reached",
  "job.completed": "Processing job completed",
  "job.failed": "Processing job failed",
  "api_key.revoked": "API key revoked",
};

function webhookTitle(events: string[]) {
  if (events.some(event => event.startsWith("job."))) return "Processing and usage alerts";
  if (events.includes("api_key.revoked")) return "Security and billing alerts";
  if (events.includes("invoice.payment_failed")) return "Failed payment alerts";
  if (events.length && events.every(event => event.startsWith("invoice."))) return "Invoice notifications";
  return "Event notifications";
}

function deliveryResult(code: number | null) {
  if (code === null) return "No response recorded";
  if (code === 504) return "Gateway timed out (HTTP 504)";
  return code >= 200 && code < 300 ? `Delivered (HTTP ${code})` : `Failed (HTTP ${code})`;
}

export function Webhooks({ hooks }: { hooks: WebhookItem[] }) {
  return (
    <Records intro="Webhooks send updates to your apps automatically. A paused webhook stops sending updates.">
      {[...hooks].sort((a, b) => Number(a.status === "active") - Number(b.status === "active")).map(hook => (
        <RecordCard key={hook.webhook_id} title={webhookTitle(hook.events)} status={hook.status}>
          <p className="mt-2 text-slate-600">{hook.events.map(event => eventLabels[event] ?? event).join(" · ")}</p>
          {hook.status === "auto_paused" && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
              NimbusCloud paused this webhook after {hook.failure_count} failed deliveries in a row.
              Check that the destination responds before resuming it.
            </p>
          )}
          <Fields layout="md:grid md:grid-cols-[1.4fr_1fr_1.3fr]" rows={[
            ["Destination", hook.url],
            ["Last attempt", timestamp(hook.last_delivery_at)],
            ["Result", deliveryResult(hook.last_status_code)],
          ]} />
          <TechnicalDetails rows={[
            ["Webhook ID", hook.webhook_id], ["Event names", hook.events.join(", ")],
            ["Recorded failures", String(hook.failure_count)],
          ]} />
        </RecordCard>
      ))}
    </Records>
  );
}

const priorities: Record<string, string> = {
  P1: "Critical", P2: "High", P3: "Normal", P4: "Low",
};

export function Tickets({ tickets }: { tickets: TicketItem[] }) {
  return (
    <Records intro="Track requests your team has sent to NimbusCloud support. Use the ticket number when following up.">
      {tickets.map(ticket => (
        <RecordCard key={ticket.ticket_id} title={ticket.subject} status={ticket.status}>
          <p className="my-3 whitespace-pre-wrap leading-relaxed text-slate-700">{ticket.description}</p>
          <Fields rows={[
            ["Ticket", ticket.ticket_id],
            ["Priority", priorities[ticket.priority] ? `${priorities[ticket.priority]} (${ticket.priority})` : ticket.priority],
            ["Category", ticket.category[0].toUpperCase() + ticket.category.slice(1)],
            ["Opened", timestamp(ticket.created_at)],
            ["Last updated", timestamp(ticket.updated_at)],
          ]} />
        </RecordCard>
      ))}
    </Records>
  );
}
