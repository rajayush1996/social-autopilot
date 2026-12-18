'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  PenTool,
  Radio,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import ApiService from '@/services/apiService';
import { Post, SocialAccount, User } from '@/lib/api';
import PlatformIcon from '@/components/PlatformIcon';
import { formatDateTimeFriendly } from '@/utils/date';
import { diagnosePost, extractCleanPostText } from '@/utils/recommendationEngine';

interface DashboardWidgetsProps {
  user: User | null;
  posts: Post[];
  accounts: SocialAccount[];
  onRefreshData?: () => void;
  onOpenBrandVoice?: () => void;
}

export default function DashboardWidgets({
  user,
  posts,
  accounts,
  onOpenBrandVoice,
}: DashboardWidgetsProps) {
  const router = useRouter();
  const [quickIdea, setQuickIdea] = useState('');
  const [peakSummary, setPeakSummary] = useState<string>('Thu · 4:00 PM');

  useEffect(() => {
    ApiService.getAudiencePeakTimes()
      .then((res) => {
        const formatted = res?.activePrimeWindow?.timeFormatted || res?.activePrimeWindow?.time;
        if (formatted) {
          setPeakSummary(formatted);
        }
      })
      .catch(() => {});
  }, []);

  const [renderNow] = useState(() => Date.now());
  const safePosts = Array.isArray(posts) ? posts : [];
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const activeAccounts = safeAccounts.filter((a) => a?.isActive !== false);
  const inactiveOrExpiringAccounts = safeAccounts.filter((a) => {
    if (a?.isActive === false) return true;
    if (!a?.expiresAt) return false;
    const msLeft = new Date(a.expiresAt).getTime() - renderNow;
    return msLeft > 0 && msLeft < 48 * 60 * 60 * 1000;
  });

  const rawAllowed = (user as (User & { allowedPlatforms?: string[] }) | null)?.allowedPlatforms;
  const allowedPlatforms: string[] =
    Array.isArray(rawAllowed) && rawAllowed.length > 0
      ? rawAllowed.map((p: string) => String(p).toUpperCase())
      : ['LINKEDIN', 'INSTAGRAM'];

  const scheduledPosts = safePosts
    .filter((p) => p?.status === 'SCHEDULED')
    .sort((a, b) => {
      const tA = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
      const tB = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
      return tA - tB;
    });

  const draftPosts = safePosts.filter((p) => p?.status === 'DRAFT');
  const upcomingItems = [...scheduledPosts, ...draftPosts].slice(0, 4);

  const sevenDaysAgo = renderNow - 7 * 24 * 60 * 60 * 1000;
  const publishedPosts = safePosts
    .filter((p) => p?.status === 'PUBLISHED')
    .sort((a, b) => {
      const tA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const tB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return tB - tA;
    });
  const publishedLast7d = publishedPosts.filter(
    (p) => p.publishedAt && new Date(p.publishedAt).getTime() >= sevenDaysAgo
  ).length;

  const isAdmin =
    user?.role?.toUpperCase() === 'SUPER_ADMIN' || user?.role?.toUpperCase() === 'ADMIN';
  const creditsDisplay = isAdmin ? '∞' : String(user?.aiCredits ?? 0);
  const lowCredits = !isAdmin && (user?.aiCredits ?? 0) < 5;

  const latestPublished = publishedPosts[0] || null;
  const latestCheck = latestPublished ? diagnosePost(latestPublished, publishedPosts) : null;

  const handleQuickDraftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickIdea.trim();
    if (!cleaned) {
      router.push('/composer');
      return;
    }
    router.push(`/composer?prompt=${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="space-y-6">
      {/* Smart Actionable Alert Strip (Only rendered when setup or channel health needs attention) */}
      {activeAccounts.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[#2563EB]/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
              <Radio className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Connect your first channel to start publishing
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Link LinkedIn, Instagram, X, or Facebook in one click with official OAuth.
              </p>
            </div>
          </div>
          <Link
            href="/accounts"
            className="min-h-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <span>Connect Channel</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : inactiveOrExpiringAccounts.length > 0 ? (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                {inactiveOrExpiringAccounts[0].platform} token needs attention
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Reconnect or refresh it on Channels so upcoming scheduled posts don&apos;t pause.
              </p>
            </div>
          </div>
          <Link
            href="/accounts"
            className="min-h-[40px] px-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <span>Check Channels</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : !user?.brandContext && onOpenBrandVoice ? (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              Set your Brand Voice in 20 seconds
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Helps generated drafts match your industry, tone, and audience.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBrandVoice}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            Set Voice
          </button>
        </div>
      ) : null}

      {/* 4 Minimal Metric Tiles (2x2 Mobile, 4x1 Desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          href="/posts"
          className="bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[#2563EB]/40 rounded-2xl p-4 sm:p-5 transition-colors space-y-1.5"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">Scheduled</span>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--text-primary)]">
            {scheduledPosts.length}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] block">
            {draftPosts.length} draft{draftPosts.length === 1 ? '' : 's'} waiting
          </span>
        </Link>

        <Link
          href="/analytics"
          className="bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[#2563EB]/40 rounded-2xl p-4 sm:p-5 transition-colors space-y-1.5"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">Published (7d)</span>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--text-primary)]">
            {publishedLast7d}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] block">
            {publishedPosts.length} total all-time
          </span>
        </Link>

        <Link
          href="/accounts"
          className="bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[#2563EB]/40 rounded-2xl p-4 sm:p-5 transition-colors space-y-1.5"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">Channels</span>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--text-primary)]">
            {activeAccounts.length}
            <span className="text-sm font-semibold text-[var(--text-secondary)]"> / {allowedPlatforms.length}</span>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] block">
            {activeAccounts.length > 0 ? 'Active & synced' : 'Link an account'}
          </span>
        </Link>

        <Link
          href="/profile"
          className="bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[#2563EB]/40 rounded-2xl p-4 sm:p-5 transition-colors space-y-1.5"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">AI Credits</span>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-[var(--text-primary)]">
            {creditsDisplay}
          </div>
          <span className={`text-[11px] block font-medium ${lowCredits ? 'text-amber-500' : 'text-[var(--text-secondary)]'}`}>
            {lowCredits ? 'Running low · Upgrade' : `${user?.plan || 'FREE'} plan`}
          </span>
        </Link>
      </div>

      {/* Main 2-Column Workspace: Upcoming Queue + Quick Idea Capture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Coming Up Next */}
        <div className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Coming Up Next</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Your next scheduled posts and saved drafts
              </p>
            </div>
            <Link
              href="/posts"
              className="text-xs font-bold text-[#2563EB] hover:underline flex items-center gap-1 shrink-0"
            >
              <span>All Posts</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {upcomingItems.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3 border border-dashed border-[var(--border-color)] rounded-xl">
              <Calendar className="h-8 w-8 text-[var(--text-secondary)] mx-auto opacity-60" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--text-primary)]">Nothing scheduled yet</p>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
                  Draft a single post now or turn on Auto-Pilot to build a consistent weekly queue.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
                <Link
                  href="/composer"
                  className="min-h-[40px] w-full sm:w-auto px-4 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Write a Post</span>
                </Link>
                <Link
                  href="/schedules"
                  className="min-h-[40px] w-full sm:w-auto px-4 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] inline-flex items-center justify-center"
                >
                  Set Auto-Pilot
                </Link>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-color)]">
              {upcomingItems.map((post) => {
                const isScheduled = post.status === 'SCHEDULED';
                const cleanPreview = extractCleanPostText(post.content || '') || 'Untitled post';
                const firstPlat = Array.isArray(post.targetPlatforms) ? post.targetPlatforms[0] : 'LINKEDIN';

                return (
                  <Link
                    key={post.id}
                    href="/posts"
                    className="py-3.5 flex items-start justify-between gap-3 hover:bg-[var(--bg-input)]/40 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] flex items-center justify-center shrink-0 mt-0.5">
                        <PlatformIcon platform={firstPlat} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] line-clamp-1">
                          {cleanPreview}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isScheduled ? 'bg-[#2563EB]' : 'bg-amber-500'
                              }`}
                            />
                            {isScheduled ? 'Scheduled' : 'Draft'}
                          </span>
                          <span>·</span>
                          <span>
                            {isScheduled && post.scheduledAt
                              ? formatDateTimeFriendly(post.scheduledAt)
                              : 'Ready to review'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span className="text-xs font-bold text-[#2563EB] shrink-0 pt-1">Open</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Quick Idea Capture & Channel Summary */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleQuickDraftSubmit}
            className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-6 space-y-3.5"
          >
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Quick Idea Capture</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Drop a rough thought and turn it into platform-tailored drafts.
              </p>
            </div>
            <textarea
              rows={3}
              value={quickIdea}
              onChange={(e) => setQuickIdea(e.target.value)}
              placeholder="e.g. 3 mistakes we avoided launching our product this week..."
              className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] p-3 text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[#2563EB] resize-none"
            />
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Draft in New Post</span>
            </button>
          </form>

          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Channels &amp; Best Time</h3>
              <Link href="/analytics" className="text-xs font-bold text-[#2563EB] hover:underline">
                Analytics →
              </Link>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-input)]/60 border border-[var(--border-color)] text-xs">
              <span className="text-[var(--text-secondary)] flex items-center gap-1.5 font-medium">
                <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                Next Best Time
              </span>
              <span className="font-bold text-[var(--text-primary)]">{peakSummary}</span>
            </div>

            {activeAccounts.length > 0 && (
              <div className="space-y-2 pt-1">
                {activeAccounts.slice(0, 4).map((acc) => (
                  <div key={acc.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlatformIcon platform={acc.platform} className="h-4 w-4 shrink-0" />
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        {acc.username}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Connected
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Latest Post Check Summary (Only when user has published posts) */}
      {latestCheck && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-mono font-extrabold text-sm shrink-0">
              {latestCheck.overallScore}
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1">
                  <TrendingUp className="h-3.5 w-3.5 text-[#2563EB]" />
                  Latest Post Check · {latestCheck.verdictLabel}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {latestCheck.prescriptions?.[0]?.action || latestCheck.snippet}
              </p>
            </div>
          </div>

          <Link
            href={`/composer?hook=${encodeURIComponent(latestCheck.improvedHook || '')}`}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--bg-input)] hover:bg-[#2563EB] text-[var(--text-primary)] hover:text-white border border-[var(--border-color)] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Improve Next Hook</span>
          </Link>
        </div>
      )}
    </div>
  );
}
