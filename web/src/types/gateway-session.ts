// Gateway session types — mirrors OpenClaw Gateway's session store entries

/**
 * A session entry returned by `sessions.list`.
 */
export interface GatewaySessionEntry {
  /** Canonical session key, e.g. "agent:main:dashboard:uuid" */
  key: string;
  /** Internal session ID used for transcript file lookup */
  sessionId?: string;
  /** User-facing label */
  label?: string;
  /** Current model (e.g. "gpt-4o") */
  model?: string;
  /** Session status: "idle" | "running" */
  status?: string;
  /** Session kind: "dashboard" | "main" | etc. */
  kind?: string;
  /** Channel that last delivered to this session */
  channel?: string;
  /** Display name */
  displayName?: string;
  /** Total tokens consumed */
  totalTokens?: number;
  /** Whether totalTokens is fresh */
  totalTokensFresh?: boolean;
  /** Context window tokens */
  contextTokens?: number;
  /** Estimated cost in USD */
  estimatedCostUsd?: number;
  /** Model provider */
  modelProvider?: string;
  /** Thinking level */
  thinkingLevel?: string;
  /** Whether the last run was aborted */
  abortedLastRun?: boolean;
  /** Timestamps */
  updatedAt?: number;
  startedAt?: number;
  endedAt?: number;
  /** Runtime duration in ms */
  runtimeMs?: number;
  /** Parent session key (for subagent sessions) */
  parentSessionKey?: string;
  /** Child session keys */
  childSessions?: string[];
}

/**
 * Result from `sessions.list`.
 */
export interface SessionsListResult {
  sessions: GatewaySessionEntry[];
  [key: string]: unknown;
}

/**
 * Result from `sessions.create`.
 */
export interface SessionsCreateResult {
  ok: true;
  key: string;
  sessionId: string;
  entry: GatewaySessionEntry;
  runStarted?: boolean;
  runId?: string;
  messageSeq?: number;
  [key: string]: unknown;
}

/**
 * Result from `sessions.get` — messages for a session.
 */
export interface SessionsGetResult {
  messages: GatewayMessage[];
  [key: string]: unknown;
}

/**
 * Result from `sessions.delete`.
 */
export interface SessionsDeleteResult {
  ok: true;
  key: string;
  deleted: boolean;
  archived?: string[];
  [key: string]: unknown;
}

/**
 * Result from `sessions.send`.
 */
export interface SessionsSendResult {
  runId: string;
  status: 'started' | 'ok' | 'error';
  messageSeq?: number;
  interruptedActiveRun?: boolean;
  [key: string]: unknown;
}

/**
 * A message from the Gateway transcript (simplified view).
 */
export interface GatewayMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | ContentBlock[];
  timestamp?: number | string;
  // Additional fields that may be present
  stopReason?: string;
  usage?: {
    input?: number;
    output?: number;
    totalTokens?: number;
    cost?: { total?: number };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Content block in array-form content.
 */
export interface ContentBlock {
  type: 'text' | 'image' | 'tool_use' | 'tool_result';
  text?: string;
  [key: string]: unknown;
}

/**
 * The `sessions.changed` event payload.
 */
export interface SessionsChangedEvent {
  sessionKey?: string;
  reason: string;
  ts: number;
  compacted?: boolean;
  // Session entry fields may be included
  sessionId?: string;
  kind?: string;
  channel?: string;
  label?: string;
  displayName?: string;
  totalTokens?: number;
  status?: string;
  updatedAt?: number;
  startedAt?: number;
  endedAt?: number;
  [key: string]: unknown;
}

/**
 * The `chat` event payload from Gateway (streaming response).
 */
export interface ChatStreamEvent {
  runId: string;
  sessionKey: string;
  seq: number;
  state: 'delta' | 'tool_call' | 'tool_result' | 'tool_update' | 'final' | 'error';
  message?: Record<string, unknown>;
  errorMessage?: string;
  [key: string]: unknown;
}
