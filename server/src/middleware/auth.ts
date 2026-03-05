/**
 * Express Authentication Middleware
 * Protects API routes using Token, Password, or Trusted-Proxy authentication
 */

import { Request, Response, NextFunction } from 'express';
import { AuthManager, AuthSession, UserIdentity } from '../services/auth.js';

// Extend Express Request type to include auth info
declare global {
  namespace Express {
    interface Request {
      auth?: {
        session: AuthSession;
        identity: UserIdentity;
      };
      user?: UserIdentity;
    }
  }
}

export interface AuthMiddlewareOptions {
  authManager: AuthManager;
  requireAuth?: boolean;
  requiredScopes?: string[];
  allowAnonymous?: boolean;
  proxyHeader?: string;
}

/**
 * Extract Bearer token from Authorization header
 */
function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return undefined;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return undefined;
  }

  return parts[1];
}

/**
 * Extract password from request (header or body)
 */
function extractPassword(req: Request): string | undefined {
  // Check X-Password header first
  const passwordHeader = req.headers['x-password'];
  if (typeof passwordHeader === 'string') {
    return passwordHeader;
  }

  // Check body for password (for login endpoints)
  if (req.body && typeof req.body === 'object') {
    if (typeof req.body.password === 'string') {
      return req.body.password;
    }
  }

  return undefined;
}

/**
 * Extract client IP from request
 * Handles X-Forwarded-For and X-Real-IP headers for proxied requests
 */
function extractClientIp(req: Request): string {
  // Check for forwarded headers (when behind proxy)
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    // X-Forwarded-For can contain multiple IPs, use the first one
    return forwarded.split(',')[0].trim();
  }

  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string') {
    return realIp;
  }

  // Fall back to connection remote address
  return req.socket.remoteAddress ?? 'unknown';
}

/**
 * Create authentication middleware
 */
export function createAuthMiddleware(options: AuthMiddlewareOptions) {
  const {
    authManager,
    requireAuth = true,
    requiredScopes = [],
    allowAnonymous = false,
    proxyHeader = 'x-user-id',
  } = options;

  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // If auth is not required, skip
      if (!requireAuth) {
        return next();
      }

      // If using 'none' auth method, allow all
      if (authManager.method === 'none') {
        const result = authManager.authenticate({}, { userAgent: _req.headers['user-agent'] });
        if (result.success && result.session) {
          _req.auth = {
            session: result.session,
            identity: authManager.getIdentity(result.session),
          };
          _req.user = _req.auth.identity;
        }
        return next();
      }

      // Get credentials based on auth method
      const credentials: {
        token?: string;
        password?: string;
        clientIp?: string;
        identityHeader?: string;
      } = {};

      switch (authManager.method) {
        case 'token':
          credentials.token = extractBearerToken(_req);
          break;

        case 'password':
          credentials.password = extractPassword(_req);
          break;

        case 'trusted-proxy':
          credentials.clientIp = extractClientIp(_req);
          credentials.identityHeader =
            typeof _req.headers[proxyHeader.toLowerCase()] === 'string'
              ? (_req.headers[proxyHeader.toLowerCase()] as string)
              : undefined;
          break;
      }

      // Attempt authentication
      const result = authManager.authenticate(credentials, {
        userAgent: _req.headers['user-agent'],
      });

      if (!result.success) {
        // Allow anonymous access if configured
        if (allowAnonymous) {
          return next();
        }

        res.status(result.code ?? 401).json({
          error: 'Authentication failed',
          message: result.error ?? 'Unauthorized',
          code: result.code ?? 401,
        });
        return;
      }

      if (!result.session) {
        res.status(500).json({
          error: 'Authentication error',
          message: 'Session creation failed',
        });
        return;
      }

      // Check required scopes
      if (requiredScopes.length > 0) {
        const hasScope = authManager.hasAnyScope(result.session, requiredScopes);
        if (!hasScope) {
          res.status(403).json({
            error: 'Forbidden',
            message: 'Insufficient permissions',
            requiredScopes,
          });
          return;
        }
      }

      // Attach auth info to request
      _req.auth = {
        session: result.session,
        identity: authManager.getIdentity(result.session),
      };
      _req.user = _req.auth.identity;

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Create middleware that requires specific scopes
 */
export function requireScopes(...scopes: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
      return;
    }

    const hasScope = scopes.some(
      (scope) =>
        req.auth!.identity.scopes.includes('*') || req.auth!.identity.scopes.includes(scope)
    );

    if (!hasScope) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Insufficient permissions',
        requiredScopes: scopes,
      });
      return;
    }

    next();
  };
}

/**
 * Create middleware for optional authentication
 * Attaches user info if available, but doesn't reject unauthenticated requests
 */
export function optionalAuth(authManager: AuthManager) {
  return async (_req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      // If using 'none' auth method, create anonymous session
      if (authManager.method === 'none') {
        const result = authManager.authenticate({}, { userAgent: _req.headers['user-agent'] });
        if (result.success && result.session) {
          _req.auth = {
            session: result.session,
            identity: authManager.getIdentity(result.session),
          };
          _req.user = _req.auth.identity;
        }
        return next();
      }

      // Try to authenticate based on method
      const credentials: {
        token?: string;
        password?: string;
        clientIp?: string;
        identityHeader?: string;
      } = {};

      switch (authManager.method) {
        case 'token':
          credentials.token = extractBearerToken(_req);
          break;

        case 'password':
          credentials.password = extractPassword(_req);
          break;

        case 'trusted-proxy':
          credentials.clientIp = extractClientIp(_req);
          credentials.identityHeader =
            typeof _req.headers['x-user-id'] === 'string'
              ? (_req.headers['x-user-id'] as string)
              : undefined;
          break;
      }

      // Only attempt auth if credentials are present
      const hasCredentials =
        credentials.token ||
        credentials.password ||
        (authManager.method === 'trusted-proxy' && credentials.clientIp);

      if (hasCredentials) {
        const result = authManager.authenticate(credentials, {
          userAgent: _req.headers['user-agent'],
        });

        if (result.success && result.session) {
          _req.auth = {
            session: result.session,
            identity: authManager.getIdentity(result.session),
          };
          _req.user = _req.auth.identity;
        }
      }

      next();
    } catch (error) {
      // Don't fail the request on auth error for optional auth
      next();
    }
  };
}

/**
 * Middleware to refresh session if needed
 */
export function sessionRefresher(authManager: AuthManager) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.auth?.session) {
      // Extend session TTL on each authenticated request
      authManager.extendSession(req.auth.session.id);
    }
    next();
  };
}

/**
 * Create a complete auth middleware stack
 * Combines authentication, session refresh, and scope checking
 */
export function createAuthStack(options: AuthMiddlewareOptions & { scopes?: string[] }) {
  const { scopes = [], ...authOptions } = options;

  const middlewares = [
    createAuthMiddleware(authOptions),
    sessionRefresher(authOptions.authManager),
  ];

  if (scopes.length > 0) {
    middlewares.push(requireScopes(...scopes));
  }

  return middlewares;
}

export default createAuthMiddleware;
