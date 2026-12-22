export interface JourneyPhase {
  id: string;
  name: string;
  goal: string;
  days: number;
  toneHint: string;
  preferredFormat: string;
  sourceHighlights: string[];
  completedTopics?: string[];
}

export interface JourneyPlanOption {
  id: string;
  badge: string;
  title: string;
  summary: string;
  totalDays: number;
  recommended?: boolean;
  currentPhaseIndex?: number;
  currentDayInPhase?: number;
  sourceDocuments?: Array<{
    name: string;
    format: string;
    unitCount?: number;
    unitLabel?: string;
    sha256?: string;
  }>;
  phases: JourneyPhase[];
}

export interface ScannedDocumentSummary {
  name: string;
  format: 'PDF' | 'DOCX' | 'PPTX' | 'IMAGE' | 'TEXT';
  sizeBytes: number;
  sha256: string;
  cached: boolean;
  unitCount: number;
  unitLabel: string;
  excerpt: string;
  atomCount: number;
}

export interface KnowledgeAtom {
  id: string;
  type: string;
  fact: string;
  source: string;
  format: string;
}

export interface ScanDocumentsResponse {
  success: boolean;
  documents: ScannedDocumentSummary[];
  knowledgeAtoms: KnowledgeAtom[];
  contradictions: string[];
  journeyOptions: JourneyPlanOption[];
  cacheHits: number;
  timingsMs: number;
}

export const SCANNER_CLIENT_LIMITS = {
  MAX_FILES: 5,
  MAX_FILE_BYTES: 20 * 1024 * 1024,
  ALLOWED_EXTENSIONS: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.md', '.csv'],
} as const;

export function validateClientScannerFiles(files: Array<{ name: string; size: number }>): {
  valid: boolean;
  error?: string;
} {
  if (!files || files.length === 0) {
    return { valid: false, error: 'Select at least one document or image to scan.' };
  }
  if (files.length > SCANNER_CLIENT_LIMITS.MAX_FILES) {
    return { valid: false, error: `Maximum ${SCANNER_CLIENT_LIMITS.MAX_FILES} files can be scanned per batch.` };
  }

  for (const f of files) {
    const lowerName = String(f.name || '').toLowerCase();
    const dotIdx = lowerName.lastIndexOf('.');
    const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';
    if (!(SCANNER_CLIENT_LIMITS.ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
      return {
        valid: false,
        error: `"${f.name}" is unsupported. Allowed: PDF, DOCX/DOC, PPTX/PPT, PNG/JPG/WEBP, TXT/MD/CSV.`,
      };
    }
    if (f.size <= 0) {
      return { valid: false, error: `"${f.name}" is empty.` };
    }
    if (f.size > SCANNER_CLIENT_LIMITS.MAX_FILE_BYTES) {
      return { valid: false, error: `"${f.name}" exceeds the 20MB limit.` };
    }
  }

  return { valid: true };
}

export function getScannerFormatBadge(format: string): {
  label: string;
  chipClass: string;
} {
  switch (String(format || '').toUpperCase()) {
    case 'PDF':
      return { label: 'PDF', chipClass: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' };
    case 'PPTX':
    case 'PPT':
      return { label: 'PPTX', chipClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' };
    case 'DOCX':
    case 'DOC':
      return { label: 'DOCX', chipClass: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20' };
    case 'IMAGE':
      return { label: 'IMG', chipClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' };
    default:
      return { label: 'TXT', chipClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20' };
  }
}

export function formatActivePhasePill(journeyPlan?: JourneyPlanOption | null): {
  label: string;
  phaseTitle: string;
  progressPct: number;
} | null {
  if (!journeyPlan || !Array.isArray(journeyPlan.phases) || journeyPlan.phases.length === 0) {
    return null;
  }

  const totalPhases = journeyPlan.phases.length;
  const phaseIdx = Math.max(0, Math.min(totalPhases - 1, Number(journeyPlan.currentPhaseIndex) || 0));
  const activePhase = journeyPlan.phases[phaseIdx];
  const dayInPhase = Math.max(1, Math.min(activePhase.days || 1, Number(journeyPlan.currentDayInPhase) || 1));

  const elapsedDaysBefore = journeyPlan.phases
    .slice(0, phaseIdx)
    .reduce((sum, p) => sum + (Number(p.days) || 1), 0);
  const totalDays = Math.max(1, journeyPlan.phases.reduce((sum, p) => sum + (Number(p.days) || 1), 0));
  const progressPct = Math.min(100, Math.round(((elapsedDaysBefore + dayInPhase) / totalDays) * 100));

  return {
    label: `Phase ${phaseIdx + 1}/${totalPhases} · Day ${dayInPhase}/${activePhase.days}`,
    phaseTitle: activePhase.name,
    progressPct,
  };
}

export function buildSavedJourneyPayload(
  option: JourneyPlanOption | null,
  documents: ScannedDocumentSummary[] = []
): JourneyPlanOption | null {
  if (!option) return null;
  const docsMeta =
    documents.length > 0
      ? documents.map((d) => ({
          name: d.name,
          format: d.format,
          unitCount: d.unitCount,
          unitLabel: d.unitLabel,
          sha256: d.sha256,
        }))
      : option.sourceDocuments || [];

  return {
    ...option,
    currentPhaseIndex: option.currentPhaseIndex ?? 0,
    currentDayInPhase: option.currentDayInPhase ?? 1,
    sourceDocuments: docsMeta,
  };
}

export function sanitizeVoiceSamplesList(samples: string[]): string[] {
  return (samples || [])
    .map((s) => String(s || '').trim())
    .filter((s) => s.length >= 15)
    .slice(0, 5);
}

export type ScheduleContentMode = 'NONE' | 'TOPIC_ONLY' | 'JOURNEY_ONLY' | 'BOTH';

/**
 * Evaluates whether a schedule has valid content direction from EITHER
 * manual Topic & Content Instructions OR an OmniBrain Multi-Doc Journey Plan (or both),
 * and derives a grounded preview prompt when Topic Instructions are omitted.
 */
export function resolveScheduleContentSource(params: {
  topicPrompt?: string | null;
  journeyPlan?: JourneyPlanOption | null;
}): {
  hasTopic: boolean;
  hasJourney: boolean;
  hasContentSource: boolean;
  mode: ScheduleContentMode;
  effectivePreviewPrompt: string;
} {
  const trimmedTopic = String(params.topicPrompt || '').trim();
  const plan = params.journeyPlan;
  const phases = plan && Array.isArray(plan.phases) ? plan.phases : [];
  const hasTopic = trimmedTopic.length > 0;
  const hasJourney = phases.length > 0;

  let mode: ScheduleContentMode = 'NONE';
  if (hasTopic && hasJourney) mode = 'BOTH';
  else if (hasTopic) mode = 'TOPIC_ONLY';
  else if (hasJourney) mode = 'JOURNEY_ONLY';

  let journeyPrompt = '';
  if (hasJourney && plan) {
    const phaseIdx = Math.max(0, Math.min(phases.length - 1, Number(plan.currentPhaseIndex) || 0));
    const phase = phases[phaseIdx];
    const highlights = Array.isArray(phase?.sourceHighlights)
      ? phase.sourceHighlights.filter(Boolean).slice(0, 4).join(' | ')
      : '';
    journeyPrompt = [
      `[OmniBrain Journey: ${plan.title}]`,
      phase ? `Phase ${phaseIdx + 1}/${phases.length}: ${phase.name}` : '',
      phase?.goal ? `Goal: ${phase.goal}` : '',
      highlights ? `Key facts: ${highlights}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const effectivePreviewPrompt =
    hasTopic && journeyPrompt
      ? `${trimmedTopic}\n\n${journeyPrompt}`
      : hasTopic
      ? trimmedTopic
      : journeyPrompt || 'Daily business growth updates & AI productivity workflows';

  return {
    hasTopic,
    hasJourney,
    hasContentSource: hasTopic || hasJourney,
    mode,
    effectivePreviewPrompt,
  };
}
