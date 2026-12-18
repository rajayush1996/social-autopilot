import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  validateClientScannerFiles,
  getScannerFormatBadge,
  formatActivePhasePill,
  buildSavedJourneyPayload,
  sanitizeVoiceSamplesList,
  SCANNER_CLIENT_LIMITS,
} from '../../src/utils/omniBrainHelpers.ts';

describe('OmniBrain Frontend Helpers Unit Tests', () => {
  it('validates allowed multi-format extensions and rejects oversized or unsupported files', () => {
    const valid = validateClientScannerFiles([
      { name: 'deck.pptx', size: 1024 * 500 },
      { name: 'architecture.pdf', size: 1024 * 900 },
      { name: 'screenshot.png', size: 1024 * 200 },
    ]);
    assert.strictEqual(valid.valid, true);

    const unsupported = validateClientScannerFiles([{ name: 'script.exe', size: 2048 }]);
    assert.strictEqual(unsupported.valid, false);
    assert.ok(unsupported.error?.includes('unsupported'));

    const tooMany = validateClientScannerFiles(
      Array.from({ length: SCANNER_CLIENT_LIMITS.MAX_FILES + 1 }, (_, i) => ({
        name: `doc_${i}.pdf`,
        size: 1024,
      }))
    );
    assert.strictEqual(tooMany.valid, false);
  });

  it('computes accurate active phase pill label and progress percentage', () => {
    const pill = formatActivePhasePill({
      id: 'journey_1',
      badge: 'Recommended',
      title: 'Problem -> Architecture -> Proof',
      summary: 'Multi-phase journey',
      totalDays: 10,
      currentPhaseIndex: 1,
      currentDayInPhase: 2,
      phases: [
        {
          id: 'p1',
          name: 'Phase 1: Problem',
          goal: 'Hook reader',
          days: 4,
          toneHint: 'STORYTELLING',
          preferredFormat: 'PARAGRAPHS',
          sourceHighlights: [],
        },
        {
          id: 'p2',
          name: 'Phase 2: Under the Hood',
          goal: 'Break down architecture',
          days: 6,
          toneHint: 'PROFESSIONAL',
          preferredFormat: 'BULLETS',
          sourceHighlights: [],
        },
      ],
    });

    assert.ok(pill);
    assert.strictEqual(pill.label, 'Phase 2/2 · Day 2/6');
    assert.strictEqual(pill.phaseTitle, 'Phase 2: Under the Hood');
    assert.strictEqual(pill.progressPct, 60);
  });

  it('builds saved journey payload with source documents and sanitizes Voice DNA samples', () => {
    const badge = getScannerFormatBadge('PPTX');
    assert.strictEqual(badge.label, 'PPTX');

    const payload = buildSavedJourneyPayload(
      {
        id: 'opt_1',
        badge: 'Recommended',
        title: 'Launch Arc',
        summary: 'Narrative rollout',
        totalDays: 6,
        phases: [],
      },
      [
        {
          name: 'PitchDeck.pptx',
          format: 'PPTX',
          sizeBytes: 50000,
          sha256: 'abc123',
          cached: false,
          unitCount: 12,
          unitLabel: 'slides',
          excerpt: '',
          atomCount: 4,
        },
      ]
    );

    assert.strictEqual(payload?.currentPhaseIndex, 0);
    assert.strictEqual(payload?.currentDayInPhase, 1);
    assert.strictEqual(payload?.sourceDocuments?.[0]?.name, 'PitchDeck.pptx');

    const cleanedVoice = sanitizeVoiceSamplesList(['   too short   ', 'This is a real founder LinkedIn post sample from yesterday.', '', '  ']);
    assert.deepStrictEqual(cleanedVoice, ['This is a real founder LinkedIn post sample from yesterday.']);
  });
});
