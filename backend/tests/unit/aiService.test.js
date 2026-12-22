import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  generatePostContent,
  optimizePostForPlatforms,
  generateSmartFirstComment,
  OmniBrainEngine,
  OMNIBRAIN_ENGINE_NAME,
  resolveNaturalPlatformDefaults,
  buildVoiceDnaAndJourneyDirective,
  auditAiSlopSignals,
  sanitizePromptInstruction,
} from '../../src/services/aiService.js';

describe('AI Service & OmniBrain Unit Tests', () => {
  it('should identify OmniBrain engine and apply restrained natural defaults for LinkedIn', async () => {
    assert.strictEqual(OMNIBRAIN_ENGINE_NAME, 'OmniBrain');
    assert.strictEqual(OmniBrainEngine.name, 'OmniBrain');

    const liDefaults = resolveNaturalPlatformDefaults({ platform: 'LINKEDIN' });
    assert.deepStrictEqual(liDefaults, { emojiDensity: 'MINIMAL', hashtagCount: 'MINIMAL' });

    const igDefaults = resolveNaturalPlatformDefaults({ platform: 'INSTAGRAM' });
    assert.deepStrictEqual(igDefaults, { emojiDensity: 'MEDIUM', hashtagCount: 'MODERATE' });

    const customOverride = resolveNaturalPlatformDefaults({
      platform: 'LINKEDIN',
      emojiDensity: 'HIGH',
      hashtagCount: 'NONE',
    });
    assert.deepStrictEqual(customOverride, { emojiDensity: 'HIGH', hashtagCount: 'NONE' });
  });

  it('should flag AI clichés and hashtag overload via auditAiSlopSignals while passing natural human prose', () => {
    const sloppyDraft =
      "In today's fast-paced digital world, let's delve into a true game-changer for teams. Agree?\n\n#AI #Leadership #Productivity #Innovation";
    const slopResult = auditAiSlopSignals(sloppyDraft, {
      platform: 'LINKEDIN',
      emojiDensity: 'MINIMAL',
      hashtagCount: 'MINIMAL',
      isParagraphs: true,
    });

    assert.strictEqual(slopResult.isAiSloppy, true);
    assert.ok(slopResult.matchedClichés.length >= 3);
    assert.strictEqual(slopResult.hashtagCountFound, 4);
    assert.ok(slopResult.directives.some((d) => d.includes('ANTI-CLICHÉ MANDATE')));
    assert.ok(slopResult.directives.some((d) => d.includes('HASHTAG MANDATE')));

    const humanDraft =
      "We spent two evenings debugging why our queue retries silently dropped metadata on LinkedIn.\n\nTurns out failing image uploads downgraded posts into article cards, which cut feed reach completely. Fixed that fallback path today and kept the caption focused on the actual bug.";
    const cleanResult = auditAiSlopSignals(humanDraft, {
      platform: 'LINKEDIN',
      emojiDensity: 'MINIMAL',
      hashtagCount: 'MINIMAL',
      isParagraphs: true,
    });

    assert.strictEqual(cleanResult.isAiSloppy, false);
    assert.strictEqual(cleanResult.directives.length, 0);
  });

  it('should flag fictional "Sarah and Jack" Hallmark startup parables via auditAiSlopSignals', () => {
    const fictionalDraft =
      'In the midst of launching their eco-friendly packaging startup, Sarah and Jack faced a staggering setback: their primary supplier abruptly shut down operations.';
    const result = auditAiSlopSignals(fictionalDraft, {
      platform: 'LINKEDIN',
      emojiDensity: 'MINIMAL',
      hashtagCount: 'NONE',
      isParagraphs: true,
    });

    assert.strictEqual(result.isAiSloppy, true);
    assert.ok(result.directives.some((d) => d.includes('ANTI-FICTION MANDATE')));
  });

  it('should generate platform-tailored fallback content tagged with OmniBrain engine', async () => {
    const result = await generatePostContent({
      prompt: 'Launching Social Media Autopilot features',
      platform: 'INSTAGRAM',
      tone: 'ENGAGING',
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.engine, 'OmniBrain');
    assert.strictEqual(result.platform, 'INSTAGRAM');
    assert.strictEqual(result.tone, 'ENGAGING');
    assert.ok(result.content && result.content.length > 0, 'Instagram content should be present');
  });

  it('should generate natural first comment grounded in postContent without leaking AutoLike metadata', async () => {
    const comment = await generateSmartFirstComment({
      postContent: 'Sharing our latest backend scheduling architecture lessons and queue reliability metrics.',
      topic: 'FirstComment:Read notes AutoLike:true',
      platform: 'LINKEDIN',
    });

    assert.ok(comment && comment.length > 10);
    assert.strictEqual(/(^|\s)#\w+/.test(comment), false, 'LinkedIn first comment should not end with hashtag spam');
    assert.strictEqual(/\bautolike\b/i.test(comment), false, 'First comment must never echo AutoLike flag');
    assert.strictEqual(/thanks for engaging/i.test(comment), false, 'First comment must never pretend people already engaged');
  });

  it('should build Voice DNA and Active Journey directives for authentic phase-aware prompts', () => {
    const directive = buildVoiceDnaAndJourneyDirective({
      voiceSamples: ['We broke prod at 11 PM yesterday and fixed our queue retry logic in 14 lines.'],
      journeyContext: {
        phaseIndex: 1,
        totalPhases: 3,
        dayInPhase: 2,
        previousContinuity: 'Day 1: Why most schedulers lose LinkedIn reach',
        phase: {
          name: 'Phase 2: Under the Hood',
          goal: 'Explain SHA-256 document caching and native upload paths',
          days: 4,
          sourceHighlights: ['SHA-256 caching returns extracted atoms in under 10ms'],
        },
      },
    });

    assert.ok(directive.includes('CREATOR MANUAL VOICE DNA'));
    assert.ok(directive.includes('We broke prod at 11 PM yesterday'));
    assert.ok(directive.includes('ACTIVE OMNIBRAIN JOURNEY PHASE'));
    assert.ok(directive.includes('Phase 2/3, Day 2/4'));
    assert.ok(directive.includes('SHA-256 caching returns extracted atoms'));
    assert.ok(directive.includes("Yesterday's Continuity Context"));
  });

  it('should generate X content under concise length guidelines', async () => {
    const result = await generatePostContent({
      prompt: 'Productivity tips for marketers',
      platform: 'X',
      tone: 'CASUAL',
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.platform, 'X');
    assert.ok(result.content && result.content.length > 0, 'X post content should be generated');
  });

  it('should adapt single master post for multiple target platforms', async () => {
    const adapted = await optimizePostForPlatforms({
      content: 'Scaling social media content with AI workflows',
      platforms: ['INSTAGRAM', 'LINKEDIN', 'X'],
      tone: 'PROFESSIONAL',
    });

    assert.strictEqual(adapted.success, true);
    assert.ok(adapted.adaptedPosts.INSTAGRAM, 'Instagram content should be generated');
    assert.ok(adapted.adaptedPosts.LINKEDIN, 'LinkedIn content should be generated');
    assert.ok(adapted.adaptedPosts.X, 'X content should be generated');
  });

  it('should throw error if prompt/topic is missing', async () => {
    await assert.rejects(
      async () => {
        await generatePostContent({});
      },
      {
        name: 'Error',
        message: 'A prompt, topic, or article URL is required to generate AI content.',
      }
    );
  });

  it('should never contain raw [PROMPT DIRECTIVE] bracket tags after enhancePrompt calls', async () => {
    const { enhancePrompt } = await import('../../src/services/aiService.js');
    let promptText = 'Story of Loom acquired by Atlassian or Skyscanner';
    
    // Call enhancePrompt 5 times in succession
    for (let i = 0; i < 5; i++) {
      const res = await enhancePrompt({ rawThought: promptText, platform: 'LINKEDIN', tone: 'ENGAGING' });
      promptText = res.enhancedPrompt;
    }

    // Ensure ZERO occurrences of raw '[PROMPT DIRECTIVE]' bracket tags
    const directiveMatches = promptText.match(/\[PROMPT DIRECTIVE\]/gi) || [];
    assert.strictEqual(directiveMatches.length, 0, 'Enhanced prompt should be natural English without raw bracket directive tags');
  });

  it('sanitizePromptInstruction strips markdown dividers and "Why this Prompt works" meta commentary', () => {
    const dirtyPrompt = `Share one concrete AI developer tool per day with authentic workflow lessons.
──────
### 🌟 Why this Prompt works 100% better:
1. Explicit Negative Constraint: avoids schedules.
2. Structured Daily Format.`;

    const sanitized = sanitizePromptInstruction(dirtyPrompt);
    assert.strictEqual(sanitized, 'Share one concrete AI developer tool per day with authentic workflow lessons.');
    assert.strictEqual(sanitized.includes('Why this Prompt works'), false);
    assert.strictEqual(sanitized.includes('──────'), false);
  });
});
