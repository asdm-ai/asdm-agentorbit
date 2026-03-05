// Type definitions for API

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface ChatRequest {
  message: string;
  sessionId?: string;
}

export interface ChatResponse {
  sessionId: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface StreamToken {
  type: 'token';
  content: string;
}

export interface StreamComplete {
  type: 'complete';
  sessionId: string;
}

export interface StreamError {
  type: 'error';
  message: string;
}

export type StreamEvent = StreamToken | StreamComplete | StreamError;
