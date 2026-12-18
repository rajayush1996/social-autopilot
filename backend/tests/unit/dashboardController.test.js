import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildFormatPerformanceMetrics } from '../../src/controllers/dashboardController.js';

describe('Dashboard Controller Format Performance Unit Tests', () => {
  it('returns zeroed shares and 0.0% engagement when user has zero posts instead of synthetic fallbacks', () => {
    const result = buildFormatPerformanceMetrics([]);
    assert.strictEqual(result.totalAnalyzed, 0);
    assert.strictEqual(result.isRealData, false);
    assert.strictEqual(result.formats.length, 4);
    result.formats.forEach((f) => {
      assert.strictEqual(f.reachShare, 0);
      assert.strictEqual(f.avgEngagement, '0.0%');
      assert.strictEqual(f.count, 0);
    });
  });

  it('computes accurate counts and percentage shares from real user posts', () => {
    const result = buildFormatPerformanceMetrics([
      { mediaType: 'VIDEO', mediaUrls: ['https://cdn.example.com/a.mp4'] },
      { mediaType: 'IMAGE', mediaUrls: ['https://cdn.example.com/1.png', 'https://cdn.example.com/2.png'] },
      { mediaType: 'IMAGE', mediaUrls: ['https://cdn.example.com/3.png'] },
      { mediaType: null, mediaUrls: [] },
    ]);

    assert.strictEqual(result.totalAnalyzed, 4);
    assert.strictEqual(result.isRealData, true);
    result.formats.forEach((f) => {
      assert.strictEqual(f.count, 1);
      assert.strictEqual(f.reachShare, 25);
    });
  });
});
