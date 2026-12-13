import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Activity,
  ArrowUp,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Square,
} from "lucide-react";
import type { AccountSummaryResponse, ChatMessage, CitationModalData, DemoAccount, StreamStage } from "@/lib/types";
import { accountSections, type AccountSection } from "@/lib/types";
import { examplesFor } from "@/lib/prompts";
import { Dialog } from "./Dialog";
import { InvoiceButton } from "./InvoiceButton";
import { MarkdownMessage } from "./MarkdownMessage";
import { PendingActionCard } from "./PendingActionCard";
import { UsageReply } from "./UsagePanel";

const mascot = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/copilot.webp";

interface ChatPaneProps {
  activeAccount: DemoAccount | null;
  messages: ChatMessage[];
  isStreaming: boolean;
  loading: boolean;
  recordedTurns?: Record<string, string>;
  simulated: boolean;
  summary: AccountSummaryResponse | null;
  onRetry?: () => void;
  onSwitchAccount: () => void;
  onOpenAccount: (section?: AccountSection) => void;
  onSelectTraceMessage: (messageId: string) => void;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onDecideAction: (actionId: string, decision: "approve" | "cancel") => void;
  onOpenCitation: (data: CitationModalData) => void;
}

const stages: Record<StreamStage, string> = {
  connecting: "Getting your account ready…",
  guardrail_pre: "Checking your request…",
  retrieval: "Looking through the help docs…",
  tool_call: "Checking your account…",
  streaming: "Writing a reply…",
  verifying: "Checking sources…",
  done: "Complete",
  error: "Request failed",
};

function Welcome({ recorded }: { recorded: boolean }) {
  return (
    <div className="welcome">
      <div className="mascot" aria-hidden="true">
        <Image src={mascot} width={124} height={93} alt="" priority unoptimized />
        <i />
        <i />
        <i />
      </div>
      <h1>Try AI customer support</h1>
      <p>{recorded
        ? "Pick a question to see how the assistant finds answers in a company’s database and help docs."
        : "Ask about your NimbusCloud data processing and storage plan. I’ll only look up records for the account you select."}</p>
    </div>
  );
}

function InvoiceLinks({ summary, message, question }: {
  summary: AccountSummaryResponse;
  message: ChatMessage;
  question: string;
}) {
  const trace = message.trace;
  if (!trace?.done || trace.guardrailPre?.status !== "PASS") return null;
  const lookup = trace.toolCalls.some(tool => tool.status === "ok" &&
    tool.tenant_scope.org_id === summary.org.org_id && ["list_invoices", "get_invoice_detail"].includes(tool.tool_name));
  const numbers = /\bINV-\d+-\d+\b/g;
  const ids = question.toUpperCase().match(numbers) ?? message.content.toUpperCase().match(numbers);
  const wantsPdf = /\b(invoices?|bills?|billing)\b/i.test(question) && /\b(pdfs?|download|print)\b/i.test(question);
  if (!lookup && !wantsPdf && !ids) return null;
  const invoices = ids ? summary.invoices.filter(i => ids.includes(i.invoice_id))
    : /\binvoices\b/i.test(question) ? summary.invoices : summary.invoices.slice(0, 1);
  if (!invoices.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-3">
      {invoices.map(invoice => (
        <InvoiceButton key={invoice.invoice_id} org={summary.org} invoice={invoice}
          apiLimit={summary.metrics.api_calls_limit} showId={invoices.length > 1} />
      ))}
    </div>
  );
}

function Reply({ message, onOpenCitation }: Pick<ChatPaneProps, "onOpenCitation"> & { message: ChatMessage }) {
  const body = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 2400);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copyAnswer() {
    if (!body.current) return;
    try {
      await navigator.clipboard.writeText(body.current.innerText);
      setFeedback("Copied");
    } catch {
      if (!body.current) return;
      window.getSelection()?.selectAllChildren(body.current);
      setFeedback("Use your device’s Copy command.");
    }
  }

  return (
    <>
      <header>
        <Image src={mascot} width={38} height={29} unoptimized alt="" />
        <span className="flex flex-wrap items-baseline gap-x-2.5">
          AccountCopilot
          {message.recorded && <span className="text-xs font-medium text-slate-500">Recorded example</span>}
        </span>
        {message.trace?.done && message.content && !message.trace.error && (
          <button type="button" className="icon-button ml-auto" aria-label="Copy answer"
            title="Copy answer" onClick={copyAnswer}>
            {feedback === "Copied" ? <Check size={16} className="text-emerald-700" /> : <Copy size={16} />}
            <span className="copy-label">{feedback === "Copied" ? "Copied" : "Copy"}</span>
          </button>
        )}
      </header>
      <span role="status" className={feedback && feedback !== "Copied" ? "text-xs text-slate-600" : "sr-only"}>
        {feedback}
      </span>
      {message.content && (
        <div ref={body}>
          <MarkdownMessage
            content={message.content}
            citations={message.trace?.citations}
            retrievedChunks={message.trace?.retrieval?.chunks}
            onSelectCitation={onOpenCitation}
          />
        </div>
      )}
    </>
  );
}

function Conversation({
  activeAccount,
  messages,
  summary,
  onOpenAccount,
  onDecideAction,
  onOpenCitation,
  onSelectTraceMessage,
}: ChatPaneProps) {
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    follow.current = true;
  }, [messages.length]);
  useEffect(() => {
    if (scroll.current && follow.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages]);

  return (
    <div
      className="transcript"
      ref={scroll}
      role="log"
      aria-label="Support conversation"
      onScroll={(e) => {
        const box = e.currentTarget;
        follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 65;
      }}
    >
      <div className="chat-width">
        {messages.map((message, index) =>
          message.role === "user" ? (
            <p key={message.id} className="question">
              {message.content}
            </p>
          ) : (
            <article key={message.id} className="answer" aria-busy={message.isStreaming}>
              <Reply message={message} onOpenCitation={onOpenCitation} />
              {!message.content && message.isStreaming && (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <LoaderCircle size={16} className="animate-spin" />
                  {stages[message.streamStage || "connecting"]}
                </div>
              )}
              {message.trace?.error && (
                <p role="alert" className="text-sm text-red-700">
                  Couldn’t finish this response. {message.trace.error}
                </p>
              )}
              {summary && <InvoiceLinks summary={summary} message={message} question={messages[index - 1]?.content ?? ""} />}
              {activeAccount && <UsageReply trace={message.trace} orgId={activeAccount.org_id} />}
              {message.pendingActions?.map((action) => (
                <PendingActionCard
                  key={action.action_id}
                  action={action}
                  onDecide={onDecideAction}
                />
              ))}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {accountSections.filter(section => message.trace?.citations.some(citation =>
                  citation.verified && citation.doc_id === "account-guide" && citation.section === section
                )).map(section => (
                  <button key={section} className="org-picker" onClick={() => onOpenAccount(section)}>
                    Open {section} <ChevronRight size={15} />
                  </button>
                ))}
                <button className="text-button" onClick={() => onSelectTraceMessage(message.id)}>
                  <Activity size={15} />
                  {message.isStreaming ? "View live trace" : "View trace"}
                </button>
                {index === 1 && message.trace?.done && (
                  <span className="text-sm text-slate-600">
                    {message.trace.guardrailPre?.status === "BLOCKED_CROSS_TENANT" && !message.trace.toolCalls.length
                      ? "Blocked before any account lookup."
                      : message.trace.toolCalls.length
                      ? "See which account records I checked."
                      : message.trace.citations.length
                        ? "See how I found these sources."
                        : "See how I handled this request."}
                  </span>
                )}
                {message.trace?.done?.fallback_reason && (
                  <span className="text-xs text-slate-500">Used simulated reply</span>
                )}
              </div>
            </article>
          ),
        )}
      </div>
    </div>
  );
}

export function ChatPane(props: ChatPaneProps) {
  const {
    activeAccount,
    messages,
    loading,
    onRetry,
    simulated,
    recordedTurns,
    isStreaming,
    onSwitchAccount,
    onOpenAccount,
    onSendMessage,
    onStopStreaming,
  } = props;
  const [input, setInput] = useState("");
  const [library, setLibrary] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const welcome = !messages.length;
  const examples = examplesFor(activeAccount).filter(example =>
    !recordedTurns || typeof recordedTurns[example.question] === "string");
  const disabled = !activeAccount || isStreaming;
  const walkthroughOnly = !!recordedTurns && !loading && !onRetry;
  const canSend = !disabled && !onRetry && !walkthroughOnly;

  function submit(text: string) {
    if (disabled || !text.trim()) return;
    setLibrary(false);
    if (text === input) setInput("");
    onSendMessage(text.trim());
  }

  useEffect(() => {
    if (field.current) {
      field.current.style.height = "auto";
      field.current.style.height = field.current.scrollHeight + "px";
    }
  }, [input, welcome]);

  return (
    <main className={welcome ? "chat landing" : "chat chatting"}>
      {welcome ? <Welcome recorded={walkthroughOnly} /> : <Conversation {...props} />}
      <div className="chat-width controls">
        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend) submit(input);
          }}
        >
          {walkthroughOnly ? (
            <div className="flex items-center justify-between gap-2 text-sm text-slate-600" role="status">
              Recorded walkthrough
              <button type="button" className="text-button"
                onClick={() => welcome ? submit(examples[0].question) : setLibrary(true)}>
                {welcome ? "Try billing" : "Try another"} <ChevronRight size={15} />
              </button>
            </div>
          ) : <textarea
            ref={field}
            rows={1}
            maxLength={2000}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            aria-label="Ask AccountCopilot"
            placeholder={welcome ? "Ask about billing, plans, or usage…" : "Ask another question…"}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (canSend) submit(input);
              }
            }}
          />}
          <div className="composer-tools relative">
            <button
              type="button"
              className="org-picker"
              onClick={onSwitchAccount}
              disabled={!activeAccount}
              title="Switch demo account"
            >
              <Building2 size={16} />
              <span>{activeAccount?.org_name || "Demo account"}</span>
              <ChevronDown size={15} />
            </button>
            {welcome || walkthroughOnly ? (
              <button
                type="button"
                className="view-link"
                onClick={() => onOpenAccount()}
                disabled={!activeAccount}
              >
                View account
              </button>
            ) : (
              <button
                type="button"
                className="view-link"
                onClick={() => setLibrary(true)}
                disabled={disabled}
              >
                Examples
              </button>
            )}
            {input.length >= 1800 && (
              <span className="absolute right-4 bottom-full text-xs text-slate-600" role="status">
                {2000 - input.length} left
              </span>
            )}
            {walkthroughOnly ? null : isStreaming ? (
              <button
                key="stop"
                type="button"
                className="send"
                onClick={onStopStreaming}
                aria-label="Stop response"
              >
                <Square size={16} fill="currentColor" />
              </button>
            ) : (
              <button
                key="submit"
                type="submit"
                className="send"
                disabled={!canSend || !input.trim()}
                aria-label="Send question"
              >
                <ArrowUp size={23} strokeWidth={2.3} />
              </button>
            )}
          </div>
        </form>
        {onRetry && (
          <div role="status" className="mt-3 flex flex-wrap items-center justify-center gap-2 text-center text-sm text-slate-600">
            Live chat is unavailable.
            <button type="button" className="text-button" onClick={onRetry}>
              <RefreshCw size={14} /> Try again
            </button>
          </div>
        )}
        {welcome && (
          <section className="examples">
            <div className="flex items-center justify-between">
              <h2>Pick a question</h2>
              {examples.length > 3 && <button className="text-button" disabled={disabled} onClick={() => setLibrary(true)}>
                More examples <ChevronRight size={15} />
              </button>}
            </div>
            <div className="suggestions">
              {examples.slice(0, 3).map(({ label, question, tone, icon: Icon }) => (
                <button
                  key={label}
                  className="suggestion"
                  disabled={disabled}
                  onClick={() => submit(question)}
                >
                  <span className={tone + " tile-icon"}>
                    <Icon size={19} />
                  </span>
                  <span className="category">{label}</span>
                  <span className="suggestion-text">{question}</span>
                  <ArrowUpRight className="corner" size={17} />
                </button>
              ))}
            </div>
          </section>
        )}
        <p className="disclosure">
          <ShieldCheck size={15} />
          {walkthroughOnly ? "Recorded with sample data · No live requests"
            : simulated ? "Sample data · Simulated replies"
            : "Sample data only · Try switching accounts."}
        </p>
      </div>
      {library && (
        <Dialog title="Try an example" onClose={() => setLibrary(false)}>
          <div className="library overflow-y-auto px-4 pb-5">
            {examples.map(({ label, question, tone, icon: Icon }, index) => (
              <div key={label}>
                {index % 3 === 0 && (
                  <h3>
                    {
                      ["Explore the basics", "Manage this account", "Explore more"][
                        index / 3
                      ]
                    }
                  </h3>
                )}
                <button disabled={disabled} onClick={() => submit(question)}>
                  <span className={tone + " tile-icon"}>
                    <Icon size={18} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <br />
                    {question}
                  </span>
                  <ArrowUpRight size={16} className="ml-auto shrink-0 text-slate-400" />
                </button>
              </div>
            ))}
          </div>
        </Dialog>
      )}
    </main>
  );
}
