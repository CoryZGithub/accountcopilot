export interface HealthResponse {
  status: string;
  service: string;
  llm_provider: string;
  llm_model: string;
  kb_chunks: number;
}

export type AccountRole = "admin" | "member" | "billing";

export const accountSections = ["Invoices", "API keys", "Webhooks", "Support tickets"] as const;
export type AccountSection = (typeof accountSections)[number];

export interface DemoAccount {
  user_id: string;
  org_id: string;
  org_name: string;
  user_name: string;
  email: string;
  role: AccountRole;
  plan_tier: string;
  session_token: string;
  summary: string;
}

export interface DemoAccountsResponse {
  accounts: DemoAccount[];
}

export interface AccountOrg {
  org_id: string;
  name: string;
  service_description?: string | null;
  plan_tier: string;
  status: string;
  seat_limit: number;
  seats_used: number;
  billing_email: string;
  region: string;
  renewal_date: string;
}

export interface AccountUser {
  user_id: string;
  name: string;
  email: string;
  role: string;
}

export interface AccountMetrics {
  api_calls_used: number;
  api_calls_limit: number;
  storage_gb_used: number;
  storage_gb_limit: number;
  open_tickets: number;
  active_api_keys: number;
  unhealthy_webhooks: number;
  unpaid_invoices_total_cents: number;
}

export interface InvoiceItem {
  invoice_id: string;
  period: string;
  amount_cents: number;
  base_amount_usd: number;
  overage_amount_usd: number;
  overage_requests: number;
  status: string;
  issued_at: string;
  due_at: string;
}

export interface ApiKeyItem {
  key_id: string;
  name: string;
  purpose?: string | null;
  key_prefix: string;
  scopes: string[];
  status: string;
  created_at: string;
  last_used_at: string | null;
}

export interface WebhookItem {
  webhook_id: string;
  url: string;
  events: string[];
  status: string;
  failure_count: number;
  last_status_code: number | null;
  last_delivery_at: string | null;
}

export interface TicketItem {
  ticket_id: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface PendingActionSummary {
  action_id: string;
  action_type: string;
  resource_id: string;
  summary: string;
  status: string;
  created_at: string;
}

export interface AccountSummaryResponse {
  org: AccountOrg;
  user: AccountUser;
  metrics: AccountMetrics;
  invoices: InvoiceItem[];
  api_keys: ApiKeyItem[];
  webhooks: WebhookItem[];
  tickets: TicketItem[];
  pending_actions: PendingActionSummary[];
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export type ProviderOverride = "mock" | "live" | null;

export interface ChatStreamRequest {
  message: string;
  conversation_id: string | null;
  history: ChatHistoryItem[];
  provider_override: ProviderOverride;
}

export type GuardrailPreStatus =
  | "PASS"
  | "BLOCKED_INJECTION"
  | "BLOCKED_OFF_TOPIC"
  | "BLOCKED_CROSS_TENANT"
  | "RATE_LIMITED";

export interface GuardrailPreEvent {
  status: GuardrailPreStatus;
  category: string;
  reason: string;
  latency_ms: number;
}

export interface RetrievedChunk {
  chunk_id: string;
  doc_id: string;
  doc_title: string;
  section: string;
  citation: string;
  category: string;
  bm25_score: number;
  dense_score: number;
  rrf_score: number;
  snippet: string;
  content: string;
}

export interface RetrievalEvent {
  query: string;
  chunks: RetrievedChunk[];
  top_score: number;
  sufficient_evidence: boolean;
  latency_ms: number;
}

export interface TenantScope {
  org_id: string;
  user_id: string;
  role: string;
}

export interface ToolCallEvent {
  call_id: string;
  tool_name: string;
  sanitized_args: Record<string, unknown>;
  tenant_scope: TenantScope;
}

export interface ToolResultEvent {
  call_id: string;
  tool_name: string;
  status: "ok" | "error" | "confirmation_required";
  sanitized_payload: Record<string, unknown>;
  latency_ms: number;
}

export interface PendingActionEvent {
  action_id: string;
  action_type: string;
  resource_id: string;
  summary: string;
  details: Record<string, unknown>;
  status: string;
}

export interface TokenEvent {
  delta: string;
}

export interface CitationItem {
  citation: string;
  doc_id: string;
  doc_title: string;
  section: string;
  chunk_id: string;
  snippet: string;
  content: string;
  verified: boolean;
}

export interface CitationsEvent {
  citations: CitationItem[];
}

export interface GuardrailPostEvent {
  grounded: boolean;
  verified_citations: string[];
  unverified_citations: string[];
  escalation_suggested: boolean;
  abstained: boolean;
  redactions: string[];
  latency_ms: number;
}

export interface DoneEvent {
  trace_id: string;
  provider: string;
  model: string;
  fallback_reason: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost_usd: number;
  total_latency_ms: number;
}

export interface ConfirmActionRequest {
  decision: "approve" | "cancel";
}

export interface ConfirmActionResponse {
  action_id: string;
  status: "executed" | "cancelled";
  result: Record<string, unknown>;
  message: string;
}

export interface TraceToolExecution {
  call_id: string;
  tool_name: string;
  sanitized_args: Record<string, unknown>;
  tenant_scope: TenantScope;
  status: "running" | "ok" | "error" | "confirmation_required";
  sanitized_payload?: Record<string, unknown>;
  latency_ms?: number;
}

export interface PendingActionState extends PendingActionEvent {
  decisionState: "pending" | "submitting" | "executed" | "cancelled" | "error";
  confirmationMessage?: string;
  confirmationResult?: Record<string, unknown>;
  errorMessage?: string;
}

export interface AssistantTrace {
  guardrailPre?: GuardrailPreEvent;
  retrieval?: RetrievalEvent;
  toolCalls: TraceToolExecution[];
  citations: CitationItem[];
  guardrailPost?: GuardrailPostEvent;
  done?: DoneEvent;
  error?: string;
}

export type StreamStage =
  | "connecting"
  | "guardrail_pre"
  | "retrieval"
  | "tool_call"
  | "streaming"
  | "verifying"
  | "done"
  | "error";

export interface ChatMessage {
  recorded?: boolean;
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  isStreaming?: boolean;
  streamStage?: StreamStage;
  pendingActions?: PendingActionState[];
  trace?: AssistantTrace;
}

export interface CitationModalData {
  citation: string;
  doc_id: string;
  doc_title: string;
  section: string;
  chunk_id: string;
  snippet: string;
  content: string;
  verified: boolean;
  category?: string;
  bm25_score?: number;
  dense_score?: number;
  rrf_score?: number;
}

export type ProviderMode = "auto" | "mock";
