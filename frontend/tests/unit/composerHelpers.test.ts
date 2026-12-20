import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPlaceholdersFromResponse,
  getNextPeakScheduleValue,
  extractRepurposeDraftData,
  computeNextSelectedPlatforms,
} from '../../src/utils/composerHelpers.ts';

describe('Composer Helpers Unit Tests', () => {
  it('extractPlaceholdersFromResponse unwraps Axios + Express successResponse nested data envelope', () => {
    const axiosWrapped = {
      data: {
        success: true,
        data: {
          placeholders: [
            { id: '1', name: 'link', value: 'https://example.com' },
          ],
        },
      },
    };
    const items = extractPlaceholdersFromResponse(axiosWrapped);
    assert.strictEqual(items.length, 1);
    assert.strictEqual(items[0].name, 'link');
    assert.strictEqual(items[0].value, 'https://example.com');
    assert.deepStrictEqual(extractPlaceholdersFromResponse({ data: {} }), []);
  });

  it('getNextPeakScheduleValue returns today 17:45 before peak and rolls to tomorrow after 17:45', () => {
    const morning = new Date(2026, 11, 18, 10, 0, 0);
    assert.strictEqual(getNextPeakScheduleValue(morning), '2026-12-18T17:45');

    const evening = new Date(2026, 11, 18, 19, 30, 0);
    assert.strictEqual(getNextPeakScheduleValue(evening), '2026-12-19T17:45');
  });

  it('extractRepurposeDraftData strips private _targetAccountIds and loads drafts, media, and tone', () => {
    const res = extractRepurposeDraftData({
      id: 'post-42',
      content: JSON.stringify({
        LINKEDIN: 'LinkedIn launch post',
        X: 'X launch post',
        _targetAccountIds: ['acc-1'],
      }),
      targetPlatforms: ['LINKEDIN', 'X'],
      mediaUrls: ['https://cdn.example.com/img.png'],
      mediaType: 'IMAGE',
      tone: 'STORYTELLING',
    });

    assert.strictEqual(res.topic, 'LinkedIn launch post');
    assert.deepStrictEqual(res.drafts, {
      LINKEDIN: 'LinkedIn launch post',
      X: 'X launch post',
    });
    assert.deepStrictEqual(res.platforms, ['LINKEDIN', 'X']);
    assert.strictEqual(res.mediaUrl, 'https://cdn.example.com/img.png');
    assert.strictEqual(res.mediaType, 'IMAGE');
    assert.strictEqual(res.tone, 'STORYTELLING');
  });

  it('computeNextSelectedPlatforms avoids flagging change when active and selected platforms match', () => {
    const unchanged = computeNextSelectedPlatforms(
      ['LINKEDIN', 'X'],
      ['LINKEDIN', 'X'],
      ['LINKEDIN', 'X', 'INSTAGRAM']
    );
    assert.strictEqual(unchanged.changed, false);
    assert.deepStrictEqual(unchanged.nextSelected, ['LINKEDIN', 'X']);

    const initialFill = computeNextSelectedPlatforms(
      [],
      ['LINKEDIN', 'X'],
      ['LINKEDIN', 'X']
    );
    assert.strictEqual(initialFill.changed, true);
    assert.deepStrictEqual(initialFill.nextSelected, ['LINKEDIN', 'X']);

    const strippedDisallowed = computeNextSelectedPlatforms(
      ['LINKEDIN', 'FACEBOOK'],
      ['LINKEDIN', 'FACEBOOK'],
      ['LINKEDIN']
    );
    assert.strictEqual(strippedDisallowed.changed, true);
    assert.deepStrictEqual(strippedDisallowed.nextSelected, ['LINKEDIN']);
  });
});
