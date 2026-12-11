"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import {
  API_BASE_URL,
  confirmPendingAction,
  fetchAccountSummary,
  fetchDemoAccounts,
  fetchHealth,
  streamChat,
} from "@/lib/api";
import type {
  AccountSummaryResponse,
  ChatHistoryItem,
  ChatMessage,
  CitationModalData,
  DemoAccount,
  HealthResponse,
  ProviderMode,
} from "@/lib/types";
import { HeaderBar } from "./HeaderBar";
import { AccountSidebar } from "./AccountSidebar";
import { ChatPane } from "./ChatPane";
import { TraceInspector } from "./TraceInspector";
import { CitationModal } from "./CitationModal";

function generateId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatSyncTime(): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date());
}

export function AccountCopilotWorkspace() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [activeAccount, setActiveAccount] = useState<DemoAccount | null>(null);

  const [summary, setSummary] = useState<AccountSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [providerMode, setProviderMode] = useState<ProviderMode>("auto");
  const [conversationId, setConversationId] = useState<string>(() =>
    generateId("conv")
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const [selectedTraceMessageId, setSelectedTraceMessageId] = useState<
    string | null
  >(null);
  const [activeCitation, setActiveCitation] =
    useState<CitationModalData | null>(null);

  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [traceOpen, setTraceOpen] = useState(true);

  const streamAbortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;

  const loadAccountSummary = useCallback(async (sessionToken: string) => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await fetchAccountSummary(sessionToken);
      setSummary(data);
      setLastSyncedAt(formatSyncTime());
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load account summary.";
      setSummaryError(msg);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const bootstrapBackend = useCallback(async () => {
    setHealthLoading(true);
    setBackendError(null);
    try {
      const [healthRes, accountsRes] = await Promise.all([
        fetchHealth(),
        fetchDemoAccounts(),
      ]);
      setHealth(healthRes);
      setAccounts(accountsRes.accounts);
      setActiveAccount((prev) => {
        if (prev) {
          const stillExists = accountsRes.accounts.find(
            (a) => a.user_id === prev.user_id
          );
          if (stillExists) return stillExists;
        }
        return accountsRes.accounts[0] ?? null;
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to reach AccountCopilot backend.";
      setBackendError(msg);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrapBackend();
  }, [bootstrapBackend]);

  useEffect(() => {
    if (!activeAccount) return;
    void loadAccountSummary(activeAccount.session_token);
  }, [activeAccount, loadAccountSummary]);

  // Collapse trace drawer by default on narrow viewports so mobile users see chat first
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      setTraceOpen(false);
    }
  }, []);

  const handleSelectAccount = useCallback((account: DemoAccount) => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsStreaming(false);
    setActiveAccount(account);
    setMessages([]);
    setSelectedTraceMessageId(null);
    setConversationId(generateId("conv"));
    setSummary(null);
  }, []);

  const handleStopStreaming = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleClearChat = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsStreaming(false);
    setMessages([]);
    setSelectedTraceMessageId(null);
    setConversationId(generateId("conv"));
  }, []);

  const updateAssistantMessage = useCallback(
    (assistantId: string, updater: (msg: ChatMessage) => ChatMessage) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? updater(m) : m))
      );
    },
    []
  );

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!activeAccount || isStreaming) return;

      const trimmed = text.trim();
      if (!trimmed) return;

      const history: ChatHistoryItem[] = messagesRef.current
        .filter((m) => m.content.trim().length > 0)
        .slice(-12)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const userMsg: ChatMessage = {
        id: generateId("usr"),
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      const assistantId = generateId("ast");
      const assistantPlaceholder: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        createdAt: new Date().toISOString(),
        isStreaming: true,
        streamStage: "connecting",
        pendingActions: [],
        trace: {
          toolCalls: [],
          citations: [],
        },
      };

      setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
      setSelectedTraceMessageId(assistantId);
      setIsStreaming(true);

      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      let shouldRefreshAccount = false;

      try {
        await streamChat(
          activeAccount.session_token,
          {
            message: trimmed,
            conversation_id: conversationId,
            history,
            provider_override: providerMode === "mock" ? "mock" : null,
          },
          {
            onGuardrailPre: (data) => {
              updateAssistantMessage(assistantId, (msg) => ({
                ...msg,
                streamStage: "guardrail_pre",
                trace: {
                  ...(msg.trace ?? { toolCalls: [], citations: [] }),
                  guardrailPre: data,
                },
              }));
            },
            onRetrieval: (data) => {
              updateAssistantMessage(assistantId, (msg) => ({
                ...msg,
                streamStage: "retrieval",
                trace: {
                  ...(msg.trace ?? { toolCalls: [], citations: [] }),
                  retrieval: data,
                },
              }));
            },
            onToolCall: (data) => {
              shouldRefreshAccount = true;
              updateAssistantMessage(assistantId, (msg) => {
                const prevTrace = msg.trace ?? { toolCalls: [], citations: [] };
                const exists = prevTrace.toolCalls.some(
                  (t) => t.call_id === data.call_id
                );
                return {
                  ...msg,
                  streamStage: "tool_call",
                  trace: {
                    ...prevTrace,
                    toolCalls: exists
                      ? prevTrace.toolCalls
                      : [
                          ...prevTrace.toolCalls,
                          {
                            call_id: data.call_id,
                            tool_name: data.tool_name,
                            sanitized_args: data.sanitized_args,
                            tenant_scope: data.tenant_scope,
                            status: "running",
                          },
                        ],
                  },
                };
              });
            },
            onToolResult: (data) => {
              shouldRefreshAccount = true;
              updateAssistantMessage(assistantId, (msg) => {
                const prevTrace = msg.trace ?? { toolCalls: [], citations: [] };
                const found = prevTrace.toolCalls.some(
                  (t) => t.call_id === data.call_id
                );
                const updatedTools = found
                  ? prevTrace.toolCalls.map((t) =>
                      t.call_id === data.call_id
                        ? {
                            ...t,
                            status: data.status,
                            sanitized_payload: data.sanitized_payload,
                            latency_ms: data.latency_ms,
                          }
                        : t
                    )
                  : [
                      ...prevTrace.toolCalls,
                      {
                        call_id: data.call_id,
                        tool_name: data.tool_name,
                        sanitized_args: {},
                        tenant_scope: {
                          org_id: activeAccount.org_id,
                          user_id: activeAccount.user_id,
                          role: activeAccount.role,
                        },
                        status: data.status,
                        sanitized_payload: data.sanitized_payload,
                        latency_ms: data.latency_ms,
                      },
                    ];
                return {
                  ...msg,
                  trace: {
                    ...prevTrace,
                    toolCalls: updatedTools,
                  },
                };
              });
            },
            onPendingAction: (data) => {
              shouldRefreshAccount = true;
              updateAssistantMessage(assistantId, (msg) => {
                const existing = msg.pendingActions ?? [];
                if (existing.some((a) => a.action_id === data.action_id)) {
                  return msg;
                }
                return {
                  ...msg,
                  pendingActions: [
                    ...existing,
                    {
                      ...data,
                      decisionState: "pending",
                    },
                  ],
                };
              });
            },
            onToken: (data) => {
              updateAssistantMessage(assistantId, (msg) => ({
                ...msg,
                streamStage: "streaming",
                content: msg.content + data.delta,
              }));
            },
            onCitations: (data) => {
              updateAssistantMessage(assistantId, (msg) => ({
                ...msg,
                streamStage: "verifying",
                trace: {
                  ...(msg.trace ?? { toolCalls: [], citations: [] }),
                  citations: data.citations,
                },
              }));
            },
            onGuardrailPost: (data) => {
              updateAssistantMessage(assistantId, (msg) => ({
                ...msg,
                streamStage: "verifying",
                trace: {
                  ...(msg.trace ?? { toolCalls: [], citations: [] }),
                  guardrailPost: data,
                },
              }));
            },
            onDone: (data) => {
              updateAssistantMessage(assistantId, (msg) => ({
                ...msg,
                isStreaming: false,
                streamStage: "done",
                trace: {
                  ...(msg.trace ?? { toolCalls: [], citations: [] }),
                  done: data,
                },
              }));
            },
          },
          abortController.signal
        );

        updateAssistantMessage(assistantId, (msg) => ({
          ...msg,
          isStreaming: false,
          streamStage: msg.streamStage === "error" ? "error" : "done",
        }));

        if (shouldRefreshAccount) {
          void loadAccountSummary(activeAccount.session_token);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          updateAssistantMessage(assistantId, (msg) => ({
            ...msg,
            isStreaming: false,
            streamStage: "done",
            content:
              msg.content || "_Streaming stopped before completion._",
          }));
        } else {
          const errorMessage =
            err instanceof Error
              ? err.message
              : "Failed to stream response from AccountCopilot.";
          updateAssistantMessage(assistantId, (msg) => ({
            ...msg,
            isStreaming: false,
            streamStage: "error",
            trace: {
              ...(msg.trace ?? { toolCalls: [], citations: [] }),
              error: errorMessage,
            },
          }));
        }
      } finally {
        if (streamAbortRef.current === abortController) {
          streamAbortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      activeAccount,
      conversationId,
      isStreaming,
      loadAccountSummary,
      providerMode,
      updateAssistantMessage,
    ]
  );

  const handleDecideAction = useCallback(
    async (actionId: string, decision: "approve" | "cancel") => {
      if (!activeAccount) return;

      setMessages((prev) =>
        prev.map((msg) => ({
          ...msg,
          pendingActions: msg.pendingActions?.map((act) =>
            act.action_id === actionId
              ? { ...act, decisionState: "submitting", errorMessage: undefined }
              : act
          ),
        }))
      );

      try {
        const res = await confirmPendingAction(
          activeAccount.session_token,
          actionId,
          decision
        );

        setMessages((prev) =>
          prev.map((msg) => ({
            ...msg,
            pendingActions: msg.pendingActions?.map((act) =>
              act.action_id === actionId
                ? {
                    ...act,
                    status: res.status,
                    decisionState: res.status,
                    confirmationMessage: res.message,
                    confirmationResult: res.result,
                    errorMessage: undefined,
                  }
                : act
            ),
          }))
        );

        // Immediately refresh live account sidebar so revoked keys / mutations appear right away
        await loadAccountSummary(activeAccount.session_token);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to submit confirmation.";
        setMessages((prev) =>
          prev.map((msg) => ({
            ...msg,
            pendingActions: msg.pendingActions?.map((act) =>
              act.action_id === actionId
                ? {
                    ...act,
                    decisionState: "error",
                    errorMessage,
                  }
                : act
            ),
          }))
        );
      }
    },
    [activeAccount, loadAccountSummary]
  );

  const assistantMessages = useMemo(
    () => messages.filter((m) => m.role === "assistant"),
    [messages]
  );

  const selectedTraceInfo = useMemo(() => {
    if (assistantMessages.length === 0) {
      return { message: null, turnIndex: 0 };
    }
    const idx = selectedTraceMessageId
      ? assistantMessages.findIndex((m) => m.id === selectedTraceMessageId)
      : -1;
    const resolvedIdx = idx >= 0 ? idx : assistantMessages.length - 1;
    return {
      message: assistantMessages[resolvedIdx],
      turnIndex: resolvedIdx + 1,
    };
  }, [assistantMessages, selectedTraceMessageId]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      {/* Top Header */}
      <HeaderBar
        health={health}
        healthLoading={healthLoading}
        backendError={backendError}
        onRetryConnection={() => void bootstrapBackend()}
        accounts={accounts}
        activeAccount={activeAccount}
        onSelectAccount={handleSelectAccount}
        providerMode={providerMode}
        onChangeProviderMode={setProviderMode}
        sidebarOpen={sidebarOpenMobile}
        onToggleSidebar={() => setSidebarOpenMobile((prev) => !prev)}
        traceOpen={traceOpen}
        onToggleTrace={() => setTraceOpen((prev) => !prev)}
        isStreaming={isStreaming}
      />

      {/* Cold-start / Offline Banner */}
      {backendError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Backend API unreachable or waking up</strong> ({API_BASE_URL}
              ): {backendError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void bootstrapBackend()}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 shadow-2xs transition-colors hover:bg-amber-100/60"
          >
            <RefreshCw
              className={`h-3 w-3 ${healthLoading ? "animate-spin" : ""}`}
            />
            Retry Connection
          </button>
        </div>
      ) : null}

      {/* Main 3-Pane Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar — Desktop */}
        <div className="hidden w-80 shrink-0 lg:block">
          <AccountSidebar
            summary={summary}
            loading={summaryLoading}
            error={summaryError}
            lastSyncedAt={lastSyncedAt}
            onRefresh={() => {
              if (activeAccount) {
                void loadAccountSummary(activeAccount.session_token);
              } else {
                void bootstrapBackend();
              }
            }}
          />
        </div>

        {/* Left Sidebar — Mobile Drawer */}
        {sidebarOpenMobile ? (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
              onClick={() => setSidebarOpenMobile(false)}
            />
            <div className="relative z-10 h-full w-80 max-w-[85vw] shadow-2xl">
              <AccountSidebar
                summary={summary}
                loading={summaryLoading}
                error={summaryError}
                lastSyncedAt={lastSyncedAt}
                onRefresh={() => {
                  if (activeAccount) {
                    void loadAccountSummary(activeAccount.session_token);
                  }
                }}
                onCloseMobile={() => setSidebarOpenMobile(false)}
              />
            </div>
          </div>
        ) : null}

        {/* Center Pane — AccountCopilot Chat */}
        <ChatPane
          activeAccount={activeAccount}
          messages={messages}
          isStreaming={isStreaming}
          backendOffline={Boolean(backendError)}
          selectedTraceMessageId={selectedTraceInfo.message?.id ?? null}
          onSelectTraceMessage={(id) => {
            setSelectedTraceMessageId(id);
            if (!traceOpen) setTraceOpen(true);
          }}
          onSendMessage={(text) => void handleSendMessage(text)}
          onStopStreaming={handleStopStreaming}
          onClearChat={handleClearChat}
          onDecideAction={(actionId, decision) =>
            void handleDecideAction(actionId, decision)
          }
          onOpenCitation={setActiveCitation}
        />

        {/* Right Drawer — Trace Inspector (Desktop Docked) */}
        {traceOpen ? (
          <div className="hidden w-[380px] shrink-0 xl:block xl:w-[420px]">
            <TraceInspector
              message={selectedTraceInfo.message}
              turnIndex={selectedTraceInfo.turnIndex}
              onOpenCitation={setActiveCitation}
              onClose={() => setTraceOpen(false)}
            />
          </div>
        ) : null}

        {/* Right Drawer — Trace Inspector (Tablet/Mobile Overlay when toggled open) */}
        {traceOpen ? (
          <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
            <div
              className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
              onClick={() => setTraceOpen(false)}
            />
            <div className="relative z-10 h-full w-[380px] max-w-[92vw] shadow-2xl">
              <TraceInspector
                message={selectedTraceInfo.message}
                turnIndex={selectedTraceInfo.turnIndex}
                onOpenCitation={setActiveCitation}
                onClose={() => setTraceOpen(false)}
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Citation Source Inspection Modal */}
      <CitationModal
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </div>
  );
}
