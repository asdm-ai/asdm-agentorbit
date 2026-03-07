/**
 * OpenClaw Client - High-level API wrapper for OpenClaw Gateway
 * Provides easy-to-use methods for common operations
 * Now with integrated authentication support
 */

import { OpenClawWs, OpenClawWsOptions } from './openclaw-ws.js';
import { AuthManager, AuthMethod, AuthResult, UserIdentity } from './auth.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('OpenClawClient');

// Agent types
export interface AgentRunOptions {
  message: string;
  channel?: string;
  thinking?: 'low' | 'medium' | 'high';
  model?: string;
  timeout?: number;
}

export interface AgentRunResult {
  response: string;
  sessionId?: string;
  messageId?: string;
}

// Session types
export interface Session {
  id: string;
  channel: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface SessionListResult {
  sessions: Session[];
  total: number;
}

// Model types
export interface Model {
  id: string;
  name: string;
  provider: string;
  capabilities: string[];
  contextWindow?: number;
}

export interface ModelListResult {
  models: Model[];
  default?: string;
}

// Channel types
export interface Channel {
  id: string;
  name: string;
  type: string;
  status: 'connected' | 'disconnected' | 'error';
}

export interface ChannelListResult {
  channels: Channel[];
}

// Client configuration
export interface OpenClawClientOptions {
  url?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  requestTimeout?: number;
  autoConnect?: boolean;
  // Authentication options
  auth?: {
    method?: AuthMethod;
    token?: string;
    password?: string;
    // For token auth
    apiKey?: string;
    // For trusted proxy (client-side usually doesn't set this)
    trustedProxy?: boolean;
  };
  // Auto-authenticate on connect
  autoAuthenticate?: boolean;
}

// Authentication state
export interface AuthState {
  isAuthenticated: boolean;
  method?: AuthMethod;
  user?: UserIdentity;
  sessionId?: string;
  scopes?: string[];
}

/**
 * High-level OpenClaw client with integrated authentication
 */
export class OpenClawClient {
  private ws: OpenClawWs;
  private authManager: AuthManager;
  private authOptions?: OpenClawClientOptions['auth'];
  private autoAuthenticate: boolean;
  private currentAuthResult?: AuthResult;
  private defaultTimeout: number;

  constructor(options: OpenClawClientOptions = {}) {
    const wsOptions: OpenClawWsOptions = {
      url: options.url ?? 'ws://localhost:18789/ws',
      reconnectInterval: options.reconnectInterval,
      maxReconnectAttempts: options.maxReconnectAttempts,
      requestTimeout: options.requestTimeout,
      autoConnect: options.autoConnect,
    };

    this.ws = new OpenClawWs(wsOptions);
    this.defaultTimeout = options.requestTimeout ?? 30000;
    this.authOptions = options.auth;
    this.autoAuthenticate = options.autoAuthenticate ?? true;

    // Initialize auth manager with default config
    // Will be updated when authenticate() is called
    this.authManager = new AuthManager({
      method: options.auth?.method ?? 'none',
    });

    // Setup auto-authentication on connect
    if (this.autoAuthenticate && this.authOptions) {
      this.ws.on('connected', () => {
        this.performAuthentication();
      });
    }
  }

  /**
   * Perform authentication based on configured options
   */
  private async performAuthentication(): Promise<AuthResult> {
    if (!this.authOptions) {
      return { success: false, error: 'No auth options configured' };
    }

    const result = this.authManager.authenticate({
      token: this.authOptions.token ?? this.authOptions.apiKey,
      password: this.authOptions.password,
    });

    this.currentAuthResult = result;

    if (result.success) {
      this.emit('authenticated', this.getAuthState());
    } else {
      this.emit('auth_error', result.error);
    }

    return result;
  }

  /**
   * Get underlying WebSocket connection
   */
  get connection(): OpenClawWs {
    return this.ws;
  }

  /**
   * Check if connected
   */
  get connected(): boolean {
    return this.ws.connected;
  }

  /**
   * Get authentication state
   */
  get authState(): AuthState {
    return this.getAuthState();
  }

  /**
   * Check if authenticated
   */
  get isAuthenticated(): boolean {
    return this.currentAuthResult?.success ?? false;
  }

  /**
   * Get current auth state
   */
  private getAuthState(): AuthState {
    if (!this.currentAuthResult?.success || !this.currentAuthResult.session) {
      return { isAuthenticated: false };
    }

    const session = this.currentAuthResult.session;
    const identity = this.authManager.getIdentity(session);

    return {
      isAuthenticated: true,
      method: session.method,
      user: identity,
      sessionId: session.id,
      scopes: session.scopes,
    };
  }

  /**
   * Connect to OpenClaw Gateway
   */
  connect(): void {
    this.ws.connect();
  }

  /**
   * Close connection
   */
  close(): void {
    this.ws.close();
  }

  /**
   * Wait for connection to be established
   */
  async waitForConnection(timeout = 10000): Promise<void> {
    if (this.ws.connected) {
      return;
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Connection timeout'));
      }, timeout);

      const onConnected = () => {
        cleanup();
        resolve();
      };

      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };

      const onClosed = () => {
        cleanup();
        reject(new Error('Connection closed'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        this.ws.off('connected', onConnected);
        this.ws.off('error', onError);
        this.ws.off('closed', onClosed);
      };

      this.ws.once('connected', onConnected);
      this.ws.once('error', onError);
      this.ws.once('closed', onClosed);

      // Trigger connection if not already connecting
      this.ws.connect();
    });
  }

  // ==================== Authentication Methods ====================

  /**
   * Authenticate with Bearer Token
   */
  async authenticateWithToken(token: string): Promise<AuthResult> {
    // Update auth manager config
    this.authManager.updateConfig({ method: 'token' });

    const result = this.authManager.authenticate({ token });
    this.currentAuthResult = result;

    if (result.success) {
      this.emit('authenticated', this.getAuthState());
    }

    return result;
  }

  /**
   * Authenticate with Password
   */
  async authenticateWithPassword(password: string): Promise<AuthResult> {
    this.authManager.updateConfig({ method: 'password' });

    const result = this.authManager.authenticate({ password });
    this.currentAuthResult = result;

    if (result.success) {
      this.emit('authenticated', this.getAuthState());
    }

    return result;
  }

  /**
   * Authenticate with Trusted Proxy (for server-side usage)
   */
  async authenticateWithTrustedProxy(
    clientIp: string,
    identityHeader?: string
  ): Promise<AuthResult> {
    this.authManager.updateConfig({ method: 'trusted-proxy' });

    const result = this.authManager.authenticate({
      clientIp,
      identityHeader,
    });
    this.currentAuthResult = result;

    if (result.success) {
      this.emit('authenticated', this.getAuthState());
    }

    return result;
  }

  /**
   * Switch authentication method
   */
  switchAuthMethod(method: AuthMethod, options?: { token?: string; password?: string }): void {
    this.authManager.switchMethod(method);

    if (options?.token) {
      this.authOptions = { ...this.authOptions, token: options.token };
    }
    if (options?.password) {
      this.authOptions = { ...this.authOptions, password: options.password };
    }

    // Clear current auth
    this.currentAuthResult = undefined;
  }

  /**
   * Logout and clear authentication
   */
  logout(): void {
    if (this.currentAuthResult?.session) {
      this.authManager.destroySession(this.currentAuthResult.session.id);
    }
    this.currentAuthResult = undefined;
    this.emit('logged_out');
  }

  /**
   * Refresh current session token
   */
  async refreshToken(): Promise<{ success: boolean; error?: string }> {
    if (!this.currentAuthResult?.session) {
      return { success: false, error: 'No active session' };
    }

    const refreshToken = this.authManager.createRefreshToken(this.currentAuthResult.session.id);
    if (!refreshToken) {
      return { success: false, error: 'Token refresh not enabled' };
    }

    const result = this.authManager.refreshSession(refreshToken);
    return {
      success: result.success,
      error: result.error,
    };
  }

  /**
   * Get current user identity
   */
  getCurrentUser(): UserIdentity | undefined {
    return this.authState.user;
  }

  /**
   * Check if current user has a specific scope
   */
  hasScope(scope: string): boolean {
    if (!this.currentAuthResult?.session) {
      return false;
    }
    return this.authManager.hasScope(this.currentAuthResult.session, scope);
  }

  // ==================== Agent Methods ====================

  /**
   * Run an agent with a message
   */
  async agentRun(options: AgentRunOptions): Promise<AgentRunResult> {
    const params = {
      message: options.message,
      channel: options.channel,
      thinking: options.thinking,
      model: options.model,
    };

    const timeout = options.timeout ?? this.defaultTimeout;
    const result = await this.ws.request('agent.run', params, timeout);
    return result as AgentRunResult;
  }

  /**
   * Send a simple message to the agent
   */
  async sendMessage(message: string, channel?: string): Promise<string> {
    const result = await this.agentRun({
      message,
      channel,
    });
    return result.response;
  }

  // ==================== Session Methods ====================

  /**
   * List all sessions
   */
  async sessionsList(): Promise<SessionListResult> {
    const result = await this.ws.request('sessions.list', {});
    return result as SessionListResult;
  }

  /**
   * Get a specific session
   */
  async sessionGet(sessionId: string): Promise<Session> {
    const result = await this.ws.request('sessions.get', { sessionId });
    return result as Session;
  }

  /**
   * Delete a session
   */
  async sessionDelete(sessionId: string): Promise<void> {
    await this.ws.request('sessions.delete', { sessionId });
  }

  /**
   * Clear all sessions
   */
  async sessionsClear(): Promise<void> {
    await this.ws.request('sessions.clear', {});
  }

  // ==================== Model Methods ====================

  /**
   * List available models
   */
  async modelsList(): Promise<ModelListResult> {
    const result = await this.ws.request('models.list', {});
    return result as ModelListResult;
  }

  /**
   * Get default model
   */
  async modelsDefault(): Promise<Model> {
    const result = await this.ws.request('models.default', {});
    return result as Model;
  }

  // ==================== Channel Methods ====================

  /**
   * List all channels
   */
  async channelsList(): Promise<ChannelListResult> {
    const result = await this.ws.request('channels.list', {});
    return result as ChannelListResult;
  }

  /**
   * Get channel status
   */
  async channelStatus(channelId: string): Promise<Channel> {
    const result = await this.ws.request('channels.status', { channelId });
    return result as Channel;
  }

  // ==================== Event Subscriptions ====================

  /**
   * Subscribe to events
   */
  on(event: string, handler: (data: unknown) => void): () => void {
    return this.ws.subscribe(event, handler);
  }

  /**
   * Subscribe to message events
   */
  onMessage(
    handler: (data: { sessionId: string; message: string; response?: string }) => void
  ): () => void {
    return this.ws.subscribe('message', handler as (data: unknown) => void);
  }

  /**
   * Subscribe to session events
   */
  onSession(handler: (data: { sessionId: string; event: string }) => void): () => void {
    return this.ws.subscribe('session', handler as (data: unknown) => void);
  }

  /**
   * Subscribe to error events
   */
  onError(handler: (data: { error: string; code?: number }) => void): () => void {
    return this.ws.subscribe('error', handler as (data: unknown) => void);
  }

  /**
   * Subscribe to authentication events
   */
  onAuthenticated(handler: (state: AuthState) => void): () => void {
    return this.subscribe('authenticated', handler as (data: unknown) => void);
  }

  /**
   * Subscribe to logout events
   */
  onLoggedOut(handler: () => void): () => void {
    return this.subscribe('logged_out', handler as (data: unknown) => void);
  }

  /**
   * Subscribe to auth error events
   */
  onAuthError(handler: (error: string) => void): () => void {
    return this.subscribe('auth_error', handler as (data: unknown) => void);
  }

  // ==================== Utility Methods ====================

  /**
   * Check gateway health/status
   */
  async health(): Promise<{ status: string; version?: string; uptime?: number }> {
    const result = await this.ws.request('health', {});
    return result as { status: string; version?: string; uptime?: number };
  }

  /**
   * Get gateway info
   */
  async info(): Promise<{ version: string; features: string[] }> {
    const result = await this.ws.request('info', {});
    return result as { version: string; features: string[] };
  }

  // ==================== Private Helpers ====================

  private eventHandlers = new Map<string, Set<(data: unknown) => void>>();

  private emit(event: string, data?: unknown): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach((handler) => {
        try {
          handler(data);
        } catch (error) {
          log.error(`Error in event handler for ${event}:`, error);
        }
      });
    }
  }

  private subscribe(event: string, handler: (data: unknown) => void): () => void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, new Set());
    }
    this.eventHandlers.get(event)!.add(handler);

    return () => {
      this.eventHandlers.get(event)?.delete(handler);
    };
  }
}

/**
 * Create a new OpenClaw client with default settings
 */
export function createClient(options?: OpenClawClientOptions): OpenClawClient {
  return new OpenClawClient(options);
}

/**
 * Create a client and connect automatically
 */
export async function connect(url = 'ws://localhost:18789/ws'): Promise<OpenClawClient> {
  const client = new OpenClawClient({ url, autoConnect: true });
  await client.waitForConnection();
  return client;
}

/**
 * Create a client with token authentication
 */
export async function connectWithToken(
  token: string,
  url = 'ws://localhost:18789/ws'
): Promise<OpenClawClient> {
  const client = new OpenClawClient({
    url,
    autoConnect: true,
    auth: { method: 'token', token },
    autoAuthenticate: true,
  });
  await client.waitForConnection();
  return client;
}

/**
 * Create a client with password authentication
 */
export async function connectWithPassword(
  password: string,
  url = 'ws://localhost:18789/ws'
): Promise<OpenClawClient> {
  const client = new OpenClawClient({
    url,
    autoConnect: true,
    auth: { method: 'password', password },
    autoAuthenticate: true,
  });
  await client.waitForConnection();
  return client;
}

export default OpenClawClient;
