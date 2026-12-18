import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findPendingPostForSchedule } from '../../src/utils/scheduleHelpers.ts';

describe('Schedule Helpers Unit Tests', () => {
  it('findPendingPostForSchedule never selects manual Composer posts or unrelated schedules', () => {
    const posts = [
      { id: 'post-manual', status: 'SCHEDULED', aiPrompt: 'Write about product launch' },
      { id: 'post-morning', status: 'SCHEDULED', aiPrompt: 'Scheduled Dispatcher: Morning Rule - SaaS tips' },
      { id: 'post-evening-pub', status: 'PUBLISHED', aiPrompt: 'Scheduled Dispatcher: Evening Rule - AI' },
    ];

    assert.strictEqual(findPendingPostForSchedule(posts as any, 'Evening Rule'), undefined);
    assert.strictEqual(findPendingPostForSchedule(posts as any, 'Morning Rule')?.id, 'post-morning');
  });
});
