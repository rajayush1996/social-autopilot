import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { listPosts, resolveSyncedPostMetrics } from '../../src/controllers/postController.js';

describe('Post Controller Unit Tests', () => {
  it('should export listPosts function', () => {
    assert.strictEqual(typeof listPosts, 'function');
  });

  it('resolveSyncedPostMetrics uses getValidAccessToken scoped to socialAccountId instead of passing encrypted DB ciphertext', async () => {
    const fetchCalls = [];
    const post = {
      id: 'post-1',
      socialPostLogs: [
        {
          platform: 'LINKEDIN',
          status: 'SUCCESS',
          externalPostId: 'urn:li:share:999',
          socialAccountId: 'acc-li-2',
          socialAccount: {
            id: 'acc-li-2',
            accessToken: 'deadbeef:cafebabe:encryptedciphertext',
          },
        },
      ],
    };

    const metrics = await resolveSyncedPostMetrics({
      post,
      userId: 'user-1',
      getValidAccessTokenFn: async (userId, platform, accId) => {
        assert.strictEqual(userId, 'user-1');
        assert.strictEqual(platform, 'LINKEDIN');
        assert.strictEqual(accId, 'acc-li-2');
        return 'decrypted_live_token';
      },
      linkedinAdapter: {
        fetchPostEngagement: async (args) => {
          fetchCalls.push(args);
          return { views: 450, likes: 18, comments: 4, shares: 2, engagementRate: '5.3%', isLiveSynced: true };
        },
      },
    });

    assert.strictEqual(fetchCalls.length, 1);
    assert.strictEqual(fetchCalls[0].accessToken, 'decrypted_live_token');
    assert.strictEqual(metrics.isLiveSynced, true);
    assert.strictEqual(metrics.likes, 18);
  });

  it('resolveSyncedPostMetrics falls back to decryptFn and refuses undecrypted ciphertext if getValidAccessToken throws', async () => {
    const post = {
      id: 'post-2',
      socialPostLogs: [
        {
          platform: 'LINKEDIN',
          status: 'SUCCESS',
          externalPostId: 'urn:li:share:888',
          socialAccountId: 'acc-li-3',
          socialAccount: {
            id: 'acc-li-3',
            accessToken: 'iv123:tag456:cipher789',
          },
        },
      ],
    };

    let fetched = false;
    const metrics = await resolveSyncedPostMetrics({
      post,
      userId: 'user-1',
      getValidAccessTokenFn: async () => {
        throw new Error('Refresh failed');
      },
      decryptFn: (val) => val, // simulates decrypt failure returning raw ciphertext with ':'
      linkedinAdapter: {
        fetchPostEngagement: async () => {
          fetched = true;
          return { views: 100, likes: 5, comments: 0, shares: 0, engagementRate: '5.0%', isLiveSynced: true };
        },
      },
    });

    assert.strictEqual(fetched, false);
    assert.deepStrictEqual(metrics, {
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      engagementRate: '0.0%',
      isLiveSynced: false,
    });
  });

  it('resolveSyncedPostMetrics returns zeroed metrics when no LinkedIn log exists', async () => {
    const metrics = await resolveSyncedPostMetrics({
      post: { id: 'post-3', socialPostLogs: [] },
      userId: 'user-1',
    });
    assert.deepStrictEqual(metrics, {
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      engagementRate: '0.0%',
      isLiveSynced: false,
    });
  });
});
