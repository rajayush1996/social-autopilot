import prisma from '../config/db.js';

export const DEFAULT_ENGAGEMENT_SETTINGS = Object.freeze({
  LINKEDIN: {
    autoLike: true,
    autoComment: true,
    commentDelaySeconds: 4,
    firstCommentTemplate: '',
    commentStrategy: 'AI_SMART',
  },
  X: {
    autoLike: true,
    autoComment: false,
    commentDelaySeconds: 3,
    firstCommentTemplate: '',
    commentStrategy: 'AI_SMART',
  },
  INSTAGRAM: {
    autoLike: true,
    autoComment: true,
    commentDelaySeconds: 5,
    firstCommentTemplate: '',
    commentStrategy: 'AI_SMART',
  },
  FACEBOOK: {
    autoLike: true,
    autoComment: true,
    commentDelaySeconds: 4,
    firstCommentTemplate: '',
    commentStrategy: 'AI_SMART',
  },
});

const SUPPORTED_PLATFORMS = Object.keys(DEFAULT_ENGAGEMENT_SETTINGS);

/**
 * Normalize and clamp user engagement rules across supported channels.
 */
export function normalizeEngagementSettings(raw = {}) {
  const result = {};

  for (const plat of SUPPORTED_PLATFORMS) {
    const def = DEFAULT_ENGAGEMENT_SETTINGS[plat];
    const src = raw && typeof raw === 'object' ? raw[plat] || raw[plat.toLowerCase()] : null;
    const rawDelay = Number(src?.commentDelaySeconds);
    const clampedDelay = Number.isFinite(rawDelay) ? Math.min(30, Math.max(2, Math.round(rawDelay))) : def.commentDelaySeconds;

    result[plat] = {
      autoLike: src?.autoLike !== undefined ? Boolean(src.autoLike) : def.autoLike,
      autoComment: src?.autoComment !== undefined ? Boolean(src.autoComment) : def.autoComment,
      commentDelaySeconds: clampedDelay,
      firstCommentTemplate: typeof src?.firstCommentTemplate === 'string' ? src.firstCommentTemplate.slice(0, 1000) : def.firstCommentTemplate,
      commentStrategy: src?.commentStrategy === 'CUSTOM_TEMPLATE' ? 'CUSTOM_TEMPLATE' : 'AI_SMART',
    };
  }

  return result;
}

/**
 * Resolve effective LinkedIn post-publish auto-like & first-comment preferences,
 * letting per-post overrides win over persisted user-level Engagement Studio rules.
 */
export function resolvePostLinkedInEngagement({ post = {}, engagementSettings = DEFAULT_ENGAGEMENT_SETTINGS } = {}) {
  const liRule = engagementSettings?.LINKEDIN || DEFAULT_ENGAGEMENT_SETTINGS.LINKEDIN;
  const aiPrompt = typeof post?.aiPrompt === 'string' ? post.aiPrompt : '';

  let autoLike = Boolean(liRule.autoLike);
  if (aiPrompt.includes('AutoLike:false')) {
    autoLike = false;
  } else if (aiPrompt.includes('AutoLike:true')) {
    autoLike = true;
  }

  let explicitFirstComment = typeof post?.firstComment === 'string' && post.firstComment.trim()
    ? post.firstComment.trim()
    : null;

  if (!explicitFirstComment && aiPrompt.includes('FirstComment:')) {
    const commentMatch = aiPrompt.match(/FirstComment:\s*([\s\S]+?)(?:\s+AutoLike:|$)/i);
    explicitFirstComment = commentMatch ? commentMatch[1].trim() : null;
  }

  const autoCommentEnabled = explicitFirstComment ? true : Boolean(liRule.autoComment);
  let customTemplateText = null;
  if (!explicitFirstComment && autoCommentEnabled && liRule.commentStrategy === 'CUSTOM_TEMPLATE') {
    const tpl = typeof liRule.firstCommentTemplate === 'string' ? liRule.firstCommentTemplate.trim() : '';
    if (tpl) customTemplateText = tpl;
  }

  return {
    autoLike,
    autoComment: autoCommentEnabled,
    firstCommentText: explicitFirstComment || customTemplateText,
    commentStrategy: liRule.commentStrategy || 'AI_SMART',
    commentDelaySeconds: liRule.commentDelaySeconds || 4,
  };
}

class EngagementService {
  static async getUserEngagementSettings(userId, db = prisma) {
    const key = `user_engagement_${userId || 'default'}`;
    try {
      const setting = await db.systemSetting.findUnique({ where: { key } });
      if (setting && setting.value && typeof setting.value === 'object') {
        return normalizeEngagementSettings(setting.value);
      }
    } catch (err) {
      console.warn(`[EngagementService] Error fetching engagement rules for ${key}:`, err.message);
    }
    return normalizeEngagementSettings({});
  }

  static async saveUserEngagementSettings(userId, payload, db = prisma) {
    const key = `user_engagement_${userId || 'default'}`;
    const normalized = normalizeEngagementSettings(payload);
    const updated = await db.systemSetting.upsert({
      where: { key },
      update: { value: normalized },
      create: { key, value: normalized },
    });
    return updated.value || normalized;
  }
}

export default EngagementService;
