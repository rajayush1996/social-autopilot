export interface UploadMediaResultLike {
  mediaType?: string | null;
  type?: string | null;
  fileUrl?: string | null;
  url?: string | null;
}

/**
 * Determine whether an uploaded asset is a VIDEO or IMAGE without ternary/operator-precedence bugs.
 */
export function resolveUploadedMediaType(uploadRes?: UploadMediaResultLike | null): 'IMAGE' | 'VIDEO' {
  const explicitType = String(uploadRes?.mediaType || '').toUpperCase();
  if (explicitType === 'VIDEO') return 'VIDEO';
  if (explicitType === 'IMAGE') return 'IMAGE';

  const mimeOrKind = String(uploadRes?.type || '').toLowerCase();
  if (mimeOrKind === 'video' || mimeOrKind.startsWith('video/')) {
    return 'VIDEO';
  }

  const candidateUrl = String(uploadRes?.fileUrl || uploadRes?.url || '').toLowerCase();
  if (
    candidateUrl.endsWith('.mp4') ||
    candidateUrl.endsWith('.mov') ||
    candidateUrl.endsWith('.webm') ||
    candidateUrl.includes('/videos/')
  ) {
    return 'VIDEO';
  }

  return 'IMAGE';
}

/**
 * Determine whether the card secondary button should hard-delete a post instead of cancelling a scheduled slot.
 */
export function shouldDeleteInsteadOfCancel(status?: string | null): boolean {
  return String(status || '').toUpperCase() !== 'SCHEDULED';
}

export interface ReadablePromptInfo {
  hasPrompt: boolean;
  scheduleName: string | null;
  cleanPrompt: string;
  previewSnippet: string;
}

/**
 * Extract the human-readable generation prompt from a post's saved `aiPrompt`,
 * stripping internal worker directives (`AutoLike:true`, `FirstComment:...`, `Scheduled Dispatcher:...`).
 */
export function extractReadablePromptInfo(aiPrompt?: string | null): ReadablePromptInfo {
  if (!aiPrompt || typeof aiPrompt !== 'string') {
    return { hasPrompt: false, scheduleName: null, cleanPrompt: '', previewSnippet: '' };
  }

  let working = aiPrompt.trim();
  let scheduleName: string | null = null;

  const schedMatch = working.match(/^Scheduled Dispatcher:\s*([^-\n]+?)\s*-\s*([\s\S]*)$/i);
  if (schedMatch) {
    scheduleName = schedMatch[1].trim() || null;
    working = schedMatch[2].trim();
  } else if (/^Scheduled Dispatcher:\s*/i.test(working)) {
    scheduleName = working.replace(/^Scheduled Dispatcher:\s*/i, '').trim() || null;
    working = '';
  }

  // Remove internal worker engagement flags appended on manual/scheduled posts
  working = working.replace(/FirstComment:\s*[\s\S]*?(?=\s+AutoLike:|$)/gi, '').trim();
  working = working.replace(/\bAutoLike\s*:\s*(?:true|false)\b/gi, '').trim();
  working = working.replace(/^Manual Input$/i, '').trim();

  if (!working && !scheduleName) {
    return { hasPrompt: false, scheduleName: null, cleanPrompt: '', previewSnippet: '' };
  }

  const displayPrompt = working || `Auto-Pilot rule "${scheduleName}"`;
  const singleLine = displayPrompt.replace(/\s+/g, ' ').trim();
  const previewSnippet = singleLine.length > 68 ? `${singleLine.slice(0, 68)}…` : singleLine;

  return {
    hasPrompt: true,
    scheduleName,
    cleanPrompt: displayPrompt,
    previewSnippet,
  };
}
