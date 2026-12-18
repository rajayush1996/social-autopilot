import { prisma } from '../config/db.js';
import CacheService from './cacheService.js';
import { CACHE_KEYS, TTL } from '../config/cacheKeys.js';
import logger from '../utils/logger.js';

/**
 * Normalize a Multi-Phase Journey Plan blueprint before saving into campaignMemory.
 */
export function normalizeJourneyPlan(rawPlan) {
  if (!rawPlan || !Array.isArray(rawPlan.phases) || rawPlan.phases.length === 0) {
    return null;
  }

  const phases = rawPlan.phases.map((p, idx) => ({
    id: String(p.id || `phase_${idx + 1}`),
    name: String(p.name || `Phase ${idx + 1}`).trim(),
    goal: String(p.goal || '').trim(),
    days: Math.max(1, Math.min(30, Number(p.days) || 3)),
    toneHint: String(p.toneHint || 'ENGAGING').toUpperCase(),
    preferredFormat: String(p.preferredFormat || 'PARAGRAPHS').toUpperCase(),
    sourceHighlights: Array.isArray(p.sourceHighlights)
      ? p.sourceHighlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 5)
      : [],
    completedTopics: Array.isArray(p.completedTopics) ? p.completedTopics.slice(-5) : [],
  }));

  const currentPhaseIndex = Math.max(
    0,
    Math.min(phases.length - 1, Number(rawPlan.currentPhaseIndex) || 0)
  );
  const currentDayInPhase = Math.max(1, Number(rawPlan.currentDayInPhase) || 1);

  return {
    id: String(rawPlan.id || 'custom_journey'),
    badge: String(rawPlan.badge || 'OmniBrain Multi-Phase Plan'),
    title: String(rawPlan.title || 'Phase-by-Phase Campaign').trim(),
    summary: String(rawPlan.summary || '').trim(),
    totalDays: phases.reduce((sum, p) => sum + p.days, 0),
    currentPhaseIndex,
    currentDayInPhase,
    sourceDocuments: Array.isArray(rawPlan.sourceDocuments) ? rawPlan.sourceDocuments.slice(0, 10) : [],
    phases,
  };
}

/**
 * Resolve active phase prompt context and yesterday's continuity from campaignMemory.
 */
export function resolveActiveJourneyContext(memory) {
  const plan = memory?._journeyPlan;
  if (!plan || !Array.isArray(plan.phases) || plan.phases.length === 0) {
    return null;
  }

  const phaseIndex = Math.max(0, Math.min(plan.phases.length - 1, Number(plan.currentPhaseIndex) || 0));
  const phase = plan.phases[phaseIndex];
  const dayInPhase = Math.max(1, Math.min(phase.days, Number(plan.currentDayInPhase) || 1));

  // Look up most recent completed topic across current or previous phase for narrative continuity
  const currentTopics = Array.isArray(phase.completedTopics) ? phase.completedTopics : [];
  const prevPhaseTopics =
    phaseIndex > 0 && Array.isArray(plan.phases[phaseIndex - 1].completedTopics)
      ? plan.phases[phaseIndex - 1].completedTopics
      : [];
  const previousContinuity =
    currentTopics[currentTopics.length - 1] || prevPhaseTopics[prevPhaseTopics.length - 1] || null;

  return {
    title: plan.title,
    phaseIndex,
    totalPhases: plan.phases.length,
    dayInPhase,
    phase,
    previousContinuity,
    sourceDocuments: plan.sourceDocuments || [],
  };
}

/**
 * Advance phase/day cursor after a daily draft is created for review.
 */
export function advanceJourneyPlanCursor(journeyPlan, { generatedSummary } = {}) {
  if (!journeyPlan || !Array.isArray(journeyPlan.phases) || journeyPlan.phases.length === 0) {
    return journeyPlan;
  }

  const phases = journeyPlan.phases.map((p) => ({
    ...p,
    completedTopics: Array.isArray(p.completedTopics) ? [...p.completedTopics] : [],
  }));

  let phaseIdx = Math.max(0, Math.min(phases.length - 1, Number(journeyPlan.currentPhaseIndex) || 0));
  let dayInPhase = Math.max(1, Number(journeyPlan.currentDayInPhase) || 1);
  const activePhase = phases[phaseIdx];

  if (generatedSummary) {
    activePhase.completedTopics.push(String(generatedSummary).trim().slice(0, 140));
    if (activePhase.completedTopics.length > 5) {
      activePhase.completedTopics = activePhase.completedTopics.slice(-5);
    }
  }

  if (dayInPhase >= activePhase.days) {
    phaseIdx = (phaseIdx + 1) % phases.length;
    dayInPhase = 1;
  } else {
    dayInPhase += 1;
  }

  return {
    ...journeyPlan,
    currentPhaseIndex: phaseIdx,
    currentDayInPhase: dayInPhase,
    phases,
  };
}

export class CampaignMemoryService {
  /**
   * Default initial memory structure for a new schedule/campaign
   */
  static getDefaultMemory(campaignId, campaignName) {
    return {
      version: '1.0',
      campaignId,
      campaignName: campaignName || 'Default Campaign',
      totalPostsGenerated: 0,
      lastPublishedAt: null,
      memoryHistory: {
        coveredBrands: [],
        recentHooks: [],
      },
      aiExclusionRules: {
        doNotRepeatBrands: [],
        doNotRepeatAngles: [],
        suggestedNextCategories: ['SaaS', 'FinTech', 'DevTools', 'EdTech', 'Consumer Tech'],
      },
    };
  }

  /**
   * Fetch memory contract from Redis Cache (O(1) ~1ms). Fallback to PostgreSQL DB if Cache Miss.
   */
  static async getCampaignMemory(scheduleId, fallbackName = '') {
    if (!scheduleId) return null;

    return CacheService.remember(
      CACHE_KEYS.CAMPAIGN_MEMORY(scheduleId),
      TTL.WEEK, // 7 Days TTL in Redis
      async () => {
        const schedule = await prisma.automationSchedule.findUnique({
          where: { id: scheduleId },
          select: { id: true, name: true, campaignMemory: true },
        });

        if (schedule?.campaignMemory) {
          return schedule.campaignMemory;
        }

        return this.getDefaultMemory(scheduleId, schedule?.name || fallbackName);
      }
    );
  }

  /**
   * Dual-Sync Update: Append newly published post metadata to PostgreSQL DB & Redis Cache
   */
  static async updateCampaignMemory(scheduleId, { brandName, category, angle, hookText, journeySummary }) {
    if (!scheduleId) return null;

    try {
      const currentMemory = (await this.getCampaignMemory(scheduleId)) || this.getDefaultMemory(scheduleId);

      const coveredBrands = currentMemory.memoryHistory?.coveredBrands || [];
      const doNotRepeatBrands = currentMemory.aiExclusionRules?.doNotRepeatBrands || [];
      const recentHooks = currentMemory.memoryHistory?.recentHooks || [];

      // Append brand if provided and not duplicated
      if (brandName && !doNotRepeatBrands.includes(brandName)) {
        coveredBrands.unshift({
          name: brandName,
          category: category || 'Tech',
          angle: angle || 'Product Growth',
          addedAt: new Date().toISOString(),
        });
        doNotRepeatBrands.unshift(brandName);
      }

      // Append hook text (keep last 10 hooks)
      if (hookText) {
        recentHooks.unshift(hookText.substring(0, 100));
        if (recentHooks.length > 10) recentHooks.pop();
      }

      const nextJourneyPlan = currentMemory._journeyPlan
        ? advanceJourneyPlanCursor(currentMemory._journeyPlan, {
            generatedSummary: journeySummary || hookText || brandName,
          })
        : currentMemory._journeyPlan;

      const updatedMemory = {
        ...currentMemory,
        ...(nextJourneyPlan !== undefined && { _journeyPlan: nextJourneyPlan }),
        totalPostsGenerated: (currentMemory.totalPostsGenerated || 0) + 1,
        lastPublishedAt: new Date().toISOString(),
        memoryHistory: {
          coveredBrands: coveredBrands.slice(0, 50),
          recentHooks,
        },
        aiExclusionRules: {
          ...currentMemory.aiExclusionRules,
          doNotRepeatBrands: doNotRepeatBrands.slice(0, 50),
        },
      };

      // 1. Save to PostgreSQL DB
      await prisma.automationSchedule.update({
        where: { id: scheduleId },
        data: { campaignMemory: updatedMemory },
      });

      // 2. Dual-sync update to Redis Cache (7 days TTL)
      await CacheService.set(
        CACHE_KEYS.CAMPAIGN_MEMORY(scheduleId),
        updatedMemory,
        TTL.WEEK
      );

      logger.info(`[CampaignMemoryService] 🧠 Dual-sync memory updated for Schedule ID: ${scheduleId}`);
      return updatedMemory;
    } catch (err) {
      logger.error(`[CampaignMemoryService] Failed to update campaign memory: ${err.message}`);
      return null;
    }
  }
}

export default CampaignMemoryService;
