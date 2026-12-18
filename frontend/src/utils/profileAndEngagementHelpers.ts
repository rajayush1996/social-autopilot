/**
 * Only Admin / Super Admin roles can invoke the protected plan-mutation endpoint directly.
 */
export function canSelfManagePlan(role?: string | null): boolean {
  const upper = String(role || '').toUpperCase();
  return upper === 'SUPER_ADMIN' || upper === 'ADMIN';
}

export interface EngagementRuleConfig {
  autoLike?: boolean;
  autoComment?: boolean;
  commentStrategy?: 'AI_SMART' | 'CUSTOM_TEMPLATE';
  firstCommentTemplate?: string;
}

/**
 * Resolve autoLike and firstComment preferences from Engagement Studio settings
 * while prioritizing explicit text typed by the user in Composer.
 */
export function resolveEngagementSubmitPrefs(
  savedJson: string | null | undefined,
  explicitFirstComment: string | null | undefined
): { autoLike: boolean; firstComment?: string } {
  let autoLike = true;
  let studioComment: string | undefined;

  if (savedJson) {
    try {
      const parsed = JSON.parse(savedJson);
      const li: EngagementRuleConfig | undefined = parsed?.LINKEDIN;
      if (li) {
        if (li.autoLike !== undefined) {
          autoLike = Boolean(li.autoLike);
        }
        if (
          li.autoComment !== false &&
          li.commentStrategy === 'CUSTOM_TEMPLATE' &&
          typeof li.firstCommentTemplate === 'string' &&
          li.firstCommentTemplate.trim()
        ) {
          studioComment = li.firstCommentTemplate.trim();
        }
      }
    } catch {
      // Ignore malformed localStorage JSON
    }
  }

  const trimmedExplicit = typeof explicitFirstComment === 'string' ? explicitFirstComment.trim() : '';
  return {
    autoLike,
    firstComment: trimmedExplicit || studioComment || undefined,
  };
}
