import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findPendingPostForSchedule,
  IMAGE_ENGINE_OPTIONS,
  IMAGE_STYLE_PRESETS,
  IMAGE_ASPECT_OPTIONS,
  resolveInitialStyleConfig,
  resolveInitialImageConfig,
  buildEffectiveVisualPrompt,
} from '../../src/utils/scheduleHelpers.ts';

describe('Schedule Helpers Unit Tests', () => {
  it('findPendingPostForSchedule never selects manual Composer posts or unrelated schedules', () => {
    const posts: Parameters<typeof findPendingPostForSchedule>[0] = [
      { id: 'post-manual', status: 'SCHEDULED', aiPrompt: 'Write about product launch' },
      { id: 'post-morning', status: 'SCHEDULED', aiPrompt: 'Scheduled Dispatcher: Morning Rule - SaaS tips' },
      { id: 'post-evening-pub', status: 'PUBLISHED', aiPrompt: 'Scheduled Dispatcher: Evening Rule - AI' },
    ];

    assert.strictEqual(findPendingPostForSchedule(posts, 'Evening Rule'), undefined);
    assert.strictEqual(findPendingPostForSchedule(posts, 'Morning Rule')?.id, 'post-morning');
  });

  it('exposes image engine, visual style, and aspect ratio presets and resolves persisted config', () => {
    assert.strictEqual(IMAGE_ENGINE_OPTIONS.length, 3);
    assert.ok(IMAGE_ENGINE_OPTIONS.some((e) => e.id === 'BRANDED_CARD'));
    assert.ok(IMAGE_STYLE_PRESETS.some((s) => s.id === '3D_SAAS'));
    assert.strictEqual(IMAGE_ASPECT_OPTIONS.length, 3);

    assert.deepStrictEqual(resolveInitialStyleConfig(undefined), {
      formatStyle: 'DYNAMIC_AUTO',
      contentLength: 'BALANCED',
      emojiDensity: 'LOW',
      hashtagCount: 'NONE',
    });

    assert.deepStrictEqual(
      resolveInitialImageConfig({
        engine: 'BRANDED_CARD',
        visualStyle: 'MINIMAL_LIGHT',
        aspectRatio: '16:9',
        customVisualPrompt: 'Clean daylight SaaS hero card',
        renderTypography: false,
      }),
      {
        engine: 'BRANDED_CARD',
        visualStyle: 'MINIMAL_LIGHT',
        aspectRatio: '16:9',
        customVisualPrompt: 'Clean daylight SaaS hero card',
        renderTypography: false,
      }
    );

    assert.strictEqual(
      buildEffectiveVisualPrompt('### Why this prompt works\nCursor AI guide', '', '3D_SAAS'),
      'Why this prompt works Cursor AI guide'
    );
    assert.strictEqual(
      buildEffectiveVisualPrompt('', 'Custom 3D terminal visual', 'STUDIO_DARK'),
      'Custom 3D terminal visual'
    );
  });
});
