import { describe, it } from 'node:test';
import assert from 'node:assert';
import axios from 'axios';
import LinkedinService, {
  buildLinkedInShareContent,
  deriveLinkedInMediaAltText,
} from '../../src/services/social/linkedinService.js';

describe('LinkedIn Service Unit Tests', () => {
  it('should build IMAGE share content with contextual caption alt text and avoid ARTICLE fallback when image upload fails', () => {
    const failedImageShare = buildLinkedInShareContent({
      caption: 'Why we rebuilt our queue engine\n\nHere are the numbers.',
      mediaUrls: ['https://cdn.example.com/chart.png'],
      mediaType: 'IMAGE',
      uploadedAssetUrn: null,
    });

    assert.strictEqual(failedImageShare.shareCategory, 'NONE');
    assert.strictEqual(failedImageShare.mediaPayload, undefined);

    const nativeImageShare = buildLinkedInShareContent({
      caption: 'Why we rebuilt our queue engine\n\nHere are the numbers.',
      mediaUrls: ['https://cdn.example.com/chart.png'],
      mediaType: 'IMAGE',
      uploadedAssetUrn: 'urn:li:digitalmediaAsset:abc123',
    });

    assert.strictEqual(nativeImageShare.shareCategory, 'IMAGE');
    assert.strictEqual(nativeImageShare.mediaPayload[0].media, 'urn:li:digitalmediaAsset:abc123');
    assert.strictEqual(nativeImageShare.mediaPayload[0].title.text, 'Why we rebuilt our queue engine');
    assert.notStrictEqual(nativeImageShare.mediaPayload[0].title.text, 'Post Graphic');
    assert.strictEqual(deriveLinkedInMediaAltText(''), 'Shared visual');
  });

  it('should publish post in mock/sandbox mode when using mock token', async () => {
    const result = await LinkedinService.publishPost({
      accessToken: 'mock_linkedin_token_789',
      platformAccountId: 'person_li_123',
      caption: 'Testing LinkedIn Service automated post',
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.platform, 'LINKEDIN');
    assert.strictEqual(result.isMock, true);
    assert.ok(result.externalPostId.startsWith('urn:li:share:'));
    assert.ok(result.externalPostUrl.includes('linkedin.com/feed/update/'));
  });

  it('should preserve refreshToken alongside accessToken from exchangeToken response', async () => {
    const originalPost = axios.post;
    const originalGet = axios.get;

    axios.post = async () => ({
      data: {
        access_token: 'li_access_123',
        refresh_token: 'li_refresh_456',
        expires_in: 5184000,
      },
    });
    axios.get = async (url) => {
      if (url.includes('/userinfo')) {
        return { data: { sub: 'member_1', name: 'Ayush Raj' } };
      }
      return { data: { elements: [] } };
    };

    try {
      const exchanged = await LinkedinService.exchangeToken({
        code: 'auth_code_xyz',
        redirectUri: 'https://omnisyncapp.com/api/auth/callback',
        clientId: 'client_1',
        clientSecret: 'secret_1',
      });

      assert.strictEqual(exchanged.accessToken, 'li_access_123');
      assert.strictEqual(exchanged.refreshToken, 'li_refresh_456');
      assert.strictEqual(exchanged.expiresIn, 5184000);
      assert.strictEqual(exchanged.platformAccountId, 'urn:li:person:member_1');
    } finally {
      axios.post = originalPost;
      axios.get = originalGet;
    }
  });

  it('should support both getAccessToken and exchangeToken methods', () => {
    assert.strictEqual(typeof LinkedinService.getAccessToken, 'function');
    assert.strictEqual(typeof LinkedinService.exchangeToken, 'function');
  });
});
