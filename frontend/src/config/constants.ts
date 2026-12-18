/**
 * Unified application constants.
 * Prevents magic strings and hardcoded endpoint paths across the workspace.
 */

export const API_ENDPOINTS = {
  USER_PROFILE: (id: string) => `/api/auth/user/${id}`,
  UPDATE_PLAN: (id: string) => `/api/auth/user/${id}/plan`,
  UPDATE_ROLE: (id: string) => `/api/auth/user/${id}/role`,
  GET_ACCOUNTS: `/api/auth/accounts`,
  OAUTH_REDIRECT_URL: `/api/auth/url`,
  DISCONNECT_ACCOUNT: (id: string) => `/api/auth/accounts/${id}`,
  CONNECT_ACCOUNT: `/api/auth/connect`,
  UPLOAD_MEDIA: `/api/upload`,
  AI_GENERATE: `/api/posts/ai-generate`,
  POSTS: `/api/posts`,
  CANCEL_POST: (id: string) => `/api/posts/${id}/cancel`,
  TRIGGER_SCHEDULER: `/api/posts/trigger-scheduler`,
  
  // Admin & Autopilot Settings endpoints
  UPDATE_SETTINGS: `/api/admin/settings`,
  GET_FEATURES: `/api/admin/features`,
  UPDATE_FEATURE: (name: string) => `/api/admin/features/${name}`,
  TRIGGER_AUTOPILOT: `/api/admin/autopilot/trigger`,

  // Authentication endpoints
  REGISTER: `/api/auth/register`,
  LOGIN: `/api/auth/login`,
  ME: `/api/auth/me`,

  // Platform Status & Admin Matrix
  PLATFORM_STATUS: `/api/auth/platform-status`,
  ADMIN_PLATFORM_STATUS: `/api/admin/platform-status`,

  // Scheduling Dispatcher endpoints
  DISPATCHER_STATUS: `/api/schedules/status`,
  SCHEDULES: `/api/schedules`,
  SCAN_SCHEDULE_DOCUMENTS: `/api/schedules/scan-documents`,
  TOGGLE_SCHEDULE: (id: string) => `/api/schedules/${id}/toggle`,
  RUN_SCHEDULE_NOW: (id: string) => `/api/schedules/${id}/run-now`,
  ADMIN_TOGGLE_DISPATCHER: `/api/schedules/admin/toggle`,
  ADMIN_TRIGGER_DISPATCHER: `/api/schedules/admin/trigger`,
};

export const SOCIAL_PLATFORMS = {
  INSTAGRAM: 'INSTAGRAM',
  LINKEDIN: 'LINKEDIN',
  X: 'X',
} as const;

export const POST_TONES = {
  ENGAGING: 'ENGAGING',
  PROFESSIONAL: 'PROFESSIONAL',
  CASUAL: 'CASUAL',
  HUMOROUS: 'HUMOROUS',
  PROMOTIONAL: 'PROMOTIONAL',
} as const;

export const POST_STATUS = {
  DRAFT: 'DRAFT',
  SCHEDULED: 'SCHEDULED',
  PUBLISHED: 'PUBLISHED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'auth_token',
  REFRESH_TOKEN: 'refresh_token',
  USER_ID: 'user_id',
  COMPOSER_STATE: 'autopilot_composer_state',
  ONBOARDING_COMPLETED: 'onboarding_completed',
  ENGAGEMENT_SETTINGS: 'engagement_studio_settings',
} as const;

export const COMPOSER_DEFAULTS = {
  TONE: 'ENGAGING',
  INPUT_SOURCE: 'PROMPT' as const,
  EMOJI_DENSITY: 'BALANCED',
  HASHTAG_COUNT: 'FOCUSED',
  FORMAT_STYLE: 'PARAGRAPHS',
  CONTENT_LENGTH: 'BALANCED',
  MODE: 'SINGLE' as const,
} as const;

export const APP_BRAND = {
  STUDIO_SUBTITLE: 'Social Publishing Studio',
} as const;

export const ROUTE_PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Home',
  '/composer': 'New Post',
  '/posts': 'Posts',
  '/schedules': 'Auto-Pilot',
  '/analytics': 'Analytics',
  '/engagement': 'Auto-Engage',
  '/accounts': 'Channels',
  '/settings': 'Brand & Settings',
  '/profile': 'Account & Billing',
  '/docs': 'Docs',
  '/admin': 'Admin',
} as const;
