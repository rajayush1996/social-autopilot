import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveUploadedMediaType,
  shouldDeleteInsteadOfCancel,
  extractReadablePromptInfo,
} from '../../src/utils/postHelpers.ts';

describe('Posts Helpers Unit Tests', () => {
  it('resolveUploadedMediaType returns IMAGE when uploadRes.mediaType is IMAGE (regression for || vs ?: precedence)', () => {
    const res = resolveUploadedMediaType({
      fileUrl: 'https://cdn.example.com/uploads/photo.jpg',
      mediaType: 'IMAGE',
    });
    assert.strictEqual(res, 'IMAGE');
  });

  it('resolveUploadedMediaType returns VIDEO for explicit VIDEO mediaType, video type, or video file URL', () => {
    assert.strictEqual(resolveUploadedMediaType({ mediaType: 'VIDEO', fileUrl: '/uploads/a.png' }), 'VIDEO');
    assert.strictEqual(resolveUploadedMediaType({ type: 'video', fileUrl: '/uploads/a.bin' }), 'VIDEO');
    assert.strictEqual(resolveUploadedMediaType({ fileUrl: 'https://cdn.example.com/reel.mp4' }), 'VIDEO');
    assert.strictEqual(resolveUploadedMediaType({ url: 'https://cdn.example.com/clip.mov' }), 'VIDEO');
  });

  it('shouldDeleteInsteadOfCancel cancels only SCHEDULED posts and deletes all non-scheduled posts', () => {
    assert.strictEqual(shouldDeleteInsteadOfCancel('SCHEDULED'), false);
    assert.strictEqual(shouldDeleteInsteadOfCancel('DRAFT'), true);
    assert.strictEqual(shouldDeleteInsteadOfCancel('FAILED'), true);
    assert.strictEqual(shouldDeleteInsteadOfCancel('PARTIALLY_PUBLISHED'), true);
    assert.strictEqual(shouldDeleteInsteadOfCancel('PUBLISHED'), true);
  });

  it('extractReadablePromptInfo extracts clean prompt and schedule name while stripping internal flags', () => {
    const emptyFlagsOnly = extractReadablePromptInfo('FirstComment:Hi AutoLike:true');
    assert.strictEqual(emptyFlagsOnly.hasPrompt, false);

    const sched = extractReadablePromptInfo(
      'Scheduled Dispatcher: Daily Founder Insights - Share one real engineering trade-off from our API rate limiter migration FirstComment:Check repo AutoLike:true'
    );
    assert.strictEqual(sched.hasPrompt, true);
    assert.strictEqual(sched.scheduleName, 'Daily Founder Insights');
    assert.strictEqual(
      sched.cleanPrompt,
      'Share one real engineering trade-off from our API rate limiter migration'
    );
    assert.ok(sched.previewSnippet.length <= 69);
    assert.ok(sched.previewSnippet.endsWith('…'));
  });
});
