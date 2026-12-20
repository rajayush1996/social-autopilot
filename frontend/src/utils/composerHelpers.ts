export interface PlaceholderItem {
  id: string;
  name: string;
  value: string;
}

/**
 * Unwrap user placeholders from either Express successResponse ({ data: { placeholders } })
 * wrapped by Axios ({ data: { data: { placeholders } } }) or direct { placeholders } payloads.
 */
export function extractPlaceholdersFromResponse(res: unknown): PlaceholderItem[] {
  const envelope = res as {
    data?: { data?: { placeholders?: PlaceholderItem[] }; placeholders?: PlaceholderItem[] };
  } | null;
  const nested = envelope?.data?.data?.placeholders;
  if (Array.isArray(nested)) return nested;
  const direct = envelope?.data?.placeholders;
  if (Array.isArray(direct)) return direct;
  return [];
}

/**
 * Build a local datetime-local input string (YYYY-MM-DDTHH:mm) for the 17:45 peak slot.
 * Rolls forward to tomorrow if the current time is already at or past 17:45.
 */
export function getNextPeakScheduleValue(now: Date = new Date()): string {
  const target = new Date(now.getTime());
  target.setHours(17, 45, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T17:45`;
}

/**
 * Parse a fetched Post object into prefilled Composer state for ?repurpose=<postId>.
 */
export interface RepurposePostInput {
  id?: string;
  content?: string | null;
  targetPlatforms?: unknown[] | null;
  mediaUrls?: string[] | null;
  mediaType?: string | null;
  tone?: string | null;
}

export function extractRepurposeDraftData(post: RepurposePostInput | null | undefined): {
  topic: string;
  drafts: Record<string, string>;
  platforms: string[];
  mediaUrl: string;
  mediaType: 'IMAGE' | 'VIDEO' | null;
  tone?: string;
} {
  const drafts: Record<string, string> = {};
  let topic = '';
  const rawContent = String(post?.content || '');

  if (rawContent.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawContent) as Record<string, unknown>;
      Object.entries(parsed).forEach(([k, v]) => {
        if (!k.startsWith('_') && typeof v === 'string' && v.trim()) {
          drafts[k.toUpperCase()] = v;
        }
      });
      topic = Object.values(drafts)[0] || '';
    } catch {
      topic = rawContent;
    }
  } else {
    topic = rawContent;
  }

  const platforms = Array.isArray(post?.targetPlatforms)
    ? post.targetPlatforms.map((p: unknown) => String(p).toUpperCase())
    : [];

  if (Object.keys(drafts).length === 0 && topic && platforms.length > 0) {
    platforms.forEach((p: string) => {
      drafts[p] = topic;
    });
  }

  const mediaUrls = Array.isArray(post?.mediaUrls) ? post.mediaUrls : [];
  const mediaUrl = mediaUrls[0] || '';
  const rawMediaType = String(post?.mediaType || '').toUpperCase();
  const mediaType: 'IMAGE' | 'VIDEO' | null =
    rawMediaType === 'VIDEO' ? 'VIDEO' : mediaUrl ? 'IMAGE' : null;

  return {
    topic,
    drafts,
    platforms,
    mediaUrl,
    mediaType,
    ...(post?.tone ? { tone: String(post.tone).toUpperCase() } : {}),
  };
}

/**
 * Compute the next selected platforms for Composer without triggering
 * redundant Redux array allocations when nothing actually changed.
 */
export function computeNextSelectedPlatforms<T extends string>(
  currentSelected: readonly T[] | undefined,
  activePlatforms: readonly T[],
  userAllowed: readonly T[]
): { changed: boolean; nextSelected: T[] } {
  const prev = Array.isArray(currentSelected) ? currentSelected : [];
  let nextSelected: T[] = [];

  if (activePlatforms.length > 0) {
    const validSelected = prev.filter(
      (p) => activePlatforms.includes(p) && userAllowed.includes(p)
    );
    nextSelected = validSelected.length > 0 ? validSelected : [...activePlatforms];
  }

  const changed =
    prev.length !== nextSelected.length ||
    nextSelected.some((platform, idx) => prev[idx] !== platform);

  return { changed, nextSelected };
}
