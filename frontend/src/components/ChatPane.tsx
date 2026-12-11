"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUp,
  BookOpen,
  Bot,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  User,
  Wrench,
} from "lucide-react";
import type {
  ChatMessage,
  CitationModalData,
  DemoAccount,
  StreamStage,
} from "@/lib/types";
import { QUICK_DEMO_PROMPTS, type QuickDemoPrompt } from "@/lib/prompts";
import { formatLatencyMs } from "@/lib/format";
import { MarkdownMessage } from "./MarkdownMessage";
import { PendingActionCard } from "./PendingActionCard";

interface ChatPaneProps {
  activeAccount: DemoAccount | null;
  messages: ChatMessage[];
  isStreaming: boolean;
  backendOffline: boolean;
  selectedTraceMessageId: string | null;
  onSelectTraceMessage: (messageId: string) => void;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onClearChat: () => void;
  onDecideAction: (actionId: string, decision: "approve" | "cancel") => void;
  onOpenCitation: (data: CitationModalData) => void;
}

const STAGE_LABELS: Record<StreamStage, string> = {
  connecting: "Connecting to AccountCopilot…",
  guardrail_pre: "Running pre-flight guardrails…",
  retrieval: "Searching KB (Hybrid BM25 + Dense RRF)…",
  tool_call: "Calling server-scoped account tool…",
  streaming: "Generating grounded response…",
  verifying: "Verifying citations & post-flight guardrails…",
  done: "Complete",
  error: "Request failed",
};

function getPromptToneClasses(tone: QuickDemoPrompt["tone"]): string {
  switch (tone) {
    case "blue":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "indigo":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "amber":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "rose":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "purple":
      return "bg-purple-50 text-purple-700 border-purple-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getGuardrailMiniBadge(msg: ChatMessage): {
  label: string;
  classes: string;
  blocked: boolean;
} | null {
  const pre = msg.trace?.guardrailPre;
  const post = msg.trace?.guardrailPost;
  if (!pre) return null;

  if (pre.status !== "PASS") {
    return {
      label: pre.status,
      classes:
        pre.status === "BLOCKED_OFF_TOPIC"
          ? "bg-amber-50 text-amber-700 border-amber-200"
          : "bg-rose-50 text-rose-700 border-rose-200",
      blocked: true,
    };
  }
  if (post?.abstained) {
    return {
      label: "ABSTAINED",
      classes: "bg-amber-50 text-amber-700 border-amber-200",
      blocked: false,
    };
  }
  return {
    label: "GUARDRAILS PASS",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    blocked: false,
  };
}

export function ChatPane({
  activeAccount,
  messages,
  isStreaming,
  backendOffline,
  selectedTraceMessageId,
  onSelectTraceMessage,
  onSendMessage,
  onStopStreaming,
  onClearChat,
  onDecideAction,
  onOpenCitation,
}: ChatPaneProps) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  function handleSubmit() {
    const trimmed = input.trim();
    if (!trimmed || isStreaming || backendOffline || !activeAccount) return;
    setInput("");
    onSendMessage(trimmed);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  function handlePromptClick(prompt: string) {
    if (isStreaming || backendOffline || !activeAccount) return;
    onSendMessage(prompt);
  }

  return (
    <main className="flex h-full min-w-0 flex-1 flex-col bg-slate-50/70">
      {/* Scrollable Conversation Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {messages.length === 0 ? (
            <div className="space-y-6 pt-4">
              {/* Hero Welcome Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-base font-semibold tracking-tight text-slate-900">
                      NimbusCloud AccountCopilot
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Tenant-isolated AI support assistant grounded in NimbusCloud
                      documentation via Hybrid RAG (BM25 + Dense RRF), live
                      server-scoped account tools, human-in-the-loop write
                      confirmations, and real-time guardrail trace inspection.
                    </p>
                    {activeAccount ? (
                      <div className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Active tenant scope:</span>
                        <span className="font-semibold text-slate-900">
                          {activeAccount.org_name}
                        </span>
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700 ring-1 ring-slate-200">
                          {activeAccount.org_id}
                        </code>
                        <span className="uppercase text-slate-500">
                          ({activeAccount.role})
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Categorized Quick Demo Prompt Grid */}
              <div>
                <div className="mb-2.5 flex items-center justify-between px-0.5">
                  <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    1-Click Showcase Prompts
                  </h2>
                  <span className="text-[11px] text-slate-400">
                    Watch the live Trace Inspector on the right
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {QUICK_DEMO_PROMPTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={backendOffline || !activeAccount || isStreaming}
                      onClick={() => handlePromptClick(item.prompt)}
                      className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50/70 hover:shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getPromptToneClasses(
                          item.tone
                        )}`}
                      >
                        {item.category}
                      </span>
                      <p className="mt-2 text-xs font-medium leading-snug text-slate-900 group-hover:text-slate-950">
                        &ldquo;{item.prompt}&rdquo;
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                        {item.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === "user") {
                return (
                  <div key={msg.id} className="flex justify-end gap-2.5">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-slate-900 px-4 py-2.5 text-[13px] leading-relaxed text-white shadow-xs">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-2xs">
                      <User className="h-3.5 w-3.5" />
                    </div>
                  </div>
                );
              }

              const isSelected = selectedTraceMessageId === msg.id;
              const guardrailBadge = getGuardrailMiniBadge(msg);
              const toolCount = msg.trace?.toolCalls.length ?? 0;
              const citationList = msg.trace?.citations ?? [];
              const retrievedChunks = msg.trace?.retrieval?.chunks ?? [];

              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white shadow-2xs">
                    <Bot className="h-3.5 w-3.5" />
                  </div>

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectTraceMessage(msg.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectTraceMessage(msg.id);
                      }
                    }}
                    className={`group min-w-0 flex-1 cursor-pointer rounded-2xl rounded-tl-sm border bg-white p-4 text-left shadow-2xs transition-all focus:outline-none ${
                      isSelected
                        ? "border-indigo-400 ring-2 ring-indigo-500/15"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    {/* Streaming Stage Banner */}
                    {msg.isStreaming && msg.streamStage ? (
                      <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{STAGE_LABELS[msg.streamStage]}</span>
                      </div>
                    ) : null}

                    {/* Markdown Message Body */}
                    {msg.content ? (
                      <MarkdownMessage
                        content={msg.content}
                        citations={citationList}
                        retrievedChunks={retrievedChunks}
                        onSelectCitation={onOpenCitation}
                      />
                    ) : msg.isStreaming ? (
                      <div className="flex items-center gap-1.5 py-1 text-xs text-slate-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-pulse-dot" />
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-pulse-dot"
                          style={{ animationDelay: "0.2s" }}
                        />
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-slate-400 animate-pulse-dot"
                          style={{ animationDelay: "0.4s" }}
                        />
                      </div>
                    ) : msg.trace?.error ? (
                      <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{msg.trace.error}</span>
                      </div>
                    ) : null}

                    {/* Inline Human-in-the-Loop Pending Actions */}
                    {msg.pendingActions && msg.pendingActions.length > 0 ? (
                      <div
                        className="space-y-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {msg.pendingActions.map((act) => (
                          <PendingActionCard
                            key={act.action_id}
                            action={act}
                            onDecide={onDecideAction}
                          />
                        ))}
                      </div>
                    ) : null}

                    {/* Clickable Citations Footer Chips */}
                    {citationList.length > 0 ? (
                      <div
                        className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                          <BookOpen className="h-3 w-3" />
                          Sources
                        </span>
                        {citationList.map((cit) => {
                          const matchingChunk = retrievedChunks.find(
                            (ch) => ch.chunk_id === cit.chunk_id
                          );
                          return (
                            <button
                              key={`${cit.chunk_id}-${cit.citation}`}
                              type="button"
                              onClick={() =>
                                onOpenCitation({
                                  citation: cit.citation,
                                  doc_id: cit.doc_id,
                                  doc_title: cit.doc_title,
                                  section: cit.section,
                                  chunk_id: cit.chunk_id,
                                  snippet: cit.snippet,
                                  content:
                                    cit.content ||
                                    matchingChunk?.content ||
                                    cit.snippet,
                                  verified: cit.verified,
                                  category: matchingChunk?.category,
                                  bm25_score: matchingChunk?.bm25_score,
                                  dense_score: matchingChunk?.dense_score,
                                  rrf_score: matchingChunk?.rrf_score,
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                cit.verified
                                  ? "border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                                  : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                              }`}
                            >
                              {cit.verified ? (
                                <CheckCircle2 className="h-3 w-3 text-indigo-600" />
                              ) : (
                                <ShieldAlert className="h-3 w-3 text-amber-600" />
                              )}
                              <span className="max-w-[220px] truncate">
                                {cit.doc_title} §{cit.section}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Trace Meta Strip */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[10px] text-slate-500">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {guardrailBadge ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono font-semibold ${guardrailBadge.classes}`}
                          >
                            {guardrailBadge.blocked ? (
                              <ShieldAlert className="h-2.5 w-2.5" />
                            ) : (
                              <ShieldCheck className="h-2.5 w-2.5" />
                            )}
                            {guardrailBadge.label}
                          </span>
                        ) : null}
                        {toolCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-medium text-slate-600">
                            <Wrench className="h-2.5 w-2.5" />
                            {toolCount} tool{toolCount > 1 ? "s" : ""}
                          </span>
                        ) : null}
                        {msg.trace?.done ? (
                          <span className="font-mono text-slate-400">
                            {formatLatencyMs(msg.trace.done.total_latency_ms)} ·{" "}
                            {msg.trace.done.provider}
                          </span>
                        ) : null}
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 font-medium transition-colors ${
                          isSelected
                            ? "text-indigo-600"
                            : "text-slate-400 group-hover:text-slate-700"
                        }`}
                      >
                        <Activity className="h-3 w-3" />
                        {isSelected ? "Inspecting trace" : "Inspect trace"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Dock: Compact Quick Prompts + Composer */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-2.5">
          {/* Quick Demo Chips Bar when conversation has started */}
          {messages.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="shrink-0 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                Quick test:
              </span>
              {QUICK_DEMO_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isStreaming || backendOffline || !activeAccount}
                  onClick={() => handlePromptClick(item.prompt)}
                  title={item.prompt}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      item.tone === "blue"
                        ? "bg-sky-500"
                        : item.tone === "indigo"
                          ? "bg-indigo-500"
                          : item.tone === "amber"
                            ? "bg-amber-500"
                            : item.tone === "rose"
                              ? "bg-rose-500"
                              : item.tone === "purple"
                                ? "bg-purple-500"
                                : "bg-slate-500"
                    }`}
                  />
                  {item.shortLabel}
                </button>
              ))}
            </div>
          ) : null}

          {/* Composer Box */}
          <div className="flex items-end gap-2 rounded-xl border border-slate-300 bg-white p-2 shadow-2xs focus-within:border-slate-500 focus-within:ring-2 focus-within:ring-slate-900/5">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              disabled={backendOffline || !activeAccount}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                backendOffline
                  ? "Waiting for AccountCopilot API…"
                  : activeAccount
                    ? `Ask about ${activeAccount.org_name} billing, API keys, webhooks, or NimbusCloud docs…`
                    : "Select a demo account to start…"
              }
              className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />

            <div className="flex shrink-0 items-center gap-1.5">
              {messages.length > 0 && !isStreaming ? (
                <button
                  type="button"
                  onClick={onClearChat}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              ) : null}

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  aria-label="Stop response"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-rose-700"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!input.trim() || backendOffline || !activeAccount}
                  aria-label="Send message"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between px-0.5 text-[10px] text-slate-400">
            <span>
              Press <kbd className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">Enter</kbd> to send ·{" "}
              <kbd className="rounded bg-slate-100 px-1 py-0.5 text-slate-600">Shift+Enter</kbd> for newline
            </span>
            <span>Click any assistant response to inspect its full trace</span>
          </div>
        </div>
      </div>
    </main>
  );
}
