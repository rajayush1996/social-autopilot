import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getGlobalRateLimitMax } from '../../src/middlewares/rateLimiter.js';
import { ENVIRONMENT } from '../../src/config/constants.js';

describe('Rate Limiter Configuration Unit Tests', () => {
  it('provides generous global headroom in development/test and bounded limits in production', () => {
    assert.strictEqual(getGlobalRateLimitMax(ENVIRONMENT.DEVELOPMENT, ''), 5000);
    assert.strictEqual(getGlobalRateLimitMax(ENVIRONMENT.TEST, ''), 5000);
    assert.strictEqual(getGlobalRateLimitMax(ENVIRONMENT.PRODUCTION, ''), 1000);
  });

  it('respects valid RATE_LIMIT_MAX overrides and ignores invalid values', () => {
    assert.strictEqual(getGlobalRateLimitMax(ENVIRONMENT.PRODUCTION, '2500'), 2500);
    assert.strictEqual(getGlobalRateLimitMax(ENVIRONMENT.PRODUCTION, 'not-a-number'), 1000);
    assert.strictEqual(getGlobalRateLimitMax(ENVIRONMENT.DEVELOPMENT, '0'), 5000);
  });
});
