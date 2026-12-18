import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canSelfManagePlan,
  resolveEngagementSubmitPrefs,
} from '../../src/utils/profileAndEngagementHelpers.ts';

describe('Profile & Engagement Helpers Unit Tests', () => {
  it('canSelfManagePlan restricts plan switching controls to ADMIN and SUPER_ADMIN', () => {
    assert.strictEqual(canSelfManagePlan('USER'), false);
    assert.strictEqual(canSelfManagePlan(null), false);
    assert.strictEqual(canSelfManagePlan('ADMIN'), true);
    assert.strictEqual(canSelfManagePlan('SUPER_ADMIN'), true);
  });

  it('resolveEngagementSubmitPrefs applies Engagement Studio autoLike and CUSTOM_TEMPLATE unless overridden', () => {
    const saved = JSON.stringify({
      LINKEDIN: {
        autoLike: false,
        autoComment: true,
        commentStrategy: 'CUSTOM_TEMPLATE',
        firstCommentTemplate: 'Check out our site!',
      },
    });

    assert.deepStrictEqual(resolveEngagementSubmitPrefs(saved, ''), {
      autoLike: false,
      firstComment: 'Check out our site!',
    });

    assert.deepStrictEqual(resolveEngagementSubmitPrefs(saved, 'Explicit composer comment'), {
      autoLike: false,
      firstComment: 'Explicit composer comment',
    });
  });

  it('resolveEngagementSubmitPrefs ignores custom template when autoComment is disabled', () => {
    const saved = JSON.stringify({
      LINKEDIN: {
        autoLike: true,
        autoComment: false,
        commentStrategy: 'CUSTOM_TEMPLATE',
        firstCommentTemplate: 'Should not auto-apply',
      },
    });

    assert.deepStrictEqual(resolveEngagementSubmitPrefs(saved, ''), {
      autoLike: true,
      firstComment: undefined,
    });
  });
});
