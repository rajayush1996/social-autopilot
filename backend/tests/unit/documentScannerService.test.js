import { describe, it } from 'node:test';
import assert from 'node:assert';
import JSZip from 'jszip';
import sharp from 'sharp';
import DocumentScannerService, {
  validateScannerFile,
  extractTextFromPdfBuffer,
  extractTextFromPptxBuffer,
  scanDocuments,
} from '../../src/services/ai/documentScannerService.js';
import { ensurePdfJsRuntimePolyfills } from '../../src/utils/pdfRuntimePolyfill.js';
import { scanScheduleDocuments } from '../../src/controllers/scheduleController.js';

function buildMinimalPdfBuffer(lineText) {
  const escaped = String(lineText).replace(/([()\\])/g, '\\$1');
  const streamBody = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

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

  it('polyfills ES2025 Iterator and Set.intersection helpers on Node < 22 and extracts real PDF buffers', async () => {
    const iterProto = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
    const origIteratorDesc = Object.getOwnPropertyDescriptor(globalThis, 'Iterator');
    const origIntersectionDesc = Object.getOwnPropertyDescriptor(Set.prototype, 'intersection');
    const helperNames = ['map', 'filter', 'flatMap', 'take', 'drop', 'toArray', 'forEach', 'some', 'every', 'find', 'reduce', 'join'];
    const origHelperDescs = Object.fromEntries(
      helperNames.map((name) => [name, Object.getOwnPropertyDescriptor(iterProto, name)])
    );

    try {
      delete globalThis.Iterator;
      delete Set.prototype.intersection;
      for (const name of helperNames) {
        delete iterProto[name];
      }

      ensurePdfJsRuntimePolyfills();

      assert.ok(globalThis.Iterator && globalThis.Iterator.prototype);
      assert.strictEqual(typeof Iterator.prototype.join, 'function');
      assert.deepStrictEqual(
        new Map([['a', 1], ['b', 2]]).keys().filter((k) => k === 'b').toArray(),
        ['b']
      );
      assert.strictEqual(new Map([['a', 1], ['b', 2]]).values().some((v) => v === 2), true);
      assert.deepStrictEqual(Array.from(new Set(['x', 'y']).intersection(new Set(['y', 'z']))), ['y']);

      const pdfBuffer = buildMinimalPdfBuffer('OmniSync OmniBrain PDF Extraction Verified');
      const extracted = await extractTextFromPdfBuffer(pdfBuffer);

      assert.strictEqual(extracted.unitCount, 1);
      assert.strictEqual(extracted.unitLabel, 'pages');
      assert.ok(extracted.text.includes('OmniSync OmniBrain PDF Extraction Verified'));
    } finally {
      if (origIteratorDesc) Object.defineProperty(globalThis, 'Iterator', origIteratorDesc);
      if (origIntersectionDesc) Object.defineProperty(Set.prototype, 'intersection', origIntersectionDesc);
      for (const name of helperNames) {
        if (origHelperDescs[name]) {
          Object.defineProperty(iterProto, name, origHelperDescs[name]);
        }
      }
    }
  });
});
