import { describe, it } from 'node:test';
import assert from 'node:assert';
import JSZip from 'jszip';
import sharp from 'sharp';
import DocumentScannerService, {
  validateScannerFile,
  extractTextFromPptxBuffer,
  scanDocuments,
} from '../../src/services/ai/documentScannerService.js';
import { scanScheduleDocuments } from '../../src/controllers/scheduleController.js';

async function buildMockPptxBuffer() {
  const zip = new JSZip();
  zip.file(
    'ppt/slides/slide1.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
       <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>OmniSync cuts scheduling turnaround by 75% across multi-account LinkedIn teams.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
     </p:sld>`
  );
  zip.file(
    'ppt/notesSlides/notesSlide1.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
     <p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
       <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Speaker note: Teams waste 6 hours weekly rewriting manual drafts because AI templates feel robotic.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
     </p:notes>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('OmniBrain Multi-Format DocumentScannerService Unit Tests', () => {
  it('validates allowed formats and rejects fake PDFs or unsafe SVG/scripts', async () => {
    assert.throws(
      () =>
        validateScannerFile({
          originalname: 'malicious.svg',
          mimetype: 'image/svg+xml',
          buffer: Buffer.from('<svg></svg>'),
        }),
      /Unsupported or unsafe file type/i
    );

    assert.throws(
      () =>
        validateScannerFile({
          originalname: 'fake.pdf',
          mimetype: 'application/pdf',
          buffer: Buffer.from('not-a-pdf-header'),
        }),
      /not a valid PDF/i
    );

    const validTxt = validateScannerFile({
      originalname: 'notes.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from('OmniBrain uses multi-phase narrative planning for founder posts.'),
    });
    assert.strictEqual(validTxt.format, 'TEXT');
  });

  it('extracts both slide body text and presenter speaker notes from PPTX XML via JSZip', async () => {
    const pptxBuffer = await buildMockPptxBuffer();
    const extracted = await extractTextFromPptxBuffer(pptxBuffer);

    assert.strictEqual(extracted.unitCount, 1);
    assert.strictEqual(extracted.unitLabel, 'slides');
    assert.ok(extracted.text.includes('75%'));
    assert.ok(extracted.text.includes('Speaker note: Teams waste 6 hours weekly'));
  });

  it('scans mixed formats in parallel, returns 3 multi-phase journey options, and hits SHA-256 cache on repeat scans', async () => {
    const pptxBuffer = await buildMockPptxBuffer();
    const pngBuffer = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 37, g: 99, b: 235 } },
    })
      .png()
      .toBuffer();

    const files = [
      {
        originalname: `pitch_${Date.now()}.pptx`,
        mimetype: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        buffer: pptxBuffer,
      },
      {
        originalname: 'dashboard-screenshot.png',
        mimetype: 'image/png',
        buffer: pngBuffer,
      },
      {
        originalname: 'changelog.md',
        mimetype: 'text/markdown',
        buffer: Buffer.from(
          'Phase 1 eliminates silent LINKEDIN_ARTICLE downgrades. Phase 2 introduces contextual multi-account Voice DNA and strict approval emails before publish.'
        ),
      },
    ];

    const firstScan = await scanDocuments({
      files,
      prompt: 'Launch OmniBrain phase campaign',
      userId: 'scanner-test-user',
    });

    assert.strictEqual(firstScan.success, true);
    assert.strictEqual(firstScan.documents.length, 3);
    assert.ok(firstScan.knowledgeAtoms.length >= 2);
    assert.strictEqual(firstScan.journeyOptions.length, 3);
    assert.ok(firstScan.journeyOptions[0].phases.length >= 3);
    assert.strictEqual(firstScan.cacheHits, 0);

    // Repeat scan with identical buffers should hit SHA-256 cache
    const secondScan = await scanDocuments({
      files,
      prompt: 'Launch OmniBrain phase campaign',
      userId: 'scanner-test-user',
    });

    assert.strictEqual(secondScan.cacheHits, 3);
    assert.strictEqual(secondScan.documents.every((d) => d.cached), true);
  });

  it('exposes conservative upload limits', () => {
    assert.strictEqual(DocumentScannerService.SCANNER_LIMITS.MAX_FILES, 5);
  });

  it('scanScheduleDocuments controller returns 200 with synthesized journeyOptions payload', async () => {
    let statusCode = null;
    let body = null;
    const req = {
      user: { id: 'ctrl-test-user' },
      body: { prompt: 'OmniBrain technical rollout journey' },
      files: [
        {
          originalname: 'rollout-notes.txt',
          mimetype: 'text/plain',
          buffer: Buffer.from(
            'Phase 1 introduces human-sounding LinkedIn drafts with Voice DNA samples and zero template hashtags.'
          ),
        },
      ],
    };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        body = payload;
        return this;
      },
    };

    await scanScheduleDocuments(req, res, (err) => {
      if (err) throw err;
    });

    assert.strictEqual(statusCode, 200);
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.data.documents.length, 1);
    assert.strictEqual(body.data.journeyOptions.length, 3);
  });
});
