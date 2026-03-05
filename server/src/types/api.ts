// API types

export interface ChatRequest {
  message: string;
  sessionId?: string;
}

export interface ChatResponse {
  sessionId: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ApiError {
  message: string;
  code?: string;
}
