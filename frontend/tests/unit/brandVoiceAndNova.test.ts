import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBrandVoiceNarrative,
  inferBrandSelectionsFromContext,
  updateBrandNameInNarrative,
} from '../../src/utils/brandVoiceHelpers.ts';
import {
  isOffTopicNovaQuery,
  generateNovaCopilotReply,
} from '../../src/utils/novaHelpers.ts';

describe('Brand Voice & Nova Copilot Unit Tests', () => {
  it('inferBrandSelectionsFromContext detects niche, persona, and intent accurately and preserves custom text', () => {
    assert.deepStrictEqual(
      inferBrandSelectionsFromContext('Daily Om Namah Shivaaye spiritual reflections and inner peace'),
      { personaId: 'SPIRITUAL', nicheId: 'SPIRITUAL', intentId: 'INSPIRATIONAL' }
    );
    assert.deepStrictEqual(
      inferBrandSelectionsFromContext('For "Avenar": Modern software workflows and developer productivity'),
      { personaId: 'FOUNDER', nicheId: 'TECH_SAAS', intentId: 'AUTHORITY' }
    );
    assert.deepStrictEqual(
      inferBrandSelectionsFromContext('Custom pottery studio updates'),
      { personaId: 'FOUNDER', nicheId: 'CUSTOM', intentId: 'VIRAL' }
    );
  });

  it('updateBrandNameInNarrative updates brand prefix cleanly without wiping edited voice instructions', () => {
    const updated = updateBrandNameInNarrative(
      'For "OldBrand": Sharing daily B2B SaaS learnings and architecture deep dives.',
      'Avenar'
    );
    assert.strictEqual(
      updated,
      'For "Avenar": Sharing daily B2B SaaS learnings and architecture deep dives.'
    );

    const narrative = buildBrandVoiceNarrative('FOUNDER', 'TECH_SAAS', 'AUTHORITY', 'OmniSync');
    assert.ok(narrative.startsWith('For "OmniSync":'));
  });

  it('flags off-topic queries like "give me price list of car" and refuses to fabricate workspace results', () => {
    assert.strictEqual(isOffTopicNovaQuery('give me price list of car'), true);
    assert.strictEqual(isOffTopicNovaQuery('write a LinkedIn post about electric car pricing'), false);

    const reply = generateNovaCopilotReply({
      query: 'give me price list of car',
      user: {
        id: 'u1',
        email: 'test@avenar.in',
        name: 'Ayush',
        aiCredits: 10,
        plan: 'PRO',
        role: 'USER',
        autopilotEnabled: false,
        brandContext: 'B2B SaaS builder',
        avatarUrl: null,
        contentSummary: null,
        createdAt: '',
        updatedAt: '',
      },
      posts: [],
      accounts: [{ id: 'a1', platform: 'LINKEDIN', isActive: true } as never],
      selectedPlatform: 'LINKEDIN',
    });

    assert.strictEqual(reply.content.includes('I reviewed your question:'), false);
    assert.ok(reply.content.includes('Social Workspace Assistant Only'));
    assert.ok(reply.action?.href.includes('/composer?'));
  });

  it('handles brand voice queries and empty queue alerts cleanly', () => {
    const brandReply = generateNovaCopilotReply({
      query: 'how is my brand voice configured?',
      user: {
        id: 'u1',
        email: 'test@avenar.in',
        name: 'Ayush',
        aiCredits: 10,
        plan: 'PRO',
        role: 'USER',
        autopilotEnabled: false,
        brandContext: 'For "Avenar": Modern developer workflows.',
        avatarUrl: null,
        contentSummary: null,
        createdAt: '',
        updatedAt: '',
      },
      posts: [],
      accounts: [],
      selectedPlatform: 'LINKEDIN',
    });

    assert.ok(brandReply.content.includes('Brand Voice Profile Active'));
    assert.strictEqual(brandReply.action?.href, '/settings');
  });
});
