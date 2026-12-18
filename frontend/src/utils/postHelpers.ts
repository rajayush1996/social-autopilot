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
