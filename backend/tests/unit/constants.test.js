import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  ENVIRONMENT,
  QUEUE_DRIVER,
  MEDIA_TYPE,
  ANALYTICS_TIME_RANGE,
  DISCONNECT_REASON,
  ACCOUNT_STATUS_ACTION,
  HEALTH_STATUS,
  NOTIFICATION_TYPE,
  FEATURE_KEY,
  TOKEN_REFRESH_CONFIG,
  USER_ROLE,
  ADMIN_ROLES,
  POST_STATUS,
  SOCIAL_PLATFORM,
  PLATFORM_COLOR,
  UPLOAD_CONFIG,
  SOCIAL_POST_STATUS,
  AI_TONE,
  QUEUE_CONFIG,
  LINKEDIN_SAFETY_SHIELD,
  TOKEN_INVALID_KEYWORDS,
  IMAGE_ASPECT_RATIO,
  IMAGE_DIMENSIONS,
  IMAGE_PROVIDER,
} from '../../src/config/constants.js';

describe('Constants Module Unit Tests', () => {
  it('should export immutable ENVIRONMENT, QUEUE_DRIVER, MEDIA_TYPE, and DISCONNECT_REASON flags', () => {
    assert.strictEqual(ENVIRONMENT.DEVELOPMENT, 'development');
    assert.strictEqual(ENVIRONMENT.PRODUCTION, 'production');
    assert.strictEqual(ENVIRONMENT.TEST, 'test');
    assert.ok(Object.isFrozen(ENVIRONMENT), 'ENVIRONMENT should be frozen');

    assert.strictEqual(QUEUE_DRIVER.REDIS, 'redis');
    assert.strictEqual(QUEUE_DRIVER.POSTGRES, 'postgres');
    assert.ok(Object.isFrozen(QUEUE_DRIVER), 'QUEUE_DRIVER should be frozen');

    assert.strictEqual(MEDIA_TYPE.IMAGE, 'IMAGE');
    assert.strictEqual(MEDIA_TYPE.VIDEO, 'VIDEO');
    assert.strictEqual(MEDIA_TYPE.CAROUSEL, 'CAROUSEL');
    assert.strictEqual(MEDIA_TYPE.TEXT, 'TEXT');
    assert.ok(Object.isFrozen(MEDIA_TYPE), 'MEDIA_TYPE should be frozen');

    assert.strictEqual(ANALYTICS_TIME_RANGE.THIRTY_DAYS, '30D');
    assert.ok(Object.isFrozen(ANALYTICS_TIME_RANGE), 'ANALYTICS_TIME_RANGE should be frozen');

    assert.ok(!UPLOAD_CONFIG.ALLOWED_MIME_TYPES.includes('image/svg+xml'), 'SVG uploads should be disallowed');
    assert.ok(Object.isFrozen(UPLOAD_CONFIG.ALLOWED_MIME_TYPES), 'ALLOWED_MIME_TYPES should be frozen');
    assert.ok(Object.isFrozen(PLATFORM_COLOR), 'PLATFORM_COLOR should be frozen');

    assert.strictEqual(DISCONNECT_REASON.TOKEN_INVALID, 'TOKEN_INVALID');
    assert.strictEqual(DISCONNECT_REASON.TOKEN_EXPIRED, 'TOKEN_EXPIRED');
    assert.ok(Object.isFrozen(DISCONNECT_REASON), 'DISCONNECT_REASON should be frozen');

    assert.strictEqual(ACCOUNT_STATUS_ACTION.CONNECTED, 'CONNECTED');
    assert.strictEqual(ACCOUNT_STATUS_ACTION.DISCONNECTED, 'DISCONNECTED');
    assert.ok(Object.isFrozen(ACCOUNT_STATUS_ACTION), 'ACCOUNT_STATUS_ACTION should be frozen');

    assert.strictEqual(HEALTH_STATUS.UP, 'UP');
    assert.strictEqual(HEALTH_STATUS.DEGRADED, 'DEGRADED');
    assert.strictEqual(HEALTH_STATUS.DISABLED, 'DISABLED');
    assert.ok(Object.isFrozen(HEALTH_STATUS), 'HEALTH_STATUS should be frozen');

    assert.strictEqual(FEATURE_KEY.SCHEDULING_DISPATCHER, 'scheduling-dispatcher');
    assert.ok(Object.isFrozen(FEATURE_KEY), 'FEATURE_KEY should be frozen');

    assert.strictEqual(TOKEN_REFRESH_CONFIG.JOB_INTERVAL_MS, 30 * 60 * 1000);
    assert.strictEqual(TOKEN_REFRESH_CONFIG.SHORT_LIVED_LOOKAHEAD_MS, 45 * 60 * 1000);
    assert.ok(Object.isFrozen(TOKEN_REFRESH_CONFIG), 'TOKEN_REFRESH_CONFIG should be frozen');

    assert.strictEqual(NOTIFICATION_TYPE.WARNING, 'warning');
    assert.ok(Object.isFrozen(NOTIFICATION_TYPE), 'NOTIFICATION_TYPE should be frozen');
  });

  it('should export immutable USER_ROLE and ADMIN_ROLES flags', () => {
    assert.strictEqual(USER_ROLE.USER, 'USER');
    assert.strictEqual(USER_ROLE.ADMIN, 'ADMIN');
    assert.strictEqual(USER_ROLE.SUPER_ADMIN, 'SUPER_ADMIN');
    assert.ok(Object.isFrozen(USER_ROLE), 'USER_ROLE should be frozen');
    assert.deepStrictEqual(ADMIN_ROLES, ['ADMIN', 'SUPER_ADMIN']);
    assert.ok(Object.isFrozen(ADMIN_ROLES), 'ADMIN_ROLES should be frozen');
  });

  it('should export immutable POST_STATUS flags', () => {
    assert.strictEqual(POST_STATUS.DRAFT, 'DRAFT');
    assert.strictEqual(POST_STATUS.SCHEDULED, 'SCHEDULED');
    assert.strictEqual(POST_STATUS.PUBLISHED, 'PUBLISHED');
    assert.strictEqual(POST_STATUS.FAILED, 'FAILED');
    assert.strictEqual(POST_STATUS.CANCELLED, 'CANCELLED');
    assert.ok(Object.isFrozen(POST_STATUS), 'POST_STATUS should be frozen');
  });

  it('should export immutable SOCIAL_PLATFORM flags', () => {
    assert.strictEqual(SOCIAL_PLATFORM.INSTAGRAM, 'INSTAGRAM');
    assert.strictEqual(SOCIAL_PLATFORM.LINKEDIN, 'LINKEDIN');
    assert.strictEqual(SOCIAL_PLATFORM.X, 'X');
    assert.ok(Object.isFrozen(SOCIAL_PLATFORM), 'SOCIAL_PLATFORM should be frozen');
  });

  it('should export immutable QUEUE_CONFIG, LINKEDIN_SAFETY_SHIELD, and TOKEN_INVALID_KEYWORDS flags', () => {
    assert.ok(QUEUE_CONFIG.POST_QUEUE_NAME, 'Queue name should be defined');
    assert.ok(QUEUE_CONFIG.PUBLISH_JOB_NAME, 'Job name should be defined');
    assert.ok(QUEUE_CONFIG.LINKEDIN_AUTO_LIKE_JOB_NAME, 'Auto-like job name should be defined');
    assert.ok(QUEUE_CONFIG.LINKEDIN_FIRST_COMMENT_JOB_NAME, 'First-comment job name should be defined');
    assert.ok(Object.isFrozen(QUEUE_CONFIG), 'QUEUE_CONFIG should be frozen');

    assert.strictEqual(LINKEDIN_SAFETY_SHIELD.MAX_DAILY_AUTO_LIKES, 10);
    assert.strictEqual(LINKEDIN_SAFETY_SHIELD.MAX_DAILY_AUTO_COMMENTS, 12);
    assert.ok(Object.isFrozen(LINKEDIN_SAFETY_SHIELD), 'LINKEDIN_SAFETY_SHIELD should be frozen');

    assert.ok(TOKEN_INVALID_KEYWORDS.includes('invalid'));
    assert.ok(Object.isFrozen(TOKEN_INVALID_KEYWORDS), 'TOKEN_INVALID_KEYWORDS should be frozen');
  });

  it('should export immutable IMAGE_ASPECT_RATIO and IMAGE_DIMENSIONS flags', () => {
    assert.strictEqual(IMAGE_ASPECT_RATIO.SQUARE, '1:1');
    assert.strictEqual(IMAGE_ASPECT_RATIO.LANDSCAPE, '16:9');
    assert.strictEqual(IMAGE_ASPECT_RATIO.PORTRAIT, '4:5');
    assert.ok(Object.isFrozen(IMAGE_ASPECT_RATIO), 'IMAGE_ASPECT_RATIO should be frozen');

    assert.deepStrictEqual(IMAGE_DIMENSIONS[IMAGE_ASPECT_RATIO.SQUARE], { width: 1080, height: 1080, label: 'Square' });
    assert.deepStrictEqual(IMAGE_DIMENSIONS[IMAGE_ASPECT_RATIO.LANDSCAPE], { width: 1200, height: 675, label: 'Landscape' });
    assert.deepStrictEqual(IMAGE_DIMENSIONS[IMAGE_ASPECT_RATIO.PORTRAIT], { width: 1080, height: 1350, label: 'Portrait' });
    assert.ok(Object.isFrozen(IMAGE_DIMENSIONS), 'IMAGE_DIMENSIONS should be frozen');
  });

  it('should export immutable IMAGE_PROVIDER flags', () => {
    assert.strictEqual(IMAGE_PROVIDER.FLUX, 'FLUX_1_SCHNELL');
    assert.strictEqual(IMAGE_PROVIDER.DALLE, 'DALL-E-3');
    assert.strictEqual(IMAGE_PROVIDER.BRANDED_CARD, 'BRANDED_SVG_CARD');
    assert.strictEqual(IMAGE_PROVIDER.HYBRID_SHARP, 'HYBRID_SHARP_COMPOSITE');
    assert.ok(Object.isFrozen(IMAGE_PROVIDER), 'IMAGE_PROVIDER should be frozen');
  });
});
