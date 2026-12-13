"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { loadOnStartup } from "@/lib/startup";
import {
  API_BASE_URL,
  type ExampleAccount,
  confirmPendingAction,
  fetchExamples,
  fetchAccountSummary,
  fetchDemoAccounts,
  fetchHealth,
  streamChat,
} from "@/lib/api";
import type {
  AccountSummaryResponse,
  AccountSection,
  ChatHistoryItem,
  ChatMessage,
  CitationModalData,
  DemoAccount,
  HealthResponse,
  ProviderMode,
} from "@/lib/types";
import { Dialog } from "./Dialog";
import { HeaderBar } from "./HeaderBar";
import { AccountPanel } from "./AccountPanel";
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

function includeInvoiceContext(question: string) {
  // Describe only the controls this client actually renders. This stays in
  // untrusted user input, subject to the same server-side scope checks.
  if (!/\b(?:invoices?|bills?|billing)\b/i.test(question) ||
      !/\b(?:pdfs?|download|print)\b/i.test(question)) return question;
  const context = "\n\n[Demo interface: These invoices are fictional. Never request payment. " +
    "Download PDF is available under View account > Invoices. " +
    "For a requested invoice, look up the invoice ID and amount. The interface adds preview and download controls below your reply.]";
  return question.length + context.length <= 2000 ? question + context : question;
}

export function AccountCopilotWorkspace() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [connection, setConnection] = useState<"connecting" | "ready" | "unavailable">("connecting");
  const [attempt, setAttempt] = useState(0);

  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [examples, setExamples] = useState<ExampleAccount[]>([]);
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

  const [accountPanel, setAccountPanel] = useState<"details" | "switch" | AccountSection | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const [dockTrace, setDockTrace] = useState(false);
  const currentSession = useRef<string | null>(null);
  const summaryRequest = useRef<AbortController | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);
  const pendingSession = useRef<((account: DemoAccount | null) => void) | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;

  const loadAccountSummary = useCallback(async (sessionToken: string) => {
    if (currentSession.current !== sessionToken) return;
    summaryRequest.current?.abort();
    const request = new AbortController();
    summaryRequest.current = request;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await fetchAccountSummary(sessionToken, request.signal);
      if (request.signal.aborted) return;
      setSummary(data);
      setLastSyncedAt(formatSyncTime());
    } catch (err) {
      if (request.signal.aborted) return;
      const msg =
        err instanceof Error ? err.message : "Failed to load account summary.";
      setSummaryError(msg);
    } finally {
      if (!request.signal.aborted) setSummaryLoading(false);
    }
  }, []);

  const reconnect = useCallback(() => {
    setConnection("connecting");
    setAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    if (connection === "ready") return;
    window.addEventListener("online", reconnect);
    if (connection === "unavailable") window.addEventListener("focus", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("focus", reconnect);
    };
  }, [connection, reconnect]);

  useEffect(() => {
    const unavailable = () => setConnection("unavailable");
    const preview = new AbortController();
    if (process.env.NEXT_PUBLIC_BASE_PATH) {
      void fetchExamples(preview.signal).then(data => {
        if (preview.signal.aborted) return;
        const samples = data.map(({ account }) => ({ ...account, session_token: "" }));
        if (!samples.length) throw new Error("Missing examples");
        setExamples(data);
        setAccounts(prev => prev.length ? prev : samples);
        setActiveAccount(prev => prev ?? samples[0]);
        if (!API_BASE_URL) setConnection("ready");
      }).catch(() => {
        if (!preview.signal.aborted && !API_BASE_URL) unavailable();
      });
    }
    if (!API_BASE_URL) return () => preview.abort();

    // Session availability is independent of the optional response-mode selector.
    const stopHealth = loadOnStartup(fetchHealth, setHealth, () => setHealth(null));
    const stopAccounts = loadOnStartup(fetchDemoAccounts, ({ accounts }) => {
      preview.abort();
      setAccounts(accounts);
      setActiveAccount(prev => accounts.find(a => a.user_id === prev?.user_id) ?? accounts[0]);
      setConnection("ready");
    }, unavailable);
    return () => {
      preview.abort();
      stopHealth();
      stopAccounts();
    };
  }, [attempt]);

  useEffect(() => {
    if (!activeAccount) return;
    if (!activeAccount.session_token) {
      setSummary(examples.find(item => item.account.user_id === activeAccount.user_id)?.summary ?? null);
      return;
    }
    currentSession.current = activeAccount.session_token;
    void loadAccountSummary(activeAccount.session_token);
    return () => {
      summaryRequest.current?.abort();
      currentSession.current = null;
    };
  }, [activeAccount, examples, loadAccountSummary]);

  useEffect(() => {
    if (connection !== "connecting") pendingSession.current?.(activeAccount);
  }, [connection, activeAccount]);

  useEffect(() => () => streamAbortRef.current?.abort(), []);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1120px)");
    const sync = () => setDockTrace(wide.matches);
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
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
    setLastSyncedAt(null);
    setActiveCitation(null);
    setTraceOpen(false);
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

  const accountSummary = summary?.org.org_id === activeAccount?.org_id ? summary : null;
  const recordedTurns = activeAccount && !activeAccount.session_token
    ? examples.find(item => item.account.user_id === activeAccount.user_id)?.turns
    : undefined;

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (!activeAccount || isStreaming) return;

      const trimmed = text.trim();
      if (!trimmed) return;
      const recording = recordedTurns?.[trimmed];
      const recorded = typeof recording === "string";

      const history: ChatHistoryItem[] = messagesRef.current
        .filter((m) => !m.recorded && m.content.trim().length > 0)
        .slice(-12)
        .map((m) => ({
          role: m.role,
          content: m.content.slice(0, 4000),
        }));

      const userMsg: ChatMessage = {
        recorded,
        id: generateId("usr"),
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      const assistantId = generateId("ast");
      const assistantPlaceholder: ChatMessage = {
        recorded,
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
        let token = activeAccount.session_token;
        if (!token && !recorded) {
          // Wait only for an explicitly submitted question, and only for the
          // same user and organization. Stop, new chat and account switch cancel it.
          const session = await new Promise<DemoAccount | null>((resolve, reject) => {
            const cancel = () => {
              pendingSession.current = null;
              reject(new DOMException("Stopped", "AbortError"));
            };
            abortController.signal.addEventListener("abort", cancel, { once: true });
            pendingSession.current = account => {
              pendingSession.current = null;
              abortController.signal.removeEventListener("abort", cancel);
              resolve(account);
            };
          });
          if (!session?.session_token || session.user_id !== activeAccount.user_id ||
              session.org_id !== activeAccount.org_id) {
            throw new Error("Your question wasn’t sent. Try an example or ask again.");
          }
          token = session.session_token;
        }
        await streamChat(
          token,
          {
            message: includeInvoiceContext(trimmed),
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
          abortController.signal,
          recording
        );

        updateAssistantMessage(assistantId, (msg) => ({
          ...msg,
          isStreaming: false,
          streamStage: msg.streamStage === "error" ? "error" : "done",
        }));

        if (shouldRefreshAccount && token) {
          void loadAccountSummary(token);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          updateAssistantMessage(assistantId, (msg) => ({
            ...msg,
            isStreaming: false,
            streamStage: "done",
            content:
              msg.content || "Response stopped.",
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
          setIsStreaming(false);
        }
      }
    },
    [
      activeAccount,
      conversationId,
      recordedTurns,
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

        // Refresh account details after a confirmed change.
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

  const inspector = traceOpen && (
    <TraceInspector
      key={selectedTraceInfo.message?.id}
      message={selectedTraceInfo.message}
      turnIndex={selectedTraceInfo.turnIndex}
      onOpenCitation={setActiveCitation}
      onClose={() => setTraceOpen(false)}
    />
  );

  return (
    <div className="workspace">
      <HeaderBar
        health={health}
        activeAccount={activeAccount}
        providerMode={providerMode}
        onChangeProviderMode={setProviderMode}
        onOpenAccount={() => setAccountPanel("details")}
        traceOpen={traceOpen}
        onToggleTrace={() => setTraceOpen(prev => !prev)}
        isStreaming={isStreaming}
        chatting={messages.length > 0}
        onClearChat={handleClearChat}
      />
      <div className="flex min-h-0 flex-1">
        <ChatPane
          key={conversationId}
          activeAccount={activeAccount}
          messages={messages}
          isStreaming={isStreaming}
          loading={connection === "connecting"}
          onRetry={connection === "unavailable" ? reconnect : undefined}
          recordedTurns={recordedTurns}
          simulated={health?.llm_provider === "mock" || providerMode === "mock"}
          summary={accountSummary}
          onSwitchAccount={() => setAccountPanel("switch")}
          onOpenAccount={section => setAccountPanel(section ?? "details")}
          onSelectTraceMessage={id => {
            setSelectedTraceMessageId(id);
            setTraceOpen(true);
          }}
          onSendMessage={handleSendMessage}
          onStopStreaming={handleStopStreaming}
          onDecideAction={handleDecideAction}
          onOpenCitation={setActiveCitation}
        />
        {inspector && (dockTrace
          ? <div className="w-[400px] shrink-0">{inspector}</div>
          : <Dialog layout="sheet" title="Trace inspector" onClose={() => setTraceOpen(false)}>{inspector}</Dialog>
        )}
      </div>

      {accountPanel && accountPanel !== "switch" && activeAccount && (
        <Dialog layout="account" title="Account details" onClose={() => setAccountPanel(null)}>
          <AccountPanel
            initialSection={accountPanel === "details" ? undefined : accountPanel}
            summary={accountSummary}
            loading={summaryLoading}
            error={summaryError}
            lastSyncedAt={lastSyncedAt}
            onRefresh={activeAccount.session_token ? () => loadAccountSummary(activeAccount.session_token) : undefined}
            onClose={() => setAccountPanel(null)}
            onSwitch={() => setAccountPanel("switch")}
          />
        </Dialog>
      )}
      {accountPanel === "switch" && (
        <Dialog title="Switch demo account" onClose={() => setAccountPanel(null)}>
          <div className="overflow-y-auto p-5">
            <p className="mb-4 text-sm text-slate-600">Switching clears this chat and loads the selected company’s records.</p>
            {accounts.map(account => (
              <button key={account.user_id} className="account-option"
                aria-pressed={activeAccount?.user_id === account.user_id}
                onClick={() => {
                  if (activeAccount?.user_id !== account.user_id) handleSelectAccount(account);
                  setAccountPanel(null);
                }}>
                <span>
                  <strong>{account.org_name}</strong> · {account.plan_tier}
                  <span className="mt-1 block text-slate-600">{account.user_name} · <span className="capitalize">{account.role}</span></span>
                </span>
                {activeAccount?.user_id === account.user_id && <Check size={18} />}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      <CitationModal citation={activeCitation} onClose={() => setActiveCitation(null)} />
    </div>
  );
}
