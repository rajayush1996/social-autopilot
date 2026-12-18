'use client';

import React, { useRef, useState } from 'react';
import {
  Brain,
  Upload,
  FileText,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  X,
  Zap,
  AlertTriangle,
  Mic,
  Plus,
  Trash2,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import ApiService from '@/services/apiService';
import { useToast } from '@/context/ToastContext';
import {
  type JourneyPlanOption,
  type ScanDocumentsResponse,
  SCANNER_CLIENT_LIMITS,
  validateClientScannerFiles,
  getScannerFormatBadge,
  formatActivePhasePill,
  buildSavedJourneyPayload,
} from '@/utils/omniBrainHelpers';
import { getErrorMessage } from '@/utils/errorHelpers';

interface OmniBrainJourneyPlannerProps {
  topicPrompt: string;
  selectedJourney: JourneyPlanOption | null;
  onSelectJourney: (plan: JourneyPlanOption | null) => void;
  voiceSamples: string[];
  onVoiceSamplesChange: (samples: string[]) => void;
}

const SCAN_STAGES = [
  'Validating files',
  'Parallel extract & Vision OCR',
  'Indexing facts',
  'Building phase arcs',
];

const PHASE_SEGMENT_COLORS = [
  'bg-[#2563EB]',
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
];

export default function OmniBrainJourneyPlanner({
  topicPrompt,
  selectedJourney,
  onSelectJourney,
  voiceSamples,
  onVoiceSamplesChange,
}: OmniBrainJourneyPlannerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toast = useToast();

  const [isDragging, setIsDragging] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanStageIdx, setScanStageIdx] = useState(0);
  const [scanResult, setScanResult] = useState<ScanDocumentsResponse | null>(null);
  const [expandedOptionId, setExpandedOptionId] = useState<string | null>(null);
  const [showVoiceDna, setShowVoiceDna] = useState<boolean>(voiceSamples.length > 0);
  const [draftSampleText, setDraftSampleText] = useState<string>('');

  const activePill = formatActivePhasePill(selectedJourney);

  const handleFilesSelected = (incomingList: FileList | File[] | null) => {
    if (!incomingList) return;
    const incoming = Array.from(incomingList);
    const merged = [...queuedFiles, ...incoming].slice(0, SCANNER_CLIENT_LIMITS.MAX_FILES);

    const validation = validateClientScannerFiles(merged.map((f) => ({ name: f.name, size: f.size })));
    if (!validation.valid) {
      toast.error(validation.error || 'Invalid scanner file.');
      return;
    }

    setQueuedFiles(merged);
  };

  const handleRemoveQueuedFile = (idx: number) => {
    setQueuedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRunScan = async () => {
    if (queuedFiles.length === 0) {
      toast.error('Drop or pick at least 1 document or screenshot first.');
      return;
    }

    setScanning(true);
    setScanStageIdx(0);
    const stageTimer = setInterval(() => {
      setScanStageIdx((prev) => Math.min(SCAN_STAGES.length - 1, prev + 1));
    }, 650);

    try {
      const res = await ApiService.scanScheduleDocuments(queuedFiles, topicPrompt);
      setScanResult(res);

      if (res?.journeyOptions?.length > 0) {
        const defaultOpt = res.journeyOptions.find((o) => o.recommended) || res.journeyOptions[0];
        onSelectJourney(buildSavedJourneyPayload(defaultOpt, res.documents));
        setExpandedOptionId(defaultOpt.id);
      }

      toast.success(
        `OmniBrain scanned ${res.documents.length} file(s) in ${(res.timingsMs / 1000).toFixed(1)}s`
      );
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Document scan failed.'));
    } finally {
      clearInterval(stageTimer);
      setScanning(false);
    }
  };

  const handleAddVoiceSample = () => {
    const trimmed = draftSampleText.trim();
    if (trimmed.length < 20) {
      toast.error('Paste a real post excerpt of at least 20 characters.');
      return;
    }
    if (voiceSamples.length >= 5) {
      toast.error('Up to 5 Voice DNA samples supported.');
      return;
    }
    onVoiceSamplesChange([...voiceSamples, trimmed.slice(0, 1200)]);
    setDraftSampleText('');
    toast.success('Added manual post to OmniBrain Voice DNA');
  };

  const displayedOptions: JourneyPlanOption[] =
    scanResult?.journeyOptions || (selectedJourney ? [selectedJourney] : []);
  const displayedDocs: Array<{
    name: string;
    format: string;
    unitCount?: number;
    unitLabel?: string;
    cached?: boolean;
    atomCount?: number;
  }> = scanResult?.documents || selectedJourney?.sourceDocuments || [];

  return (
    <div className="space-y-4 bg-[var(--bg-input)]/55 border border-[var(--border-color)] rounded-2xl p-4 shadow-xs">
      {/* OmniBrain Scanner Header */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-color)]">
        <div className="flex items-start gap-2.5">
          <div className="p-2 bg-[#2563EB]/10 text-[#2563EB] rounded-xl border border-[#2563EB]/20 shrink-0">
            <Brain className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                OmniBrain Multi-Doc Journey Studio
              </h4>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20">
                Phase-by-Phase AI
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Upload PDFs, PPTX decks, DOCX specs, or screenshots. OmniBrain extracts grounded facts and crafts daily phase options before email approval.
            </p>
          </div>
        </div>

        {selectedJourney && (
          <button
            type="button"
            onClick={() => {
              onSelectJourney(null);
              toast.success('Cleared multi-phase journey plan');
            }}
            className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
          >
            Clear Plan
          </button>
        )}
      </div>

      {/* Active Attached Journey Summary Banner */}
      {activePill && selectedJourney && (
        <div className="bg-[var(--bg-card)] border border-[#2563EB]/30 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#2563EB] text-white">
                {activePill.label}
              </span>
              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                {selectedJourney.title}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Current focus: <span className="font-semibold text-[var(--text-primary)]">{activePill.phaseTitle}</span>
            </p>
          </div>

          <div className="w-full sm:w-32 shrink-0 space-y-1">
            <div className="flex justify-between text-[10px] font-bold text-[var(--text-secondary)]">
              <span>Journey Progress</span>
              <span>{activePill.progressPct}%</span>
            </div>
            <div className="h-1.5 w-full bg-[var(--bg-input)] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] rounded-full transition-all"
                style={{ width: `${activePill.progressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Multi-Format Drag-and-Drop Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFilesSelected(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-4 transition-all ${
          isDragging
            ? 'border-[#2563EB] bg-[#2563EB]/8'
            : 'border-[var(--border-color)] bg-[var(--bg-card)]/70 hover:border-[#2563EB]/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={SCANNER_CLIENT_LIMITS.ALLOWED_EXTENSIONS.join(',')}
          onChange={(e) => {
            handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-11 w-11 rounded-xl bg-[#2563EB]/10 hover:bg-[#2563EB]/15 text-[#2563EB] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              aria-label="Browse files for OmniBrain scanner"
            >
              <Upload className="w-5 h-5" />
            </button>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Choose files
                </button>
                <span className="text-xs text-[var(--text-secondary)]">or drag & drop up to 5 docs</span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {['PDF', 'PPTX', 'DOCX', 'IMAGE', 'TEXT'].map((fmt) => {
                  const badge = getScannerFormatBadge(fmt);
                  return (
                    <span
                      key={fmt}
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${badge.chipClass}`}
                    >
                      {badge.label}
                    </span>
                  );
                })}
                <span className="text-[10px] text-[var(--text-secondary)] ml-1">· SHA-256 Instant Cache</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRunScan}
            disabled={scanning || queuedFiles.length === 0}
            className="min-h-[42px] px-4 py-2 bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold rounded-xl shadow-xs flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-45 cursor-pointer transition-colors"
          >
            {scanning ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Scanning...</span>
              </>
            ) : (
              <>
                <Zap className="w-3.5 h-3.5" />
                <span>Scan & Plan Phases</span>
              </>
            )}
          </button>
        </div>

        {/* Queued Files List */}
        {queuedFiles.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[var(--border-color)] flex flex-wrap gap-2">
            {queuedFiles.map((file, idx) => {
              const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
              const badge = getScannerFormatBadge(
                ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(ext) ? 'IMAGE' : ext
              );
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center gap-1.5 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl pl-2 pr-1.5 py-1 text-xs"
                >
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${badge.chipClass}`}>
                    {badge.label}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] max-w-[140px] truncate">
                    {file.name}
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    {Math.max(1, Math.round(file.size / 1024))}KB
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveQueuedFile(idx)}
                    className="p-0.5 rounded-lg text-[var(--text-secondary)] hover:text-rose-500 cursor-pointer"
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Live 4-Stage Scan Pipeline Indicator */}
        {scanning && (
          <div className="mt-3 pt-3 border-t border-[var(--border-color)] grid grid-cols-2 sm:grid-cols-4 gap-1.5 animate-fadeIn">
            {SCAN_STAGES.map((label, idx) => {
              const active = idx === scanStageIdx;
              const done = idx < scanStageIdx;
              return (
                <div
                  key={label}
                  className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#2563EB]/12 border-[#2563EB]/40 text-[#2563EB]'
                      : done
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                      : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-secondary)] opacity-60'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      active ? 'bg-[#2563EB] animate-pulse' : done ? 'bg-emerald-500' : 'bg-slate-400'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Scanned Documents Telemetry & Cross-Doc Contradictions */}
      {displayedDocs.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
              Indexed Sources ({displayedDocs.length})
            </span>
            {scanResult && (
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {scanResult.knowledgeAtoms.length} insights · {(scanResult.timingsMs / 1000).toFixed(2)}s
                {scanResult.cacheHits > 0 ? ` · ${scanResult.cacheHits} cached ⚡` : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {displayedDocs.map((doc, idx) => {
              const badge = getScannerFormatBadge(doc.format);
              return (
                <div
                  key={`${doc.name}-${idx}`}
                  className="flex items-center gap-1.5 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-2.5 py-1.5 text-[11px]"
                >
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${badge.chipClass}`}>
                    {badge.label}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] max-w-[150px] truncate">{doc.name}</span>
                  {doc.unitCount ? (
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      ({doc.unitCount} {doc.unitLabel || 'units'})
                    </span>
                  ) : null}
                  {doc.cached && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      ⚡ Cached
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {scanResult?.contradictions && scanResult.contradictions.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Cross-Document Check</span>
              </div>
              {scanResult.contradictions.map((c, idx) => (
                <p key={idx} className="text-[11px] leading-relaxed">{c}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selectable Multi-Phase Journey Options */}
      {displayedOptions.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              Select Daily Rollout Strategy ({displayedOptions.length})
            </span>
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Every daily post requires email/queue approval
            </span>
          </div>

          <div className="space-y-2.5">
            {displayedOptions.map((option) => {
              const isSelected = selectedJourney?.id === option.id;
              const isExpanded = expandedOptionId === option.id;
              const totalDays = Math.max(
                1,
                option.totalDays || option.phases.reduce((sum, p) => sum + (p.days || 1), 0)
              );

              return (
                <div
                  key={option.id}
                  className={`rounded-2xl border transition-all overflow-hidden ${
                    isSelected
                      ? 'bg-[var(--bg-card)] border-[#2563EB] ring-2 ring-[#2563EB]/15 shadow-sm'
                      : 'bg-[var(--bg-card)]/80 border-[var(--border-color)] hover:border-[#2563EB]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectJourney(buildSavedJourneyPayload(option, scanResult?.documents || []))}
                    className="w-full text-left p-3.5 space-y-2.5 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              option.recommended
                                ? 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25'
                                : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]'
                            }`}
                          >
                            {option.badge}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-[var(--text-secondary)]">
                            {totalDays} days · {option.phases.length} phases
                          </span>
                        </div>
                        <h5 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">{option.title}</h5>
                        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{option.summary}</p>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'border-[var(--border-color)] bg-[var(--bg-input)]'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </div>
                    </div>

                    {/* Proportional Phase Timeline Bar */}
                    <div className="space-y-1.5">
                      <div className="flex h-2 w-full rounded-full overflow-hidden gap-0.5 bg-[var(--bg-input)]">
                        {option.phases.map((phase, pIdx) => {
                          const widthPct = Math.max(12, Math.round((phase.days / totalDays) * 100));
                          return (
                            <div
                              key={phase.id}
                              style={{ width: `${widthPct}%` }}
                              className={`${PHASE_SEGMENT_COLORS[pIdx % PHASE_SEGMENT_COLORS.length]} h-full rounded-full`}
                              title={`${phase.name} (${phase.days}d)`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {option.phases.map((phase, pIdx) => (
                          <span
                            key={phase.id}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-secondary)]"
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${PHASE_SEGMENT_COLORS[pIdx % PHASE_SEGMENT_COLORS.length]}`}
                            />
                            {phase.name.replace(/^Phase \d+:\s*/i, '')} ({phase.days}d)
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>

                  {/* Phase Details Accordion Toggle */}
                  <div className="px-3.5 pb-2.5 flex items-center justify-between border-t border-[var(--border-color)]/60 pt-2">
                    <button
                      type="button"
                      onClick={() => setExpandedOptionId(isExpanded ? null : option.id)}
                      className="text-[11px] font-bold text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide Phase Breakdown' : 'Inspect Phase Plan & Source Facts'}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {isSelected && (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Selected Plan</span>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="px-3.5 pb-3.5 space-y-2 border-t border-[var(--border-color)]/60 pt-2.5 bg-[var(--bg-input)]/40 animate-fadeIn">
                      {option.phases.map((phase, pIdx) => (
                        <div
                          key={phase.id}
                          className="p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[var(--text-primary)]">{phase.name}</span>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-input)] text-[var(--text-secondary)]">
                                {phase.days} days
                              </span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB]">
                                {phase.preferredFormat}
                              </span>
                            </div>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{phase.goal}</p>
                          {phase.sourceHighlights && phase.sourceHighlights.length > 0 && (
                            <ul className="space-y-0.5 pt-1 border-t border-[var(--border-color)]/50">
                              {phase.sourceHighlights.map((fact, fIdx) => (
                                <li
                                  key={fIdx}
                                  className="text-[10px] text-[var(--text-secondary)] flex items-start gap-1.5"
                                >
                                  <span className="text-[#2563EB] font-bold mt-0.5">•</span>
                                  <span>{fact}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Creator Voice DNA (Real Manual LinkedIn Posts Mirror) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowVoiceDna((prev) => !prev)}
          className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--bg-input)]/40 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Mic className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Voice DNA — Sound Like Your Manual Posts
                </span>
                {voiceSamples.length > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    {voiceSamples.length} sample{voiceSamples.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)] truncate">
                Paste 1–3 posts you wrote yourself so OmniBrain mirrors your real human tone & cadence
              </p>
            </div>
          </div>
          {showVoiceDna ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          )}
        </button>

        {showVoiceDna && (
          <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border-color)] space-y-3 animate-fadeIn">
            {voiceSamples.length > 0 && (
              <div className="space-y-2">
                {voiceSamples.map((sample, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-[var(--bg-input)]/70 border border-[var(--border-color)] flex items-start justify-between gap-2"
                  >
                    <p className="text-[11px] text-[var(--text-primary)] line-clamp-3 whitespace-pre-line leading-relaxed">
                      {sample}
                    </p>
                    <button
                      type="button"
                      onClick={() => onVoiceSamplesChange(voiceSamples.filter((_, i) => i !== idx))}
                      aria-label={`Remove voice sample ${idx + 1}`}
                      className="p-1 text-[var(--text-secondary)] hover:text-rose-500 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <textarea
                rows={3}
                value={draftSampleText}
                onChange={(e) => setDraftSampleText(e.target.value)}
                placeholder="Paste a real manual LinkedIn post you wrote that got good engagement..."
                className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB] resize-y"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddVoiceSample}
                  disabled={draftSampleText.trim().length < 20}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--bg-input)] hover:bg-[#2563EB] hover:text-white text-[var(--text-primary)] border border-[var(--border-color)] text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Voice Sample</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
