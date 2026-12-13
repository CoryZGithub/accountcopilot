import { ChartNoAxesColumn } from "lucide-react";
import type { AccountMetrics, AccountOrg, AssistantTrace } from "@/lib/types";

const count = new Intl.NumberFormat("en-US");
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

function UsageRow({ label, used, limit, unit }: {
  label: string;
  used: number;
  limit: number;
  unit: string;
}) {
  const over = used > limit;
  const capacity = Math.max(used, limit);
  // Scale an over-limit bar to total use so the striped part shows only the excess.
  const included = capacity > 0 ? Math.min(used, limit) / capacity : 0;
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="font-semibold">{label}</span>
        <span className="flex items-baseline gap-2 tabular-nums">
          <span className="text-xs text-slate-600">
            {count.format(used)} of {count.format(limit)}{unit === "GB" && " GB"}
          </span>
          {unit !== "seats" && limit > 0 && (
            <span className={over ? "font-bold text-amber-700" : "font-semibold text-slate-800"}>
              {percent.format(used / limit)}
            </span>
          )}
        </span>
      </div>
      <div aria-hidden="true" className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="bg-blue-600" style={{ width: `${included * 100}%` }} />
        {over && <div className="usage-overage flex-1" />}
      </div>
      {over && <p className="mt-1.5 text-xs font-semibold text-amber-700">
        {count.format(used - limit)} {unit} over quota
      </p>}
    </li>
  );
}

type Usage = Pick<AccountMetrics, "api_calls_used" | "api_calls_limit" | "storage_gb_used" | "storage_gb_limit">;

// Keep each answer tied to its original lookup even after a refresh.
export function UsageReply({ trace, orgId }: { trace?: AssistantTrace; orgId: string }) {
  if (!trace?.done || trace.error || trace.guardrailPre?.status !== "PASS" || trace.guardrailPost?.abstained) return null;
  const data = trace.toolCalls.find(tool => tool.tool_name === "get_usage_metrics" &&
    tool.status === "ok" && tool.tenant_scope.org_id === orgId)?.sanitized_payload;
  if (!data || typeof data.plan_tier !== "string") return null;
  const { api_calls_used, api_calls_limit, storage_gb_used, storage_gb_limit } = data;
  if (typeof api_calls_used !== "number" || typeof api_calls_limit !== "number" ||
      typeof storage_gb_used !== "number" || typeof storage_gb_limit !== "number") return null;
  return <UsagePanel plan={data.plan_tier} metrics={{ api_calls_used, api_calls_limit, storage_gb_used, storage_gb_limit }} />;
}

export function UsagePanel({ plan, metrics, seats }: {
  plan: string;
  metrics: Usage;
  seats?: Pick<AccountOrg, "seats_used" | "seat_limit">;
}) {
  return (
    <section aria-label="Plan usage" className="usage-panel rounded-2xl border border-slate-200 bg-white p-4 text-sm">
      <h3 className="mb-3 flex items-center gap-2 font-bold">
        <ChartNoAxesColumn size={17} className="text-blue-700" />
        Plan usage
        <span className="ml-auto text-xs font-medium text-slate-500">{plan}</span>
      </h3>
      <ul className="space-y-3.5">
        <UsageRow label="Data API calls" used={metrics.api_calls_used} limit={metrics.api_calls_limit} unit="calls" />
        <UsageRow label="Storage" used={metrics.storage_gb_used} limit={metrics.storage_gb_limit} unit="GB" />
        {seats && <UsageRow label="Seats" used={seats.seats_used} limit={seats.seat_limit} unit="seats" />}
      </ul>
      <p className="mt-4 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-600">
        Apps use the data API to send data, start processing jobs and fetch results.
        Your plan includes a monthly allowance of live requests. Test calls don’t count.
      </p>
    </section>
  );
}
