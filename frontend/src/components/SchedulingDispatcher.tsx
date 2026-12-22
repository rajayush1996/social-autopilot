'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  AlarmClock, 
  Clock, 
  Plus, 
  Play, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  Sparkles, 
  ToggleLeft, 
  ToggleRight, 
  X,
  Zap,
  Info,
  Wand2,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  Image as ImageIcon,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import ApiService, { AutomationSchedule } from '@/services/apiService';
import { Post } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import PlatformIcon from '@/components/PlatformIcon';
import ChannelTargetChips from '@/components/ChannelTargetChips';
import { SocialAccount } from '@/lib/api';
import { getReviewPipelineNarrative } from '@/utils/date';
import {
  findPendingPostForSchedule,
  IMAGE_ENGINE_OPTIONS,
  IMAGE_STYLE_PRESETS,
  IMAGE_ASPECT_OPTIONS,
  resolveInitialStyleConfig,
  resolveInitialImageConfig,
  buildEffectiveVisualPrompt,
  type ScheduleImageConfig,
} from '@/utils/scheduleHelpers';
import OmniBrainJourneyPlanner from '@/components/OmniBrainJourneyPlanner';
import { useIsClient } from '@/utils/useIsClient';
import { getErrorMessage } from '@/utils/errorHelpers';
import {
  PLATFORM_REGISTRY as PLATFORM_DEFINITIONS,
  type PlatformDefinition,
} from '@/config/platforms';
import {
  type JourneyPlanOption,
  formatActivePhasePill,
  resolveScheduleContentSource,
  sanitizeVoiceSamplesList,
} from '@/utils/omniBrainHelpers';

import {
  DEFAULT_ALLOWED_PLATFORMS,
  PLATFORM_REGISTRY,
  type PlatformKey,
} from '@/constants/platforms';

export interface MediaAssetItem {
  id: string;
  url: string;
  type: 'IMAGE' | 'VIDEO';
  assignedDay: string;
  assignedPlatform: string;
}

const TONES = [
  { id: 'ENGAGING', label: 'Engaging & Viral' },
  { id: 'PROFESSIONAL', label: 'Professional Business' },
  { id: 'STORYTELLING', label: 'Storytelling (Case Study)' },
  { id: 'CASUAL', label: 'Casual & Friendly' },
  { id: 'PROMOTIONAL', label: 'Product Announcement' },
  { id: 'HUMOROUS', label: 'Humorous & Fun' },
];

// 🌟 UNIFIED VISUAL MEDIA STUDIO & BATCH BUNDLE ENGINE
export function CampaignCreativeStudio({
  onImageClick,
  onDurationChange,
  campaignTopic = '',
  imageMode = 'AI_FLUX',
  onImageModeChange,
  customImageUrl = '',
  onCustomImageUrlChange,
  uploadingMedia = false,
  onUploadCustomMedia,
  imageConfig,
  onImageConfigChange,
  assets,
  onAssetsUpdate,
}: {
  onImageClick: (url: string, title: string) => void;
  onDurationChange?: (days: number) => void;
  campaignTopic?: string;
  imageMode: 'AI_FLUX' | 'CUSTOM_UPLOAD' | 'NONE';
  onImageModeChange: (mode: 'AI_FLUX' | 'CUSTOM_UPLOAD' | 'NONE') => void;
  customImageUrl?: string;
  onCustomImageUrlChange: (url: string) => void;
  uploadingMedia?: boolean;
  onUploadCustomMedia: (file: File) => void;
  imageConfig: ScheduleImageConfig;
  onImageConfigChange: (next: ScheduleImageConfig) => void;
  assets: Array<{ day: number; url: string; prompt: string }>;
  onAssetsUpdate: (assets: Array<{ day: number; url: string; prompt: string }>) => void;
}) {
  const [aiVisualSubMode, setAiVisualSubMode] = useState<'DYNAMIC' | 'BATCH'>('DYNAMIC');
  const [generatingVisual, setGeneratingVisual] = useState(false);
  const [selectedDays, setSelectedDays] = useState<number>(15);
  const [showVisualTweaks, setShowVisualTweaks] = useState<boolean>(
    Boolean(imageConfig.customVisualPrompt?.trim())
  );

  const toast = useToast();
  const selectedEngineMeta =
    IMAGE_ENGINE_OPTIONS.find((opt) => opt.id === imageConfig.engine) || IMAGE_ENGINE_OPTIONS[0];

  const handleGenerateFluxAssets = async () => {
    setGeneratingVisual(true);
    try {
      const baseTopic = buildEffectiveVisualPrompt(
        campaignTopic,
        imageConfig.customVisualPrompt,
        imageConfig.visualStyle
      );

      if (aiVisualSubMode === 'DYNAMIC') {
        const res = await ApiService.generateSampleVisual(
          baseTopic,
          undefined,
          campaignTopic || baseTopic,
          undefined,
          imageConfig.renderTypography,
          imageConfig.aspectRatio,
          {
            engine: imageConfig.engine,
            visualStyle: imageConfig.visualStyle,
          }
        );
        if (res && res.imageUrl) {
          onAssetsUpdate([
            {
              day: 1,
              url: res.imageUrl,
              prompt: baseTopic,
            },
          ]);
          toast.success(`Sample visual generated (${res.provider || selectedEngineMeta.label})`);
        }
      } else {
        const primaryRes = await ApiService.generateSampleVisual(
          baseTopic,
          undefined,
          campaignTopic || baseTopic,
          undefined,
          imageConfig.renderTypography,
          imageConfig.aspectRatio,
          {
            engine: imageConfig.engine,
            visualStyle: imageConfig.visualStyle,
          }
        );
        const primaryUrl =
          primaryRes?.imageUrl ||
          'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=60';

        // Build the 7, 15, or 30-Day Batch Bundle
        const batchList = Array.from({ length: selectedDays }).map((_, i) => ({
          day: i + 1,
          url: i === 0 ? primaryUrl : `${primaryUrl}${primaryUrl.includes('?') ? '&' : '?'}variation=${i + 1}`,
          prompt: `${baseTopic} - Day ${i + 1} Visual Theme`,
        }));

        onAssetsUpdate(batchList);
        toast.success(`Generated ${selectedDays}-Day Campaign Visual Bundle`);
      }
    } catch {
      toast.error('Failed to generate AI visuals.');
    } finally {
      setGeneratingVisual(false);
    }
  };

  const scrollSlider = (direction: 'left' | 'right') => {
    const container = document.getElementById('creative-slider-container');
    if (container) {
      const scrollAmount = direction === 'left' ? -container.clientWidth : container.clientWidth;
      container.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-3.5 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-2xl p-4 shadow-xs">
      {/* Media Header Row */}
      <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-color)]">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-[#2563EB]/10 text-[#2563EB] rounded-lg">
            <ImageIcon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">Post Images</h4>
            <p className="text-[11px] text-[var(--text-secondary)]">Choose how images are added to recurring posts</p>
          </div>
        </div>
      </div>

      {/* Top 3-Way Mode Toggle Selector */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onImageModeChange('AI_FLUX')}
          className={`min-h-[44px] py-2 px-2.5 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            imageMode === 'AI_FLUX'
              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
              : 'bg-[var(--bg-card)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Images</span>
        </button>

        <button
          type="button"
          onClick={() => onImageModeChange('CUSTOM_UPLOAD')}
          className={`min-h-[44px] py-2 px-2.5 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            imageMode === 'CUSTOM_UPLOAD'
              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
              : 'bg-[var(--bg-card)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload</span>
        </button>

        <button
          type="button"
          onClick={() => onImageModeChange('NONE')}
          className={`min-h-[44px] py-2 px-2.5 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            imageMode === 'NONE'
              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
              : 'bg-[var(--bg-card)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
          }`}
        >
          <span>No Image</span>
        </button>
      </div>

      {/* Dynamic Content Area based on Selected Mode */}
      {imageMode === 'NONE' && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 text-center space-y-1.5 shadow-xs">
          <p className="text-xs font-bold text-[var(--text-primary)]">Text Only Posts</p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Posts will be published as clean text without any image assets attached.
          </p>
        </div>
      )}

      {imageMode === 'CUSTOM_UPLOAD' && (
        <div className="bg-[var(--bg-card)] border border-emerald-500/30 rounded-2xl p-4 space-y-3 shadow-xs">
          {customImageUrl ? (
            <div className="space-y-2.5">
              <div 
                onClick={() => onImageClick(customImageUrl, 'Image Preview')}
                className="h-44 w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl overflow-hidden cursor-pointer group flex items-center justify-center relative p-2"
              >
                <img src={customImageUrl} alt="Custom Upload" className="max-h-40 w-full object-contain rounded-lg group-hover:scale-105 transition-transform" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1 rounded-xl">
                  Click to preview full screen
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold text-emerald-500 flex items-center gap-1">
                  ✓ Image will be attached to your scheduled posts
                </span>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-[var(--text-primary)] border border-[var(--border-color)] cursor-pointer">
                    Replace
                    <input
                      type="file"
                      accept="image/*,video/*"
                      className="hidden"
                      disabled={uploadingMedia}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUploadCustomMedia(f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onCustomImageUrlChange('')}
                    className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <label className="border border-dashed border-[var(--border-color)] rounded-2xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-emerald-500 transition-all bg-[var(--bg-input)]">
              <Upload className="w-6 h-6 text-emerald-500" />
              <span className="text-xs font-extrabold text-[var(--text-primary)]">
                {uploadingMedia ? 'Uploading Image...' : 'Click to Upload Image'}
              </span>
              <span className="text-[10px] text-[var(--text-secondary)]">PNG, JPG, WebP up to 10MB</span>
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                disabled={uploadingMedia}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadCustomMedia(f);
                }}
              />
            </label>
          )}
        </div>
      )}

      {imageMode === 'AI_FLUX' && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 space-y-3.5 shadow-xs min-w-0">
          {/* Auto-Reference Explanation */}
          <div className="flex items-start justify-between gap-2 px-3 py-2 rounded-xl bg-[#2563EB]/6 border border-[#2563EB]/20">
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
              <strong className="text-[var(--text-primary)]">Auto-matched visual prompt:</strong> AI automatically creates each visual from your <strong className="text-[var(--text-primary)]">Topic Instructions</strong> or <strong className="text-[var(--text-primary)]">Uploaded Docs</strong>—you don&apos;t need to write a separate image prompt.
            </p>
          </div>

          {/* Visual Look Selector */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Visual Style Format
              </span>
              <span className="text-[10px] font-semibold text-[#2563EB]">
                {selectedEngineMeta.badge}
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scroll-smooth">
              {IMAGE_ENGINE_OPTIONS.map((eng) => {
                const active = imageConfig.engine === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => onImageConfigChange({ ...imageConfig, engine: eng.id })}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                        : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
                    }`}
                  >
                    {eng.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
              {selectedEngineMeta.hint}
            </p>
          </div>

          {/* Aspect Ratio & Branded Text */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)]">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {IMAGE_ASPECT_OPTIONS.map((ratio) => (
                <button
                  key={ratio.id}
                  type="button"
                  onClick={() => onImageConfigChange({ ...imageConfig, aspectRatio: ratio.id })}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    imageConfig.aspectRatio === ratio.id
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]'
                  }`}
                >
                  {ratio.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={imageConfig.renderTypography}
                onChange={(e) =>
                  onImageConfigChange({ ...imageConfig, renderTypography: e.target.checked })
                }
                className="rounded border-[var(--border-color)] text-[#2563EB] focus:ring-[#2563EB]"
              />
              <span>Branded Text Overlay</span>
            </label>
          </div>

          {/* Optional Advanced Theme & Custom Prompt Override (collapsed cleanly by default) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowVisualTweaks((prev) => !prev)}
              className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer flex items-center gap-1"
            >
              <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showVisualTweaks ? 'rotate-90' : ''}`} />
              <span>{showVisualTweaks ? 'Hide Optional Visual Tweaks' : 'Optional: Change Aesthetic Theme or Override Prompt'}</span>
            </button>

            {showVisualTweaks && (
              <div className="mt-2.5 space-y-2.5 pt-2.5 border-t border-[var(--border-color)]/70 min-w-0">
                <div className="space-y-1.5 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                    Aesthetic Theme
                  </span>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scroll-smooth">
                    {IMAGE_STYLE_PRESETS.map((preset) => {
                      const active = imageConfig.visualStyle === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onImageConfigChange({
                              ...imageConfig,
                              visualStyle: preset.id,
                            })
                          }
                          className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                            active
                              ? 'bg-[#2563EB]/12 text-[#2563EB] border-[#2563EB]/40'
                              : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                      Custom Image Prompt Override (Leave blank for auto)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const suggested = buildEffectiveVisualPrompt(
                          campaignTopic,
                          '',
                          imageConfig.visualStyle
                        );
                        onImageConfigChange({ ...imageConfig, customVisualPrompt: suggested });
                      }}
                      className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer shrink-0"
                    >
                      Pre-fill from Topic/Docs
                    </button>
                  </div>
                  <input
                    type="text"
                    value={imageConfig.customVisualPrompt}
                    onChange={(e) =>
                      onImageConfigChange({ ...imageConfig, customVisualPrompt: e.target.value })
                    }
                    placeholder="Leave empty — AI writes visual prompts automatically from your Topic or Docs..."
                    className="w-full min-h-[38px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-3 py-1.5 text-base md:text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Sub-Toggle Switch: Dynamic per post vs Batch Bundle */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)] flex-wrap">
            <div className="flex items-center bg-[var(--bg-input)] p-1 rounded-xl border border-[var(--border-color)]">
              <button
                type="button"
                onClick={() => setAiVisualSubMode('DYNAMIC')}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  aiVisualSubMode === 'DYNAMIC' ? 'bg-[#2563EB] text-white shadow-xs' : 'text-[var(--text-secondary)]'
                }`}
              >
                Generate per post
              </button>
              <button
                type="button"
                onClick={() => setAiVisualSubMode('BATCH')}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  aiVisualSubMode === 'BATCH' ? 'bg-[#2563EB] text-white shadow-xs' : 'text-[var(--text-secondary)]'
                }`}
              >
                Image Pack
              </button>
            </div>

            {aiVisualSubMode === 'BATCH' ? (
              <div className="flex items-center gap-1">
                {[7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => { setSelectedDays(d); if (onDurationChange) onDurationChange(d); }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all border cursor-pointer ${
                      selectedDays === d ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs' : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[#2563EB]/40'
                    }`}
                  >
                    {d} Days
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[10px] text-[var(--text-secondary)] font-medium">
                Auto-matches daily post topic
              </span>
            )}
          </div>

          {/* Sub-mode action row */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-[var(--text-secondary)]">
              {aiVisualSubMode === 'DYNAMIC' 
                ? 'Creates an AI image matching your post topic.' 
                : `Pre-render ${selectedDays} daily images based on your topic.`}
            </p>
            <button
              type="button"
              onClick={handleGenerateFluxAssets}
              disabled={generatingVisual}
              className="px-3.5 py-1.5 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-extrabold transition-all shadow-sm flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              {generatingVisual ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              <span>{generatingVisual ? 'Generating...' : (aiVisualSubMode === 'BATCH' ? `Generate ${selectedDays}-Day Pack` : 'Preview Sample Image')}</span>
            </button>
          </div>

          {/* Asset Preview Deck */}
          {assets.length === 0 ? (
            <div className="h-28 w-full bg-[var(--bg-input)] border border-dashed border-[var(--border-color)] rounded-xl flex flex-col items-center justify-center space-y-1 mt-1">
              <Sparkles className="w-5 h-5 text-[#2563EB]" />
              <p className="text-[11px] font-extrabold text-[var(--text-primary)]">
                {aiVisualSubMode === 'DYNAMIC' ? 'AI Images Enabled' : 'No Image Pack Generated Yet'}
              </p>
              <p className="text-[9px] text-[var(--text-secondary)]">
                {aiVisualSubMode === 'DYNAMIC' 
                  ? 'An AI image will be automatically created with each scheduled post.' 
                  : 'Click "Generate Pack" above to preview your campaign images.'}
              </p>
            </div>
          ) : aiVisualSubMode === 'BATCH' ? (
            <div className="relative group/slider pt-1">
              <button 
                type="button"
                onClick={() => scrollSlider('left')}
                className="absolute -left-3 top-[50%] -translate-y-[50%] z-10 p-2 bg-[var(--bg-card)] hover:bg-[#2563EB] hover:text-white border border-[var(--border-color)] rounded-full text-[var(--text-primary)] shadow-md transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button 
                type="button"
                onClick={() => scrollSlider('right')}
                className="absolute -right-3 top-[50%] -translate-y-[50%] z-10 p-2 bg-[var(--bg-card)] hover:bg-[#2563EB] hover:text-white border border-[var(--border-color)] rounded-full text-[var(--text-primary)] shadow-md transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div 
                id="creative-slider-container"
                className="grid grid-flow-col auto-cols-[calc(33.333%-8px)] gap-3 overflow-x-hidden pb-1 px-1 scroll-smooth"
              >
                {assets.map((asset) => (
                  <div 
                    key={asset.day} 
                    onClick={() => onImageClick(asset.url, `Day ${asset.day} Image`)}
                    className="group relative bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl overflow-hidden shadow-xs cursor-pointer hover:border-[#2563EB] transition-all shrink-0 snap-start"
                  >
                    <div className="h-28 w-full bg-slate-900 overflow-hidden relative">
                      <img src={asset.url} alt={`Day ${asset.day}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      <span className="absolute top-1.5 left-1.5 bg-black/75 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded shadow-md">
                        Day {asset.day}
                      </span>
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold">
                        View
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div 
              onClick={() => onImageClick(assets[0].url, 'Flux Generated Creative')}
              className="h-44 w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl overflow-hidden relative cursor-pointer group flex items-center justify-center p-2"
            >
              <img src={assets[0].url} alt="Flux Preview" className="max-h-40 w-full object-contain rounded-lg group-hover:scale-105 transition-transform" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1 rounded-xl">
                Click to preview full screen
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const DAYS_OF_WEEK = [
  { key: 'MON', label: 'Mon' }, { key: 'TUE', label: 'Tue' }, { key: 'WED', label: 'Wed' },
  { key: 'THU', label: 'Thu' }, { key: 'FRI', label: 'Fri' }, { key: 'SAT', label: 'Sat' }, { key: 'SUN', label: 'Sun' },
];

export function SchedulingDispatcher() {
  const [schedules, setSchedules] = useState<AutomationSchedule[]>([]);
  const [dispatcherEnabled, setDispatcherEnabled] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [editingSchedule, setEditingSchedule] = useState<AutomationSchedule | null>(null);

  const [selectedImageModal, setSelectedImageModal] = useState<{ url: string; title: string } | null>(null);
  const portalMounted = useIsClient();

  const [formName, setFormName] = useState<string>('Daily Growth Engine');
  const [formDraftTime, setFormDraftTime] = useState<string>('09:00');
  const [formTime, setFormTime] = useState<string>('20:00');
  const [formTimezone, setFormTimezone] = useState<string>('Asia/Kolkata');
  const [formDays, setFormDays] = useState<string[]>(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
  const [formRepeat, setFormRepeat] = useState<string>('WEEKLY');
  const [formPlatforms, setFormPlatforms] = useState<PlatformKey[]>(['LINKEDIN']);
  const [formTone, setFormTone] = useState<string>('ENGAGING');
  const [formFormatStyle, setFormFormatStyle] = useState<string>('DYNAMIC_AUTO');
  const [formEmojiDensity, setFormEmojiDensity] = useState<string>('LOW');
  const [formHashtagCount, setFormHashtagCount] = useState<string>('NONE');
  const [formContentLength, setFormContentLength] = useState<string>('BALANCED');
  const [formTopic, setFormTopic] = useState<string>('');
  const [promptAngles, setPromptAngles] = useState<Array<{ id: string; badge: string; title: string; prompt: string }>>([]);
  const [isEnhancingTopic, setIsEnhancingTopic] = useState<boolean>(false);
  const [sampleDrafts, setSampleDrafts] = useState<Record<string, string> | null>(null);
  const [generatingSample, setGeneratingSample] = useState<boolean>(false);

  // 🖼️ Visual Media Engine State (AI Flux vs Custom Brand Upload vs None)
  const [formImageMode, setFormImageMode] = useState<'AI_FLUX' | 'CUSTOM_UPLOAD' | 'NONE'>('AI_FLUX');
  const [formCustomImageUrl, setFormCustomImageUrl] = useState<string>('');
  const [formImageConfig, setFormImageConfig] = useState<ScheduleImageConfig>(() =>
    resolveInitialImageConfig(null)
  );
  const [uploadingScheduleMedia, setUploadingScheduleMedia] = useState<boolean>(false);
  const toneScrollRef = useRef<HTMLDivElement | null>(null);
  
  // 🌟 Generated Images State lifted up for Live Previews
  const [generatedAssets, setGeneratedAssets] = useState<Array<{ day: number; url: string; prompt: string }>>([]);

  // 🧠 OmniBrain Multi-Phase Journey & Creator Voice DNA
  const [formJourneyPlan, setFormJourneyPlan] = useState<JourneyPlanOption | null>(null);
  const [formVoiceSamples, setFormVoiceSamples] = useState<string[]>([]);

  const [saving, setSaving] = useState<boolean>(false);
  const [pendingUpdateIds, setPendingUpdateIds] = useState<string[]>([]);
  const [connectedAccounts, setConnectedAccounts] = useState<SocialAccount[]>([]);
  const [formAccountIds, setFormAccountIds] = useState<string[]>([]);
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]);
  const [allowedPlatforms, setAllowedPlatforms] = useState<string[]>([...DEFAULT_ALLOWED_PLATFORMS]);
  const [posts, setPosts] = useState<Post[]>([]);

  useEffect(() => {
    Promise.all([
      ApiService.getConnectedAccounts(),
      ApiService.getMe(),
    ])
      .then(([accs, me]) => {
        if (me && Array.isArray(me.allowedPlatforms)) {
          setAllowedPlatforms(me.allowedPlatforms.map((p: string) => p.toUpperCase()));
        }
        if (Array.isArray(accs)) {
          setConnectedAccounts(accs);
          setConnectedPlatforms(accs.map((a) => a.platform.toUpperCase()));
          const allIds = accs.map((a) => a.id);
          setFormAccountIds((prev) => (prev.length > 0 ? prev : allIds));
        }
      })
      .catch(() => {});
  }, []);

  // Allowed channels on the user's plan are always visible for scheduling rules
  const displayPlatforms: PlatformDefinition[] = allowedPlatforms
    .map((platformKey): PlatformDefinition => {
      const existingDef = PLATFORM_DEFINITIONS.find((d) => d.id === platformKey);
      if (existingDef) return existingDef;
      const registryItem = PLATFORM_REGISTRY[platformKey as PlatformKey];
      return {
        id: platformKey as PlatformKey,
        label: registryItem?.name || platformKey,
        shortLabel: registryItem?.shortLabel || platformKey.slice(0, 2),
        description: '',
        accentClass: 'text-blue-400',
        badgeClass: 'bg-blue-600/20 text-blue-400 border-blue-500/30',
      };
    });

  const toast = useToast();

  const handleEnhanceTopic = async () => {
    if (!formTopic || !formTopic.trim()) {
      toast.error('Please enter a topic or instruction first.');
      return;
    }
    setIsEnhancingTopic(true);
    try {
      const result = await ApiService.enhancePrompt(formTopic, formPlatforms[0] || 'GENERAL', formTone);
      if (result.enhancedPrompt) {
        setFormTopic(result.enhancedPrompt);
        if (result.angles && result.angles.length > 0) {
          setPromptAngles(result.angles);
          toast.success('Generated 3 viral angle suggestions below!');
        } else {
          toast.success('Prompt magic-enhanced successfully!');
        }
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to enhance prompt.'));
    } finally {
      setIsEnhancingTopic(false);
    }
  };

  const handlePreviewSampleAi = async () => {
    if (formPlatforms.length === 0) {
      toast.error('Please select at least one target platform.');
      return;
    }
    setGeneratingSample(true);
    try {
      const contentSource = resolveScheduleContentSource({
        topicPrompt: formTopic,
        journeyPlan: formJourneyPlan,
      });
      const res = await ApiService.generateAiContent(
        contentSource.effectivePreviewPrompt,
        formTone,
        formPlatforms,
        { emojiDensity: formEmojiDensity, hashtagCount: formHashtagCount, formatStyle: formFormatStyle, contentLength: formContentLength }
      );
      if (res) {
        const draftMap = res.adaptedPosts || {};
        setSampleDrafts({
          INSTAGRAM: draftMap.INSTAGRAM || res.INSTAGRAM || res.content || '',
          LINKEDIN: draftMap.LINKEDIN || res.LINKEDIN || res.content || '',
          X: draftMap.X || res.X || res.content || '',
          FACEBOOK: draftMap.FACEBOOK || res.FACEBOOK || res.content || '',
        });
        toast.success('Generated live sample AI post preview!');
      }
    } catch {
      toast.error('Could not generate sample preview.');
    } finally {
      setGeneratingSample(false);
    }
  };

  const fetchPostsData = useCallback(async () => {
    try { const res = await ApiService.getPosts(); setPosts(res || []); } catch (err) { console.error(err); }
  }, []);

  const fetchSchedulesData = useCallback(async () => {
    try {
      const res = await ApiService.getUserSchedules();
      setDispatcherEnabled(res.dispatcherEnabled);
      setSchedules(res.schedules || []);
    } catch { toast.error('Failed to fetch schedules.'); } finally { setLoading(false); }
  }, [toast]);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchSchedulesData();
      void fetchPostsData();
    });
  }, [fetchSchedulesData, fetchPostsData]);

  const handleUploadScheduleCustomMedia = async (file: File) => {
    setUploadingScheduleMedia(true);
    try {
      const uploadRes = await ApiService.uploadMedia(file);
      const url = uploadRes?.fileUrl || (uploadRes as { url?: string })?.url;
      if (url) {
        setFormCustomImageUrl(url);
        setFormImageMode('CUSTOM_UPLOAD');
        toast.success('Custom brand image uploaded');
      }
    } catch {
      toast.error('Failed to upload custom image.');
    } finally {
      setUploadingScheduleMedia(false);
    }
  };

  const hasZeroSelectedActivePlatform = formPlatforms.some((p) => {
    const accountsForP = connectedAccounts.filter(
      (acc) => acc.platform?.toUpperCase() === p.toUpperCase()
    );
    if (accountsForP.length > 1) {
      const selectedCount = accountsForP.filter((acc) => formAccountIds.includes(acc.id)).length;
      return selectedCount === 0;
    }
    return false;
  });

  const handleOpenAddModal = () => {
    setEditingSchedule(null);
    setFormName('Daily Growth Engine');
    setFormDraftTime('09:00');
    setFormTime('20:00');
    setFormTimezone('Asia/Kolkata');
    setFormDays(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
    setFormRepeat('WEEKLY');
    setFormPlatforms(['LINKEDIN']);
    const singleAccountIds = connectedAccounts
      .filter((acc) => {
        const platAccounts = connectedAccounts.filter(
          (a) => a.platform?.toUpperCase() === acc.platform?.toUpperCase()
        );
        return platAccounts.length === 1;
      })
      .map((a) => a.id);
    setFormAccountIds(singleAccountIds);
    setFormTone('ENGAGING');
    const defaultStyle = resolveInitialStyleConfig(null);
    setFormFormatStyle(defaultStyle.formatStyle);
    setFormEmojiDensity(defaultStyle.emojiDensity);
    setFormHashtagCount(defaultStyle.hashtagCount);
    setFormContentLength(defaultStyle.contentLength);
    setFormTopic('');
    setFormImageMode('AI_FLUX');
    setFormCustomImageUrl('');
    setFormImageConfig(resolveInitialImageConfig(null));
    setFormJourneyPlan(null);
    setFormVoiceSamples([]);
    setSampleDrafts(null);
    setGeneratedAssets([]); // Reset images on open
    setWizardStep(1);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (sched: AutomationSchedule) => {
    setEditingSchedule(sched);
    setFormName(sched.name);
    setFormDraftTime(sched.draftTimeOfDay || '09:00');
    setFormTime(sched.timeOfDay || '20:00');
    setFormTimezone(sched.timezone || 'Asia/Kolkata');
    setFormDays(sched.daysOfWeek || ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);
    setFormRepeat(sched.repeatType || 'WEEKLY');
    setFormPlatforms((sched.targetPlatforms as PlatformKey[]) || ['LINKEDIN']);
    setFormAccountIds(sched.targetAccountIds?.length ? sched.targetAccountIds : connectedAccounts.map((a) => a.id));
    setFormTone(sched.tone || 'ENGAGING');
    const savedStyle = resolveInitialStyleConfig(sched.styleConfig);
    setFormFormatStyle(savedStyle.formatStyle);
    setFormEmojiDensity(savedStyle.emojiDensity);
    setFormHashtagCount(savedStyle.hashtagCount);
    setFormContentLength(savedStyle.contentLength);
    setFormTopic(sched.topicPrompt || '');
    setFormImageMode(
      sched.imageMode === 'AI_FLUX' || sched.imageMode === 'CUSTOM_UPLOAD' || sched.imageMode === 'NONE'
        ? sched.imageMode
        : sched.includeImage
        ? 'AI_FLUX'
        : 'NONE'
    );
    setFormCustomImageUrl(sched.customImageUrl || '');
    setFormImageConfig(resolveInitialImageConfig(sched.imageConfig));
    setFormJourneyPlan(sched.journeyPlan || null);
    setFormVoiceSamples(Array.isArray(sched.voiceSamples) ? sched.voiceSamples : []);
    setSampleDrafts(null);
    setGeneratedAssets([]); // Reset images on open
    setWizardStep(1);
    setIsModalOpen(true);
  };

  const contentSource = resolveScheduleContentSource({
    topicPrompt: formTopic,
    journeyPlan: formJourneyPlan,
  });

  const handleSaveSchedule = async () => {
    if (!contentSource.hasContentSource) {
      toast.error('Please add Topic & Content Instructions OR scan documents in OmniBrain Journey Studio.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: formName.trim() || 'Daily Auto-Post',
        draftTimeOfDay: formDraftTime,
        timeOfDay: formTime,
        timezone: formTimezone,
        daysOfWeek: formDays,
        repeatType: formRepeat,
        targetPlatforms: formPlatforms,
        targetAccountIds: formAccountIds,
        tone: formTone,
        topicPrompt: formTopic.trim(),
        includeImage: formImageMode === 'AI_FLUX',
        imageMode: formImageMode,
        customImageUrl: formImageMode === 'CUSTOM_UPLOAD' ? formCustomImageUrl : null,
        styleConfig: {
          formatStyle: formFormatStyle,
          contentLength: formContentLength,
          emojiDensity: formEmojiDensity,
          hashtagCount: formHashtagCount,
        },
        imageConfig: formImageConfig,
        journeyPlan: formJourneyPlan,
        voiceSamples: sanitizeVoiceSamplesList(formVoiceSamples),
        isActive: true,
      };

      if (editingSchedule) {
        await ApiService.updateSchedule(editingSchedule.id, payload);
        setPendingUpdateIds(prev => Array.from(new Set([...prev, editingSchedule.id])));
        toast.success('Campaign updated successfully!');
      } else {
        const created = await ApiService.createSchedule(payload);
        if (created?.id) {
          setPendingUpdateIds(prev => Array.from(new Set([...prev, created.id])));
        }
        toast.success('New smart campaign created!');
      }
      setIsModalOpen(false);
      fetchSchedulesData();
    } catch {
      toast.error('Failed to save campaign.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSchedule = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
      await ApiService.deleteSchedule(id);
      setSchedules(prev => prev.filter(s => s.id !== id));
      setPendingUpdateIds(prev => prev.filter(item => item !== id));
      toast.success('Campaign deleted.');
    } catch { toast.error('Failed to delete campaign.'); }
  };

  const handleRunNow = async (sched: AutomationSchedule) => {
    setRunningId(sched.id);
    try {
      const existingPendingPost = findPendingPostForSchedule(posts, sched.name);
      const updateTargetId = existingPendingPost ? existingPendingPost.id : undefined;

      await ApiService.runScheduleNow(sched.id, updateTargetId);
      setPendingUpdateIds(prev => prev.filter(id => id !== sched.id));
      toast.success(`Dispatched campaign "${sched.name}"`);
      fetchSchedulesData();
      fetchPostsData();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to trigger dispatch.'));
    } finally { setRunningId(null); }
  };

  const handleToggleActiveSwitch = async (sched: AutomationSchedule) => {
    setTogglingId(sched.id);
    try {
      const updated = await ApiService.toggleSchedule(sched.id, !sched.isActive);
      setSchedules(prev => prev.map(s => s.id === sched.id ? updated : s));
      toast.success(`Campaign "${sched.name}" ${updated.isActive ? 'enabled' : 'paused'}.`);
    } catch { toast.error('Could not change campaign state.'); } finally { setTogglingId(null); }
  };

  const handleToggleDay = (dayKey: string) => {
    if (formDays.includes(dayKey)) {
      if (formDays.length === 1) { toast.error('Select at least one day.'); return; }
      setFormDays(formDays.filter(d => d !== dayKey));
    } else { setFormDays([...formDays, dayKey]); }
  };

  const handleTogglePlatform = (platId: PlatformKey) => {
    if (formPlatforms.includes(platId)) {
      if (formPlatforms.length === 1) { toast.error('Select at least one channel.'); return; }
      setFormPlatforms(formPlatforms.filter(p => p !== platId));
    } else { setFormPlatforms([...formPlatforms, platId]); }
  };

  const formatTimeDisplay = (time24: string) => {
    const [h, m] = (time24 || '09:00').split(':');
    return `${(parseInt(h) || 0).toString().padStart(2, '0')}:${m || '00'}`;
  };

  const formatDaysSummary = (selectedDays: string[] | undefined) => {
    if (!selectedDays || selectedDays.length === 0) return 'No Days';
    if (selectedDays.length === 7) return 'Everyday';
    return `${selectedDays.length} Days/wk`;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-3">
        <div className="w-10 h-10 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-[var(--text-secondary)]">Loading Smart Campaigns...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* System Dispatcher Paused Warning (if toggled off by admin) */}
      {!dispatcherEnabled && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-semibold">
          <Info className="w-4 h-4 shrink-0" />
          <span>System-wide Auto-Pilot dispatcher is currently paused by workspace admin.</span>
        </div>
      )}

      {/* Weekly Visual Slot Strip (Mon-Sun Cadence Overview) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Weekly Cadence
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {schedules.filter((s) => s.isActive).length} active {schedules.filter((s) => s.isActive).length === 1 ? 'rule' : 'rules'} scheduled across the week
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="min-h-[42px] flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>New Rule</span>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {DAYS_OF_WEEK.map((day) => {
            const activeForDay = schedules.filter(
              (s) => s.isActive && Array.isArray(s.daysOfWeek) && s.daysOfWeek.includes(day.key)
            );
            const firstTime = activeForDay[0]?.timeOfDay ? formatTimeDisplay(activeForDay[0].timeOfDay) : null;

            return (
              <div
                key={day.key}
                className={`rounded-xl p-2 sm:p-2.5 border text-center transition-colors ${
                  activeForDay.length > 0
                    ? 'bg-[#2563EB]/8 border-[#2563EB]/25 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-input)]/60 border-[var(--border-color)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="text-[11px] font-bold block">{day.label}</span>
                <div className="mt-1.5 flex items-center justify-center gap-1 min-h-[18px]">
                  {activeForDay.length > 0 ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="text-[10px] font-mono font-bold text-[#2563EB] dark:text-[#60A5FA] hidden sm:inline">
                        {firstTime}
                      </span>
                      {activeForDay.length > 1 && (
                        <span className="text-[9px] font-bold text-[var(--text-secondary)] hidden md:inline">
                          +{activeForDay.length - 1}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-[10px] opacity-40">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Rules Header */}
      <div className="flex items-center justify-between px-0.5">
        <span className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
          Auto-Pilot Rules ({schedules.length})
        </span>
      </div>

      {schedules.length === 0 ? (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] border-dashed rounded-2xl p-10 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 bg-[#2563EB]/10 text-[#2563EB] rounded-2xl flex items-center justify-center mx-auto">
            <AlarmClock className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">No Auto-Pilot Rules Yet</h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
              Create a weekly rule to draft posts automatically, email you a preview link, and publish at your chosen time.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="min-h-[44px] px-5 py-2.5 bg-[#2563EB] hover:bg-blue-600 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-xs"
          >
            + Create First Rule
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {schedules.map((sched) => {
            const isToggling = togglingId === sched.id;
            const isRunning = runningId === sched.id;
            const journeyPill = formatActivePhasePill(sched.journeyPlan);

            return (
              <div
                key={sched.id}
                className={`bg-[var(--bg-card)] border rounded-2xl p-4 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs ${
                  sched.isActive ? 'border-[var(--border-color)] hover:border-[#2563EB]/40' : 'border-[var(--border-color)] opacity-65 bg-[var(--bg-input)]/50'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    sched.isActive ? 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25' : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]'
                  }`}>
                    <AlarmClock className="h-5 w-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sched.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      <h3 className="font-bold text-sm text-[var(--text-primary)] truncate">{sched.name}</h3>
                      {journeyPill && (
                        <span
                          title={journeyPill.phaseTitle}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20 shrink-0"
                        >
                          {journeyPill.label}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-1">
                      {journeyPill
                        ? `${journeyPill.phaseTitle} · ${sched.journeyPlan?.title}`
                        : sched.topicPrompt || 'General brand updates'}
                    </p>
                  </div>
                </div>

                {/* Schedule Pipeline Pill */}
                <div className="flex flex-wrap items-center gap-2 bg-[var(--bg-input)]/70 border border-[var(--border-color)] px-3 py-2 rounded-xl shrink-0">
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                    <span>Draft</span>
                    <span className="font-mono font-bold text-[var(--text-primary)]">{formatTimeDisplay(sched.draftTimeOfDay || '09:00')}</span>
                  </div>
                  <span className="text-[var(--text-secondary)]">→</span>
                  <div className="flex items-center gap-1.5 sm:border-r border-[var(--border-color)] sm:pr-2.5 text-xs">
                    <span className="text-[#2563EB] font-bold">Live</span>
                    <span className="font-mono font-bold text-[var(--text-primary)]">{formatTimeDisplay(sched.timeOfDay || '20:00')}</span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{formatDaysSummary(sched.daysOfWeek)}</span>
                </div>

                {/* Channels & Media Pills */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {sched.targetPlatforms?.map((p) => (
                    <span key={p} className="text-[10px] font-bold uppercase px-2 py-1 rounded-lg bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-color)]">
                      {p}
                    </span>
                  ))}

                  {sched.imageMode === 'AI_FLUX' || sched.includeImage ? (
                    <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#2563EB]/10 text-[#2563EB]">
                      AI Image
                    </span>
                  ) : sched.imageMode === 'CUSTOM_UPLOAD' ? (
                    <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      Uploaded Media
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium px-2 py-1 rounded-lg bg-[var(--bg-input)] text-[var(--text-secondary)]">
                      Text Only
                    </span>
                  )}
                </div>

                {/* Actions (44px touch targets) */}
                <div className="flex items-center justify-end gap-1.5 shrink-0 border-t lg:border-t-0 border-[var(--border-color)] pt-3 lg:pt-0">
                  {(!sched.lastRunAt || pendingUpdateIds.includes(sched.id)) && (
                    <button
                      type="button"
                      onClick={() => handleRunNow(sched)}
                      disabled={isRunning || !sched.isActive}
                      title="Run Auto-Pilot now with your latest changes"
                      className="min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isRunning ? (
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin block" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-white" />
                      )}
                      <span>{isRunning ? 'Running...' : 'Run Now'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleActiveSwitch(sched)}
                    disabled={isToggling}
                    aria-label={sched.isActive ? 'Pause rule' : 'Resume rule'}
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center focus:outline-none transition-transform active:scale-95 cursor-pointer ${sched.isActive ? 'text-[#2563EB]' : 'text-[var(--text-secondary)]'}`}
                    title={sched.isActive ? 'Pause Rule' : 'Resume Rule'}
                  >
                    {sched.isActive ? <ToggleRight className="h-8 w-8" /> : <ToggleLeft className="h-8 w-8" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(sched)}
                    aria-label="Edit rule"
                    title="Edit Rule"
                    className="h-11 w-11 flex items-center justify-center text-[var(--text-secondary)] hover:text-[#2563EB] hover:bg-[var(--bg-input)] rounded-xl transition-colors cursor-pointer"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteSchedule(sched.id, sched.name)}
                    aria-label="Delete rule"
                    title="Delete Rule"
                    className="h-11 w-11 flex items-center justify-center text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3-STEP MOBILE-FIRST AUTO-PILOT WIZARD SHEET */}
      {isModalOpen && portalMounted && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false); }}
          className="fixed inset-0 z-[99990] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--bg-card)] border-t sm:border border-[var(--border-color)] rounded-t-3xl sm:rounded-3xl w-full sm:max-w-2xl lg:max-w-3xl h-[92dvh] sm:h-auto sm:max-h-[90vh] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Mobile Drag Handle */}
            <div className="w-10 h-1 rounded-full bg-[var(--border-color)] mx-auto mt-3 sm:hidden shrink-0" />

            {/* Wizard Header + 3-Step Indicator */}
            <div className="px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-[var(--border-color)] shrink-0 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-[#2563EB]/10 rounded-xl text-[#2563EB] shrink-0">
                    <AlarmClock className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base sm:text-lg text-[var(--text-primary)] truncate">
                      {editingSchedule ? 'Edit Auto-Pilot Rule' : 'New Auto-Pilot Rule'}
                    </h3>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Step {wizardStep} of 3 · {wizardStep === 1 ? 'Schedule & Channels' : wizardStep === 2 ? 'Topic & Media' : 'Sample Preview & Save'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close wizard"
                  className="h-10 w-10 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Clickable Step Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--bg-input)] rounded-xl border border-[var(--border-color)]">
                {[
                  { step: 1 as const, label: '1. Schedule' },
                  { step: 2 as const, label: '2. Topic & Media' },
                  { step: 3 as const, label: '3. Preview' },
                ].map((item) => (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setWizardStep(item.step)}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      wizardStep === item.step
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Wizard Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 custom-scrollbar">
              {wizardStep === 1 && (
                <div className="space-y-5 animate-fadeIn">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider block">
                      Rule Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. Daily Founder Insights"
                      className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-base md:text-sm text-[var(--text-primary)] font-semibold focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider block">
                      Target Channels & Accounts
                    </label>
                    <ChannelTargetChips
                      selectablePlatforms={displayPlatforms}
                      connectedPlatforms={connectedPlatforms}
                      connectedAccounts={connectedAccounts}
                      selectedPlatforms={formPlatforms}
                      selectedAccountIds={formAccountIds}
                      onTogglePlatform={(platId) => handleTogglePlatform(platId)}
                      onToggleAccount={(accId, platId) => {
                        setFormAccountIds((prev) =>
                          prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId]
                        );
                        if (!formPlatforms.includes(platId)) {
                          setFormPlatforms((prev) => [...prev, platId]);
                        }
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider block">
                      Active Days
                    </label>
                    <div className="grid grid-cols-7 gap-1.5">
                      {DAYS_OF_WEEK.map((d) => {
                        const isSelected = formDays.includes(d.key);
                        return (
                          <button
                            type="button"
                            key={d.key}
                            onClick={() => handleToggleDay(d.key)}
                            className={`min-h-[44px] rounded-xl font-bold text-xs cursor-pointer transition-all border ${
                              isSelected
                                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                                : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[#2563EB]/40'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-[var(--bg-input)]/60 border border-[var(--border-color)] p-4 rounded-2xl space-y-3.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-[#2563EB] flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>2-Step Review & Publish Timing</span>
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Approval link sent before publish
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1 bg-[var(--bg-card)] border border-[var(--border-color)] p-3 rounded-xl">
                        <label className="text-xs font-bold text-[var(--text-primary)] block">
                          1. Draft & Review Email
                        </label>
                        <p className="text-[11px] text-[var(--text-secondary)]">AI creates draft & sends review link</p>
                        <input
                          type="time"
                          required
                          value={formDraftTime}
                          onChange={(e) => setFormDraftTime(e.target.value)}
                          className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-base md:text-sm text-[var(--text-primary)] font-mono font-bold mt-1"
                        />
                      </div>

                      <div className="space-y-1 bg-[var(--bg-card)] border border-[var(--border-color)] p-3 rounded-xl">
                        <label className="text-xs font-bold text-[var(--text-primary)] block">
                          2. Auto-Publish Time
                        </label>
                        <p className="text-[11px] text-[var(--text-secondary)]">Approved post goes live automatically</p>
                        <input
                          type="time"
                          required
                          value={formTime}
                          onChange={(e) => setFormTime(e.target.value)}
                          className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg px-3 py-1.5 text-base md:text-sm text-[var(--text-primary)] font-mono font-bold mt-1"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[var(--text-secondary)] uppercase">Timezone</label>
                        <select
                          value={formTimezone}
                          onChange={(e) => setFormTimezone(e.target.value)}
                          className="w-full min-h-[42px] bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-base md:text-sm text-[var(--text-primary)] font-medium"
                        >
                          <option value="Asia/Kolkata">IST (UTC+5:30) - India</option>
                          <option value="UTC">UTC (Universal)</option>
                          <option value="America/New_York">EST (UTC-5:00) - New York</option>
                          <option value="America/Los_Angeles">PST (UTC-8:00) - Los Angeles</option>
                          <option value="Europe/London">GMT (UTC+0:00) - London</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-[var(--text-secondary)] uppercase">Frequency</label>
                        <select
                          value={formRepeat}
                          onChange={(e) => setFormRepeat(e.target.value)}
                          className="w-full min-h-[42px] bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-base md:text-sm text-[var(--text-primary)] font-bold"
                        >
                          <option value="DAILY">Daily</option>
                          <option value="WEEKLY">Weekly</option>
                        </select>
                      </div>
                    </div>

                    {(() => {
                      const pipeline = getReviewPipelineNarrative(formDraftTime, formTime);
                      return (
                        <div className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                          pipeline.isOvernight
                            ? 'bg-indigo-50/80 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-700/60 text-indigo-950 dark:text-indigo-100'
                            : 'bg-blue-50/80 dark:bg-blue-950/60 border-blue-200 dark:border-blue-700/60 text-blue-950 dark:text-blue-100'
                        }`}>
                          <div className="flex items-start gap-2">
                            {pipeline.isOvernight ? (
                              <Moon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                            ) : (
                              <Sun className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                            )}
                            <span className="text-xs leading-relaxed font-medium">
                              {pipeline.isOvernight
                                ? `Draft at ${pipeline.draftTimeDisplay} → Review overnight → Publish next day at ${pipeline.publishTimeDisplay}.`
                                : `Draft at ${pipeline.draftTimeDisplay} → Review in email or app → Publish at ${pipeline.publishTimeDisplay}.`}
                            </span>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${pipeline.badgeColorClass}`}>
                            {pipeline.reviewWindowText}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-5 animate-fadeIn min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)]/70 border border-[var(--border-color)]">
                    <span className="text-xs text-[var(--text-secondary)]">
                      Choose <strong className="text-[var(--text-primary)]">either</strong> manual Topic Instructions <strong className="text-[var(--text-primary)]">or</strong> an OmniBrain Docs Journey (or use both together).
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        contentSource.hasContentSource
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                      }`}
                    >
                      {contentSource.mode === 'BOTH'
                        ? 'Topic + Docs Active'
                        : contentSource.mode === 'TOPIC_ONLY'
                        ? 'Topic Instructions Active'
                        : contentSource.mode === 'JOURNEY_ONLY'
                        ? 'Docs Journey Active · Topic Optional'
                        : 'Add Topic or Docs Journey'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[#2563EB] uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
                        <Sparkles className="h-3.5 w-3.5" /> Topic & Content Instructions
                        {contentSource.hasJourney && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 normal-case tracking-normal">
                            Optional · Using Docs Journey
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={handleEnhanceTopic}
                        disabled={isEnhancingTopic || !formTopic.trim()}
                        className="min-h-[36px] flex items-center gap-1.5 text-xs font-bold text-[#2563EB] bg-[#2563EB]/10 hover:bg-[#2563EB]/15 px-3 py-1 rounded-xl transition-all disabled:opacity-40 cursor-pointer"
                      >
                        <Wand2 className={`w-3.5 h-3.5 ${isEnhancingTopic ? 'animate-spin' : ''}`} />
                        <span>{isEnhancingTopic ? 'Improving...' : 'Improve with AI'}</span>
                      </button>
                    </div>

                    <textarea
                      rows={5}
                      value={formTopic}
                      onChange={(e) => setFormTopic(e.target.value)}
                      placeholder={
                        contentSource.hasJourney
                          ? `Optional extra guidance — your uploaded Docs Journey ("${formJourneyPlan?.title}") already drives each day's topic...`
                          : 'Describe recurring themes or lessons — OR leave blank and upload PDFs/PPTX/DOCX in OmniBrain Journey Studio below...'
                      }
                      className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl p-4 text-base md:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB] resize-y leading-relaxed"
                    />

                    {promptAngles && promptAngles.length > 0 && (
                      <div className="p-3 bg-[var(--bg-input)]/50 border border-[var(--border-color)] rounded-2xl space-y-2 animate-fadeIn">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--text-primary)]">Suggested Ideas (tap to apply)</span>
                          <button
                            type="button"
                            onClick={() => setPromptAngles([])}
                            className="text-xs text-[var(--text-secondary)] hover:text-rose-500 font-semibold cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {promptAngles.map((angle) => (
                            <button
                              key={angle.id}
                              type="button"
                              onClick={() => {
                                setFormTopic(angle.prompt);
                                toast.success(`Applied ${angle.badge}`);
                              }}
                              className="text-left p-3 bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[#2563EB] rounded-xl transition-all cursor-pointer"
                            >
                              <span className="text-[11px] font-bold text-[#2563EB] block mb-1">{angle.badge}</span>
                              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{angle.prompt}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Writing Tone Horizontal Scroll Strip */}
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                        Writing Tone
                      </label>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[var(--text-secondary)] hidden sm:inline mr-1">
                          Swipe / scroll
                        </span>
                        <button
                          type="button"
                          onClick={() => toneScrollRef.current?.scrollBy({ left: -200, behavior: 'smooth' })}
                          aria-label="Scroll writing tones left"
                          className="h-7 w-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] hover:border-[#2563EB]/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toneScrollRef.current?.scrollBy({ left: 200, behavior: 'smooth' })}
                          aria-label="Scroll writing tones right"
                          className="h-7 w-7 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)] hover:border-[#2563EB]/40 text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div
                      ref={toneScrollRef}
                      className="flex items-center gap-2 overflow-x-auto pb-1.5 scroll-smooth snap-x snap-proximity custom-scrollbar min-w-0"
                    >
                      {TONES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setFormTone(t.id)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 snap-start border transition-all cursor-pointer ${
                            formTone === t.id
                              ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                              : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Format & Style Controls */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-secondary)] font-bold uppercase block">Format</label>
                      <select
                        value={formFormatStyle}
                        onChange={(e) => setFormFormatStyle(e.target.value)}
                        className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-2.5 py-2 text-[var(--text-primary)] text-base md:text-xs font-medium"
                      >
                        <option value="DYNAMIC_AUTO">Dynamic Mix</option>
                        <option value="PARAGRAPHS">Paragraphs</option>
                        <option value="BULLETS">Bullet List</option>
                        <option value="ONE_LINERS">One-Liners</option>
                        <option value="CAROUSEL">Carousel</option>
                        <option value="THREAD">Thread</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-secondary)] font-bold uppercase block">Length</label>
                      <select
                        value={formContentLength}
                        onChange={(e) => setFormContentLength(e.target.value)}
                        className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-2.5 py-2 text-[var(--text-primary)] text-base md:text-xs font-medium"
                      >
                        <option value="SHORT">Short</option>
                        <option value="BALANCED">Balanced</option>
                        <option value="LONG">Deep Dive</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-secondary)] font-bold uppercase block">Emojis</label>
                      <select
                        value={formEmojiDensity}
                        onChange={(e) => setFormEmojiDensity(e.target.value)}
                        className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-2.5 py-2 text-[var(--text-primary)] text-base md:text-xs font-medium"
                      >
                        <option value="NONE">None</option>
                        <option value="LOW">Low</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="HIGH">High</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-[var(--text-secondary)] font-bold uppercase block">Hashtags</label>
                      <select
                        value={formHashtagCount}
                        onChange={(e) => setFormHashtagCount(e.target.value)}
                        className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-2.5 py-2 text-[var(--text-primary)] text-base md:text-xs font-medium"
                      >
                        <option value="NONE">None</option>
                        <option value="FEW">1–3 Tags</option>
                        <option value="MODERATE">4–6 Tags</option>
                        <option value="RICH">7+ Tags</option>
                      </select>
                    </div>
                  </div>

                  {/* Either/Or Separator between Topic Instructions and Multi-Doc Journey Studio */}
                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1 bg-[var(--border-color)]" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] px-2.5 py-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-color)]">
                      {contentSource.hasTopic ? 'OR Combine With Docs Journey (Optional)' : 'OR Upload Docs Instead of Typing'}
                    </span>
                    <div className="h-px flex-1 bg-[var(--border-color)]" />
                  </div>

                  {/* OmniBrain Multi-Format Scanner + Phase Journey Planner + Voice DNA */}
                  <OmniBrainJourneyPlanner
                    topicPrompt={formTopic}
                    selectedJourney={formJourneyPlan}
                    onSelectJourney={setFormJourneyPlan}
                    voiceSamples={formVoiceSamples}
                    onVoiceSamplesChange={setFormVoiceSamples}
                  />

                  {/* Post Image Mode Studio */}
                  <CampaignCreativeStudio
                    campaignTopic={contentSource.effectivePreviewPrompt}
                    imageMode={formImageMode}
                    onImageModeChange={setFormImageMode}
                    customImageUrl={formCustomImageUrl}
                    onCustomImageUrlChange={setFormCustomImageUrl}
                    uploadingMedia={uploadingScheduleMedia}
                    onUploadCustomMedia={handleUploadScheduleCustomMedia}
                    imageConfig={formImageConfig}
                    onImageConfigChange={setFormImageConfig}
                    onImageClick={(url, title) => setSelectedImageModal({ url, title })}
                    assets={generatedAssets}
                    onAssetsUpdate={setGeneratedAssets}
                  />
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-5 animate-fadeIn">
                  {/* Rule Summary Card */}
                  <div className="bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">Rule</span>
                      <span className="font-bold text-[var(--text-primary)] truncate block">{formName || 'Daily Auto-Post'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">Draft → Live</span>
                      <span className="font-mono font-bold text-[var(--text-primary)]">{formDraftTime} → {formTime}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">Days</span>
                      <span className="font-bold text-[var(--text-primary)]">{formatDaysSummary(formDays)}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--text-secondary)] block">Channels</span>
                      <span className="font-bold text-[#2563EB]">{formPlatforms.join(', ')}</span>
                    </div>
                    {(formJourneyPlan || formVoiceSamples.length > 0) && (
                      <div className="col-span-2 sm:col-span-4 pt-2 border-t border-[var(--border-color)] flex flex-wrap items-center gap-2">
                        {formJourneyPlan && (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20">
                            OmniBrain Journey: {formJourneyPlan.title} ({formJourneyPlan.phases.length} phases)
                          </span>
                        )}
                        {formVoiceSamples.length > 0 && (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            Voice DNA: {formVoiceSamples.length} manual post sample{formVoiceSamples.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Sample Post Preview Generator */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-[#2563EB]" />
                        <span>Sample Post Preview</span>
                      </h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Test how your Auto-Pilot prompt reads on each channel before saving.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handlePreviewSampleAi}
                      disabled={generatingSample || formPlatforms.length === 0}
                      className="min-h-[42px] flex items-center gap-1.5 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-600 px-4 py-2 rounded-xl transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${generatingSample ? 'animate-spin' : ''}`} />
                      <span>{generatingSample ? 'Generating...' : sampleDrafts ? 'Regenerate Sample' : 'Generate Sample'}</span>
                    </button>
                  </div>

                  {!sampleDrafts ? (
                    <div className="bg-[var(--bg-input)]/50 border border-[var(--border-color)] border-dashed rounded-2xl p-8 text-center space-y-2">
                      <Zap className="h-7 w-7 text-[#2563EB] mx-auto" />
                      <h5 className="text-xs font-bold text-[var(--text-primary)]">No Sample Generated Yet</h5>
                      <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto">
                        Tap <strong>Generate Sample</strong> above to preview your automated posts, or save your rule right away.
                      </p>
                    </div>
                  ) : (
                    <div className="flex sm:grid sm:grid-cols-2 gap-3 overflow-x-auto sm:overflow-visible snap-x snap-mandatory pb-1">
                      {formPlatforms.map((plat) => {
                        const text = sampleDrafts[plat] || '';
                        return (
                          <div
                            key={plat}
                            className="w-[82vw] sm:w-full shrink-0 snap-center bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 shadow-xs space-y-2.5"
                          >
                            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-color)]">
                              <div className="flex items-center gap-2">
                                <PlatformIcon platform={plat} className="h-5 w-5" />
                                <span className="text-xs font-bold uppercase text-[var(--text-primary)]">{plat}</span>
                              </div>
                              {generatedAssets.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedImageModal({ url: generatedAssets[0].url, title: `${plat} Preview Visual` })}
                                  className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                                >
                                  View Visual
                                </button>
                              )}
                            </div>

                            {generatedAssets.length > 0 && (
                              <img
                                src={generatedAssets[0].url}
                                alt="Sample Visual"
                                className="w-full h-36 object-cover rounded-xl border border-[var(--border-color)] cursor-pointer"
                                onClick={() => setSelectedImageModal({ url: generatedAssets[0].url, title: `${plat} Preview Visual` })}
                              />
                            )}

                            <textarea
                              value={text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSampleDrafts((prev) => ({ ...(prev || {}), [plat]: val }));
                              }}
                              rows={5}
                              className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3 text-base md:text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB] resize-y"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Wizard Footer */}
            <div className="px-5 sm:px-6 py-4 pb-safe border-t border-[var(--border-color)] bg-[var(--bg-card)] flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => (wizardStep === 1 ? setIsModalOpen(false) : setWizardStep((wizardStep - 1) as 1 | 2))}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-[var(--text-primary)] text-xs font-bold cursor-pointer"
              >
                {wizardStep === 1 ? 'Cancel' : '← Back'}
              </button>

              <div className="flex items-center gap-2">
                {editingSchedule && wizardStep < 3 && (
                  <button
                    type="button"
                    onClick={handleSaveSchedule}
                    disabled={saving || hasZeroSelectedActivePlatform}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-input)] text-xs font-bold text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Now'}
                  </button>
                )}

                {wizardStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (wizardStep === 2 && !contentSource.hasContentSource) {
                        toast.error('Please add Topic & Content Instructions OR scan documents in OmniBrain Journey Studio.');
                        return;
                      }
                      setWizardStep((wizardStep + 1) as 2 | 3);
                    }}
                    disabled={wizardStep === 1 && hasZeroSelectedActivePlatform}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <span>Next: {wizardStep === 1 ? 'Topic & Media' : 'Preview & Save'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveSchedule}
                    disabled={saving || hasZeroSelectedActivePlatform}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{editingSchedule ? 'Save Changes' : 'Activate Auto-Pilot'}</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* LIGHTBOX POPUP */}
      {selectedImageModal && portalMounted && createPortal(
        <div onClick={() => setSelectedImageModal(null)} className="fixed inset-0 z-[99999999] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 cursor-pointer">
          <div onClick={(e) => e.stopPropagation()} className="relative max-w-5xl w-full flex items-center justify-center">
            <button
              type="button"
              onClick={() => setSelectedImageModal(null)}
              aria-label="Close image preview"
              className="absolute -top-12 right-0 h-11 w-11 flex items-center justify-center text-white bg-black/60 hover:bg-black/80 rounded-full border border-white/15 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={selectedImageModal.url} alt={selectedImageModal.title} className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/10" />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default SchedulingDispatcher;