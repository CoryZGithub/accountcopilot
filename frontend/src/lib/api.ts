import type {
  AccountSummaryResponse,
  ChatStreamRequest,
  CitationsEvent,
  ConfirmActionResponse,
  DemoAccount,
  DemoAccountsResponse,
  DoneEvent,
  GuardrailPostEvent,
  GuardrailPreEvent,
  HealthResponse,
  PendingActionEvent,
  RetrievalEvent,
  TokenEvent,
  ToolCallEvent,
  ToolResultEvent,
} from "./types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || (process.env.NEXT_PUBLIC_BASE_PATH ? "" : "http://localhost:8000")
).replace(/\/+$/, "");

export interface ExampleAccount {
  account: Omit<DemoAccount, "session_token">;
  summary: AccountSummaryResponse;
  turns: Record<string, string>;
}

export async function fetchExamples(signal?: AbortSignal): Promise<ExampleAccount[]> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH}/examples.json`, { signal });
  return parseJsonResponse<ExampleAccount[]>(response);
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { detail?: string; message?: string };
      if (errBody.detail) detail = errBody.detail;
      else if (errBody.message) detail = errBody.message;
    } catch {
      const text = await res.text().catch(() => "");
      if (text) detail = text.slice(0, 200);
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE_URL}/health`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  const health = await parseJsonResponse<HealthResponse>(res);
  if (health.status !== "ok" || !health.llm_model) throw new Error("Model information unavailable");
  return health;
}

export async function fetchDemoAccounts(
  signal?: AbortSignal
): Promise<DemoAccountsResponse> {
  const res = await fetch(`${API_BASE_URL}/api/auth/demo-accounts`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  const data = await parseJsonResponse<DemoAccountsResponse>(res);
  if (!Array.isArray(data.accounts) || !data.accounts.length ||
      data.accounts.some(account => !account.session_token || !account.user_id)) {
    throw new Error("Demo sessions unavailable");
  }
  return data;
}

export async function fetchAccountSummary(
  sessionToken: string,
  signal?: AbortSignal
): Promise<AccountSummaryResponse> {
  const res = await fetch(`${API_BASE_URL}/api/account/summary`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${sessionToken}`,
    },
    cache: "no-store",
    signal,
  });
  return parseJsonResponse<AccountSummaryResponse>(res);
}

export async function confirmPendingAction(
  sessionToken: string,
  actionId: string,
  decision: "approve" | "cancel"
): Promise<ConfirmActionResponse> {
  const res = await fetch(
    `${API_BASE_URL}/api/actions/${encodeURIComponent(actionId)}/confirm`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ decision }),
    }
  );
  return parseJsonResponse<ConfirmActionResponse>(res);
}

export interface StreamEventHandlers {
  onGuardrailPre?: (data: GuardrailPreEvent) => void;
  onRetrieval?: (data: RetrievalEvent) => void;
  onToolCall?: (data: ToolCallEvent) => void;
  onToolResult?: (data: ToolResultEvent) => void;
  onPendingAction?: (data: PendingActionEvent) => void;
  onToken?: (data: TokenEvent) => void;
  onCitations?: (data: CitationsEvent) => void;
  onGuardrailPost?: (data: GuardrailPostEvent) => void;
  onDone?: (data: DoneEvent) => void;
}

function dispatchSseFrame(rawFrame: string, handlers: StreamEventHandlers): void {
  const trimmed = rawFrame.trim();
  if (!trimmed) return;

  let eventType = "message";
  const dataLines: string[] = [];

  for (const rawLine of rawFrame.split(/\r?\n/)) {
    if (!rawLine || rawLine.startsWith(":")) continue;
    if (rawLine.startsWith("event:")) {
      eventType = rawLine.slice(6).trim();
    } else if (rawLine.startsWith("data:")) {
      dataLines.push(rawLine.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return;
  const dataStr = dataLines.join("\n");

  let parsed: unknown;
  try {
    parsed = JSON.parse(dataStr);
  } catch {
    return;
  }

  switch (eventType) {
    case "guardrail_pre":
      handlers.onGuardrailPre?.(parsed as GuardrailPreEvent);
      break;
    case "retrieval":
      handlers.onRetrieval?.(parsed as RetrievalEvent);
      break;
    case "tool_call":
      handlers.onToolCall?.(parsed as ToolCallEvent);
      break;
    case "tool_result":
      handlers.onToolResult?.(parsed as ToolResultEvent);
      break;
    case "pending_action":
      handlers.onPendingAction?.(parsed as PendingActionEvent);
      break;
    case "token":
      handlers.onToken?.(parsed as TokenEvent);
      break;
    case "citations":
      handlers.onCitations?.(parsed as CitationsEvent);
      break;
    case "guardrail_post":
      handlers.onGuardrailPost?.(parsed as GuardrailPostEvent);
      break;
    case "done":
      handlers.onDone?.(parsed as DoneEvent);
      break;
    default:
      break;
  }
}

export async function streamChat(
  sessionToken: string,
  payload: ChatStreamRequest,
  handlers: StreamEventHandlers,
  signal?: AbortSignal,
  recording?: string
): Promise<void> {
  if (!sessionToken) {
    if (!recording) throw new Error("Choose a recorded example to continue.");
    for (const frame of recording.split("\n\n")) dispatchSseFrame(frame, handlers);
    return;
  }
  const res = await fetch(`${API_BASE_URL}/api/chat/stream`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let detail = `Chat request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { detail?: string; message?: string };
      if (errBody.detail) detail = errBody.detail;
      else if (errBody.message) detail = errBody.message;
    } catch {
      const text = await res.text().catch(() => "");
      if (text) detail = text.slice(0, 200);
    }
    throw new ApiError(detail, res.status);
  }

  if (!res.body) {
    throw new Error("Streaming response body is unavailable.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const normalized = buffer.replace(/\r\n/g, "\n");
      const frames = normalized.split("\n\n");
      buffer = frames.pop() ?? "";

      for (const frame of frames) {
        dispatchSseFrame(frame, handlers);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const frame of buffer.replace(/\r\n/g, "\n").split("\n\n")) {
        dispatchSseFrame(frame, handlers);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
