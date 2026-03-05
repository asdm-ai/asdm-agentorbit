/**
 * Unit tests for Authentication Manager - Simplified
 */

import { createHash } from 'crypto';
import { AuthManager } from '../../services/auth.js';
import { testFixtures } from '../utils/testUtils.js';

describe('AuthManager', () => {
  const hashToken = (token: string): string => 
    createHash('sha256').update(token).digest('hex');

  describe('Token Authentication', () => {
    let authManager: AuthManager;

    beforeEach(() => {
      authManager = new AuthManager({
        method: 'token',
        tokens: [
          {
            id: 'token-1',
            token: hashToken(testFixtures.validToken),
            name: 'Test Token',
            scopes: ['read', 'write'],
            createdAt: new Date(),
          },
        ],
      });
    });

    it('should authenticate valid token', () => {
      const result = authManager.authenticate({
        token: testFixtures.validToken,
      });

      expect(result.success).toBe(true);
      expect(result.session).toBeDefined();
    });

    it('should reject invalid token', () => {
      const result = authManager.authenticate({
        token: 'invalid-token',
      });

      expect(result.success).toBe(false);
    });

    it('should list tokens', () => {
      const tokens = authManager.listTokens();
      expect(tokens.length).toBe(1);
    });
  });
});
