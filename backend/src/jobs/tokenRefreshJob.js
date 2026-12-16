import { prisma } from '../config/db.js';
import { getValidAccessToken } from '../services/auth/tokenManager.js';
import { SOCIAL_PLATFORM, TOKEN_REFRESH_CONFIG } from '../config/constants.js';
import logger from '../utils/logger.js';

/**
 * Proactive Token Refresh Job
 * Scans active social accounts (both short-lived 2h X tokens and long-lived 60d tokens)
 * and refreshes tokens before or immediately upon expiry so Autopilot accounts stay connected.
 */
export async function refreshExpiringTokens() {
  logger.info('[TokenRefreshJob] 🔄 Scanning for expiring social account tokens...');
  const now = Date.now();
  const shortLivedThreshold = new Date(now + TOKEN_REFRESH_CONFIG.SHORT_LIVED_LOOKAHEAD_MS);
  const longLivedThreshold = new Date(now + TOKEN_REFRESH_CONFIG.LONG_LIVED_LOOKAHEAD_MS);

  try {
    const expiringAccounts = await prisma.socialAccount.findMany({
      where: {
        isActive: true,
        OR: [
          {
            platform: SOCIAL_PLATFORM.X,
            expiresAt: { lte: shortLivedThreshold },
          },
          {
            platform: { not: SOCIAL_PLATFORM.X },
            expiresAt: { lte: longLivedThreshold },
          },
        ],
      },
    });

    if (expiringAccounts.length === 0) {
      logger.info('[TokenRefreshJob] ✅ All active social account tokens are healthy.');
      return { refreshedCount: 0 };
    }

    logger.info(`[TokenRefreshJob] 🔍 Found ${expiringAccounts.length} account(s) needing proactive refresh.`);
    let successCount = 0;

    for (const acc of expiringAccounts) {
      try {
        await getValidAccessToken(acc.userId, acc.platform, acc.id);
        successCount++;
        logger.info(`[TokenRefreshJob] 🚀 Successfully refreshed token for User "${acc.userId}" (${acc.platform}).`);
      } catch (err) {
        logger.error(`[TokenRefreshJob] ❌ Failed to auto-refresh token for account "${acc.id}" (${acc.platform}): ${err.message}`);
      }
    }

    return { total: expiringAccounts.length, refreshedCount: successCount };
  } catch (error) {
    logger.error(`[TokenRefreshJob] ❌ Error in proactive token refresh cycle: ${error.message}`);
    return { error: error.message };
  }
}
