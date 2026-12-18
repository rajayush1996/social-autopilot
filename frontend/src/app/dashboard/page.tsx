'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Plus, Compass, MessageSquare } from 'lucide-react';
import ApiService from '@/services/apiService';
import { Post, SocialAccount, User } from '@/lib/api';
import DashboardWidgets from '@/components/DashboardWidgets';
import DashboardCopilot from '@/components/DashboardCopilot';
import OnboardingModal from '@/components/OnboardingModal';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const fetchDashboardData = async () => {
    try {
      const [profile, linkedAccounts, postsList] = await Promise.all([
        ApiService.getMe(),
        ApiService.getConnectedAccounts(),
        ApiService.getPosts(),
      ]);

      setUser(profile);
      setAccounts(linkedAccounts);
      setPosts(postsList);

      if (
        profile &&
        !profile.brandContext &&
        !localStorage.getItem('onboarding_completed') &&
        !localStorage.getItem('onboarding_dismissed')
      ) {
        setShowOnboarding(true);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      ApiService.getMe(),
      ApiService.getConnectedAccounts(),
      ApiService.getPosts(),
    ])
      .then(([profile, linkedAccounts, postsList]) => {
        if (!active) return;
        setUser(profile);
        setAccounts(linkedAccounts);
        setPosts(postsList);
        if (
          profile &&
          !profile.brandContext &&
          !localStorage.getItem('onboarding_completed') &&
          !localStorage.getItem('onboarding_dismissed')
        ) {
          setShowOnboarding(true);
        }
      })
      .catch((err) => {
        console.error('Failed to load dashboard data:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRefreshWorkspace = async () => {
    setSyncing(true);
    try {
      await ApiService.triggerSchedulerSync().catch(() => {});
      await fetchDashboardData();
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-8 animate-fadeIn w-full max-w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-color)]">
          <div className="space-y-2">
            <div className="h-7 w-48 rounded-lg skeleton-shimmer" />
            <div className="h-4 w-64 rounded-lg skeleton-shimmer" />
          </div>
          <div className="h-10 w-36 rounded-xl skeleton-shimmer" />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 skeleton-shimmer" />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-72 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl skeleton-shimmer" />
          <div className="lg:col-span-5 h-72 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  const firstName = user?.name ? user.name.trim().split(' ')[0] : 'Creator';
  const scheduledCount = posts.filter((p) => p?.status === 'SCHEDULED').length;
  const activeAccountsCount = accounts.filter((a) => a?.isActive !== false).length;

  return (
    <div className="space-y-6 pb-8 animate-fadeIn w-full max-w-full">
      {/* Greeting & Clean Single Primary CTA Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[var(--border-color)]">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            {getTimeGreeting()}, {firstName}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-medium">
            {scheduledCount} {scheduledCount === 1 ? 'post' : 'posts'} scheduled · {activeAccountsCount}{' '}
            {activeAccountsCount === 1 ? 'channel' : 'channels'} connected
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowOnboarding(true)}
            className="min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="h-4 w-4 text-[#2563EB]" />
            <span>Brand Voice</span>
          </button>

          <button
            type="button"
            onClick={() => setCopilotOpen(true)}
            className="min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MessageSquare className="h-4 w-4 text-[#2563EB]" />
            <span>Ask Nova</span>
          </button>

          <button
            type="button"
            onClick={handleRefreshWorkspace}
            disabled={syncing}
            aria-label="Refresh workspace"
            title="Refresh"
            className="min-h-[42px] w-[42px] rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
          </button>

          <Link
            href="/composer"
            className="min-h-[42px] px-4 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>New Post</span>
          </Link>
        </div>
      </div>

      {/* Focused 5-Block Crisp Studio Home */}
      <DashboardWidgets
        user={user}
        posts={posts}
        accounts={accounts}
        onRefreshData={fetchDashboardData}
        onOpenBrandVoice={() => setShowOnboarding(true)}
      />

      {/* Nova AI Drawer / Bottom Sheet */}
      <DashboardCopilot
        user={user}
        posts={posts}
        accounts={accounts}
        isOpen={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        hideFloatingTrigger={true}
      />

      {/* Brand Voice Setup Modal */}
      <OnboardingModal
        isOpen={showOnboarding}
        onClose={() => {
          setShowOnboarding(false);
          localStorage.setItem('onboarding_dismissed', 'true');
        }}
        onSaved={(newCtx, newName) => {
          setUser((prev) => (prev ? { ...prev, brandContext: newCtx, name: newName || prev.name } : null));
          fetchDashboardData();
        }}
        initialBrandContext={user?.brandContext || ''}
        initialName={user?.name || ''}
      />
    </div>
  );
}
