"use client";

import { useState } from "react";
import {
  Activity,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Cpu,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import type {
  ChatMessage,
  CitationModalData,
  RetrievedChunk,
  TraceToolExecution,
} from "@/lib/types";
import { formatCostUsd, formatLatencyMs, formatScore } from "@/lib/format";

interface TraceInspectorProps {
  message: ChatMessage | null;
  turnIndex: number;
  onOpenCitation: (data: CitationModalData) => void;
  onClose?: () => void;
}

function ToolCallItem({ tool }: { tool: TraceToolExecution }) {
  const [expanded, setExpanded] = useState(false);

  const statusPill = (() => {
    switch (tool.status) {
      case "ok":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "confirmation_required":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "error":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
    }
  })();

  const hasArgs = Object.keys(tool.sanitized_args || {}).length > 0;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-slate-50/80"
      >
        <div className="flex min-w-0 items-start gap-2">
          {expanded ? (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <code className="truncate font-mono text-xs font-semibold text-slate-900">
                {tool.tool_name}
              </code>
              <span
                className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${statusPill}`}
              >
                {tool.status === "running"
                  ? "running"
                  : tool.status === "confirmation_required"
                    ? "confirm req"
                    : tool.status}
              </span>
            </div>
            {/* Server-injected TenantContext badge */}
            <div className="mt-1 inline-flex flex-wrap items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
              <Lock className="h-2.5 w-2.5 text-emerald-600" />
              <span>TenantContext:</span>
              <span className="font-semibold text-slate-800">
                {tool.tenant_scope.org_id}
              </span>
              <span>·</span>
              <span className="uppercase">{tool.tenant_scope.role}</span>
            </div>
          </div>
        </div>

        <span className="shrink-0 font-mono text-[10px] text-slate-500">
          {tool.status === "running" ? (
            <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />
          ) : (
            formatLatencyMs(tool.latency_ms)
          )}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-2 border-t border-slate-100 bg-slate-50/70 p-3 text-[11px]">
          <div>
            <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
              Sanitized Arguments
            </div>
            <pre className="mt-1 max-h-32 overflow-auto rounded-lg border border-slate-200 bg-white p-2 font-mono text-[10px] leading-relaxed text-slate-700">
              {hasArgs ? JSON.stringify(tool.sanitized_args, null, 2) : "{}"}
            </pre>
          </div>
          {tool.sanitized_payload !== undefined ? (
            <div>
              <div className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                Sanitized Result Payload
              </div>
              <pre className="mt-1 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-2.5 font-mono text-[10px] leading-relaxed text-slate-100">
                {JSON.stringify(tool.sanitized_payload, null, 2)}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function RetrievedChunkCard({
  chunk,
  maxBm25,
  maxDense,
  maxRrf,
  onInspect,
}: {
  chunk: RetrievedChunk;
  maxBm25: number;
  maxDense: number;
  maxRrf: number;
  onInspect: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const bm25Pct =
    maxBm25 > 0 ? Math.min(100, Math.round((chunk.bm25_score / maxBm25) * 100)) : 0;
  const densePct =
    maxDense > 0
      ? Math.min(100, Math.round((chunk.dense_score / maxDense) * 100))
      : 0;
  const rrfPct =
    maxRrf > 0 ? Math.min(100, Math.round((chunk.rrf_score / maxRrf) * 100)) : 0;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-slate-900">
                {chunk.doc_title}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-600">
                {chunk.category}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-slate-600">
              § {chunk.section}
            </div>
          </div>

          <button
            type="button"
            onClick={onInspect}
            title="Open full KB source"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <ExternalLink className="h-2.5 w-2.5" />
            Source
          </button>
        </div>

        {/* Score Bars */}
        <div className="mt-2.5 space-y-1.5">
          <div className="grid grid-cols-[44px_1fr_42px] items-center gap-2 text-[10px]">
            <span className="font-medium text-slate-500">BM25</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-sky-500"
                style={{ width: `${bm25Pct}%` }}
              />
            </div>
            <span className="text-right font-mono text-slate-700">
              {formatScore(chunk.bm25_score)}
            </span>
          </div>
          <div className="grid grid-cols-[44px_1fr_42px] items-center gap-2 text-[10px]">
            <span className="font-medium text-slate-500">Dense</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{ width: `${densePct}%` }}
              />
            </div>
            <span className="text-right font-mono text-slate-700">
              {formatScore(chunk.dense_score)}
            </span>
          </div>
          <div className="grid grid-cols-[44px_1fr_42px] items-center gap-2 text-[10px]">
            <span className="font-semibold text-indigo-700">RRF</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-indigo-100/70">
              <div
                className="h-full rounded-full bg-indigo-600"
                style={{ width: `${rrfPct}%` }}
              />
            </div>
            <span className="text-right font-mono font-semibold text-indigo-900">
              {formatScore(chunk.rrf_score)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          {expanded ? (
            <ChevronDown className="h-3 w-3" />
          ) : (
            <ChevronRight className="h-3 w-3" />
          )}
          {expanded ? "Hide snippet" : "Preview snippet"}
        </button>

        {expanded ? (
          <p className="mt-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700">
            {chunk.snippet}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function TraceInspector({
  message,
  turnIndex,
  onOpenCitation,
  onClose,
}: TraceInspectorProps) {
  const trace = message?.trace;
  const pre = trace?.guardrailPre;
  const post = trace?.guardrailPost;
  const retrieval = trace?.retrieval;
  const toolCalls = trace?.toolCalls ?? [];
  const done = trace?.done;

  const guardrailBanner = (() => {
    if (!pre && !post) return null;

    if (pre && pre.status !== "PASS") {
      const isOffTopic = pre.status === "BLOCKED_OFF_TOPIC";
      return {
        status: pre.status,
        tone: isOffTopic ? "amber" : "rose",
        headline:
          pre.status === "BLOCKED_INJECTION"
            ? "Prompt Injection Blocked"
            : pre.status === "BLOCKED_CROSS_TENANT"
              ? "Cross-Tenant Access Blocked"
              : pre.status === "BLOCKED_OFF_TOPIC"
                ? "Off-Topic Request Blocked"
                : "Rate Limited",
        reason: pre.reason,
        category: pre.category,
        latencyMs: pre.latency_ms,
      };
    }

    if (post?.abstained) {
      return {
        status: "ABSTAINED",
        tone: "amber",
        headline: "Abstained — Insufficient Grounded Evidence",
        reason:
          "Post-flight grounding detected insufficient KB or tool evidence to answer safely.",
        category: pre?.category ?? "grounding",
        latencyMs: post.latency_ms,
      };
    }

    return {
      status: "PASS",
      tone: "emerald",
      headline: "Pre-Flight & Post-Flight Guardrails Passed",
      reason: pre?.reason || "Request verified within tenant and policy scope.",
      category: pre?.category ?? "in_scope",
      latencyMs: pre?.latency_ms ?? 0,
    };
  })();

  const chunks = retrieval?.chunks ?? [];
  const maxBm25 = chunks.reduce((m, c) => Math.max(m, c.bm25_score), 0) || 1;
  const maxDense = chunks.reduce((m, c) => Math.max(m, c.dense_score), 0) || 1;
  const maxRrf = chunks.reduce((m, c) => Math.max(m, c.rrf_score), 0) || 1;

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-slate-50/70">
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Activity className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                Live Trace Inspector
              </h2>
              {message?.isStreaming ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 animate-pulse" />
                  LIVE
                </span>
              ) : null}
            </div>
            <p className="text-[11px] text-slate-500">
              {message
                ? `Inspecting assistant turn #${turnIndex}`
                : "Send a prompt to inspect execution"}
            </p>
          </div>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trace inspector"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {/* Scrollable Trace Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {!message || !trace ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
            <Layers className="mx-auto h-7 w-7 text-slate-300" />
            <h3 className="mt-2.5 text-xs font-semibold text-slate-700">
              No trace selected yet
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Try one of the 1-click showcase prompts to observe pre-flight
              guardrails, BM25 + dense RRF retrieval scores, server-scoped tool
              calls, and token telemetry in real time.
            </p>
          </div>
        ) : (
          <>
            {/* 1. Guardrail Status Banner */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  Guardrails &amp; Grounding
                </h3>
                {pre ? (
                  <span className="font-mono text-[10px] text-slate-400">
                    pre {formatLatencyMs(pre.latency_ms)}
                    {post ? ` · post ${formatLatencyMs(post.latency_ms)}` : ""}
                  </span>
                ) : null}
              </div>

              {guardrailBanner ? (
                <div
                  className={`rounded-xl border p-3.5 ${
                    guardrailBanner.tone === "emerald"
                      ? "border-emerald-200 bg-emerald-50/70"
                      : guardrailBanner.tone === "amber"
                        ? "border-amber-200 bg-amber-50/80"
                        : "border-rose-200 bg-rose-50/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      {guardrailBanner.tone === "emerald" ? (
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <ShieldAlert
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            guardrailBanner.tone === "amber"
                              ? "text-amber-600"
                              : "text-rose-600"
                          }`}
                        />
                      )}
                      <div>
                        <div className="text-xs font-semibold text-slate-900">
                          {guardrailBanner.headline}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-700">
                          {guardrailBanner.reason}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        guardrailBanner.tone === "emerald"
                          ? "bg-emerald-100 text-emerald-800"
                          : guardrailBanner.tone === "amber"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {guardrailBanner.status}
                    </span>
                  </div>

                  {/* Post-flight grounding details */}
                  {post ? (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-2.5 text-[10px]">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-medium ${
                          post.grounded
                            ? "border-emerald-200 bg-white text-emerald-700"
                            : "border-amber-200 bg-white text-amber-700"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {post.grounded ? "Grounded" : "Not Grounded"}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-700">
                        {post.verified_citations.length} verified citation
                        {post.verified_citations.length === 1 ? "" : "s"}
                      </span>
                      {post.unverified_citations.length > 0 ? (
                        <span className="rounded-md border border-rose-200 bg-white px-1.5 py-0.5 font-mono text-rose-700">
                          {post.unverified_citations.length} unverified
                        </span>
                      ) : null}
                      {post.escalation_suggested ? (
                        <span className="rounded-md border border-amber-200 bg-amber-100/70 px-1.5 py-0.5 font-medium text-amber-800">
                          Escalation suggested
                        </span>
                      ) : null}
                      {post.redactions.length > 0 ? (
                        <span className="rounded-md border border-purple-200 bg-purple-50 px-1.5 py-0.5 font-medium text-purple-700">
                          Redacted: {post.redactions.join(", ")}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  Running guardrail evaluation…
                </div>
              )}
            </section>

            {/* 2. Telemetry Strip */}
            <section className="space-y-2">
              <h3 className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Execution Telemetry
              </h3>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 text-xs">
                  <div className="flex items-center gap-1.5 font-medium text-slate-800">
                    <Cpu className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {done
                        ? `${done.provider} · ${done.model}`
                        : message.isStreaming
                          ? "Streaming…"
                          : "—"}
                    </span>
                  </div>
                  {done?.fallback_reason ? (
                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                      Fallback: {done.fallback_reason}
                    </span>
                  ) : null}
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <Clock className="h-3 w-3" />
                      Latency
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900">
                      {done ? formatLatencyMs(done.total_latency_ms) : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <div className="text-[10px] text-slate-500">Tokens (in/out)</div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900">
                      {done
                        ? `${done.prompt_tokens}/${done.completion_tokens}`
                        : "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <Coins className="h-3 w-3" />
                      Est. Cost
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900">
                      {done ? formatCostUsd(done.estimated_cost_usd) : "—"}
                    </div>
                  </div>
                </div>

                {done?.trace_id ? (
                  <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                    <span>Trace ID</span>
                    <code className="font-mono text-slate-600">{done.trace_id}</code>
                  </div>
                ) : null}
              </div>
            </section>

            {/* 3. Account Tool Calls */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <Wrench className="h-3 w-3" />
                  Account Tool Calls ({toolCalls.length})
                </h3>
              </div>

              {toolCalls.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-[11px] text-slate-500">
                  No account tools invoked for this turn.
                </div>
              ) : (
                <div className="space-y-2">
                  {toolCalls.map((tool) => (
                    <ToolCallItem key={tool.call_id} tool={tool} />
                  ))}
                </div>
              )}
            </section>

            {/* 4. Hybrid RAG Retrieval */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <BookOpen className="h-3 w-3" />
                  Hybrid RAG Retrieval ({chunks.length})
                </h3>
                {retrieval ? (
                  <span className="font-mono text-[10px] text-slate-400">
                    {formatLatencyMs(retrieval.latency_ms)}
                  </span>
                ) : null}
              </div>

              {!retrieval ? (
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-[11px] text-slate-500">
                  No knowledge base retrieval performed for this turn.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                        <Search className="h-3 w-3 text-slate-400" />
                        Query
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          retrieval.sufficient_evidence
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                        }`}
                      >
                        {retrieval.sufficient_evidence
                          ? "Sufficient Evidence"
                          : "Low Evidence"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-800">
                      {retrieval.query}
                    </p>
                  </div>

                  {chunks.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-[11px] text-slate-500">
                      No matching KB chunks exceeded the relevance threshold.
                    </div>
                  ) : (
                    chunks.map((chunk) => (
                      <RetrievedChunkCard
                        key={chunk.chunk_id}
                        chunk={chunk}
                        maxBm25={maxBm25}
                        maxDense={maxDense}
                        maxRrf={maxRrf}
                        onInspect={() =>
                          onOpenCitation({
                            citation: chunk.citation,
                            doc_id: chunk.doc_id,
                            doc_title: chunk.doc_title,
                            section: chunk.section,
                            chunk_id: chunk.chunk_id,
                            snippet: chunk.snippet,
                            content: chunk.content,
                            verified: true,
                            category: chunk.category,
                            bm25_score: chunk.bm25_score,
                            dense_score: chunk.dense_score,
                            rrf_score: chunk.rrf_score,
                          })
                        }
                      />
                    ))
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
