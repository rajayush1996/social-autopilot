import { prisma } from '../../config/db.js';
import config from '../../config/env.js';
import {
  ACCOUNT_STATUS_ACTION,
  DISCONNECT_REASON,
  NOTIFICATION_TYPE,
  SOCIAL_PLATFORM,
  TOKEN_REFRESH_CONFIG,
} from '../../config/constants.js';
import logger from '../../utils/logger.js';
import SocialAdapterFactory from '../social/socialAdapterFactory.js';
import { encrypt, decrypt } from '../../utils/encryption.js';
import socketManager from '../socketService.js';
import NotificationService from '../notificationService.js';
import CacheService from '../cacheService.js';
import { CACHE_KEYS } from '../../config/cacheKeys.js';
import emailService from '../emailService.js';

/**
 * Atomically mark an expired/invalid social account inactive, clear cache, notify client via socket, and alert user.
 */
export async function deactivateExpiredAccount({
  account,
  userId,
  platform,
  reason = DISCONNECT_REASON.TOKEN_EXPIRED,
  errMessage = '',
}) {
  const platformUpper = (platform || account?.platform || '').toUpperCase();

  try {
    const updateRes = await prisma.socialAccount.updateMany({
      where: { id: account.id, isActive: true },
      data: { isActive: false },
    });

    await CacheService.del(CACHE_KEYS.USER_SOCIAL_ACCOUNTS(userId)).catch(() => {});

    socketManager.emitAccountStatusChange({
      userId,
      platform: platformUpper,
      action: ACCOUNT_STATUS_ACTION.DISCONNECTED,
      connected: false,
      reason,
    });

    // Only emit notification + transactional email on the first transition from active -> inactive
    if (!updateRes || updateRes.count === 0) {
      return;
    }

    await NotificationService.createNotification({
      userId,
      title: `${platformUpper} Session Expired`,
      message: `Your ${platformUpper} account session has expired. Please reconnect your account to resume publishing.`,
      type: NOTIFICATION_TYPE.WARNING,
    }).catch(() => {});

    if (errMessage) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true },
      }).catch(() => null);

      if (user && user.email) {
        emailService.sendAccountDisconnectedEmail({
          userId: user.id,
          userEmail: user.email,
          userName: user.name,
          platform: platformUpper,
          reason: errMessage,
        }).catch((emailErr) => logger.warn(`[TokenManager] Failed to dispatch disconnect email: ${emailErr.message}`));
      }
    }
  } catch (dbErr) {
    logger.warn(`[TokenManager] Failed to auto-deactivate expired account ${account?.id}: ${dbErr.message}`);
  }
}

/**
 * Validates, refreshes (if needed), and returns a valid decrypted access token for the specified user and platform.
 * 
 * @param {String} userId - User ID
 * @param {String} platform - PLATFORM (INSTAGRAM, LINKEDIN, X, FACEBOOK)
 * @param {String|null} accountId - Optional specific socialAccount ID
 * @returns {Promise<String>} Valid decrypted access token
 */
export async function getValidAccessToken(userId, platform, accountId = null) {
  const platformUpper = platform.toUpperCase();

  const account = await prisma.socialAccount.findFirst({
    where: accountId
      ? { id: accountId, userId, isActive: true }
      : { userId, platform: platformUpper, isActive: true },
  });

  if (!account) {
    throw new Error(`No connected active ${platformUpper} account found for User ID ${userId}.`);
  }

  // Decrypt stored sensitive credentials for social API operations
  const decryptedAccessToken = decrypt(account.accessToken);
  const decryptedRefreshToken = decrypt(account.refreshToken);

  if (!decryptedAccessToken || (typeof decryptedAccessToken === 'string' && decryptedAccessToken.includes(':'))) {
    logger.error(`[TokenManager] Access token for ${platformUpper} cannot be decrypted (invalid/mismatched encryption key or expired session).`);
    throw new Error(`Your ${platformUpper} authorization has expired or is invalid. Please go to Accounts and reconnect your ${platformUpper} account.`);
  }

  // Check if token is expired or expires within the configured proactive buffer
  const isExpired = account.expiresAt
    ? new Date(account.expiresAt).getTime() - Date.now() < TOKEN_REFRESH_CONFIG.EXPIRY_BUFFER_MS
    : false;

  // Mock token handling bypasses actual refreshing
  if (decryptedAccessToken.startsWith('mock_')) {
    logger.info(`[TokenManager] Using mock access token for ${platformUpper}.`);
    return decryptedAccessToken;
  }

  if (!isExpired) {
    logger.info(`[TokenManager] Existing token for ${platformUpper} is valid until ${account.expiresAt}.`);
    return decryptedAccessToken;
  }

  logger.info(`[TokenManager] Access token for ${platformUpper} is expired or expiring soon. Initiating refresh...`);

  let refreshedData = null;

  try {
    const adapter = SocialAdapterFactory.getAdapter(platformUpper);

    if (platformUpper === SOCIAL_PLATFORM.INSTAGRAM) {
      refreshedData = await adapter.refreshToken({ accessToken: decryptedAccessToken });
    } else if (platformUpper === SOCIAL_PLATFORM.FACEBOOK) {
      refreshedData = await adapter.refreshToken({
        accessToken: decryptedAccessToken,
        refreshToken: decryptedRefreshToken,
        appId: config.social.facebook.appId,
        appSecret: config.social.facebook.appSecret,
        platformAccountId: account.platformAccountId,
      });
    } else {
      if (!decryptedRefreshToken) {
        throw new Error(`Refresh token is missing for ${platformUpper} account.`);
      }

      const clientParams = platformUpper === SOCIAL_PLATFORM.LINKEDIN
        ? { clientId: config.social.linkedin.clientId, clientSecret: config.social.linkedin.clientSecret }
        : { clientId: config.social.x.clientId, clientSecret: config.social.x.clientSecret };

      refreshedData = await adapter.refreshToken({
        refreshToken: decryptedRefreshToken,
        ...clientParams,
      });
    }

    if (!refreshedData || !refreshedData.accessToken) {
      throw new Error(`Token refresh returned empty access token response for ${platformUpper}.`);
    }

    const newExpiresAt = refreshedData.expiresAt
      ? new Date(refreshedData.expiresAt)
      : refreshedData.expiresIn
      ? new Date(Date.now() + refreshedData.expiresIn * 1000)
      : null;

    logger.info(`[TokenManager] Successfully refreshed token for ${platformUpper}. Updating database...`);

    // Update in database with AES-256-GCM encryption
    await prisma.socialAccount.update({
      where: { id: account.id },
      data: {
        accessToken: encrypt(refreshedData.accessToken),
        refreshToken: encrypt(refreshedData.refreshToken || decryptedRefreshToken),
        expiresAt: newExpiresAt,
      },
    });

    await CacheService.del(CACHE_KEYS.USER_SOCIAL_ACCOUNTS(userId)).catch(() => {});

    return refreshedData.accessToken;
  } catch (err) {
    logger.error(`[TokenManager] Failed to refresh token for ${platformUpper}: ${err.message}`);

    await deactivateExpiredAccount({
      account,
      userId,
      platform: platformUpper,
      reason: DISCONNECT_REASON.TOKEN_EXPIRED,
      errMessage: err.message,
    });

    throw new Error(`Your ${platformUpper} session has expired (${err.message}). Account has been automatically disconnected. Please reconnect.`);
  }
}

/**
 * Ensures an expired account is either silently refreshed (if a refresh token is supported) or cleanly deactivated.
 */
export async function ensureAccountActiveOrDeactivate(account, userId) {
  if (!account) return { isActive: false, refreshed: false };

  const isExpired = account.expiresAt && new Date(account.expiresAt).getTime() <= Date.now();
  if (!isExpired) return { isActive: true, refreshed: false };

  const platformUpper = (account.platform || '').toUpperCase();
  const canTryRefresh = Boolean(account.refreshToken) && platformUpper !== SOCIAL_PLATFORM.INSTAGRAM;

  if (canTryRefresh) {
    try {
      await getValidAccessToken(userId, platformUpper, account.id);
      return { isActive: true, refreshed: true };
    } catch {
      return { isActive: false, refreshed: false };
    }
  }

  await deactivateExpiredAccount({
    account,
    userId,
    platform: platformUpper,
    reason: DISCONNECT_REASON.TOKEN_EXPIRED,
  });

  return { isActive: false, refreshed: false };
}

export default getValidAccessToken;
