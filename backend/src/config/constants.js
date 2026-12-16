/**
 * Centralized Application Constants & Status Flags.
 * Freezes status enums and platform keys to prevent magic string typos across the codebase.
 */

export const ENVIRONMENT = Object.freeze({
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
  TEST: 'test',
});

export const QUEUE_DRIVER = Object.freeze({
  REDIS: 'redis',
  POSTGRES: 'postgres',
});

export const MEDIA_TYPE = Object.freeze({
  IMAGE: 'IMAGE',
  VIDEO: 'VIDEO',
  CAROUSEL: 'CAROUSEL',
  TEXT: 'TEXT',
});

export const ANALYTICS_TIME_RANGE = Object.freeze({
  SEVEN_DAYS: '7D',
  THIRTY_DAYS: '30D',
  NINETY_DAYS: '90D',
  YTD: 'YTD',
});

export const DISCONNECT_REASON = Object.freeze({
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
});

export const ACCOUNT_STATUS_ACTION = Object.freeze({
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
});

export const HEALTH_STATUS = Object.freeze({
  UP: 'UP',
  DEGRADED: 'DEGRADED',
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  DISABLED: 'DISABLED',
});

export const NOTIFICATION_TYPE = Object.freeze({
  INFO: 'info',
  SUCCESS: 'success',
  WARNING: 'warning',
  ERROR: 'error',
});

export const FEATURE_KEY = Object.freeze({
  SCHEDULING_DISPATCHER: 'scheduling-dispatcher',
});

export const TOKEN_REFRESH_CONFIG = Object.freeze({
  JOB_INTERVAL_MS: 30 * 60 * 1000, // 30 minutes (catches X 2h tokens reliably)
  POST_POLL_INTERVAL_MS: 60 * 1000, // 60 seconds automated dispatcher loop
  SELF_PING_INTERVAL_MS: 8 * 60 * 1000, // 8 minutes keep-alive ping
  STUCK_PUBLISHING_THRESHOLD_MS: 2 * 60 * 1000, // 2 minutes stuck-post recovery threshold
  EXPIRY_BUFFER_MS: 5 * 60 * 1000, // 5 minutes proactive buffer before token use
  SHORT_LIVED_LOOKAHEAD_MS: 45 * 60 * 1000, // 45 minutes lookahead for X (2h TTL)
  LONG_LIVED_LOOKAHEAD_MS: 7 * 24 * 60 * 60 * 1000, // 7 days lookahead for LinkedIn/IG/FB
  LONG_LIVED_EXPIRES_IN_SEC: 60 * 24 * 60 * 60, // 60 days in seconds
  SHORT_LIVED_EXPIRES_IN_SEC: 7200, // 2 hours in seconds
});

export const USER_ROLE = Object.freeze({
  USER: 'USER',
  ADMIN: 'ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
});

export const ADMIN_ROLES = Object.freeze([
  USER_ROLE.ADMIN,
  USER_ROLE.SUPER_ADMIN,
]);

export const SOCIAL_PLATFORM = Object.freeze({
  LINKEDIN: 'LINKEDIN',
  INSTAGRAM: 'INSTAGRAM',
  X: 'X',
  FACEBOOK: 'FACEBOOK',
});

// All platforms supported across the entire codebase
export const ALL_SUPPORTED_PLATFORMS = Object.freeze([
  SOCIAL_PLATFORM.LINKEDIN,
  SOCIAL_PLATFORM.INSTAGRAM,
  SOCIAL_PLATFORM.X,
  SOCIAL_PLATFORM.FACEBOOK,
]);

// Currently active & live platforms for standard users
export const ACTIVE_LIVE_PLATFORMS = Object.freeze([
  SOCIAL_PLATFORM.INSTAGRAM,
  SOCIAL_PLATFORM.LINKEDIN,
]);

// Platforms accessible exclusively to SUPER_ADMIN
export const SUPER_ADMIN_PLATFORMS = ALL_SUPPORTED_PLATFORMS;

export const POST_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SCHEDULED: 'SCHEDULED',
  PUBLISHING: 'PUBLISHING',
  PUBLISHED: 'PUBLISHED',
  FAILED: 'FAILED',
  PARTIALLY_PUBLISHED: 'PARTIALLY_PUBLISHED',
  CANCELLED: 'CANCELLED',
});

export const SOCIAL_POST_STATUS = Object.freeze({
  PENDING: 'PENDING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
});

export const AI_TONE = Object.freeze({
  PROFESSIONAL: 'PROFESSIONAL',
  CASUAL: 'CASUAL',
  ENGAGING: 'ENGAGING',
  EDUCATIONAL: 'EDUCATIONAL',
  PROMOTIONAL: 'PROMOTIONAL',
  HUMOROUS: 'HUMOROUS',
  STORYTELLING: 'STORYTELLING',
});

export const QUEUE_CONFIG = Object.freeze({
  POST_QUEUE_NAME: 'social-post-queue',
  PUBLISH_JOB_NAME: 'publish-post-job',
  LINKEDIN_AUTO_LIKE_JOB_NAME: 'linkedin-auto-like-job',
  LINKEDIN_FIRST_COMMENT_JOB_NAME: 'linkedin-first-comment-job',
});

export const LINKEDIN_SAFETY_SHIELD = Object.freeze({
  MAX_DAILY_AUTO_LIKES: 10,
  MAX_DAILY_AUTO_COMMENTS: 12,
  WINDOW_MS: 24 * 60 * 60 * 1000,
  LIKE_MIN_DELAY_MS: 35000,
  LIKE_JITTER_RANGE_MS: 30000,
  COMMENT_MIN_DELAY_MS: 4500,
  COMMENT_JITTER_RANGE_MS: 5000,
  AUTO_LIKE_LOG_MARKER: 'auto_like_posted',
  FIRST_COMMENT_LOG_MARKER: 'first_comment_posted',
  DEFAULT_REACTION_TYPE: 'LIKE',
});

export const TOKEN_INVALID_KEYWORDS = Object.freeze([
  '401',
  '403',
  'unauthorized',
  'invalid',
  'expired',
  'revoked',
]);

export const PLATFORM_COLOR = Object.freeze({
  [SOCIAL_PLATFORM.LINKEDIN]: '#0A66C2',
  [SOCIAL_PLATFORM.X]: '#1DA1F2',
  [SOCIAL_PLATFORM.INSTAGRAM]: '#E1306C',
  [SOCIAL_PLATFORM.FACEBOOK]: '#1877F2',
});

export const UPLOAD_CONFIG = Object.freeze({
  MAX_FILE_SIZE_BYTES: 100 * 1024 * 1024, // 100 MB
  ROUTE_MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024, // 50 MB API route Multer cap
  ALLOWED_MIME_TYPES: Object.freeze([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/quicktime',
    'video/webm',
  ]),
  DEFAULT_BUCKET_NAME: 'postpilot',
  JPEG_QUALITY: 85,
  DEFAULT_REGION: 'auto',
  VIDEO_MAX_BITRATE: '5000k',
  VIDEO_BUF_SIZE: '10000k',
  VIDEO_CODEC: 'libx264',
  AUDIO_CODEC: 'aac',
  PIX_FMT: 'yuv420p',
});

export const TARGET_PLATFORM = Object.freeze({
  INSTAGRAM_REEL: 'instagram_reel',
  INSTAGRAM_FEED: 'instagram_feed',
  LINKEDIN: 'linkedin',
  TWITTER: 'twitter',
  X: 'x',
});

export const PLATFORM_IMAGE_DIMENSIONS = Object.freeze({
  INSTAGRAM_REEL: Object.freeze({ width: 1080, height: 1920, fit: 'cover', position: 'center' }),
  INSTAGRAM_FEED: Object.freeze({ width: 1080, height: 1350, fit: 'cover', position: 'center' }),
  LANDSCAPE_SAFE: Object.freeze({ width: 1920, height: 1080, fit: 'inside', withoutEnlargement: true }),
  DEFAULT_SAFE: Object.freeze({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }),
});

export const PLATFORM_VIDEO_SCALING = Object.freeze({
  INSTAGRAM_REEL: 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920',
  SQUARE_FEED: 'scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080',
  LANDSCAPE_FEED: 'scale=1920:1080:force_original_aspect_ratio=decrease',
});

export const IMAGE_ASPECT_RATIO = Object.freeze({
  SQUARE: '1:1',
  LANDSCAPE: '16:9',
  PORTRAIT: '4:5',
});

export const IMAGE_DIMENSIONS = Object.freeze({
  [IMAGE_ASPECT_RATIO.SQUARE]: Object.freeze({ width: 1080, height: 1080, label: 'Square' }),
  [IMAGE_ASPECT_RATIO.LANDSCAPE]: Object.freeze({ width: 1200, height: 675, label: 'Landscape' }),
  [IMAGE_ASPECT_RATIO.PORTRAIT]: Object.freeze({ width: 1080, height: 1350, label: 'Portrait' }),
});

export const IMAGE_PROVIDER = Object.freeze({
  FLUX: 'FLUX_1_SCHNELL',
  DALLE: 'DALL-E-3',
  BRANDED_CARD: 'BRANDED_SVG_CARD',
  HYBRID_SHARP: 'HYBRID_SHARP_COMPOSITE',
  FALLBACK_STOCK: 'FALLBACK_STOCK',
});

export default {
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
  SOCIAL_PLATFORM,
  PLATFORM_COLOR,
  POST_STATUS,
  SOCIAL_POST_STATUS,
  AI_TONE,
  QUEUE_CONFIG,
  LINKEDIN_SAFETY_SHIELD,
  TOKEN_INVALID_KEYWORDS,
  UPLOAD_CONFIG,
  TARGET_PLATFORM,
  PLATFORM_IMAGE_DIMENSIONS,
  PLATFORM_VIDEO_SCALING,
  IMAGE_ASPECT_RATIO,
  IMAGE_DIMENSIONS,
  IMAGE_PROVIDER,
};
