import { Worker } from 'bullmq';
import { POST_QUEUE_NAME } from '../queues/postQueue.js';
import { redisConnectionOptions } from '../config/redis.js';
import { prisma } from '../config/db.js';
import {
  POST_STATUS,
  SOCIAL_PLATFORM,
  SOCIAL_POST_STATUS,
  QUEUE_CONFIG,
  LINKEDIN_SAFETY_SHIELD,
  TOKEN_INVALID_KEYWORDS,
  DISCONNECT_REASON,
  ACCOUNT_STATUS_ACTION,
} from '../config/constants.js';
import QueueManager from '../queues/queueManager.js';
import SocialAdapterFactory from '../services/social/socialAdapterFactory.js';
import { getValidAccessToken } from '../services/auth/tokenManager.js';
import socketManager from '../services/socketService.js';
import NotificationService from '../services/notificationService.js';
import logger from '../utils/logger.js';
import { convertMarkdownToUnicode } from '../utils/textFormatter.js';
import { updateUserMemory } from '../services/ai/memoryService.js';
import CacheService from '../services/cacheService.js';
import { CACHE_KEYS } from '../config/cacheKeys.js';
import { generateSmartFirstComment } from '../services/aiService.js';
import FeatureConfigService from '../services/featureConfigService.js';
import EngagementService, { resolvePostLinkedInEngagement } from '../services/engagementService.js';
import fs from 'fs';
import path from 'path';

/**
 * Count recent LinkedIn Tri-Shield engagement actions scoped to a single account (or user fallback).
 */
async function countDailyLinkedInActions({ socialAccountId, userId, logMarker }) {
  const windowStart = new Date(Date.now() - LINKEDIN_SAFETY_SHIELD.WINDOW_MS);
  const scopeFilter = socialAccountId ? { socialAccountId } : { post: { userId } };

  return prisma.socialPostLog.count({
    where: {
      platform: SOCIAL_PLATFORM.LINKEDIN,
      status: SOCIAL_POST_STATUS.SUCCESS,
      errorMessage: { contains: logMarker },
      createdAt: { gte: windowStart },
      ...scopeFilter,
    },
  });
}

/**
 * Execute delayed LinkedIn Tri-Shield Auto-Like with fresh token lookup scoped to the target socialAccountId.
 */
export async function executeLinkedInAutoLike(
  { postId, userId, socialAccountId = null, platformAccountId, externalPostId },
  deps = {}
) {
  const resolveAdapter = deps.getAdapter || ((p) => SocialAdapterFactory.getAdapter(p));
  const resolveToken = deps.getValidAccessToken || getValidAccessToken;
  const db = deps.prisma || prisma;

  const adapter = resolveAdapter(SOCIAL_PLATFORM.LINKEDIN);
  if (typeof adapter.reactToPost !== 'function') return null;

  const validAccessToken = await resolveToken(userId, SOCIAL_PLATFORM.LINKEDIN, socialAccountId || null);
  const reactRes = await adapter.reactToPost({
    accessToken: validAccessToken,
    authorUrn: platformAccountId,
    postUrn: externalPostId,
    reactionType: LINKEDIN_SAFETY_SHIELD.DEFAULT_REACTION_TYPE,
  });

  if (reactRes?.success) {
    logger.info(`[BullMQ Worker] ✅ Tri-Shield Auto-Like registered for LinkedIn post ${externalPostId}!`);
    await db.socialPostLog.create({
      data: {
        postId,
        socialAccountId: socialAccountId || null,
        platform: SOCIAL_PLATFORM.LINKEDIN,
        status: SOCIAL_POST_STATUS.SUCCESS,
        externalPostId,
        errorMessage: LINKEDIN_SAFETY_SHIELD.AUTO_LIKE_LOG_MARKER,
        publishedAt: new Date(),
      },
    }).catch(() => {});
  }
  return reactRes;
}

/**
 * Execute delayed LinkedIn Tri-Shield Auto First Comment with fresh token lookup scoped to the target socialAccountId.
 */
export async function executeLinkedInFirstComment(
  { postId, userId, socialAccountId = null, platformAccountId, externalPostId, commentText },
  deps = {}
) {
  const resolveAdapter = deps.getAdapter || ((p) => SocialAdapterFactory.getAdapter(p));
  const resolveToken = deps.getValidAccessToken || getValidAccessToken;
  const db = deps.prisma || prisma;

  const adapter = resolveAdapter(SOCIAL_PLATFORM.LINKEDIN);
  if (typeof adapter.postComment !== 'function' || !commentText) return null;

  const validAccessToken = await resolveToken(userId, SOCIAL_PLATFORM.LINKEDIN, socialAccountId || null);
  const commentRes = await adapter.postComment({
    accessToken: validAccessToken,
    authorUrn: platformAccountId,
    postUrn: externalPostId,
    commentText,
  });

  if (commentRes) {
    logger.info(`[BullMQ Worker] ✅ First comment posted safely to LinkedIn post ${externalPostId}!`);
    await db.socialPostLog.create({
      data: {
        postId,
        socialAccountId: socialAccountId || null,
        platform: SOCIAL_PLATFORM.LINKEDIN,
        status: SOCIAL_POST_STATUS.SUCCESS,
        externalPostId,
        errorMessage: LINKEDIN_SAFETY_SHIELD.FIRST_COMMENT_LOG_MARKER,
        publishedAt: new Date(),
      },
    }).catch(() => {});
  }
  return commentRes;
}

/**
 * Resolve exact target accounts to publish to without leaking across unrelated accounts when targetAccountIds are explicitly chosen.
 */
export function resolveTargetAccountsToPublish({ userAccounts = [], targetPlatforms = [], resolvedTargetAccountIds = [] }) {
  if (Array.isArray(resolvedTargetAccountIds) && resolvedTargetAccountIds.length > 0) {
    return userAccounts.filter((acc) => resolvedTargetAccountIds.includes(acc.id));
  }

  return targetPlatforms
    .map((p) => userAccounts.find((acc) => acc.platform === p))
    .filter(Boolean);
}

/**
 * Execute publishing logic for a specific post.
 */
export async function processPostPublishing(postId) {
  logger.info(`[BullMQ Worker] 🚀 Processing post job for Post ID: ${postId}`);

  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: {
      user: {
        include: {
          socialAccounts: {
            where: { isActive: true },
          },
        },
      },
    },
  });

  if (!post) {
    logger.warn(`[BullMQ Worker] Post ID ${postId} not found in database. Skipping.`);
    return { status: 'SKIPPED', reason: 'Post not found' };
  }

  if (post.status === POST_STATUS.CANCELLED) {
    logger.info(`[BullMQ Worker] Post ID ${postId} is CANCELLED. Skipping processing.`);
    return { status: 'SKIPPED', reason: 'Post cancelled' };
  }

  // Atomic Lock: Prevent duplicate execution if another worker thread or controller process is already publishing
  const lockResult = await prisma.post.updateMany({
    where: {
      id: postId,
      status: { notIn: [POST_STATUS.PUBLISHED, POST_STATUS.PUBLISHING] },
    },
    data: {
      status: POST_STATUS.PUBLISHING,
    },
  });

  if (lockResult.count === 0) {
    logger.info(`[BullMQ Worker] ⚠️ Post ID ${postId} is already being published or was already published. Skipping duplicate execution.`);
    return { status: 'SKIPPED', reason: 'Already published or publishing in progress' };
  }

  const userAccounts = post.user?.socialAccounts || [];
  const targetPlatforms = post.targetPlatforms.length > 0
    ? post.targetPlatforms
    : [SOCIAL_PLATFORM.INSTAGRAM, SOCIAL_PLATFORM.LINKEDIN, SOCIAL_PLATFORM.X];

  // Specific target accounts/pages selection (from DB column or JSON payload)
  let resolvedTargetAccountIds = (Array.isArray(post.targetAccountIds) && post.targetAccountIds.length > 0)
    ? post.targetAccountIds
    : [];

  if (resolvedTargetAccountIds.length === 0 && post.content && post.content.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(post.content);
      if (Array.isArray(parsed._targetAccountIds) && parsed._targetAccountIds.length > 0) {
        resolvedTargetAccountIds = parsed._targetAccountIds;
      }
    } catch (e) {
      // ignore
    }
  }

  let accountsToPublish = resolveTargetAccountsToPublish({
    userAccounts,
    targetPlatforms,
    resolvedTargetAccountIds,
  });

  // Fallback when no explicit account IDs were targeted and no active accounts were found
  if (accountsToPublish.length === 0 && resolvedTargetAccountIds.length === 0) {
    accountsToPublish = targetPlatforms.map((p) => ({
      id: null,
      platform: p,
      platformAccountId: `mock_${p.toLowerCase()}_user`,
      username: `user_${p.toLowerCase()}`,
      accountType: 'PERSONAL',
    }));
  }

  let successCount = 0;
  let failureCount = 0;
  const executionLogs = [];

  let userEngagementSettings = null;
  try {
    userEngagementSettings = await EngagementService.getUserEngagementSettings(post.userId);
  } catch (e) {}

  try {
    if (accountsToPublish.length === 0 && resolvedTargetAccountIds.length > 0) {
      throw new Error('None of the selected social accounts are active anymore. Please reconnect your channel in Accounts.');
    }
    for (const account of accountsToPublish) {
      const platform = account.platform;

      // Check if platform has been globally disabled by Super Admin
      let platformStatusMatrix = {};
      try {
        platformStatusMatrix = await FeatureConfigService.getPlatformStatusMatrix();
      } catch (e) {}

      if (platformStatusMatrix[platform] === 'DISABLED') {
        logger.warn(`[BullMQ Worker] Skipping ${platform}: platform is DISABLED by administrator.`);
        executionLogs.push({
          platform,
          accountType: account.accountType || 'PERSONAL',
          username: account.username,
          status: 'SKIPPED',
          reason: `Platform ${platform} has been disabled by the administrator.`,
          timestamp: new Date().toISOString(),
        });
        continue;
      }

      try {
        // Resolve platform-specific caption if post.content is a platform draft JSON map
        let platformCaption = post.content;
        try {
          if (post.content && post.content.trim().startsWith('{')) {
            const parsedDrafts = JSON.parse(post.content);
            if (parsedDrafts[platform]) {
              platformCaption = parsedDrafts[platform];
            } else if (parsedDrafts.content) {
              platformCaption = parsedDrafts.content;
            }
          }
        } catch (e) {
          // Fallback to original post.content string if not JSON
        }

        // Convert any Markdown **bold** or *italic* text into native Unicode characters for LinkedIn/X/Instagram
        platformCaption = convertMarkdownToUnicode(platformCaption || '');

        // Get valid access token scoped to this specific socialAccount ID (auto-refreshes if expired)
        const validAccessToken = await getValidAccessToken(post.userId, platform, account?.id || null);
        const platformAccountId = account?.platformAccountId || `mock_${platform.toLowerCase()}_user`;

        // Creational + Strategy Design Patterns: Resolve strategy adapter at runtime via Factory
        const adapter = SocialAdapterFactory.getAdapter(platform);
        
        const result = await adapter.publishPost({
          accessToken: validAccessToken,
          platformAccountId,
          caption: platformCaption,
          mediaUrls: post.mediaUrls,
          mediaType: post.mediaType,
        });

        if (result && result.success) {
          successCount++;
          const log = await prisma.socialPostLog.create({
            data: {
              postId: post.id,
              socialAccountId: account?.id || null,
              platform,
              status: SOCIAL_POST_STATUS.SUCCESS,
              externalPostId: result.externalPostId,
              externalPostUrl: result.externalPostUrl,
              publishedAt: new Date(),
            },
          });
          executionLogs.push(log);

          // LinkedIn Algorithm Anti-Spam Safety Shield Engine (Auto-Comment & Auto-Like)
          if (platform === SOCIAL_PLATFORM.LINKEDIN && result.externalPostId) {
            const engagementPrefs = resolvePostLinkedInEngagement({
              post,
              engagementSettings: userEngagementSettings || undefined,
            });

            // 1. AUTO-LIKE WITH TRI-SHIELD HUMAN JITTER
            if (engagementPrefs.autoLike && typeof adapter.reactToPost === 'function') {
              try {
                // Shield 1: Check Per-Account Daily Rate Limit Cap
                const dailyLikeCount = await countDailyLinkedInActions({
                  socialAccountId: account?.id,
                  userId: post.userId,
                  logMarker: LINKEDIN_SAFETY_SHIELD.AUTO_LIKE_LOG_MARKER,
                });

                if (dailyLikeCount >= LINKEDIN_SAFETY_SHIELD.MAX_DAILY_AUTO_LIKES) {
                  logger.warn(`[BullMQ Worker] 🛡️ Anti-Spam Safety Shield: Daily auto-like limit (${LINKEDIN_SAFETY_SHIELD.MAX_DAILY_AUTO_LIKES}/day) reached for LinkedIn account ${account?.id || post.userId}. Skipping self-like.`);
                } else {
                  // Shield 2: Randomized Human Jitter Delay (35s to 65s)
                  const likeJitterDelayMs =
                    Math.floor(Math.random() * LINKEDIN_SAFETY_SHIELD.LIKE_JITTER_RANGE_MS) +
                    LINKEDIN_SAFETY_SHIELD.LIKE_MIN_DELAY_MS;
                  logger.info(`[BullMQ Worker] 🛡️ Anti-Spam Shield: Scheduling LinkedIn Auto-Like with ${Math.round(likeJitterDelayMs / 1000)}s human jitter delay...`);

                  const likeJobPayload = {
                    postId: post.id,
                    userId: post.userId,
                    socialAccountId: account?.id || null,
                    platformAccountId,
                    externalPostId: result.externalPostId,
                  };

                  await QueueManager.enqueueDelayedAction({
                    jobName: QUEUE_CONFIG.LINKEDIN_AUTO_LIKE_JOB_NAME,
                    jobId: `li-like-${post.id}-${account?.id || 'default'}`,
                    data: likeJobPayload,
                    delayMs: likeJitterDelayMs,
                    fallbackFn: () => executeLinkedInAutoLike(likeJobPayload),
                  });
                }
              } catch (likeShieldErr) {
                logger.warn(`[BullMQ Worker] Auto-like safety shield check warning: ${likeShieldErr.message}`);
              }
            }

            // 2. AUTO FIRST COMMENT WITH REACH PROTECTION SHIELD
            if (engagementPrefs.autoComment && typeof adapter.postComment === 'function') {
              try {
                // Shield 1: Check Per-Account Daily Rate Limit Cap
                const dailyCommentCount = await countDailyLinkedInActions({
                  socialAccountId: account?.id,
                  userId: post.userId,
                  logMarker: LINKEDIN_SAFETY_SHIELD.FIRST_COMMENT_LOG_MARKER,
                });

                if (dailyCommentCount >= LINKEDIN_SAFETY_SHIELD.MAX_DAILY_AUTO_COMMENTS) {
                  logger.warn(`[BullMQ Worker] 🛡️ Anti-Spam Safety Shield: Daily auto-comment limit (${LINKEDIN_SAFETY_SHIELD.MAX_DAILY_AUTO_COMMENTS}/day) reached for LinkedIn account ${account?.id || post.userId}. Skipping first comment.`);
                } else {
                  let firstCommentText = engagementPrefs.firstCommentText;

                  // Shield 2: AI Contextual Unique Comment (uses published postContent, never raw internal flags)
                  if (!firstCommentText) {
                    try {
                      firstCommentText = await generateSmartFirstComment({ postContent: platformCaption, topic: '', platform });
                    } catch (cgErr) {
                      logger.warn(`[BullMQ Worker] Smart comment generation warning: ${cgErr.message}`);
                    }
                  }

                  if (firstCommentText) {
                    // Shield 3: Randomized Human Jitter Delay (4.5s to 9.5s) to prevent bot pattern detection
                    const baseDelayMs = engagementPrefs.commentDelaySeconds
                      ? Math.max(LINKEDIN_SAFETY_SHIELD.COMMENT_MIN_DELAY_MS, engagementPrefs.commentDelaySeconds * 1000)
                      : LINKEDIN_SAFETY_SHIELD.COMMENT_MIN_DELAY_MS;
                    const humanJitterDelayMs =
                      Math.floor(Math.random() * LINKEDIN_SAFETY_SHIELD.COMMENT_JITTER_RANGE_MS) + baseDelayMs;
                    logger.info(`[BullMQ Worker] 🛡️ Anti-Spam Shield: Scheduling LinkedIn first comment with ${humanJitterDelayMs}ms human jitter delay...`);

                    const commentJobPayload = {
                      postId: post.id,
                      userId: post.userId,
                      socialAccountId: account?.id || null,
                      platformAccountId,
                      externalPostId: result.externalPostId,
                      commentText: firstCommentText,
                    };

                    await QueueManager.enqueueDelayedAction({
                      jobName: QUEUE_CONFIG.LINKEDIN_FIRST_COMMENT_JOB_NAME,
                      jobId: `li-comment-${post.id}-${account?.id || 'default'}`,
                      data: commentJobPayload,
                      delayMs: humanJitterDelayMs,
                      fallbackFn: () => executeLinkedInFirstComment(commentJobPayload),
                    });
                  }
                }
              } catch (shieldErr) {
                logger.warn(`[BullMQ Worker] Anti-spam shield check warning: ${shieldErr.message}`);
              }
            }
          }
      }
    } catch (err) {
        failureCount++;
        logger.error(`[BullMQ Worker] Publishing failed for platform ${platform}: ${err.message}`);

        // Check if error is due to an expired/invalid/revoked OAuth token (case-insensitive)
        const normalizedError = (err.message || '').toLowerCase();
        const isTokenInvalid = TOKEN_INVALID_KEYWORDS.some((kw) => normalizedError.includes(kw));

        if (isTokenInvalid && account?.id) {
          logger.warn(`[BullMQ Worker] ⚠️ Access token for ${platform} is invalid or revoked. Auto-deactivating account ${account.id}...`);
          await prisma.socialAccount.update({
            where: { id: account.id },
            data: { isActive: false },
          }).catch(() => {});

          await CacheService.del(`*${post.userId}*`).catch(() => {});

          socketManager.emitAccountStatusChange({
            userId: post.userId,
            platform,
            action: ACCOUNT_STATUS_ACTION.DISCONNECTED,
            connected: false,
            reason: DISCONNECT_REASON.TOKEN_INVALID,
          });

          await NotificationService.createNotification({
            userId: post.userId,
            title: `⚠️ ${platform} Account Disconnected`,
            message: `Publishing failed because your ${platform} session has expired or was revoked. Please reconnect your account in Accounts page.`,
            type: 'warning',
          }).catch(() => {});
        }

        const log = await prisma.socialPostLog.create({
          data: {
            postId: post.id,
            socialAccountId: account?.id || null,
            platform,
            status: SOCIAL_POST_STATUS.FAILED,
            errorMessage: err.message,
          },
        });
        executionLogs.push(log);
      }
    }

    // Determine final post status
    let finalStatus = POST_STATUS.PUBLISHED;
    if (successCount === 0 && failureCount > 0) {
      finalStatus = POST_STATUS.FAILED;
    } else if (successCount > 0 && failureCount > 0) {
      finalStatus = POST_STATUS.PARTIALLY_PUBLISHED;
    }

    const updatedPost = await prisma.post.update({
      where: { id: post.id },
      data: {
        status: finalStatus,
        publishedAt: successCount > 0 ? new Date() : null,
      },
    });

    // Invalidate Redis RAM Cache for user posts & post detail
    await CacheService.invalidateMany([
      CACHE_KEYS.POST_DETAIL(post.id),
      CACHE_KEYS.PATTERNS.USER_POSTS(post.userId),
    ]).catch(() => {});

    // Emit realtime WebSockets status event & push notification
    socketManager.emitPostStatusChange({
      userId: post.userId,
      postId: post.id,
      status: finalStatus,
      details: { successCount, failureCount },
    });

    const notificationType = finalStatus === POST_STATUS.PUBLISHED
      ? 'success'
      : finalStatus === POST_STATUS.FAILED
        ? 'error'
        : 'warning';

    const notificationTitle = finalStatus === POST_STATUS.PUBLISHED
      ? 'Post Published Successfully 🎉'
      : finalStatus === POST_STATUS.FAILED
        ? 'Post Publishing Failed ⚠️'
        : 'Post Partially Published ⚠️';

    const notificationMessage = finalStatus === POST_STATUS.FAILED
      ? `Publishing failed for ${targetPlatforms.join(', ')}: ${executionLogs.map(l => l.errorMessage).filter(Boolean).join('; ') || 'Platform error'}.`
      : finalStatus === POST_STATUS.PUBLISHED
        ? `Your post was published to ${targetPlatforms.join(', ')} successfully.`
        : `Published on ${successCount} platforms, failed on ${failureCount} platforms.`;

    await NotificationService.createNotification({
      userId: post.userId,
      title: notificationTitle,
      message: notificationMessage,
      type: notificationType,
    });

    // Automatic Local File Storage Cleanup Hook (Disabled by default to preserve media thumbnails in history)
    if (process.env.CLEANUP_LOCAL_MEDIA === 'true' && post.mediaUrls && post.mediaUrls.length > 0) {
      for (const mediaUrl of post.mediaUrls) {
        if (mediaUrl.includes('/uploads/')) {
          try {
            const filename = mediaUrl.split('/uploads/').pop();
            if (filename) {
              const localFilePath = path.join(process.cwd(), 'public/uploads', filename);
              if (fs.existsSync(localFilePath)) {
                await fs.promises.unlink(localFilePath);
                logger.info(`[BullMQ Worker] 🧹 Cleaned up temporary local upload file: ${localFilePath}`);
              }
            }
          } catch (cleanupErr) {
            logger.warn(`[BullMQ Worker] File cleanup warning: ${cleanupErr.message}`);
          }
        }
      }
    }

    // Trigger Rolling Summary Memory Compaction Hook asynchronously (non-blocking)
    if (successCount > 0) {
      updateUserMemory(post.userId, post.content).catch((err) => {
        logger.error(`[BullMQ Worker] Error in memory service hook: ${err.message}`);
      });
    }

    logger.info(`[BullMQ Worker] ✅ Post ID ${post.id} updated to status "${finalStatus}" (${successCount} succeeded, ${failureCount} failed).`);

    return {
      postId: post.id,
      finalStatus,
      successCount,
      failureCount,
      executionLogs,
    };
  } catch (fatalErr) {
    logger.error(`[BullMQ Worker] 🚨 Fatal error during post processing for ID ${postId}: ${fatalErr.message}`);
    
    await prisma.post.update({
      where: { id: post.id },
      data: { status: POST_STATUS.FAILED },
    }).catch(() => {});

    await CacheService.invalidateMany([
      CACHE_KEYS.POST_DETAIL(post.id),
      CACHE_KEYS.PATTERNS.USER_POSTS(post.userId),
    ]).catch(() => {});

    socketManager.emitPostStatusChange({
      userId: post.userId,
      postId: post.id,
      status: POST_STATUS.FAILED,
      details: { error: fatalErr.message },
    });

    return {
      postId: post.id,
      finalStatus: POST_STATUS.FAILED,
      error: fatalErr.message,
    };
  }
}

let postWorker = null;

/**
 * Initialize BullMQ Worker instance.
 */
export function initPostWorker() {
  if (postWorker) {
    return postWorker;
  }

  logger.info('[BullMQ Worker] Initializing Post Publishing Worker...');

  postWorker = new Worker(
    POST_QUEUE_NAME,
    async (job) => {
      logger.info(`[BullMQ Worker] Processing Job "${job.name}" ID: ${job.id} (Data: ${JSON.stringify(job.data)})`);
      if (job.name === QUEUE_CONFIG.LINKEDIN_AUTO_LIKE_JOB_NAME) {
        return await executeLinkedInAutoLike(job.data);
      }
      if (job.name === QUEUE_CONFIG.LINKEDIN_FIRST_COMMENT_JOB_NAME) {
        return await executeLinkedInFirstComment(job.data);
      }
      return await processPostPublishing(job.data.postId);
    },
    {
      connection: redisConnectionOptions,
      concurrency: 5, // Concurrent worker processing
    }
  );

  postWorker.on('completed', (job, result) => {
    logger.info(`[BullMQ Worker] 🎉 Job ${job.id} completed successfully! Result:`, result);
  });

  postWorker.on('failed', (job, err) => {
    logger.error(`[BullMQ Worker] ❌ Job ${job?.id} failed with error: ${err.message}`);
  });

  let lastWorkerErrorLogTime = 0;
  postWorker.on('error', (err) => {
    const now = Date.now();
    if (now - lastWorkerErrorLogTime > 60000) {
      lastWorkerErrorLogTime = now;
      logger.warn(`[BullMQ Worker Warning] ${err.message} (Throttled for 60s to prevent spam)`);
    }
  });

  return postWorker;
}

export default initPostWorker;
