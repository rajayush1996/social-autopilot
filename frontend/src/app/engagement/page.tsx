'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  MessageSquare, 
  ThumbsUp, 
  Zap, 
  ShieldCheck, 
  Save, 
  CheckCircle2, 
  Clock, 
  Layers, 
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Sparkles,
  Link2,
  Lock
} from 'lucide-react';
import ApiService from '@/services/apiService';
import { SocialAccount } from '@/lib/api';
import { useToast } from '@/context/ToastContext';

export type AllowedPlatform = 'LINKEDIN' | 'X' | 'INSTAGRAM' | 'FACEBOOK';

interface PlatformEngagementRule {
  autoLike: boolean;
  autoComment: boolean;
  commentDelaySeconds: number;
  firstCommentTemplate: string;
  commentStrategy?: 'AI_SMART' | 'CUSTOM_TEMPLATE';
}

interface EngagementSettings {
  LINKEDIN: PlatformEngagementRule;
  X: PlatformEngagementRule;
  INSTAGRAM: PlatformEngagementRule;
  FACEBOOK: PlatformEngagementRule;
}

const DEFAULT_SETTINGS: EngagementSettings = {
  LINKEDIN: {
    autoLike: true,
    autoComment: true,
    commentDelaySeconds: 4,
    firstCommentTemplate: '🔗 Try OmniSync today: https://omnisyncapp.com \n\n#DevTools #AI #Automation',
    commentStrategy: 'AI_SMART',
  },
  X: {
    autoLike: true,
    autoComment: false,
    commentDelaySeconds: 3,
    firstCommentTemplate: '📌 Follow for daily AI & developer automation insights!',
    commentStrategy: 'AI_SMART',
  },
  INSTAGRAM: {
    autoLike: true,
    autoComment: true,
    commentDelaySeconds: 5,
    firstCommentTemplate: '✨ Save this post & check out the link in bio for more details!',
    commentStrategy: 'AI_SMART',
  },
  FACEBOOK: {
    autoLike: true,
    autoComment: true,
    commentDelaySeconds: 4,
    firstCommentTemplate: '🌐 Visit our official page for more updates and product news!',
    commentStrategy: 'AI_SMART',
  },
};

export default function EngagementStudioPage() {
  const [settings, setSettings] = useState<EngagementSettings>(DEFAULT_SETTINGS);
  const [activePlatform, setActivePlatform] = useState<AllowedPlatform>('LINKEDIN');
  const [connectedAccounts, setConnectedAccounts] = useState<SocialAccount[]>([]);
  const [visiblePlatforms, setVisiblePlatforms] = useState<AllowedPlatform[]>(['LINKEDIN']);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const toast = useToast();

  useEffect(() => {
    // 1. Load persisted engagement settings from localStorage
    const saved = localStorage.getItem('engagement_studio_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Partial<EngagementSettings>;
        queueMicrotask(() => setSettings((prev) => ({ ...prev, ...parsed })));
      } catch (e) {
        console.error('Failed to parse engagement settings:', e);
      }
    }

    // 2. Fetch User Role, Engagement Rules & Real Connected Accounts
    const initData = async () => {
      try {
        const [meRes, activeAccs, serverEngagement] = await Promise.all([
          ApiService.getMe(),
          ApiService.getConnectedAccounts(),
          ApiService.getEngagementSettings().catch(() => null),
        ]);

        if (serverEngagement && typeof serverEngagement === 'object') {
          setSettings((prev) => ({ ...prev, ...serverEngagement }));
          try {
            localStorage.setItem('engagement_studio_settings', JSON.stringify(serverEngagement));
          } catch {}
        }

        if (Array.isArray(activeAccs)) {
          setConnectedAccounts(activeAccs);
        }

        const planAllowed = meRes && Array.isArray(meRes.allowedPlatforms) && meRes.allowedPlatforms.length > 0
          ? meRes.allowedPlatforms.map((p: string) => p.toUpperCase() as AllowedPlatform)
          : (['LINKEDIN'] as AllowedPlatform[]);

        // Allowed platforms on the user's plan are always visible & configurable.
        // Even if not connected yet, the user can set automation rules which activate once connected.
        setVisiblePlatforms(planAllowed);

        if (planAllowed.length > 0) {
          setActivePlatform((prev) => (planAllowed.includes(prev) ? prev : planAllowed[0]));
        }
      } catch (err) {
        console.warn('Failed to load accounts/permissions in Engagement Studio:', err);
        setVisiblePlatforms([]);
      } finally {
        setLoading(false);
      }
    };

    initData();
  }, []);

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      const savedSettings = await ApiService.saveEngagementSettings(settings);
      localStorage.setItem('engagement_studio_settings', JSON.stringify(savedSettings || settings));
      setSavedSuccess(true);
      toast.showToast('Engagement rules saved', 'success');
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (e) {
      console.error('Failed to save engagement settings:', e);
      toast.showToast('Could not save engagement rules', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const currentRule = settings[activePlatform] || DEFAULT_SETTINGS.LINKEDIN;

  const updateCurrentRule = <K extends keyof PlatformEngagementRule>(
    field: K,
    value: PlatformEngagementRule[K]
  ) => {
    setSettings((prev) => ({
      ...prev,
      [activePlatform]: {
        ...prev[activePlatform],
        [field]: value,
      },
    }));
  };

  const isCurrentPlatformConnected = connectedAccounts.some(
    (acc) => acc.platform.toUpperCase() === activePlatform && acc.isActive
  );

  return (
    <div className="w-full max-w-full 2xl:max-w-[1600px] mx-auto space-y-6 pb-24 sm:pb-8">
      {/* Header */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
                Engagement
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                Post-Publish Rules
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
              Configure automated first comments and safe post-publication engagement across your channels.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={isSaving}
            className="hidden sm:inline-flex min-h-[44px] px-5 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {savedSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className={`w-4 h-4 ${isSaving ? 'animate-spin' : ''}`} />
                <span>{isSaving ? 'Saving...' : 'Save Rules'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Channel Tabs */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
            Channels ({visiblePlatforms.length})
          </span>
          <Link
            href="/accounts"
            className="min-h-[36px] text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Manage Channels</span>
          </Link>
        </div>

        <div className="flex items-center gap-2 border-b border-[var(--border-color)] pb-3 overflow-x-auto scrollbar-none">
          {visiblePlatforms.map((plat) => {
            const isConnected = connectedAccounts.some(
              (acc) => acc.platform.toUpperCase() === plat && acc.isActive
            );

            return (
              <button
                key={plat}
                type="button"
                onClick={() => setActivePlatform(plat)}
                className={`min-h-[44px] px-4 py-2 rounded-xl font-semibold text-xs transition-colors flex items-center gap-2 cursor-pointer border shrink-0 ${
                  activePlatform === plat
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-color)] hover:bg-[var(--bg-input)]'
                }`}
              >
                <span className="capitalize">{plat === 'X' ? 'X (Twitter)' : plat === 'FACEBOOK' ? 'Facebook Page' : plat.toLowerCase()}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}
                  title={isConnected ? 'Connected' : 'Not Connected'}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Settings Grid */}
      {visiblePlatforms.length === 0 ? (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center mx-auto">
            <Zap className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-[var(--text-primary)]">No Channels Available</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Connect a channel on the Channels page to configure automated first comments and engagement rules.
            </p>
          </div>
          <Link
            href="/accounts"
            className="min-h-[44px] px-5 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-semibold transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Link2 className="w-4 h-4" />
            <span>Connect Channels</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Automation Toggles & Rules (2 Cols) */}
          <div className="lg:col-span-2 space-y-5">
          {/* Card 1: Auto-Like */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 shrink-0">
                  <ThumbsUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center flex-wrap gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                      Auto-Like After Publish
                    </h3>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      35s–65s randomized delay
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    Automatically likes your post after a natural randomized delay to support early feed visibility.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0 min-h-[44px]">
                <input
                  type="checkbox"
                  checked={currentRule.autoLike}
                  onChange={(e) => updateCurrentRule('autoLike', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-1/2 after:-translate-y-1/2 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]" />
              </label>
            </div>

            {activePlatform !== 'LINKEDIN' && (
              <div className="p-3 bg-[var(--bg-input)] rounded-xl border border-[var(--border-color)] text-xs text-[var(--text-secondary)] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  Meta and X restrict automated likes. Auto-like runs on LinkedIn only.
                </span>
              </div>
            )}
          </div>

          {/* Card 2: Auto-Post First Comment Rules */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-start sm:items-center justify-between gap-4 border-b border-[var(--border-color)] pb-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20 shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    Auto-Post First Comment
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Post links and CTAs in the first comment to keep main post reach unaffected.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0 min-h-[44px]">
                <input
                  type="checkbox"
                  checked={currentRule.autoComment}
                  onChange={(e) => updateCurrentRule('autoComment', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-1/2 after:-translate-y-1/2 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]" />
              </label>
            </div>

            {currentRule.autoComment && (
              <div className="space-y-5">
                {/* AI Smart Comment Toggle */}
                <div className="flex items-center justify-between gap-4 p-4 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-[#2563EB]/10 text-[#2563EB] shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)]">
                        AI Smart Comment
                      </h4>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Automatically writes a relevant first comment from your post content.
                      </p>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0 min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={(currentRule.commentStrategy || 'AI_SMART') === 'AI_SMART'}
                      onChange={(e) => updateCurrentRule('commentStrategy', e.target.checked ? 'AI_SMART' : 'CUSTOM_TEMPLATE')}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-1/2 after:-translate-y-1/2 after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]" />
                  </label>
                </div>

                {/* Custom template or AI active callout */}
                {currentRule.commentStrategy === 'CUSTOM_TEMPLATE' ? (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between">
                      <span>Custom First Comment</span>
                      <span className="text-[11px] text-[var(--text-secondary)]">Links or CTA</span>
                    </label>
                    <textarea
                      rows={3}
                      value={currentRule.firstCommentTemplate}
                      onChange={(e) => updateCurrentRule('firstCommentTemplate', e.target.value)}
                      placeholder="Enter your custom first comment template..."
                      className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder-[var(--text-secondary)] rounded-xl p-3.5 text-base md:text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 font-sans"
                    />
                  </div>
                ) : (
                  <div className="p-3.5 bg-[#2563EB]/10 border border-[#2563EB]/20 rounded-xl text-xs text-[#2563EB] font-medium flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      AI Smart Comment is enabled and will generate a contextual first comment after each publish.
                    </span>
                  </div>
                )}

                {/* Delay Picker */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--text-primary)]">
                      Comment Delay
                    </label>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#2563EB] text-white tabular-nums">
                      {currentRule.commentDelaySeconds}s
                    </span>
                  </div>

                  <input
                    type="range"
                    min={2}
                    max={30}
                    step={1}
                    value={currentRule.commentDelaySeconds}
                    onChange={(e) => updateCurrentRule('commentDelaySeconds', parseInt(e.target.value))}
                    className="w-full h-3 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg appearance-none cursor-pointer accent-[#2563EB]"
                  />

                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Recommended delay: 3–5 seconds after publishing.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Channel Status & Tips */}
        <div className="space-y-5">
          {/* Card 3: Channel Status */}
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <span>Channel Status</span>
              </div>
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1.5 ${
                isCurrentPlatformConnected ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isCurrentPlatformConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {isCurrentPlatformConnected ? 'Connected' : 'Not Connected'}
              </span>
            </div>

            <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl divide-y divide-[var(--border-color)]">
              <div className="flex items-center justify-between p-3 text-xs">
                <span className="text-[var(--text-secondary)]">Channel</span>
                <span className="font-semibold text-[var(--text-primary)]">{activePlatform}</span>
              </div>
              <div className="flex items-center justify-between p-3 text-xs">
                <span className="text-[var(--text-secondary)]">Auto-Like</span>
                <span className={`font-semibold px-2 py-0.5 rounded-full text-[11px] ${
                  currentRule.autoLike ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-gray-500/10 text-[var(--text-secondary)]'
                }`}>
                  {currentRule.autoLike ? 'Enabled' : 'Disabled'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 text-xs">
                <span className="text-[var(--text-secondary)]">First Comment</span>
                <span className={`font-semibold px-2 py-0.5 rounded-full text-[11px] ${
                  currentRule.autoComment ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-gray-500/10 text-[var(--text-secondary)]'
                }`}>
                  {currentRule.autoComment ? (currentRule.commentStrategy === 'CUSTOM_TEMPLATE' ? 'Custom Template' : 'AI Smart') : 'Disabled'}
                </span>
              </div>
            </div>

            {!isCurrentPlatformConnected ? (
              <div className="p-3.5 bg-amber-500/10 rounded-xl border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{activePlatform} Not Connected</span>
                </div>
                <p className="leading-relaxed">
                  Connect {activePlatform} on the Channels page to enable automated comments and engagement.
                </p>
                <Link
                  href="/accounts"
                  className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline pt-1"
                >
                  <span>Connect {activePlatform}</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            ) : (
              <div className="p-3.5 bg-[var(--bg-input)] rounded-xl border border-[var(--border-color)] text-xs text-[var(--text-secondary)] leading-relaxed">
                Keeping external links in the first comment instead of the post body helps protect organic feed reach.
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Sticky Mobile Save Bar */}
      {visiblePlatforms.length > 0 && (
        <div className="sm:hidden fixed inset-x-0 bottom-[64px] z-30 bg-[var(--bg-card)]/95 backdrop-blur-md border-t border-[var(--border-color)] px-4 py-3">
          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={isSaving}
            className="w-full min-h-[44px] px-4 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {savedSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className={`w-4 h-4 ${isSaving ? 'animate-spin' : ''}`} />
                <span>{isSaving ? 'Saving...' : 'Save Engagement Rules'}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
