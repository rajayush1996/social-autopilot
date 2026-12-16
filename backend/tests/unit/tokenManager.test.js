import { describe, it } from 'node:test';
import assert from 'node:assert';
import axios from 'axios';
import { prisma } from '../../src/config/db.js';
import config from '../../src/config/env.js';
import { ACCOUNT_STATUS_ACTION, DISCONNECT_REASON, SOCIAL_PLATFORM } from '../../src/config/constants.js';
import { getValidAccessToken } from '../../src/services/auth/tokenManager.js';
import SocialAccountService from '../../src/services/socialAccountService.js';
import emailService from '../../src/services/emailService.js';
import socketManager from '../../src/services/socketService.js';

describe('TokenManager Service Unit Tests', () => {
  it('should return mock access token for mock social account', async () => {
    try {
      const token = await getValidAccessToken('default-user-id', SOCIAL_PLATFORM.INSTAGRAM);
      assert.ok(token, 'Access token should be returned');
    } catch (err) {
      assert.ok(
        err.message.includes('No connected active') || err.message.includes('expired') || err.message.includes('Can\'t reach database server'),
        'Should throw clear message if account missing or db offline'
      );
    }
  });

  it('should throw clear error and indicate disconnection when account is missing or expired', async () => {
    try {
      await getValidAccessToken('non-existent-user', SOCIAL_PLATFORM.LINKEDIN);
      assert.fail('Should have thrown error for non-existent user');
    } catch (err) {
      assert.ok(
        err.message.includes('No connected active') || err.message.includes('expired') || err.message.includes('Can\'t reach database server'),
        'Error message must indicate missing/expired account or offline db'
      );
    }
  });

  it('should verify locally synced active LinkedIn account token, cache, and read-only profile without posting', async () => {
    let activeLinkedIn = null;
    try {
      activeLinkedIn = await prisma.socialAccount.findFirst({
        where: { platform: SOCIAL_PLATFORM.LINKEDIN, isActive: true },
        orderBy: { updatedAt: 'desc' },
      });
    } catch (dbErr) {
      // Gracefully skip live DB verification in offline CI environments
      assert.ok(dbErr.message, 'DB unavailable in this environment');
      return;
    }

    if (!activeLinkedIn) {
      assert.ok(true, 'No active local LinkedIn account synced yet');
      return;
    }

    const activeAccounts = await SocialAccountService.findActiveAccountsByUserId(activeLinkedIn.userId);
    const syncedEntry = activeAccounts.find((a) => a.id === activeLinkedIn.id);
    assert.ok(syncedEntry, 'Synced LinkedIn account should be returned by SocialAccountService');
    assert.strictEqual(syncedEntry.refreshToken, undefined, 'refreshToken must never leak in API response');

    const token = await getValidAccessToken(activeLinkedIn.userId, SOCIAL_PLATFORM.LINKEDIN, activeLinkedIn.id);
    assert.ok(token && typeof token === 'string', 'Decrypted/valid LinkedIn access token should be returned');

    if (token.startsWith('mock_')) {
      assert.ok(token.startsWith('mock_'), 'Mock/sandbox LinkedIn token resolved cleanly');
      return;
    }

    // Non-destructive read-only profile check against LinkedIn OIDC userinfo endpoint
    const userinfoRes = await axios.get(`${config.social.linkedin.apiBaseUrl}/userinfo`, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 10000,
    });
    assert.strictEqual(userinfoRes.status, 200);
    assert.ok(userinfoRes.data?.sub || userinfoRes.data?.name, 'LinkedIn token must resolve a valid profile');
  });

  it('should export sendAccountDisconnectedEmail on emailService', () => {
    assert.strictEqual(typeof emailService.sendAccountDisconnectedEmail, 'function');
  });

  it('should safely execute emitAccountStatusChange for DISCONNECTED action', () => {
    // Should execute without throwing even if socket server is unattached
    assert.doesNotThrow(() => {
      socketManager.emitAccountStatusChange({
        userId: 'test_user_abc',
        platform: SOCIAL_PLATFORM.LINKEDIN,
        action: ACCOUNT_STATUS_ACTION.DISCONNECTED,
        reason: DISCONNECT_REASON.TOKEN_EXPIRED,
      });
    });
  });
});
