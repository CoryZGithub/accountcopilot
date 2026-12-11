"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { PendingActionState } from "@/lib/types";

interface PendingActionCardProps {
  action: PendingActionState;
  onDecide: (actionId: string, decision: "approve" | "cancel") => void;
}

function formatActionType(actionType: string): string {
  return actionType
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function PendingActionCard({
  action,
  onDecide,
}: PendingActionCardProps) {
  const isPending =
    action.decisionState === "pending" || action.decisionState === "error";
  const isSubmitting = action.decisionState === "submitting";
  const isExecuted = action.decisionState === "executed";
  const isCancelled = action.decisionState === "cancelled";

  const detailEntries = Object.entries(action.details || {});

  const containerStyle = isExecuted
    ? "border-emerald-200 bg-emerald-50/50"
    : isCancelled
      ? "border-slate-200 bg-slate-50/80"
      : "border-amber-300 bg-amber-50/50";

  return (
    <div
      className={`mt-3 overflow-hidden rounded-xl border ${containerStyle} shadow-2xs transition-colors`}
    >
      {/* Top Banner */}
      <div className="flex items-start justify-between gap-2 border-b border-black/5 px-3.5 py-2.5">
        <div className="flex items-start gap-2">
          {isExecuted ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : isCancelled ? (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-900">
                {isExecuted
                  ? "Action Executed"
                  : isCancelled
                    ? "Action Cancelled"
                    : "Confirmation Required"}
              </span>
              <span className="rounded bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 ring-1 ring-slate-200">
                {formatActionType(action.action_type)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-700">{action.summary}</p>
          </div>
        </div>
        <span className="shrink-0 font-mono text-[10px] text-slate-500">
          {action.resource_id}
        </span>
      </div>

      {/* Details Grid */}
      {detailEntries.length > 0 ? (
        <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 bg-white/70 px-3.5 py-2.5 text-[11px] sm:grid-cols-2">
          {detailEntries.map(([key, value]) => (
            <div key={key} className="flex items-baseline justify-between gap-2">
              <span className="font-medium text-slate-500">
                {key.replace(/_/g, " ")}
              </span>
              <span className="truncate font-mono text-slate-800">
                {formatDetailValue(value)}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {/* Error Message */}
      {action.errorMessage ? (
        <div className="flex items-center gap-1.5 border-t border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{action.errorMessage}</span>
        </div>
      ) : null}

      {/* Outcome or Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 bg-white/80 px-3.5 py-2.5">
        {isPending || isSubmitting ? (
          <>
            <span className="text-[11px] text-slate-500">
              Human-in-the-loop write guardrail · Action ID{" "}
              <code className="font-mono text-slate-700">{action.action_id}</code>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onDecide(action.action_id, "cancel")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onDecide(action.action_id, "approve")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Action
                  </>
                )}
              </button>
            </div>
          </>
        ) : (
          <div className="w-full space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`font-medium ${
                  isExecuted ? "text-emerald-800" : "text-slate-600"
                }`}
              >
                {action.confirmationMessage ||
                  (isExecuted
                    ? "Action approved and executed. Account state refreshed."
                    : "Action cancelled. No changes were made.")}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  isExecuted
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {action.decisionState}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
