import type { Post } from '@/lib/api';

/**
 * Find an existing scheduled post belonging specifically to the given AutomationSchedule name
 * so running one schedule never overwrites manual Composer posts or another schedule's post.
 */
export function findPendingPostForSchedule(
  posts: Array<Pick<Post, 'id' | 'status'> & { aiPrompt?: string | null }>,
  scheduleName: string
): (Pick<Post, 'id' | 'status'> & { aiPrompt?: string | null }) | undefined {
  const prefix = `Scheduled Dispatcher: ${scheduleName}`;
  return posts.find(
    (p) =>
      p.status === 'SCHEDULED' &&
      typeof p.aiPrompt === 'string' &&
      (p.aiPrompt === prefix || p.aiPrompt.startsWith(`${prefix} -`) || p.aiPrompt.startsWith(`${prefix} `))
  );
}
