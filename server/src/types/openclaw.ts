// OpenClaw Gateway types

export interface RPCRequest {
  jsonrpc: '2.0';
  id: string;
  method: string;
  params?: unknown;
}

export interface RPCResponse {
  jsonrpc: '2.0';
  id: string;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface AgentRunParams {
  message: string;
  sessionId?: string;
  stream?: boolean;
}

export interface AgentRunResult {
  sessionId: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface Session {
  id: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
}
