/**
 * Authentication Manager
 * Supports: Token (Bearer), Password, and Trusted-Proxy authentication modes
 * Implements token refresh mechanism and multiple auth method switching
 */

import { randomUUID, createHash, timingSafeEqual } from 'crypto';

// Authentication types
export type AuthMethod = 'token' | 'password' | 'trusted-proxy' | 'none';

export interface AuthConfig {
  method: AuthMethod;
  // Token auth settings
  tokens?: TokenConfig[];
  tokenRefreshEnabled?: boolean;
  tokenRefreshWindow?: number; // seconds before expiry to allow refresh
  // Password auth settings
  passwordHash?: string; // SHA-256 hash of password
  passwordSalt?: string;
  // Trusted proxy settings
  trustedProxies?: string[]; // List of trusted IP addresses or CIDR ranges
  trustedProxyHeader?: string; // Header to extract user identity from
  // Common settings
  sessionTTL?: number; // seconds
  maxSessionsPerUser?: number;
}

export interface TokenConfig {
  id: string;
  token: string; // Hashed token
  name: string;
  scopes: string[];
  expiresAt?: Date;
  createdAt: Date;
  lastUsedAt?: Date;
}

export interface TokenInfo {
  id: string;
  name: string;
  scopes: string[];
  expiresAt?: Date;
  createdAt: Date;
  lastUsedAt?: Date;
}

export interface AuthSession {
  id: string;
  userId: string;
  method: AuthMethod;
  scopes: string[];
  createdAt: Date;
  expiresAt: Date;
  lastUsedAt: Date;
  ip?: string;
  userAgent?: string;
}

export interface AuthResult {
  success: boolean;
  session?: AuthSession;
  error?: string;
  code?: number;
}

export interface TokenRefreshResult {
  success: boolean;
  newToken?: string;
  expiresAt?: Date;
  error?: string;
}

export interface UserIdentity {
  id: string;
  method: AuthMethod;
  scopes: string[];
  metadata?: Record<string, unknown>;
}

/**
 * Hash a token using SHA-256
 */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Generate a secure random token
 */
function generateToken(): string {
  return randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
}

/**
 * Compare two strings in constant time
 */
function secureCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    // Still do a comparison to avoid timing attacks on length
    try {
      timingSafeEqual(Buffer.from(a), Buffer.from(b.padEnd(a.length, '0')));
    } catch {
      // Ignore
    }
    return false;
  }
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/**
 * Check if IP matches CIDR range
 */
function ipMatchesCidr(ip: string, cidr: string): boolean {
  const [range, bits] = cidr.split('/');
  const mask = parseInt(bits ?? '32', 10);

  const ipParts = ip.split('.').map(Number);
  const rangeParts = range.split('.').map(Number);

  if (ipParts.length !== 4 || rangeParts.length !== 4) {
    return ip === cidr; // Fallback to exact match for IPv6 or invalid
  }

  const ipNum = (ipParts[0] << 24) | (ipParts[1] << 16) | (ipParts[2] << 8) | ipParts[3];
  const rangeNum =
    (rangeParts[0] << 24) | (rangeParts[1] << 16) | (rangeParts[2] << 8) | rangeParts[3];
  const maskNum = (0xffffffff << (32 - mask)) >>> 0;

  return (ipNum & maskNum) === (rangeNum & maskNum);
}

/**
 * Check if IP is in trusted list
 */
function isTrustedProxy(ip: string, trustedProxies: string[]): boolean {
  return trustedProxies.some((trusted) => {
    if (trusted.includes('/')) {
      return ipMatchesCidr(ip, trusted);
    }
    return ip === trusted;
  });
}

/**
 * Authentication Manager
 * Manages multiple authentication methods and token lifecycle
 */
export class AuthManager {
  private config: AuthConfig;
  private sessions = new Map<string, AuthSession>();
  private tokens = new Map<string, TokenConfig>(); // hashed token -> config
  private refreshTokens = new Map<string, { sessionId: string; expiresAt: Date }>();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(config: AuthConfig) {
    this.config = {
      sessionTTL: 3600, // 1 hour default
      maxSessionsPerUser: 10,
      tokenRefreshEnabled: true,
      tokenRefreshWindow: 300, // 5 minutes default
      ...config,
    };

    // Index tokens by hash
    if (config.tokens) {
      for (const token of config.tokens) {
        this.tokens.set(token.token, token);
      }
    }

    // Start cleanup interval
    this.startCleanupInterval();
  }

  /**
   * Get current auth method
   */
  get method(): AuthMethod {
    return this.config.method;
  }

  /**
   * Update auth configuration
   */
  updateConfig(config: Partial<AuthConfig>): void {
    this.config = { ...this.config, ...config };

    // Re-index tokens if updated
    if (config.tokens) {
      this.tokens.clear();
      for (const token of config.tokens) {
        this.tokens.set(token.token, token);
      }
    }
  }

  /**
   * Switch authentication method
   */
  switchMethod(method: AuthMethod, options?: Partial<AuthConfig>): void {
    this.config.method = method;
    if (options) {
      this.updateConfig(options);
    }

    // Clear sessions when switching methods
    this.sessions.clear();
    this.refreshTokens.clear();
  }

  /**
   * Authenticate using Bearer Token
   */
  authenticateToken(
    bearerToken: string,
    metadata?: { ip?: string; userAgent?: string }
  ): AuthResult {
    if (this.config.method !== 'token' && this.config.method !== 'none') {
      return { success: false, error: 'Token authentication not enabled', code: 403 };
    }

    const tokenHash = hashToken(bearerToken);
    const tokenConfig = this.tokens.get(tokenHash);

    if (!tokenConfig) {
      return { success: false, error: 'Invalid token', code: 401 };
    }

    // Check expiry
    if (tokenConfig.expiresAt && tokenConfig.expiresAt < new Date()) {
      return { success: false, error: 'Token expired', code: 401 };
    }

    // Update last used
    tokenConfig.lastUsedAt = new Date();

    // Create session
    const session = this.createSession(tokenConfig.id, 'token', tokenConfig.scopes, metadata);

    return { success: true, session };
  }

  /**
   * Authenticate using Password
   */
  authenticatePassword(
    password: string,
    metadata?: { ip?: string; userAgent?: string }
  ): AuthResult {
    if (this.config.method !== 'password') {
      return { success: false, error: 'Password authentication not enabled', code: 403 };
    }

    if (!this.config.passwordHash) {
      return { success: false, error: 'Password not configured', code: 500 };
    }

    // Hash provided password with salt
    let passwordToCheck = password;
    if (this.config.passwordSalt) {
      passwordToCheck = this.config.passwordSalt + password;
    }
    const hashedPassword = createHash('sha256').update(passwordToCheck).digest('hex');

    if (!secureCompare(hashedPassword, this.config.passwordHash)) {
      return { success: false, error: 'Invalid password', code: 401 };
    }

    // Create session with full scopes
    const session = this.createSession('password-user', 'password', ['*'], metadata);

    return { success: true, session };
  }

  /**
   * Authenticate using Trusted Proxy
   */
  authenticateTrustedProxy(
    clientIp: string,
    identityHeader?: string,
    metadata?: { userAgent?: string }
  ): AuthResult {
    if (this.config.method !== 'trusted-proxy') {
      return { success: false, error: 'Trusted proxy authentication not enabled', code: 403 };
    }

    if (!this.config.trustedProxies || this.config.trustedProxies.length === 0) {
      return { success: false, error: 'No trusted proxies configured', code: 500 };
    }

    if (!isTrustedProxy(clientIp, this.config.trustedProxies)) {
      return { success: false, error: 'Untrusted proxy', code: 403 };
    }

    // Extract user identity from header if configured
    const userId = identityHeader ?? 'trusted-proxy-user';

    // Create session with full scopes
    const session = this.createSession(userId, 'trusted-proxy', ['*'], {
      ip: clientIp,
      userAgent: metadata?.userAgent,
    });

    return { success: true, session };
  }

  /**
   * Authenticate request based on current method
   */
  authenticate(
    credentials: {
      token?: string;
      password?: string;
      clientIp?: string;
      identityHeader?: string;
    },
    metadata?: { userAgent?: string }
  ): AuthResult {
    switch (this.config.method) {
      case 'token':
        if (!credentials.token) {
          return { success: false, error: 'Token required', code: 401 };
        }
        return this.authenticateToken(credentials.token, {
          ip: credentials.clientIp,
          userAgent: metadata?.userAgent,
        });

      case 'password':
        if (!credentials.password) {
          return { success: false, error: 'Password required', code: 401 };
        }
        return this.authenticatePassword(credentials.password, {
          ip: credentials.clientIp,
          userAgent: metadata?.userAgent,
        });

      case 'trusted-proxy':
        if (!credentials.clientIp) {
          return { success: false, error: 'Client IP required', code: 400 };
        }
        return this.authenticateTrustedProxy(
          credentials.clientIp,
          credentials.identityHeader,
          metadata
        );

      case 'none':
        // Allow all requests
        return {
          success: true,
          session: this.createSession('anonymous', 'none', ['*'], {
            ip: credentials.clientIp,
            userAgent: metadata?.userAgent,
          }),
        };

      default:
        return { success: false, error: 'Unknown auth method', code: 500 };
    }
  }

  /**
   * Create a new session
   */
  private createSession(
    userId: string,
    method: AuthMethod,
    scopes: string[],
    metadata?: { ip?: string; userAgent?: string }
  ): AuthSession {
    // Clean up old sessions for this user if limit reached
    const userSessions = Array.from(this.sessions.values()).filter((s) => s.userId === userId);
    if (userSessions.length >= (this.config.maxSessionsPerUser ?? 10)) {
      // Remove oldest session
      const oldest = userSessions.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
      if (oldest) {
        this.sessions.delete(oldest.id);
      }
    }

    const now = new Date();
    const session: AuthSession = {
      id: randomUUID(),
      userId,
      method,
      scopes,
      createdAt: now,
      expiresAt: new Date(now.getTime() + (this.config.sessionTTL ?? 3600) * 1000),
      lastUsedAt: now,
      ip: metadata?.ip,
      userAgent: metadata?.userAgent,
    };

    this.sessions.set(session.id, session);
    return session;
  }

  /**
   * Validate and get session
   */
  getSession(sessionId: string): AuthSession | undefined {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return undefined;
    }

    // Check expiry
    if (session.expiresAt < new Date()) {
      this.sessions.delete(sessionId);
      return undefined;
    }

    // Update last used
    session.lastUsedAt = new Date();
    return session;
  }

  /**
   * Extend session TTL
   */
  extendSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    session.expiresAt = new Date(Date.now() + (this.config.sessionTTL ?? 3600) * 1000);
    session.lastUsedAt = new Date();
    return true;
  }

  /**
   * Destroy session
   */
  destroySession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /**
   * Create a new API token
   */
  createToken(
    name: string,
    scopes: string[] = ['*'],
    expiresIn?: number
  ): { token: string; info: TokenInfo } {
    const rawToken = generateToken();
    const tokenHash = hashToken(rawToken);

    const tokenConfig: TokenConfig = {
      id: randomUUID(),
      token: tokenHash,
      name,
      scopes,
      createdAt: new Date(),
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : undefined,
    };

    this.tokens.set(tokenHash, tokenConfig);

    const info: TokenInfo = {
      id: tokenConfig.id,
      name: tokenConfig.name,
      scopes: tokenConfig.scopes,
      expiresAt: tokenConfig.expiresAt,
      createdAt: tokenConfig.createdAt,
      lastUsedAt: tokenConfig.lastUsedAt,
    };

    return { token: rawToken, info };
  }

  /**
   * Revoke a token
   */
  revokeToken(tokenId: string): boolean {
    for (const [hash, config] of this.tokens) {
      if (config.id === tokenId) {
        this.tokens.delete(hash);
        return true;
      }
    }
    return false;
  }

  /**
   * List all tokens (without sensitive data)
   */
  listTokens(): TokenInfo[] {
    return Array.from(this.tokens.values()).map((config) => ({
      id: config.id,
      name: config.name,
      scopes: config.scopes,
      expiresAt: config.expiresAt,
      createdAt: config.createdAt,
      lastUsedAt: config.lastUsedAt,
    }));
  }

  /**
   * Create a refresh token for session
   */
  createRefreshToken(sessionId: string): string | undefined {
    if (!this.config.tokenRefreshEnabled) {
      return undefined;
    }

    const session = this.sessions.get(sessionId);
    if (!session) {
      return undefined;
    }

    const refreshToken = generateToken();
    const expiresAt = new Date(Date.now() + (this.config.sessionTTL ?? 3600) * 2 * 1000); // 2x session TTL

    this.refreshTokens.set(refreshToken, { sessionId, expiresAt });

    return refreshToken;
  }

  /**
   * Refresh session using refresh token
   */
  refreshSession(refreshToken: string): TokenRefreshResult {
    if (!this.config.tokenRefreshEnabled) {
      return { success: false, error: 'Token refresh not enabled' };
    }

    const refreshData = this.refreshTokens.get(refreshToken);
    if (!refreshData) {
      return { success: false, error: 'Invalid refresh token' };
    }

    // Check if refresh token is expired
    if (refreshData.expiresAt < new Date()) {
      this.refreshTokens.delete(refreshToken);
      return { success: false, error: 'Refresh token expired' };
    }

    const session = this.sessions.get(refreshData.sessionId);
    if (!session) {
      this.refreshTokens.delete(refreshToken);
      return { success: false, error: 'Session not found' };
    }

    // Check if within refresh window
    const refreshWindow = (this.config.tokenRefreshWindow ?? 300) * 1000;
    if (session.expiresAt.getTime() - Date.now() > refreshWindow) {
      return { success: false, error: 'Token not yet eligible for refresh' };
    }

    // Generate new token
    const newToken = generateToken();
    const newExpiresAt = new Date(Date.now() + (this.config.sessionTTL ?? 3600) * 1000);

    // Update session
    session.expiresAt = newExpiresAt;
    session.lastUsedAt = new Date();

    // Delete old refresh token and create new one
    this.refreshTokens.delete(refreshToken);
    this.refreshTokens.set(newToken, {
      sessionId: session.id,
      expiresAt: new Date(Date.now() + (this.config.sessionTTL ?? 3600) * 2 * 1000),
    });

    return { success: true, newToken, expiresAt: newExpiresAt };
  }

  /**
   * Check if user has required scope
   */
  hasScope(session: AuthSession, requiredScope: string): boolean {
    if (session.scopes.includes('*')) {
      return true;
    }
    return session.scopes.includes(requiredScope);
  }

  /**
   * Check if user has any of the required scopes
   */
  hasAnyScope(session: AuthSession, requiredScopes: string[]): boolean {
    if (session.scopes.includes('*')) {
      return true;
    }
    return requiredScopes.some((scope) => session.scopes.includes(scope));
  }

  /**
   * Get user identity from session
   */
  getIdentity(session: AuthSession): UserIdentity {
    return {
      id: session.userId,
      method: session.method,
      scopes: session.scopes,
      metadata: {
        sessionId: session.id,
        createdAt: session.createdAt,
        ip: session.ip,
      },
    };
  }

  /**
   * Get active session count
   */
  getActiveSessionCount(): number {
    return this.sessions.size;
  }

  /**
   * Clean up expired sessions and tokens
   */
  cleanup(): void {
    const now = new Date();

    // Clean up expired sessions
    for (const [id, session] of this.sessions) {
      if (session.expiresAt < now) {
        this.sessions.delete(id);
      }
    }

    // Clean up expired refresh tokens
    for (const [token, data] of this.refreshTokens) {
      if (data.expiresAt < now) {
        this.refreshTokens.delete(token);
      }
    }

    // Clean up expired API tokens
    for (const [hash, config] of this.tokens) {
      if (config.expiresAt && config.expiresAt < now) {
        this.tokens.delete(hash);
      }
    }
  }

  /**
   * Start automatic cleanup interval
   */
  private startCleanupInterval(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000); // Run every minute
  }

  /**
   * Stop cleanup interval
   */
  stopCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Dispose of all resources
   */
  dispose(): void {
    this.stopCleanup();
    this.sessions.clear();
    this.tokens.clear();
    this.refreshTokens.clear();
  }
}

// Singleton instance for global use
let globalAuthManager: AuthManager | null = null;

/**
 * Initialize global auth manager
 */
export function initAuthManager(config: AuthConfig): AuthManager {
  globalAuthManager = new AuthManager(config);
  return globalAuthManager;
}

/**
 * Get global auth manager instance
 */
export function getAuthManager(): AuthManager | null {
  return globalAuthManager;
}

/**
 * Hash password with optional salt
 */
export function hashPassword(password: string, salt?: string): string {
  const toHash = salt ? salt + password : password;
  return createHash('sha256').update(toHash).digest('hex');
}

/**
 * Generate secure random salt
 */
export function generateSalt(): string {
  return randomUUID().replace(/-/g, '').slice(0, 16);
}

export default AuthManager;
