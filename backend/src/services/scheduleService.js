import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import { prisma } from '../config/db.js';
import FeatureConfigService from './featureConfigService.js';
import PostService from './postService.js';
import UserService from './userService.js';
import { generatePostContent } from './aiService.js';
import CampaignMemoryService, {
  normalizeJourneyPlan,
  resolveActiveJourneyContext,
} from './campaignMemoryService.js';
import { enqueuePostJob } from '../queues/postQueue.js';
import { POST_STATUS, ACTIVE_LIVE_PLATFORMS, FEATURE_KEY } from '../config/constants.js';
import logger from '../utils/logger.js';
import emailService from './emailService.js';
import CacheService from './cacheService.js';
import { CACHE_KEYS, TTL } from '../config/cacheKeys.js';
import { extractBrandFromContent, collectCoveredBrandsFromPosts } from '../utils/brandExtractor.js';
import ImageService from './ai/imageService.js';

export const SCHEDULER_FEATURE_KEY = FEATURE_KEY.SCHEDULING_DISPATCHER;

export function buildPendingSchedulePostWhere({ userId, scheduleName, targetScheduledAt }) {
  return {
    userId,
    status: { in: [POST_STATUS.SCHEDULED, POST_STATUS.DRAFT] },
    scheduledAt: targetScheduledAt,
    aiPrompt: { startsWith: `Scheduled Dispatcher: ${scheduleName}` },
  };
}

/**
 * Build schedule-aware diversity constraints without forcing third-party SaaS
 * brands (Canva, Figma, Stripe) when the user's schedule focuses on their own topic.
 */
export function buildScheduleDiversityPrompt({ context = '', allExcludedBrands = [], recentHooks = [] }) {
  const isCaseStudyContext = /case study|teardown|company breakdown|startup story|brand story|competitor breakdown/i.test(context);
  const hookList = recentHooks.filter(Boolean).slice(0, 6);

  if (isCaseStudyContext) {
    return allExcludedBrands.length
      ? `STRICT ANTI-REPETITION & REAL-COMPANY MANDATE:\n1. ALREADY COVERED COMPANIES/PRODUCTS (DO NOT REPEAT): ${allExcludedBrands.join(', ')}\n2. Pick a DIFFERENT real, explicitly named company & founder matching the user's topic (NEVER invent fictional people like "Sarah and Jack" or unnamed startups).${hookList.length ? `\n3. AVOID REUSING OPENERS: ${hookList.join(' | ')}` : ''}`
      : 'DIVERSITY & REAL-COMPANY MANDATE: Pick a real, explicitly named company/founder breakdown tailored to the user context. NEVER invent fictional placeholder stories or nameless startups.';
  }

  const lines = [
    `OMNIBRAIN CONTEXT GROUNDING: Stay strictly grounded in the user's topic and voice ("${String(context).slice(0, 200)}"). Do NOT hijack this post into an unrelated Canva/Figma/Stripe SaaS teardown.`,
  ];
  if (allExcludedBrands.length) {
    lines.push(`Previously overused entities/terms to avoid repeating: ${allExcludedBrands.join(', ')}.`);
  }
  if (hookList.length) {
    lines.push(`Recent opening lines to avoid mirroring: ${hookList.map((h) => `"${h}"`).join(' | ')}`);
  }
  return lines.join('\n');
}

/**
 * Resolves the primary prompt context for a scheduled dispatch:
 * uses explicit topicPrompt if provided, else derives grounded direction
 * from the active Multi-Doc Journey phase when docs were uploaded without
 * manual topic instructions, else falls back to userBrandContext.
 */
export function resolveSchedulePromptContext({ topicPrompt, activeJourney, userBrandContext }) {
  const trimmedTopic = String(topicPrompt || '').trim();
  if (trimmedTopic) {
    return trimmedTopic;
  }

  if (activeJourney && activeJourney.phase) {
    const { title, phaseIndex = 0, totalPhases = 1, phase } = activeJourney;
    const highlights = Array.isArray(phase.sourceHighlights)
      ? phase.sourceHighlights.filter(Boolean).slice(0, 4).join(' | ')
      : '';
    return [
      title ? `Campaign Journey: ${title}` : '',
      `Phase ${phaseIndex + 1}/${totalPhases}: ${phase.name || 'Core Theme'}`,
      phase.goal ? `Phase Objective: ${phase.goal}` : '',
      highlights ? `Document Facts: ${highlights}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const trimmedBrand = String(userBrandContext || '').trim();
  return trimmedBrand || 'Business growth, tech insights, and audience engagement.';
}

const VALID_STYLE_FORMATS = new Set(['DYNAMIC_AUTO', 'PARAGRAPHS', 'BULLETS', 'ONE_LINERS', 'CAROUSEL', 'THREAD', 'SINGLE']);
const VALID_STYLE_LENGTHS = new Set(['SHORT', 'BALANCED', 'LONG', 'CONCISE', 'LONG_FORM', 'DETAILED']);
const VALID_EMOJI_DENSITIES = new Set(['NONE', 'LOW', 'MINIMAL', 'MEDIUM', 'HIGH']);
const VALID_HASHTAG_COUNTS = new Set(['NONE', 'FEW', 'MINIMAL', 'MODERATE', 'RICH']);
const VALID_IMAGE_ENGINES = new Set(['AUTO', 'FLUX', 'BRANDED_CARD']);
const VALID_VISUAL_STYLES = new Set(['3D_SAAS', 'MINIMAL_LIGHT', 'STUDIO_DARK', 'EDITORIAL_PORTRAIT']);
const VALID_ASPECT_RATIOS = new Set(['1:1', '16:9', '4:5']);

export function normalizeScheduleStyleConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const upperFmt = String(src.formatStyle || 'DYNAMIC_AUTO').toUpperCase();
  const upperLen = String(src.contentLength || 'BALANCED').toUpperCase();
  const upperEmo = String(src.emojiDensity || 'LOW').toUpperCase();
  const upperTag = String(src.hashtagCount || 'NONE').toUpperCase();
  return {
    formatStyle: VALID_STYLE_FORMATS.has(upperFmt) ? upperFmt : 'DYNAMIC_AUTO',
    contentLength: VALID_STYLE_LENGTHS.has(upperLen) ? upperLen : 'BALANCED',
    emojiDensity: VALID_EMOJI_DENSITIES.has(upperEmo) ? upperEmo : 'LOW',
    hashtagCount: VALID_HASHTAG_COUNTS.has(upperTag) ? upperTag : 'NONE',
  };
}

export function normalizeScheduleImageConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const upperEngine = String(src.engine || 'AUTO').toUpperCase();
  const upperStyle = String(src.visualStyle || '3D_SAAS').toUpperCase();
  const ratio = String(src.aspectRatio || '1:1');
  return {
    engine: VALID_IMAGE_ENGINES.has(upperEngine) ? upperEngine : 'AUTO',
    visualStyle: VALID_VISUAL_STYLES.has(upperStyle) ? upperStyle : '3D_SAAS',
    aspectRatio: VALID_ASPECT_RATIOS.has(ratio) ? ratio : '1:1',
    customVisualPrompt: typeof src.customVisualPrompt === 'string' ? src.customVisualPrompt.trim().slice(0, 350) : '',
    renderTypography: src.renderTypography !== false,
  };
}

export function mapStyleConfigToAiOptions(styleConfig = {}) {
  const normalized = normalizeScheduleStyleConfig(styleConfig);
  const lengthMap = { SHORT: 'CONCISE', CONCISE: 'CONCISE', LONG: 'LONG_FORM', LONG_FORM: 'LONG_FORM', DETAILED: 'DETAILED' };
  const emojiMap = { LOW: 'MINIMAL', MINIMAL: 'MINIMAL', NONE: 'NONE', MEDIUM: 'MEDIUM', HIGH: 'HIGH' };
  const hashtagMap = { FEW: 'MINIMAL', MINIMAL: 'MINIMAL', NONE: 'NONE', MODERATE: 'MODERATE', RICH: 'RICH' };
  return {
    formatStyle: normalized.formatStyle === 'DYNAMIC_AUTO' ? 'SINGLE' : normalized.formatStyle,
    contentLength: lengthMap[normalized.contentLength] || 'BALANCED',
    emojiDensity: emojiMap[normalized.emojiDensity] || 'MINIMAL',
    hashtagCount: hashtagMap[normalized.hashtagCount] || 'NONE',
  };
}

function formatScheduleRecord(sched) {
  if (!sched) return null;
  const mem = sched.campaignMemory && typeof sched.campaignMemory === 'object' ? sched.campaignMemory : {};
  return {
    ...sched,
    targetAccountIds: mem._targetAccountIds || [],
    journeyPlan: mem._journeyPlan || null,
    voiceSamples: mem._voiceSamples || [],
    styleConfig: normalizeScheduleStyleConfig(mem._styleConfig),
    imageConfig: normalizeScheduleImageConfig(mem._imageConfig),
  };
}

export class ScheduleService {
  /**
   * Check if Scheduling Dispatcher feature is enabled by Admin globally.
   * FeatureConfig stores `isPremium: true` when an Admin disables the dispatcher.
   */
  static async isDispatcherEnabledByAdmin() {
    const config = await FeatureConfigService.getFeatureConfig(SCHEDULER_FEATURE_KEY);
    return !(config && config.isPremium);
  }

  /**
   * Toggle global Scheduling Dispatcher status (Admin control).
   */
  static async setDispatcherEnabledByAdmin(enabled) {
    // isPremium = false means feature is enabled/active for users
    return FeatureConfigService.setFeatureConfig(SCHEDULER_FEATURE_KEY, !enabled);
  }

  /**
   * Get all automation schedules for a specific user (Cached via CacheService.remember).
   */
  static async getUserSchedules(userId) {
    await UserService.ensureUserExists(userId);
    const schedules = await CacheService.remember(
      CACHE_KEYS.USER_SCHEDULES(userId),
      TTL.LONG,
      () => prisma.automationSchedule.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      })
    );
    return schedules.map(formatScheduleRecord);
  }

  /**
   * Get single schedule by ID.
   */
  static async getScheduleById(id, userId) {
    const sched = await prisma.automationSchedule.findFirst({
      where: { id, userId },
    });
    return formatScheduleRecord(sched);
  }

  /**
   * Create a new automation schedule (Alarm-clock / calendar item).
   */
  static async createSchedule(userId, data) {
    await UserService.ensureUserExists(userId);
    const {
      name,
      daysOfWeek,
      draftTimeOfDay,
      timeOfDay,
      timezone,
      repeatType,
      isActive,
      targetPlatforms,
      targetAccountIds,
      tone,
      topicPrompt,
      includeImage,
      imageMode,
      customImageUrl,
      journeyPlan,
      voiceSamples,
      styleConfig,
      imageConfig,
    } = data;

    const memory = CampaignMemoryService.getDefaultMemory(null, name || 'Automated Daily Pulse');
    if (Array.isArray(targetAccountIds)) {
      memory._targetAccountIds = targetAccountIds;
    }
    const normalizedPlan = normalizeJourneyPlan(journeyPlan);
    if (normalizedPlan) {
      memory._journeyPlan = normalizedPlan;
    }
    if (Array.isArray(voiceSamples)) {
      memory._voiceSamples = voiceSamples
        .map((s) => String(s || '').trim().slice(0, 1200))
        .filter((s) => s.length >= 15)
        .slice(0, 5);
    }
    if (styleConfig) {
      memory._styleConfig = normalizeScheduleStyleConfig(styleConfig);
    }
    if (imageConfig) {
      memory._imageConfig = normalizeScheduleImageConfig(imageConfig);
    }

    const result = await prisma.automationSchedule.create({
      data: {
        userId,
        name: name || 'Automated Daily Pulse',
        daysOfWeek: Array.isArray(daysOfWeek) && daysOfWeek.length > 0 
          ? daysOfWeek 
          : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        draftTimeOfDay: draftTimeOfDay || '09:00',
        timeOfDay: timeOfDay || '20:00',
        timezone: timezone || 'Asia/Kolkata',
        repeatType: repeatType || 'WEEKLY',
        isActive: isActive !== undefined ? !!isActive : true,
        targetPlatforms: Array.isArray(targetPlatforms) && targetPlatforms.length > 0 
          ? targetPlatforms 
          : [...ACTIVE_LIVE_PLATFORMS],
        tone: tone || 'ENGAGING',
        topicPrompt: topicPrompt || '',
        includeImage: !!includeImage || imageMode === 'AI_FLUX',
        imageMode: imageMode || (includeImage ? 'AI_FLUX' : 'NONE'),
        customImageUrl: customImageUrl || null,
        campaignMemory: memory,
      },
    });
    await CacheService.del(CACHE_KEYS.USER_SCHEDULES(userId));
    return formatScheduleRecord(result);
  }

  /**
   * Update an existing automation schedule.
   */
  static async updateSchedule(id, userId, data) {
    const existing = await this.getScheduleById(id, userId);
    if (!existing) {
      throw new Error('Schedule not found or unauthorized.');
    }

    let updatedMemory = existing.campaignMemory || CampaignMemoryService.getDefaultMemory(null, data.name || existing.name);
    if (typeof updatedMemory === 'object' && updatedMemory !== null) {
      if (data.targetAccountIds !== undefined) {
        updatedMemory._targetAccountIds = Array.isArray(data.targetAccountIds) ? data.targetAccountIds : [];
      }
      if (data.journeyPlan !== undefined) {
        updatedMemory._journeyPlan = data.journeyPlan ? normalizeJourneyPlan(data.journeyPlan) : null;
      }
      if (data.voiceSamples !== undefined) {
        updatedMemory._voiceSamples = Array.isArray(data.voiceSamples)
          ? data.voiceSamples.map((s) => String(s || '').trim().slice(0, 1200)).filter((s) => s.length >= 15).slice(0, 5)
          : [];
      }
      if (data.styleConfig !== undefined) {
        updatedMemory._styleConfig = normalizeScheduleStyleConfig(data.styleConfig);
      }
      if (data.imageConfig !== undefined) {
        updatedMemory._imageConfig = normalizeScheduleImageConfig(data.imageConfig);
      }
    }

    const updated = await prisma.automationSchedule.update({
      where: { id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.daysOfWeek && { daysOfWeek: data.daysOfWeek }),
        ...(data.draftTimeOfDay && { draftTimeOfDay: data.draftTimeOfDay }),
        ...(data.timeOfDay && { timeOfDay: data.timeOfDay }),
        ...(data.timezone && { timezone: data.timezone }),
        ...(data.repeatType && { repeatType: data.repeatType }),
        ...(data.isActive !== undefined && { isActive: !!data.isActive }),
        ...(data.targetPlatforms && { targetPlatforms: data.targetPlatforms }),
        ...(data.tone && { tone: data.tone }),
        ...(data.topicPrompt !== undefined && { topicPrompt: data.topicPrompt }),
        ...(data.includeImage !== undefined && { includeImage: !!data.includeImage }),
        ...(data.imageMode !== undefined && { imageMode: data.imageMode }),
        ...(data.customImageUrl !== undefined && { customImageUrl: data.customImageUrl }),
        campaignMemory: updatedMemory,
      },
    });
    await CacheService.del(CACHE_KEYS.USER_SCHEDULES(userId));
    await CacheService.del(CACHE_KEYS.CAMPAIGN_MEMORY(id));
    return formatScheduleRecord(updated);
  }

  /**
   * Alarm-style quick toggle on/off switch for a schedule.
   */
  static async toggleScheduleActive(id, userId, isActive) {
    const existing = await this.getScheduleById(id, userId);
    if (!existing) {
      throw new Error('Schedule not found or unauthorized.');
    }

    const targetState = isActive !== undefined ? !!isActive : !existing.isActive;

    const toggled = await prisma.automationSchedule.update({
      where: { id },
      data: { isActive: targetState },
    });
    await CacheService.del(CACHE_KEYS.USER_SCHEDULES(userId));
    return toggled;
  }

  /**
   * Delete an automation schedule.
   */
  static async deleteSchedule(id, userId) {
    const existing = await this.getScheduleById(id, userId);
    if (!existing) {
      throw new Error('Schedule not found or unauthorized.');
    }

    const deleted = await prisma.automationSchedule.delete({
      where: { id },
    });
    await CacheService.del(CACHE_KEYS.USER_SCHEDULES(userId));
    await CacheService.del(CACHE_KEYS.CAMPAIGN_MEMORY(id));
    return deleted;
  }

  /**
   * Trigger immediate execution of a single automation schedule.
   * If updateExistingPostId is provided, updates an existing pending queued post instead of creating a duplicate.
   */
  static async runScheduleNow(scheduleId, userId, updateExistingPostId = null) {
    const schedule = await this.getScheduleById(scheduleId, userId);
    if (!schedule) {
      throw new Error('Schedule not found or unauthorized.');
    }

    const user = await UserService.findUserById(userId);
    if (!user) {
      throw new Error('User account not found.');
    }

    if (user.aiCredits <= 0) {
      throw new Error('AI credits exhausted. Please upgrade or top up credits.');
    }

    logger.info(`[ScheduleService] 🚀 Running schedule "${schedule.name}" (${schedule.id}) for user ${userId}...`);

    // 1. Fetch user's recent posts from DB to build complete historical exclusion memory
    const recentPosts = await prisma.post.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { content: true, aiPrompt: true },
    });

    const dbExcludedBrands = collectCoveredBrandsFromPosts(recentPosts);

    // 2. Fetch Structured Campaign Memory from Redis Cache / DB & resolve Journey BEFORE choosing prompt context
    const memoryContract = await CampaignMemoryService.getCampaignMemory(schedule.id, schedule.name);
    const activeJourney = resolveActiveJourneyContext(memoryContract);
    const context = resolveSchedulePromptContext({
      topicPrompt: schedule.topicPrompt,
      activeJourney,
      userBrandContext: user.brandContext,
    });
    const memoryExcludedBrands = memoryContract?.aiExclusionRules?.doNotRepeatBrands || [];

    // Merge unique excluded brands & extract recent opening hooks
    const allExcludedBrands = Array.from(new Set([...dbExcludedBrands, ...memoryExcludedBrands]));
    const recentHooks = recentPosts
      .map((p) => String(p.content || '').split('\n')[0]?.trim().slice(0, 90))
      .filter(Boolean);

    const memorySummaryStr = buildScheduleDiversityPrompt({
      context,
      allExcludedBrands,
      recentHooks,
    });

    const voiceSamples = Array.isArray(memoryContract?._voiceSamples) ? memoryContract._voiceSamples : [];
    const aiStyleOptions = mapStyleConfigToAiOptions(schedule.styleConfig);
    const imageCfg = normalizeScheduleImageConfig(schedule.imageConfig);

    // 3. Generate AI content with OmniBrain anti-repetition memory, Voice DNA, & Active Phase
    const isImageRequested = schedule.includeImage || schedule.imageMode === 'AI_FLUX';
    const resolvedFormat =
      aiStyleOptions.formatStyle && aiStyleOptions.formatStyle !== 'SINGLE'
        ? aiStyleOptions.formatStyle
        : activeJourney?.phase?.preferredFormat || 'SINGLE';
    const aiResult = await generatePostContent({
      prompt: context,
      platform: schedule.targetPlatforms[0] || 'GENERAL',
      tone: activeJourney?.phase?.toneHint || schedule.tone || 'ENGAGING',
      formatStyle: resolvedFormat,
      contentLength: aiStyleOptions.contentLength,
      emojiDensity: aiStyleOptions.emojiDensity,
      hashtagCount: aiStyleOptions.hashtagCount,
      brandContext: user.brandContext || context,
      contentSummary: memorySummaryStr,
      includeImage: isImageRequested,
      userId: schedule.userId,
      voiceSamples,
      journeyContext: activeJourney,
    });

    if (!aiResult || !aiResult.content) {
      throw new Error('Failed to generate AI post content.');
    }

    // 4. Auto-detect generated brand name and dual-sync update to Campaign Memory & Journey Cursor
    const detectedBrand = aiResult.visualMeta?.brandName || extractBrandFromContent(aiResult.content);
    const firstHookLine = aiResult.content.split('\n')[0] || '';
    await CampaignMemoryService.updateCampaignMemory(schedule.id, {
      brandName: detectedBrand,
      hookText: firstHookLine,
      journeySummary: activeJourney ? `${activeJourney.phase.name}: ${firstHookLine.slice(0, 90)}` : undefined,
    });

    // Calculate exact target scheduled timestamp using schedule's timeOfDay (e.g. 20:00) and timezone (e.g. Asia/Kolkata)
    const targetScheduledAt = (() => {
      const timeOfDay = schedule.timeOfDay || '09:00';
      const tz = schedule.timezone || 'UTC';
      const [hStr, mStr] = timeOfDay.split(':');
      const targetH = parseInt(hStr, 10) || 0;
      const targetM = parseInt(mStr, 10) || 0;
      const now = new Date();

      try {
        const formatter = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
        });
        const parts = formatter.formatToParts(now);
        const partMap = {};
        parts.forEach(p => { partMap[p.type] = p.value; });

        const year = parseInt(partMap.year, 10);
        const month = parseInt(partMap.month, 10) - 1;
        const day = parseInt(partMap.day, 10);

        const guessUtc = new Date(Date.UTC(year, month, day, targetH, targetM, 0));

        const tzCheck = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: 'numeric',
          second: 'numeric',
          hour12: false,
        });

        const checkParts = tzCheck.formatToParts(guessUtc);
        const cMap = {};
        checkParts.forEach(p => { cMap[p.type] = p.value; });
        let cH = parseInt(cMap.hour, 10);
        if (cH === 24) cH = 0;
        const cM = parseInt(cMap.minute, 10);
        const cDay = parseInt(cMap.day, 10);

        const guessTotalMin = (cDay * 24 * 60) + (cH * 60) + cM;
        const desiredTotalMin = (day * 24 * 60) + (targetH * 60) + targetM;
        const diffMin = desiredTotalMin - guessTotalMin;

        const finalTarget = new Date(guessUtc.getTime() + diffMin * 60 * 1000);

        if (finalTarget <= now) {
          finalTarget.setDate(finalTarget.getDate() + 1);
        }
        return finalTarget;
      } catch (e) {
        const target = new Date();
        target.setHours(targetH, targetM, 0, 0);
        if (target <= now) target.setDate(target.getDate() + 1);
        return target;
      }
    })();

    // Check for existing pending post created by this exact schedule for this release time to avoid stacking duplicates
    let postToUpdateId = updateExistingPostId;
    if (!postToUpdateId) {
      const existingPending = await prisma.post.findFirst({
        where: buildPendingSchedulePostWhere({
          userId: user.id,
          scheduleName: schedule.name,
          targetScheduledAt,
        }),
        select: { id: true },
      });
      if (existingPending) {
        postToUpdateId = existingPending.id;
      }
    }

    // Handle visual media generation (AI Flux/Branded Card or Custom Brand Image)
    let postMediaUrls = [];
    let postMediaType = null;

    if (schedule.includeImage || schedule.imageMode === 'AI_FLUX') {
      try {
        const visualRes = await ImageService.generatePostVisual({
          topic: imageCfg.customVisualPrompt || context || schedule.name,
          brandName: detectedBrand,
          content: aiResult.content,
          visualMeta: aiResult.visualMeta, // ZERO extra AI call - single-pass synthesis!
          tone: schedule.tone,
          renderTypography: imageCfg.renderTypography,
          aspectRatio: imageCfg.aspectRatio,
          engine: imageCfg.engine,
          visualStyle: imageCfg.visualStyle,
        });
        if (visualRes && visualRes.imageUrl) {
          postMediaUrls = [visualRes.imageUrl];
          postMediaType = 'IMAGE';
        }
      } catch (imgErr) {
        logger.warn(`[ScheduleService] Image generation warning: ${imgErr.message}`);
      }
    } else if (schedule.imageMode === 'CUSTOM_UPLOAD' && schedule.customImageUrl) {
      postMediaUrls = [schedule.customImageUrl];
      postMediaType = 'IMAGE';
    }

    let post;
    if (postToUpdateId) {
      // Update existing pending queued post with new AI content & visual instead of creating a duplicate
      post = await PostService.updatePost(postToUpdateId, userId, {
        content: aiResult.content,
        mediaUrls: postMediaUrls,
        mediaType: postMediaType,
        targetPlatforms: schedule.targetPlatforms,
        targetAccountIds: schedule.targetAccountIds || [],
        status: POST_STATUS.SCHEDULED,
        scheduledAt: targetScheduledAt,
        aiPrompt: `Scheduled Dispatcher: ${schedule.name} - ${context}`,
      });
      logger.info(`[ScheduleService] Cleanly updated existing pending queued post (${post.id}) with new AI draft & media!`);
    } else {
      // Create post record scheduled for target time with media
      const postResult = await PostService.createPost({
        userId: user.id,
        content: aiResult.content,
        mediaUrls: postMediaUrls,
        mediaType: postMediaType,
        targetPlatforms: schedule.targetPlatforms,
        targetAccountIds: schedule.targetAccountIds || [],
        status: POST_STATUS.SCHEDULED,
        scheduledAt: targetScheduledAt,
        aiGenerated: true,
        aiPrompt: `Scheduled Dispatcher: ${schedule.name} - ${context}`,
      });
      post = postResult.post || postResult;
    }

    // Queue in BullMQ until exact target scheduledAt time (non-blocking)
    if (post?.id && post?.scheduledAt) {
      enqueuePostJob({ postId: post.id, scheduledAt: post.scheduledAt }).catch(err => {
        logger.warn(`[ScheduleService] BullMQ enqueue warning: ${err.message}`);
      });
    }

    // Send Email Approval Notification to User in background (non-blocking)
    if (user.email) {
      try {
        const approvalToken = jwt.sign(
          { postId: post.id, userId: user.id },
          config.jwt.secret,
          { expiresIn: '7d' }
        );
        emailService.sendPostApprovalEmail({
          userId: user.id,
          userEmail: user.email,
          userName: user.name,
          postId: post.id,
          postContent: post.content || aiResult.content,
          mediaUrls: post.mediaUrls || postMediaUrls || [],
          targetPlatforms: post.targetPlatforms || schedule.targetPlatforms,
          scheduledAt: post.scheduledAt || targetScheduledAt,
          approvalToken,
        }).catch(emailErr => {
          logger.warn(`[ScheduleService] Email notification background warning: ${emailErr.message}`);
        });
      } catch (emailErr) {
        logger.warn(`[ScheduleService] Email notification token warning: ${emailErr.message}`);
      }
    }

    // Decrement user credits
    await UserService.decrementCredits(user.id);

    // Update schedule last run time
    const updatedSchedule = await prisma.automationSchedule.update({
      where: { id: scheduleId },
      data: { lastRunAt: new Date() },
    });

    return {
      schedule: updatedSchedule,
      post,
      generatedText: aiResult.content,
    };
  }

  /**
   * Dispatcher Cron Runner: Evaluates active schedules and runs due schedules.
   */
  static async runDispatcherCycle() {
    const isEnabled = await this.isDispatcherEnabledByAdmin();
    if (!isEnabled) {
      logger.info('[ScheduleService] Scheduling Dispatcher is currently disabled by Admin.');
      return { status: 'DISABLED', processed: 0, reports: [] };
    }

    logger.info('[ScheduleService] ⏰ Checking active automation schedules for dispatch...');

    const activeSchedules = await prisma.automationSchedule.findMany({
      where: {
        isActive: true,
        user: {
          autopilotEnabled: true,
        },
      },
      include: {
        user: true,
      },
    });

    const reports = [];

    for (const sched of activeSchedules) {
      try {
        if (sched.user.aiCredits <= 0) {
          reports.push({ scheduleId: sched.id, name: sched.name, status: 'SKIPPED', reason: 'Insufficient AI credits' });
          continue;
        }

        const runResult = await this.runScheduleNow(sched.id, sched.userId);
        reports.push({
          scheduleId: sched.id,
          name: sched.name,
          userId: sched.userId,
          status: 'SUCCESS',
          postId: runResult.post.id,
        });
      } catch (err) {
        logger.error(`[ScheduleService] Failed schedule run "${sched.id}": ${err.message}`);
        reports.push({
          scheduleId: sched.id,
          name: sched.name,
          userId: sched.userId,
          status: 'FAILED',
          reason: err.message,
        });
      }
    }

    return {
      status: 'EXECUTED',
      processed: activeSchedules.length,
      reports,
    };
  }
}

export default ScheduleService;
