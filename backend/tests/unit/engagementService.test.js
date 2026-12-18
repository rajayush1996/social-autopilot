import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import EngagementService, {
  normalizeEngagementSettings,
  resolvePostLinkedInEngagement,
} from '../../src/services/engagementService.js';

describe('EngagementService Unit Tests', () => {
  it('normalizeEngagementSettings clamps delays and applies safe defaults', () => {
    const normalized = normalizeEngagementSettings({
      LINKEDIN: {
        autoLike: false,
        autoComment: true,
        commentDelaySeconds: 99,
        commentStrategy: 'CUSTOM_TEMPLATE',
        firstCommentTemplate: 'Read the full guide!',
      },
    });

    assert.strictEqual(normalized.LINKEDIN.autoLike, false);
    assert.strictEqual(normalized.LINKEDIN.autoComment, true);
    assert.strictEqual(normalized.LINKEDIN.commentDelaySeconds, 30);
    assert.strictEqual(normalized.LINKEDIN.commentStrategy, 'CUSTOM_TEMPLATE');
    assert.strictEqual(normalized.LINKEDIN.firstCommentTemplate, 'Read the full guide!');
    assert.strictEqual(normalized.X.autoComment, false);
  });

  it('saveUserEngagementSettings and getUserEngagementSettings persist normalized settings in SystemSetting', async () => {
    const store = new Map();
    const mockDb = {
      systemSetting: {
        upsert: async ({ where, update, create }) => {
          const val = store.has(where.key) ? update.value : create.value;
          store.set(where.key, val);
          return { key: where.key, value: val };
        },
        findUnique: async ({ where }) => {
          if (!store.has(where.key)) return null;
          return { key: where.key, value: store.get(where.key) };
        },
      },
    };

    await EngagementService.saveUserEngagementSettings(
      'user-42',
      { LINKEDIN: { autoLike: false, autoComment: false, commentDelaySeconds: 1 } },
      mockDb
    );

    const loaded = await EngagementService.getUserEngagementSettings('user-42', mockDb);
    assert.strictEqual(loaded.LINKEDIN.autoLike, false);
    assert.strictEqual(loaded.LINKEDIN.autoComment, false);
    assert.strictEqual(loaded.LINKEDIN.commentDelaySeconds, 2);
  });

  it('resolvePostLinkedInEngagement honors persisted rules and per-post overrides cleanly', () => {
    const settings = normalizeEngagementSettings({
      LINKEDIN: {
        autoLike: false,
        autoComment: true,
        commentStrategy: 'CUSTOM_TEMPLATE',
        firstCommentTemplate: 'Default studio comment',
      },
    });

    // Uses studio rules when no post override is present
    const fromStudio = resolvePostLinkedInEngagement({ post: {}, engagementSettings: settings });
    assert.strictEqual(fromStudio.autoLike, false);
    assert.strictEqual(fromStudio.autoComment, true);
    assert.strictEqual(fromStudio.firstCommentText, 'Default studio comment');

    // Explicit per-post aiPrompt overrides studio rule
    const overridden = resolvePostLinkedInEngagement({
      post: { aiPrompt: 'FirstComment:Post specific CTA AutoLike:true' },
      engagementSettings: settings,
    });
    assert.strictEqual(overridden.autoLike, true);
    assert.strictEqual(overridden.autoComment, true);
    assert.strictEqual(overridden.firstCommentText, 'Post specific CTA');

    // Disabled autoComment suppresses automatic first comments when no explicit comment was passed
    const disabledComments = resolvePostLinkedInEngagement({
      post: {},
      engagementSettings: normalizeEngagementSettings({
        LINKEDIN: { autoLike: true, autoComment: false },
      }),
    });
    assert.strictEqual(disabledComments.autoComment, false);
    assert.strictEqual(disabledComments.firstCommentText, null);
  });
});
