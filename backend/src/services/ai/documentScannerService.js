import '../../utils/pdfRuntimePolyfill.js';
import { ensurePdfJsRuntimePolyfills } from '../../utils/pdfRuntimePolyfill.js';
import crypto from 'crypto';
import path from 'path';
import OpenAI from 'openai';
import sharp from 'sharp';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import { extractText } from 'unpdf';
import config from '../../config/env.js';
import CacheService from '../cacheService.js';
import { CACHE_KEYS, TTL } from '../../config/cacheKeys.js';
import { ApiError } from '../../utils/ApiError.js';
import logger from '../../utils/logger.js';

export const SCANNER_LIMITS = Object.freeze({
  MAX_FILES: 5,
  MAX_FILE_BYTES: 20 * 1024 * 1024,
  MAX_EXTRACTED_CHARS_PER_DOC: 18000,
  MAX_VISION_IMAGE_WIDTH: 1200,
  MAX_SCAN_TIMEOUT_MS: 25000,
});

const SUPPORTED_EXT_MAP = Object.freeze({
  '.pdf': 'PDF',
  '.docx': 'DOCX',
  '.doc': 'DOCX',
  '.pptx': 'PPTX',
  '.ppt': 'PPTX',
  '.png': 'IMAGE',
  '.jpg': 'IMAGE',
  '.jpeg': 'IMAGE',
  '.webp': 'IMAGE',
  '.txt': 'TEXT',
  '.md': 'TEXT',
  '.csv': 'TEXT',
});

const BLOCKED_MIMES = new Set([
  'image/svg+xml',
  'text/html',
  'application/javascript',
  'application/x-msdownload',
  'application/x-sh',
]);

let cachedOpenAIClient = null;

function getOpenAIClient() {
  if (process.env.NODE_ENV === 'test') return null;
  if (config.openai?.apiKey && !config.openai.apiKey.includes('mock')) {
    if (!cachedOpenAIClient) {
      cachedOpenAIClient = new OpenAI({ apiKey: config.openai.apiKey, timeout: 15000 });
    }
    return cachedOpenAIClient;
  }
  return null;
}

export function computeFileHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function unescapeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function hasZipSignature(buffer) {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
}

function hasPdfSignature(buffer) {
  return buffer.slice(0, 5).toString('ascii') === '%PDF-';
}

function hasImageSignature(buffer, ext) {
  if (!buffer || buffer.length < 12) return false;
  if (ext === '.png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === '.webp') {
    return buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

/**
 * Validate uploaded scanner file against supported multi-format allowlist & magic bytes.
 */
export function validateScannerFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw ApiError.badRequest('Empty or missing document buffer.');
  }

  if (file.buffer.length > SCANNER_LIMITS.MAX_FILE_BYTES) {
    throw ApiError.badRequest(`"${file.originalname}" exceeds the 20MB per-file scanner limit.`);
  }

  const normalizedMime = String(file.mimetype || '').toLowerCase().trim();
  if (BLOCKED_MIMES.has(normalizedMime)) {
    throw ApiError.badRequest(`Unsupported or unsafe file type for "${file.originalname}".`);
  }

  const ext = path.extname(String(file.originalname || '')).toLowerCase();
  const format = SUPPORTED_EXT_MAP[ext];
  if (!format) {
    throw ApiError.badRequest(
      `Unsupported format "${ext || file.mimetype}". Accepted: PDF, DOCX/DOC, PPTX/PPT, PNG/JPG/WEBP, TXT/MD/CSV.`
    );
  }

  if (format === 'PDF' && !hasPdfSignature(file.buffer)) {
    throw ApiError.badRequest(`"${file.originalname}" is not a valid PDF document.`);
  }
  if (format === 'IMAGE' && !hasImageSignature(file.buffer, ext)) {
    throw ApiError.badRequest(`"${file.originalname}" is not a valid image file.`);
  }
  if ((ext === '.docx' || ext === '.pptx') && !hasZipSignature(file.buffer)) {
    throw ApiError.badRequest(`"${file.originalname}" is not a valid ${ext.toUpperCase()} archive.`);
  }

  return { format, ext };
}

/**
 * Extract slide text and speaker notes from PPTX XML entries using pure-JS JSZip.
 */
export async function extractTextFromPptxBuffer(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/\d+/)?.[0] || '0', 10);
      const numB = parseInt(b.match(/\d+/)?.[0] || '0', 10);
      return numA - numB;
    });

  const sections = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const slideNum = slidePath.match(/\d+/)?.[0] || String(i + 1);
    const xml = await zip.files[slidePath].async('string');
    const slideRuns = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi)]
      .map((m) => unescapeXmlEntities(m[1]).trim())
      .filter(Boolean);

    const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    let noteText = '';
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async('string');
      noteText = [...notesXml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi)]
        .map((m) => unescapeXmlEntities(m[1]).trim())
        .filter((t) => t && !/^\d+$/.test(t))
        .join(' ');
    }

    const slideLine = slideRuns.join(' ');
    if (slideLine || noteText) {
      sections.push(
        `[Slide ${slideNum}] ${slideLine}${noteText ? `\n[Speaker Notes ${slideNum}] ${noteText}` : ''}`
      );
    }
  }

  return {
    text: sections.join('\n\n').slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC),
    unitCount: slidePaths.length,
    unitLabel: 'slides',
  };
}

async function extractTextFromDocxBuffer(buffer, ext) {
  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer });
    const text = String(result.value || '').trim();
    const estPages = Math.max(1, Math.ceil(text.length / 2200));
    return {
      text: text.slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC),
      unitCount: estPages,
      unitLabel: 'sections',
    };
  }

  // Graceful legacy .doc text extraction fallback (printable ASCII/UTF-8 clusters)
  const raw = buffer
    .toString('utf8')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return {
    text: raw.slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC),
    unitCount: 1,
    unitLabel: 'document',
  };
}

export async function extractTextFromPdfBuffer(buffer) {
  ensurePdfJsRuntimePolyfills();
  const uint8 = new Uint8Array(buffer);
  const { totalPages, text: pages } = await extractText(uint8, { mergePages: false });
  const pageList = Array.isArray(pages) ? pages : [String(pages || '')];

  // Smart sampling when PDF is very long: prioritize front/summary, middle, and conclusion
  let selectedPages = pageList.map((t, idx) => ({ pageNum: idx + 1, content: String(t || '').trim() }));
  if (selectedPages.length > 24) {
    const first = selectedPages.slice(0, 12);
    const step = Math.max(2, Math.floor((selectedPages.length - 16) / 6));
    const middle = [];
    for (let i = 12; i < selectedPages.length - 4 && middle.length < 6; i += step) {
      middle.push(selectedPages[i]);
    }
    const last = selectedPages.slice(-4);
    selectedPages = [...first, ...middle, ...last];
  }

  const combined = selectedPages
    .filter((p) => p.content.length > 0)
    .map((p) => `[Page ${p.pageNum}] ${p.content}`)
    .join('\n\n')
    .slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC);

  return {
    text: combined,
    unitCount: totalPages || pageList.length || 1,
    unitLabel: 'pages',
  };
}

async function extractTextFromImageBuffer({ buffer, originalname, openai }) {
  const optimizedBuffer = await sharp(buffer)
    .resize({ width: SCANNER_LIMITS.MAX_VISION_IMAGE_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  if (openai) {
    try {
      const base64 = optimizedBuffer.toString('base64');
      const res = await openai.chat.completions.create({
        model: config.openai.model || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Extract all readable text, chart figures, UI labels, metrics, and core visual value proposition concisely in plain text.',
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: `Analyze uploaded image "${originalname}" for social campaign planning:` },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}`, detail: 'low' } },
            ],
          },
        ],
        max_tokens: 450,
        temperature: 0.2,
      });

      const visionText = res.choices[0]?.message?.content?.trim();
      if (visionText) {
        return {
          text: `[Image: ${originalname}] ${visionText}`.slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC),
          unitCount: 1,
          unitLabel: 'image',
        };
      }
    } catch (err) {
      logger.warn(`[DocumentScanner] Vision OCR fallback for ${originalname}: ${err.message}`);
    }
  }

  const baseName = path.basename(originalname || 'screenshot', path.extname(originalname || ''));
  return {
    text: `[Visual Asset: ${baseName}] Product screenshot / graphic asset attached (${Math.round(optimizedBuffer.length / 1024)}KB optimized).`,
    unitCount: 1,
    unitLabel: 'image',
  };
}

async function extractTextFromPlainBuffer(buffer, ext) {
  const raw = buffer.toString('utf8').trim();
  if (ext === '.csv') {
    const lines = raw.split(/\r?\n/).filter(Boolean).slice(0, 60);
    return {
      text: lines.join('\n').slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC),
      unitCount: lines.length,
      unitLabel: 'rows',
    };
  }
  return {
    text: raw.slice(0, SCANNER_LIMITS.MAX_EXTRACTED_CHARS_PER_DOC),
    unitCount: Math.max(1, raw.split(/\r?\n/).length),
    unitLabel: 'lines',
  };
}

/**
 * Extract typed Knowledge Atoms cleanly without AI hallucination (fast deterministic fallback).
 */
export function buildDeterministicKnowledgeAtoms({ docName, format, text }) {
  const cleanSentences = String(text || '')
    .replace(/\[(?:Slide|Page|Speaker Notes)\s*\d+\]/g, '')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24 && s.length <= 280);

  const unique = Array.from(new Set(cleanSentences)).slice(0, 8);

  return unique.map((fact, idx) => {
    let type = 'PRODUCT_DETAIL';
    if (/\d+%|\d+x|\$\d+|\bms\b|\bhours?\b|\bdays?\b/i.test(fact)) type = 'PROOF_STAT';
    else if (/problem|slow|manual|friction|fail|pain|hard|waste|struggl/i.test(fact)) type = 'PAIN';
    else if (/how it works|architecture|step|engine|pipeline|workflow|automate/i.test(fact)) type = 'MECHANISM';
    else if (/customer|case study|team|client|helped|built for/i.test(fact)) type = 'CASE_STUDY';

    return {
      id: `atom_${computeFileHash(Buffer.from(`${docName}:${idx}:${fact}`)).slice(0, 10)}`,
      type,
      fact,
      source: docName,
      format,
    };
  });
}

async function extractKnowledgeAtomsMap({ docName, format, text, openai }) {
  if (!text || text.trim().length < 20) return [];
  if (!openai) {
    return buildDeterministicKnowledgeAtoms({ docName, format, text });
  }

  try {
    const res = await openai.chat.completions.create({
      model: config.openai.model || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.25,
      max_tokens: 700,
      messages: [
        {
          role: 'system',
          content: `Extract 5 to 8 concrete, verifiable Knowledge Atoms from the document text strictly as JSON:
{
  "atoms": [
    { "type": "PAIN | MECHANISM | PROOF_STAT | CASE_STUDY | PRODUCT_DETAIL | CTA", "fact": "One sharp factual takeaway preserving exact numbers/terms." }
  ]
}
Never invent statistics or features not present in the source text.`,
        },
        {
          role: 'user',
          content: `Document (${docName}, ${format}):\n${text.slice(0, 9000)}`,
        },
      ],
    });

    const parsed = JSON.parse(res.choices[0]?.message?.content || '{}');
    const atoms = Array.isArray(parsed.atoms) ? parsed.atoms : [];
    if (atoms.length > 0) {
      return atoms.slice(0, 8).map((a, idx) => ({
        id: `atom_${computeFileHash(Buffer.from(`${docName}:${idx}:${a.fact}`)).slice(0, 10)}`,
        type: String(a.type || 'PRODUCT_DETAIL').toUpperCase(),
        fact: String(a.fact || '').trim(),
        source: docName,
        format,
      }));
    }
  } catch (err) {
    logger.warn(`[DocumentScanner] Map atom extraction fallback for ${docName}: ${err.message}`);
  }

  return buildDeterministicKnowledgeAtoms({ docName, format, text });
}

function buildDeterministicJourneyOptions({ prompt, documents, knowledgeAtoms }) {
  const docSummary = documents.map((d) => d.name).join(', ') || 'uploaded materials';
  const focusLabel = (prompt || '').trim().slice(0, 90) || documents[0]?.name || 'your core product journey';

  const pickFacts = (types, fallbackSliceStart = 0) => {
    const matched = knowledgeAtoms.filter((a) => types.includes(a.type)).map((a) => a.fact);
    if (matched.length > 0) return matched.slice(0, 3);
    return knowledgeAtoms.slice(fallbackSliceStart, fallbackSliceStart + 3).map((a) => a.fact);
  };

  const painFacts = pickFacts(['PAIN'], 0);
  const mechFacts = pickFacts(['MECHANISM', 'PRODUCT_DETAIL'], 2);
  const proofFacts = pickFacts(['PROOF_STAT', 'CASE_STUDY'], 4);

  return [
    {
      id: 'journey_conversion_arc',
      badge: 'Recommended • Narrative Conversion Arc',
      title: 'Problem → Architecture → Proof → Rollout',
      summary: `Guides readers day by day from the real bottleneck in ${docSummary} to how your solution works, backed by proof before asking for action.`,
      totalDays: 12,
      recommended: true,
      phases: [
        {
          id: 'phase_1',
          name: 'Phase 1: The Hidden Bottleneck',
          goal: `Expose the daily friction and cost around ${focusLabel} using real pain insights without pitching yet.`,
          days: 3,
          toneHint: 'STORYTELLING',
          preferredFormat: 'PARAGRAPHS',
          sourceHighlights: painFacts,
          completedTopics: [],
        },
        {
          id: 'phase_2',
          name: 'Phase 2: Under the Hood',
          goal: `Walk step-by-step through the exact mechanics, architecture, and workflow trade-offs extracted from ${docSummary}.`,
          days: 4,
          toneHint: 'PROFESSIONAL',
          preferredFormat: 'BULLETS',
          sourceHighlights: mechFacts,
          completedTopics: [],
        },
        {
          id: 'phase_3',
          name: 'Phase 3: Proof & Real Benchmarks',
          goal: 'Share real outcomes, benchmarks, or customer examples that validate the mechanism.',
          days: 3,
          toneHint: 'ENGAGING',
          preferredFormat: 'PARAGRAPHS',
          sourceHighlights: proofFacts,
          completedTopics: [],
        },
        {
          id: 'phase_4',
          name: 'Phase 4: Direct Invitation & CTA',
          goal: 'Invite early adopters or decision-makers into a low-friction trial or conversation.',
          days: 2,
          toneHint: 'PROMOTIONAL',
          preferredFormat: 'ONE_LINERS',
          sourceHighlights: knowledgeAtoms.slice(0, 2).map((a) => a.fact),
          completedTopics: [],
        },
      ],
    },
    {
      id: 'journey_build_public',
      badge: 'Founder Voice • Build-in-Public Series',
      title: 'Behind-the-Scenes Engineering & Decisions',
      summary: 'High-trust founder diary breaking down real product decisions, mistakes fixed, and practical lessons across the uploaded docs.',
      totalDays: 10,
      recommended: false,
      phases: [
        {
          id: 'phase_1',
          name: 'Phase 1: What Broke First',
          goal: `Candid founder reflection on why existing approaches fail around ${focusLabel}.`,
          days: 3,
          toneHint: 'CASUAL',
          preferredFormat: 'PARAGRAPHS',
          sourceHighlights: painFacts,
          completedTopics: [],
        },
        {
          id: 'phase_2',
          name: 'Phase 2: How We Rebuilt It',
          goal: 'Reveal specific engineering or design shifts grounded directly in your deck/docs.',
          days: 4,
          toneHint: 'STORYTELLING',
          preferredFormat: 'PARAGRAPHS',
          sourceHighlights: mechFacts,
          completedTopics: [],
        },
        {
          id: 'phase_3',
          name: 'Phase 3: Live Results & Next Steps',
          goal: 'Show measurable before/after metrics and open up feedback from peers.',
          days: 3,
          toneHint: 'ENGAGING',
          preferredFormat: 'BULLETS',
          sourceHighlights: proofFacts,
          completedTopics: [],
        },
      ],
    },
    {
      id: 'journey_objection_teardown',
      badge: 'Authority • Myth vs Reality Deep Dive',
      title: 'Buyer Objections & Category Authority',
      summary: 'Challenges industry myths one day at a time and resolves real buyer questions from your technical docs.',
      totalDays: 9,
      recommended: false,
      phases: [
        {
          id: 'phase_1',
          name: 'Phase 1: Common Myths',
          goal: `Challenge widely accepted habits slowing teams down on ${focusLabel}.`,
          days: 3,
          toneHint: 'ENGAGING',
          preferredFormat: 'ONE_LINERS',
          sourceHighlights: painFacts,
          completedTopics: [],
        },
        {
          id: 'phase_2',
          name: 'Phase 2: Framework & Proof',
          goal: 'Present concrete frameworks and benchmarks that answer skeptical questions.',
          days: 3,
          toneHint: 'PROFESSIONAL',
          preferredFormat: 'BULLETS',
          sourceHighlights: mechFacts.concat(proofFacts).slice(0, 3),
          completedTopics: [],
        },
        {
          id: 'phase_3',
          name: 'Phase 3: Practical Rollout Checklist',
          goal: 'Give buyers an actionable step-by-step path to adopt safely.',
          days: 3,
          toneHint: 'PROFESSIONAL',
          preferredFormat: 'PARAGRAPHS',
          sourceHighlights: proofFacts,
          completedTopics: [],
        },
      ],
    },
  ];
}

async function synthesizeJourneyOptionsReduce({ prompt, documents, knowledgeAtoms, openai }) {
  const fallbackOptions = buildDeterministicJourneyOptions({ prompt, documents, knowledgeAtoms });
  if (!openai || knowledgeAtoms.length === 0) {
    return { contradictions: [], journeyOptions: fallbackOptions };
  }

  try {
    const condensedAtoms = knowledgeAtoms
      .slice(0, 24)
      .map((a, i) => `[${i + 1}] (${a.type} | ${a.source}) ${a.fact}`)
      .join('\n');

    const res = await openai.chat.completions.create({
      model: config.openai.model || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.5,
      max_tokens: 1300,
      messages: [
        {
          role: 'system',
          content: `You are OmniBrain's Multi-Phase Social Campaign Strategist.
Given extracted facts from a user's uploaded multi-format files (PDFs, PPT decks, Word docs, screenshots) and their topic prompt, design 3 distinct multi-phase daily posting journey options so every day's draft advances a coherent story (before human approval).
Return strict JSON:
{
  "contradictions": ["Short alert if two docs state conflicting numbers, otherwise empty array"],
  "journeyOptions": [
    {
      "id": "journey_option_1",
      "badge": "Short category badge",
      "title": "Compelling 4-7 word arc title",
      "summary": "1-2 sentence strategy explanation",
      "totalDays": 12,
      "recommended": true,
      "phases": [
        {
          "id": "phase_1",
          "name": "Phase 1: Specific Name",
          "goal": "Concrete daily posting objective anchored to uploaded facts",
          "days": 3,
          "toneHint": "STORYTELLING | PROFESSIONAL | ENGAGING | CASUAL | PROMOTIONAL",
          "preferredFormat": "PARAGRAPHS | BULLETS | ONE_LINERS | CAROUSEL",
          "sourceHighlights": ["exact relevant atom text 1", "exact relevant atom text 2"]
        }
      ]
    }
  ]
}
Ensure 3 journeyOptions, each with 3 to 4 phases (totalDays 9 to 15).`,
        },
        {
          role: 'user',
          content: `User Context Prompt: "${prompt || 'Product and expertise campaign'}"\n\nDocuments Scanned: ${documents.map((d) => `${d.name} (${d.format})`).join(', ')}\n\nVerified Knowledge Atoms:\n${condensedAtoms}`,
        },
      ],
    });

    const parsed = JSON.parse(res.choices[0]?.message?.content || '{}');
    const options = Array.isArray(parsed.journeyOptions) ? parsed.journeyOptions : [];
    if (options.length >= 2) {
      return {
        contradictions: Array.isArray(parsed.contradictions) ? parsed.contradictions : [],
        journeyOptions: options.slice(0, 3).map((opt, oIdx) => ({
          id: opt.id || `journey_option_${oIdx + 1}`,
          badge: opt.badge || (oIdx === 0 ? 'Recommended Strategy' : 'Alternative Arc'),
          title: opt.title || `Journey Plan ${oIdx + 1}`,
          summary: opt.summary || '',
          totalDays: Number(opt.totalDays) || (opt.phases || []).reduce((acc, p) => acc + (Number(p.days) || 3), 0),
          recommended: Boolean(opt.recommended ?? oIdx === 0),
          phases: (Array.isArray(opt.phases) ? opt.phases : []).map((p, pIdx) => ({
            id: p.id || `phase_${pIdx + 1}`,
            name: p.name || `Phase ${pIdx + 1}`,
            goal: p.goal || '',
            days: Math.max(1, Math.min(14, Number(p.days) || 3)),
            toneHint: String(p.toneHint || 'ENGAGING').toUpperCase(),
            preferredFormat: String(p.preferredFormat || 'PARAGRAPHS').toUpperCase(),
            sourceHighlights: Array.isArray(p.sourceHighlights) ? p.sourceHighlights.slice(0, 4) : [],
            completedTopics: [],
          })),
        })),
      };
    }
  } catch (err) {
    logger.warn(`[DocumentScanner] Reduce journey synthesis fallback: ${err.message}`);
  }

  return { contradictions: [], journeyOptions: fallbackOptions };
}

/**
 * Scan multiple mixed-format files concurrently with SHA-256 caching and
 * synthesize 3 selectable phase-by-phase journey blueprints.
 */
export async function scanDocuments({ files = [], prompt = '', userId = null, onProgress = null }) {
  const startedAt = Date.now();
  if (!Array.isArray(files) || files.length === 0) {
    throw ApiError.badRequest('Upload at least one document (PDF, DOCX, PPTX, Image, TXT, or CSV) to scan.');
  }
  if (files.length > SCANNER_LIMITS.MAX_FILES) {
    throw ApiError.badRequest(`You can scan up to ${SCANNER_LIMITS.MAX_FILES} files per batch for fast synthesis.`);
  }

  const validated = files.map((file) => ({
    file,
    ...validateScannerFile(file),
    sha256: computeFileHash(file.buffer),
  }));

  const openai = getOpenAIClient();
  let cacheHits = 0;

  if (typeof onProgress === 'function') {
    onProgress({ stage: 'EXTRACTING', message: `Scanning ${validated.length} file(s) in parallel...`, progress: 25 });
  }

  // Parallel Map Stage across all files
  const docResults = await Promise.all(
    validated.map(async ({ file, format, ext, sha256 }) => {
      const cacheKey = CACHE_KEYS.SCANNER_FILE(sha256);
      const cached = await CacheService.get(cacheKey);
      if (cached && Array.isArray(cached.atoms)) {
        cacheHits += 1;
        return {
          name: file.originalname,
          format,
          sizeBytes: file.buffer.length,
          sha256,
          cached: true,
          unitCount: cached.unitCount || 1,
          unitLabel: cached.unitLabel || 'units',
          excerpt: cached.excerpt || '',
          atoms: cached.atoms,
        };
      }

      let extracted;
      if (format === 'PDF') extracted = await extractTextFromPdfBuffer(file.buffer);
      else if (format === 'PPTX') extracted = await extractTextFromPptxBuffer(file.buffer);
      else if (format === 'DOCX') extracted = await extractTextFromDocxBuffer(file.buffer, ext);
      else if (format === 'IMAGE') extracted = await extractTextFromImageBuffer({ buffer: file.buffer, originalname: file.originalname, openai });
      else extracted = await extractTextFromPlainBuffer(file.buffer, ext);

      const atoms = await extractKnowledgeAtomsMap({
        docName: file.originalname,
        format,
        text: extracted.text,
        openai,
      });

      const excerpt = String(extracted.text || '').slice(0, 320);
      await CacheService.set(
        cacheKey,
        { unitCount: extracted.unitCount, unitLabel: extracted.unitLabel, excerpt, atoms },
        TTL.WEEK
      );

      return {
        name: file.originalname,
        format,
        sizeBytes: file.buffer.length,
        sha256,
        cached: false,
        unitCount: extracted.unitCount,
        unitLabel: extracted.unitLabel,
        excerpt,
        atoms,
      };
    })
  );

  const knowledgeAtoms = docResults.flatMap((d) => d.atoms);

  if (typeof onProgress === 'function') {
    onProgress({ stage: 'SYNTHESIZING', message: 'Designing multi-phase journey options...', progress: 75 });
  }

  const { contradictions, journeyOptions } = await synthesizeJourneyOptionsReduce({
    prompt,
    documents: docResults,
    knowledgeAtoms,
    openai,
  });

  const timingsMs = Date.now() - startedAt;
  logger.info(
    `[OmniBrain Scanner] Scanned ${docResults.length} doc(s) (${knowledgeAtoms.length} atoms, ${cacheHits} cache hits) for user ${userId || 'anon'} in ${timingsMs}ms`
  );

  return {
    success: true,
    documents: docResults.map(({ atoms, ...docMeta }) => ({
      ...docMeta,
      atomCount: atoms.length,
    })),
    knowledgeAtoms,
    contradictions,
    journeyOptions,
    cacheHits,
    timingsMs,
  };
}

export const DocumentScannerService = {
  validateScannerFile,
  computeFileHash,
  extractTextFromPdfBuffer,
  extractTextFromPptxBuffer,
  buildDeterministicKnowledgeAtoms,
  scanDocuments,
  SCANNER_LIMITS,
};

export default DocumentScannerService;
