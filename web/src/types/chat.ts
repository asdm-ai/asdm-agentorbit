// Type definitions for chat

export interface Attachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadStatus?: 'uploading' | 'completed' | 'error';
  progress?: number;
}

export interface ToolCall {
  callId: string;
  toolName: string;
  args: string;
  result?: unknown;
  partialResult?: unknown;
  error?: string;
  status?: 'pending' | 'running' | 'success' | 'error';
  duration?: number;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
  error?: boolean;
  toolCalls?: ToolCall[];
  attachments?: Attachment[];
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
  updatedAt: Date;
}

export interface SendMessageOptions {
  onToken?: (token: string) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
}
