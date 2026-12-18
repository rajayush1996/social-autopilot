import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  executeLinkedInAutoLike,
  executeLinkedInFirstComment,
  resolveTargetAccountsToPublish,
} from '../../src/workers/postWorker.js';
import { SOCIAL_PLATFORM } from '../../src/config/constants.js';

describe('PostWorker Multi-Account & Token Resolution Unit Tests', () => {
  it('resolveTargetAccountsToPublish returns only explicitly selected accounts and does not fall back to other accounts when disconnected', () => {
    const userAccounts = [
      { id: 'acc-personal', platform: 'LINKEDIN', username: 'personal' },
      { id: 'acc-org', platform: 'LINKEDIN', username: 'company-page' },
    ];

    const selected = resolveTargetAccountsToPublish({
      userAccounts,
      targetPlatforms: ['LINKEDIN'],
      resolvedTargetAccountIds: ['acc-org'],
    });
    assert.deepStrictEqual(selected.map((a) => a.id), ['acc-org']);

    const disconnectedSelected = resolveTargetAccountsToPublish({
      userAccounts: [userAccounts[0]],
      targetPlatforms: ['LINKEDIN'],
      resolvedTargetAccountIds: ['acc-org'],
    });
    assert.strictEqual(disconnectedSelected.length, 0);
  });

  it('executeLinkedInAutoLike passes socialAccountId to getValidAccessToken', async () => {
    const tokenCalls = [];
    const reactCalls = [];

    const mockAdapter = {
      reactToPost: async (payload) => {
        reactCalls.push(payload);
        return { success: true };
      },
    };
    const mockPrisma = {
      socialPostLog: { create: async () => ({ id: 'log-1' }) },
    };

    const res = await executeLinkedInAutoLike(
      {
        postId: 'post-1',
        userId: 'user-1',
        socialAccountId: 'acc-org-99',
        platformAccountId: 'urn:li:organization:99',
        externalPostId: 'urn:li:share:123',
      },
      {
        getAdapter: () => mockAdapter,
        getValidAccessToken: async (uId, plat, accId) => {
          tokenCalls.push({ uId, plat, accId });
          return 'token-for-acc-org-99';
        },
        prisma: mockPrisma,
      }
    );

    assert.deepStrictEqual(res, { success: true });
    assert.deepStrictEqual(tokenCalls, [
      { uId: 'user-1', plat: SOCIAL_PLATFORM.LINKEDIN, accId: 'acc-org-99' },
    ]);
    assert.strictEqual(reactCalls[0].accessToken, 'token-for-acc-org-99');
  });

  it('executeLinkedInFirstComment passes socialAccountId to getValidAccessToken', async () => {
    const tokenCalls = [];
    const commentCalls = [];

    const mockAdapter = {
      postComment: async (payload) => {
        commentCalls.push(payload);
        return { id: 'comment-1' };
      },
    };
    const mockPrisma = {
      socialPostLog: { create: async () => ({ id: 'log-2' }) },
    };

    const res = await executeLinkedInFirstComment(
      {
        postId: 'post-1',
        userId: 'user-1',
        socialAccountId: 'acc-org-99',
        platformAccountId: 'urn:li:organization:99',
        externalPostId: 'urn:li:share:123',
        commentText: 'First comment link',
      },
      {
        getAdapter: () => mockAdapter,
        getValidAccessToken: async (uId, plat, accId) => {
          tokenCalls.push({ uId, plat, accId });
          return 'token-for-acc-org-99';
        },
        prisma: mockPrisma,
      }
    );

    assert.deepStrictEqual(res, { id: 'comment-1' });
    assert.deepStrictEqual(tokenCalls, [
      { uId: 'user-1', plat: SOCIAL_PLATFORM.LINKEDIN, accId: 'acc-org-99' },
    ]);
    assert.strictEqual(commentCalls[0].accessToken, 'token-for-acc-org-99');
  });
});
