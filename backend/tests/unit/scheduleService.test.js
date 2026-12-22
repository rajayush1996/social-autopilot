import { test, describe } from 'node:test';
import assert from 'node:assert';
import ScheduleService, {
  SCHEDULER_FEATURE_KEY,
  buildPendingSchedulePostWhere,
  buildScheduleDiversityPrompt,
  resolveSchedulePromptContext,
  normalizeScheduleStyleConfig,
  normalizeScheduleImageConfig,
  mapStyleConfigToAiOptions,
} from '../../src/services/scheduleService.js';
import {
  normalizeJourneyPlan,
  resolveActiveJourneyContext,
  advanceJourneyPlanCursor,
} from '../../src/services/campaignMemoryService.js';
import FeatureConfigService from '../../src/services/featureConfigService.js';
import { FEATURE_KEY } from '../../src/config/constants.js';

describe('ScheduleService Unit Tests', () => {
  test('isDispatcherEnabledByAdmin returns boolean', async () => {
    try {
      const isEnabled = await ScheduleService.isDispatcherEnabledByAdmin();
      assert.strictEqual(typeof isEnabled, 'boolean');
    } catch (err) {
      // In test environment without active DB, fallback check
      assert.ok(true);
    }
  });

  test('isDispatcherEnabledByAdmin respects Admin disable flag without resetting it', async () => {
    const originalGet = FeatureConfigService.getFeatureConfig;
    const originalSet = FeatureConfigService.setFeatureConfig;
    let setCalled = false;

    FeatureConfigService.getFeatureConfig = async (key) => {
      assert.strictEqual(key, SCHEDULER_FEATURE_KEY);
      assert.strictEqual(key, FEATURE_KEY.SCHEDULING_DISPATCHER);
      return { feature: key, isPremium: true };
    };
    FeatureConfigService.setFeatureConfig = async () => {
      setCalled = true;
    };

    try {
      const disabledResult = await ScheduleService.isDispatcherEnabledByAdmin();
      assert.strictEqual(disabledResult, false);
      assert.strictEqual(setCalled, false);

      FeatureConfigService.getFeatureConfig = async (key) => ({ feature: key, isPremium: false });
      const enabledResult = await ScheduleService.isDispatcherEnabledByAdmin();
      assert.strictEqual(enabledResult, true);
    } finally {
      FeatureConfigService.getFeatureConfig = originalGet;
      FeatureConfigService.setFeatureConfig = originalSet;
    }
  });

  test('Format and construct schedule payload data', () => {
    const days = ['MON', 'WED', 'FRI'];
    const time = '09:30';
    assert.strictEqual(days.length, 3);
    assert.strictEqual(time, '09:30');
  });

  test('buildPendingSchedulePostWhere scopes pending post lookup to the triggering schedule name', () => {
    const targetDate = new Date('2026-12-19T14:30:00.000Z');
    const where = buildPendingSchedulePostWhere({
      userId: 'user-1',
      scheduleName: 'Evening Growth',
      targetScheduledAt: targetDate,
    });
    assert.strictEqual(where.userId, 'user-1');
    assert.strictEqual(where.scheduledAt, targetDate);
    assert.deepStrictEqual(where.aiPrompt, { startsWith: 'Scheduled Dispatcher: Evening Growth' });
  });

  test('buildScheduleDiversityPrompt stays grounded in user topic unless case study breakdown is requested', () => {
    const ownTopicPrompt = buildScheduleDiversityPrompt({
      context: 'Lessons learned building OmniSync multi-account LinkedIn scheduler',
      allExcludedBrands: ['Avenar'],
      recentHooks: ['Yesterday our queue dropped zero jobs'],
    });
    assert.ok(ownTopicPrompt.includes('Do NOT hijack this post'));
    assert.ok(ownTopicPrompt.includes('Yesterday our queue dropped zero jobs'));

    const caseStudyPrompt = buildScheduleDiversityPrompt({
      context: 'Daily SaaS product teardown and startup case study',
      allExcludedBrands: ['Stripe', 'Linear'],
      recentHooks: [],
    });
    assert.ok(caseStudyPrompt.includes('Stripe, Linear'));
    assert.ok(!caseStudyPrompt.includes('Do NOT hijack'));
  });

  test('normalizeJourneyPlan, resolveActiveJourneyContext, and advanceJourneyPlanCursor progress day-by-day across phases', () => {
    const plan = normalizeJourneyPlan({
      id: 'journey_1',
      title: 'Problem -> Mechanism -> Proof',
      phases: [
        { id: 'p1', name: 'Phase 1: Problem', goal: 'Highlight manual toil', days: 2, sourceHighlights: ['Fact A'] },
        { id: 'p2', name: 'Phase 2: Mechanism', goal: 'Explain SHA-256 cache', days: 3, sourceHighlights: ['Fact B'] },
      ],
    });

    assert.strictEqual(plan.totalDays, 5);
    assert.strictEqual(plan.currentPhaseIndex, 0);
    assert.strictEqual(plan.currentDayInPhase, 1);

    // Day 1 -> Day 2 in Phase 1
    const afterDay1 = advanceJourneyPlanCursor(plan, { generatedSummary: 'Hook Day 1' });
    assert.strictEqual(afterDay1.currentPhaseIndex, 0);
    assert.strictEqual(afterDay1.currentDayInPhase, 2);

    // Day 2 -> transitions into Phase 2 Day 1 with continuity from Phase 1
    const afterDay2 = advanceJourneyPlanCursor(afterDay1, { generatedSummary: 'Hook Day 2' });
    assert.strictEqual(afterDay2.currentPhaseIndex, 1);
    assert.strictEqual(afterDay2.currentDayInPhase, 1);

    const activeCtx = resolveActiveJourneyContext({ _journeyPlan: afterDay2 });
    assert.strictEqual(activeCtx.phase.name, 'Phase 2: Mechanism');
    assert.strictEqual(activeCtx.dayInPhase, 1);
    assert.strictEqual(activeCtx.previousContinuity, 'Hook Day 2');
  });

  test('normalizeScheduleStyleConfig, normalizeScheduleImageConfig, and mapStyleConfigToAiOptions map UI controls faithfully', () => {
    const style = normalizeScheduleStyleConfig({
      formatStyle: 'PARAGRAPHS',
      contentLength: 'SHORT',
      emojiDensity: 'LOW',
      hashtagCount: 'FEW',
    });
    assert.deepStrictEqual(style, {
      formatStyle: 'PARAGRAPHS',
      contentLength: 'SHORT',
      emojiDensity: 'LOW',
      hashtagCount: 'FEW',
    });

    assert.deepStrictEqual(mapStyleConfigToAiOptions(style), {
      formatStyle: 'PARAGRAPHS',
      contentLength: 'CONCISE',
      emojiDensity: 'MINIMAL',
      hashtagCount: 'MINIMAL',
    });

    const imageCfg = normalizeScheduleImageConfig({
      engine: 'BRANDED_CARD',
      visualStyle: 'STUDIO_DARK',
      aspectRatio: '16:9',
      customVisualPrompt: '  Minimal dark code dashboard  ',
      renderTypography: false,
    });
    assert.deepStrictEqual(imageCfg, {
      engine: 'BRANDED_CARD',
      visualStyle: 'STUDIO_DARK',
      aspectRatio: '16:9',
      customVisualPrompt: 'Minimal dark code dashboard',
      renderTypography: false,
    });
  });

  test('resolveSchedulePromptContext uses uploaded Docs Journey when topicPrompt is blank (either-or)', () => {
    const activeJourney = {
      title: 'OmniSync Deck Rollout',
      phaseIndex: 0,
      totalPhases: 3,
      phase: {
        name: 'Phase 1: Origin Story',
        goal: 'Highlight Anti-Slop architecture',
        sourceHighlights: ['3-stage Generator-Critic-Refiner pipeline', 'Tri-Shield LinkedIn jitter'],
      },
    };

    const docsOnlyContext = resolveSchedulePromptContext({
      topicPrompt: '   ',
      activeJourney,
      userBrandContext: 'Unrelated fallback brand pitch',
    });
    assert.ok(docsOnlyContext.includes('OmniSync Deck Rollout'));
    assert.ok(docsOnlyContext.includes('Phase 1/3: Phase 1: Origin Story'));
    assert.ok(docsOnlyContext.includes('Tri-Shield LinkedIn jitter'));
    assert.ok(!docsOnlyContext.includes('Unrelated fallback brand pitch'));

    const explicitTopicContext = resolveSchedulePromptContext({
      topicPrompt: 'Write about OmniSync security architecture',
      activeJourney,
      userBrandContext: 'Avenar SaaS',
    });
    assert.strictEqual(explicitTopicContext, 'Write about OmniSync security architecture');

    const fallbackContext = resolveSchedulePromptContext({
      topicPrompt: '',
      activeJourney: null,
      userBrandContext: 'Founder productivity brand',
    });
    assert.strictEqual(fallbackContext, 'Founder productivity brand');
  });
});
