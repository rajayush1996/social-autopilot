import config from '../config/env.js';
import logger from '../utils/logger.js';
import { prisma } from '../config/db.js';
import { POST_STATUS, QUEUE_CONFIG, QUEUE_DRIVER } from '../config/constants.js';
import { processPostPublishing } from '../workers/postWorker.js';

let bullmqPostQueue = null;

// Lazy load BullMQ queue when in Redis mode
async function getBullMQQueue() {
  if (!bullmqPostQueue) {
    const { postQueue } = await import('./postQueue.js');
    bullmqPostQueue = postQueue;
  }
  return bullmqPostQueue;
}

export class QueueManager {
  /**
   * Get currently active Queue Driver ('redis' | 'postgres')
   */
  static getDriver() {
    return (config.queue?.driver || QUEUE_DRIVER.REDIS).toLowerCase();
  }

  /**
   * 🚀 Unified Enqueue Job: Dispatches to BullMQ (Redis) or Native PostgreSQL based on QUEUE_DRIVER
   */
  static async enqueuePostJob({ postId, scheduledAt, publishNow = false }) {
    const driver = this.getDriver();

    // ----------------------------------------------------
    // DRIVER 1: BullMQ + Redis Queue
    // ----------------------------------------------------
    if (driver === QUEUE_DRIVER.REDIS) {
      try {
        const queue = await getBullMQQueue();
        const jobId = `post-job-${postId}`;

        if (publishNow) {
          logger.info(`[QueueManager (Redis)] Enqueueing immediate job for Post: ${postId}`);
          const job = await queue.add(QUEUE_CONFIG.PUBLISH_JOB_NAME, { postId }, { jobId });
          return { success: true, jobId: job.id, delayed: false, driver: QUEUE_DRIVER.REDIS };
        }

        if (scheduledAt) {
          const delayMs = Math.max(0, new Date(scheduledAt).getTime() - Date.now());
          logger.info(`[QueueManager (Redis)] Enqueueing delayed job for Post: ${postId} (Delay: ${Math.round(delayMs / 1000)}s)`);
          const job = await queue.add(QUEUE_CONFIG.PUBLISH_JOB_NAME, { postId }, { jobId, delay: delayMs });
          return { success: true, jobId: job.id, delayed: true, delayMs, driver: QUEUE_DRIVER.REDIS };
        }
      } catch (redisErr) {
        logger.warn(`[QueueManager (Redis Error)] ${redisErr.message}. Falling back to PostgreSQL native driver.`);
      }
    }

    // ----------------------------------------------------
    // DRIVER 2: PostgreSQL Native Queue & Immediate Dispatcher
    // ----------------------------------------------------
    logger.info(`[QueueManager (PostgreSQL)] Enqueueing job for Post: ${postId} (PublishNow: ${publishNow})`);

    if (publishNow) {
      try {
        const publishResult = await processPostPublishing(postId);
        return { success: true, immediateExecution: true, result: publishResult, driver: QUEUE_DRIVER.POSTGRES };
      } catch (err) {
        logger.error(`[QueueManager (PostgreSQL)] Immediate execution failed for ${postId}: ${err.message}`);
        return { success: false, error: err.message, driver: QUEUE_DRIVER.POSTGRES };
      }
    }

    // Scheduled Post in PostgreSQL: Status is stored in DB, picked up by cron loop
    try {
      await prisma.post.update({
        where: { id: postId },
        data: {
          status: POST_STATUS.SCHEDULED,
          scheduledAt: scheduledAt ? new Date(scheduledAt) : new Date(),
        },
      });
    } catch (dbErr) {
      logger.warn(`[QueueManager (PostgreSQL)] Post ${postId} update skipped: ${dbErr.message}`);
    }

    return {
      success: true,
      jobId: `pg-post-${postId}`,
      delayed: true,
      driver: QUEUE_DRIVER.POSTGRES,
    };
  }

  /**
   * 🗑️ Remove post job from queue (Redis or PostgreSQL)
   */
  static async removePostJob(postId) {
    const driver = this.getDriver();

    if (driver === QUEUE_DRIVER.REDIS) {
      try {
        const queue = await getBullMQQueue();
        const jobId = `post-job-${postId}`;
        const job = await queue.getJob(jobId);
        if (job) {
          await job.remove();
          logger.info(`[QueueManager (Redis)] Removed job ${jobId} from queue.`);
          return true;
        }
      } catch (e) {
        logger.warn(`[QueueManager (Redis)] Could not remove job: ${e.message}`);
      }
    }

    // PostgreSQL mode: update post status to draft if needed
    try {
      await prisma.post.update({
        where: { id: postId },
        data: { status: POST_STATUS.DRAFT },
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Schedule a delayed background action (BullMQ delayed job in Redis mode, setTimeout fallback in Postgres mode).
   */
  static async enqueueDelayedAction({ jobName, jobId, data, delayMs, fallbackFn }) {
    const driver = this.getDriver();

    if (driver === QUEUE_DRIVER.REDIS) {
      try {
        const queue = await getBullMQQueue();
        const job = await queue.add(jobName, data, {
          ...(jobId && { jobId }),
          delay: Math.max(0, delayMs || 0),
        });
        return { success: true, jobId: job.id, driver: QUEUE_DRIVER.REDIS };
      } catch (redisErr) {
        logger.warn(`[QueueManager (Redis Error)] Delayed job "${jobName}" enqueue failed: ${redisErr.message}. Falling back to local timer.`);
      }
    }

    if (typeof fallbackFn === 'function') {
      setTimeout(() => {
        Promise.resolve(fallbackFn()).catch((err) => {
          logger.warn(`[QueueManager (Timer Fallback)] "${jobName}" execution warning: ${err.message}`);
        });
      }, Math.max(0, delayMs || 0));
    }

    return { success: true, jobId: jobId || `timer-${Date.now()}`, driver: QUEUE_DRIVER.POSTGRES };
  }

  /**
   * ⚙️ Initialize Queue Worker based on environment driver
   */
  static async initWorker() {
    const driver = this.getDriver();

    if (driver === QUEUE_DRIVER.REDIS) {
      logger.info('🚀 [QueueManager] Initializing BullMQ + Redis Background Worker...');
      const { initPostWorker } = await import('../workers/postWorker.js');
      return initPostWorker();
    } else {
      logger.info('🛡️ [QueueManager] Running in Native PostgreSQL Queue mode (Zero Redis Polling).');
      return null;
    }
  }
}

export default QueueManager;
