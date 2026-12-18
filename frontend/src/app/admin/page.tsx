'use client';

import React, { useEffect, useState } from 'react';
import { 
  ShieldAlert, 
  Settings, 
  ToggleLeft, 
  ToggleRight, 
  Play, 
  Sparkles, 
  AlarmClock,
  CheckCircle2, 
  AlertCircle, 
  Building,
  Zap,
  Radio,
  Coins,
  Search,
  Gift
} from 'lucide-react';
import Link from 'next/link';
import CONFIG from '@/config';
import ApiService, { FeatureConfig } from '@/services/apiService';
import { useToast } from '@/context/ToastContext';
import LoadingScreen from '@/components/LoadingScreen';
import { getErrorMessage, type ApiLikeError } from '@/utils/errorHelpers';

interface DispatcherReport {
  scheduleId?: string;
  userId?: string;
  name?: string;
  status: 'SUCCESS' | 'SKIPPED' | 'FAILED';
  postId?: string;
  reason?: string;
}

export default function AdminPage() {
  const [features, setFeatures] = useState<FeatureConfig[]>([]);
  const [dispatcherEnabled, setDispatcherEnabled] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(true);
  const [runningDispatcher, setRunningDispatcher] = useState(false);
  const [togglingMaster, setTogglingMaster] = useState(false);
  const [reports, setReports] = useState<DispatcherReport[]>([]);
  const [updatingFeature, setUpdatingFeature] = useState<string | null>(null);

  // Super Admin Plan Feature Matrix State
  const [planMatrix, setPlanMatrix] = useState<Record<string, { allowedPlatforms: string[]; maxAiCredits?: number }>>({
    FREE: { allowedPlatforms: ['INSTAGRAM', 'LINKEDIN'], maxAiCredits: 15 },
    PRO: { allowedPlatforms: ['INSTAGRAM', 'LINKEDIN', 'X'], maxAiCredits: 500 },
    ENTERPRISE: { allowedPlatforms: ['INSTAGRAM', 'LINKEDIN', 'X'], maxAiCredits: 9999 },
  });
  const [savingMatrix, setSavingMatrix] = useState(false);

  // Platform Status Tri-State Matrix (Live, Coming Soon, Disabled)
  const [platformStatus, setPlatformStatus] = useState<Record<string, 'ENABLED' | 'COMING_SOON' | 'DISABLED'>>({
    INSTAGRAM: 'ENABLED',
    LINKEDIN: 'ENABLED',
    LINKEDIN_COMMUNITY: 'COMING_SOON',
    FACEBOOK: 'COMING_SOON',
    X: 'COMING_SOON',
    YOUTUBE: 'COMING_SOON',
    THREADS: 'COMING_SOON',
    PINTEREST: 'COMING_SOON',
    REDDIT: 'COMING_SOON',
    BLUESKY: 'COMING_SOON',
    MASTODON: 'COMING_SOON',
  });
  const [savingPlatformStatus, setSavingPlatformStatus] = useState(false);

  const toast = useToast();

  const fetchAdminData = async () => {
    try {
      const [profile, list, statusRes, matrixRes, platformStatusRes] = await Promise.all([
        ApiService.getMe(),
        ApiService.getFeatures(),
        ApiService.getDispatcherStatus(),
        ApiService.getPlanFeatures(),
        ApiService.getAdminPlatformStatusMatrix().catch(() => ({})),
      ]);
      setFeatures(list);
      setDispatcherEnabled(statusRes.dispatcherEnabled);
      if (matrixRes) {
        setPlanMatrix(matrixRes);
      }
      if (platformStatusRes && Object.keys(platformStatusRes).length > 0) {
        setPlatformStatus((prev) => ({ ...prev, ...platformStatusRes }));
      }
      const roleUpper = profile.role?.toUpperCase();
      setIsAuthorized(roleUpper === 'SUPER_ADMIN' || roleUpper === 'ADMIN');
    } catch (err: unknown) {
      console.error('Failed to load admin configurations:', err);
      if ((err as ApiLikeError)?.response?.status === 403) {
        setIsAuthorized(false);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void fetchAdminData();
    });
  }, []);

  const handleTogglePremium = async (featureName: string, currentPremiumVal: boolean) => {
    setUpdatingFeature(featureName);
    try {
      await ApiService.updateFeaturePremium(featureName, !currentPremiumVal);
      toast.success(`Feature "${featureName}" access criteria updated successfully.`);
      fetchAdminData();
    } catch (err: unknown) {
      console.error('Failed to toggle feature premium:', err);
      toast.error(getErrorMessage(err, 'Failed to update feature config.'));
    } finally {
      setUpdatingFeature(null);
    }
  };

  const handleToggleMasterDispatcher = async () => {
    setTogglingMaster(true);
    try {
      const nextState = !dispatcherEnabled;
      const res = await ApiService.setAdminDispatcherStatus(nextState);
      setDispatcherEnabled(res);
      toast.success(`Scheduling Dispatcher master switch set to ${res ? 'ENABLED' : 'DISABLED'}.`);
    } catch (err: unknown) {
      console.error('Failed to toggle master dispatcher:', err);
      toast.error(getErrorMessage(err, 'Failed to change master dispatcher state.'));
    } finally {
      setTogglingMaster(false);
    }
  };

  const handleTriggerDispatcherNow = async () => {
    setRunningDispatcher(true);
    setReports([]);
    try {
      const res = await ApiService.triggerDispatcherCycle();
      setReports(Array.isArray(res?.reports) ? (res.reports as typeof reports) : []);
      toast.success('Scheduling Dispatcher engine cycle executed successfully!');
    } catch (err: unknown) {
      console.error('Failed to run scheduling dispatcher:', err);
      toast.error(getErrorMessage(err, 'Failed to trigger dispatcher cycle.'));
    } finally {
      setRunningDispatcher(false);
    }
  };

  // Super Admin AI Credit Granting State
  const [targetUniqueId, setTargetUniqueId] = useState('');
  const [freeCreditValue, setFreeCreditValue] = useState<number>(100);
  const [grantingCredits, setGrantingCredits] = useState(false);

  const handleTogglePlatformInPlan = (plan: string, platform: string) => {
    setPlanMatrix((prev) => {
      const currentAllowed = prev[plan]?.allowedPlatforms || [];
      const exists = currentAllowed.includes(platform);
      const nextAllowed = exists
        ? currentAllowed.filter((p) => p !== platform)
        : [...currentAllowed, platform];

      return {
        ...prev,
        [plan]: {
          ...(prev[plan] || {}),
          allowedPlatforms: nextAllowed,
        },
      };
    });
  };

  const handleSavePlanMatrix = async () => {
    setSavingMatrix(true);
    try {
      await ApiService.setPlanFeatures(planMatrix);
      toast.success('Plan Feature Access Matrix saved! Features will show/hide for users dynamically.');
    } catch (err: unknown) {
      console.error('Failed to save plan matrix:', err);
      toast.error(getErrorMessage(err, 'Failed to update plan feature matrix.'));
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleSetPlatformStatus = (platformId: string, status: 'ENABLED' | 'COMING_SOON' | 'DISABLED') => {
    setPlatformStatus((prev) => ({
      ...prev,
      [platformId]: status,
    }));
  };

  const handleSavePlatformStatus = async () => {
    setSavingPlatformStatus(true);
    try {
      await ApiService.updateAdminPlatformStatusMatrix(platformStatus);
      toast.success('Platform status matrix updated! Live status, Coming Soon tags, and visibility updated across Landing, Accounts, and Composer pages.');
    } catch (err: unknown) {
      console.error('Failed to save platform status matrix:', err);
      toast.error(getErrorMessage(err, 'Failed to update platform status matrix.'));
    } finally {
      setSavingPlatformStatus(false);
    }
  };

  const handleGrantCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUniqueId.trim()) {
      toast.error('Please enter a User ID or Unique Tag ID.');
      return;
    }

    setGrantingCredits(true);
    try {
      const result = await ApiService.grantUserCredits({
        uniqueId: targetUniqueId.trim(),
        freeCreditValue: Number(freeCreditValue),
      });
      const grantedUser = result?.user as { name?: string; email?: string } | undefined;
      toast.success(`Granted ${freeCreditValue} AI Credits to user "${grantedUser?.name || grantedUser?.email || targetUniqueId.trim()}"!`);
      setTargetUniqueId('');
    } catch (err: unknown) {
      console.error('Failed to grant AI credits:', err);
      toast.error(getErrorMessage(err, 'Failed to grant AI credits to user.'));
    } finally {
      setGrantingCredits(false);
    }
  };

  if (loading) {
    return (
      <LoadingScreen 
        message="Querying Super Admin control center..." 
        subMessage="Validating administrative permissions and feature flags"
      />
    );
  }

  if (!isAuthorized) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] gap-4 max-w-md mx-auto text-center animate-fadeIn">
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-2xl">
          <ShieldAlert className="h-9 w-9" />
        </div>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Super Admin Access Required</h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          The Admin Control Center and Credit Granting API are strictly restricted to Super Administrators.
        </p>
        <Link href="/" className="min-h-[44px] inline-flex items-center px-6 py-2.5 bg-[var(--bg-input)] hover:bg-slate-200 dark:hover:bg-slate-800 border border-[var(--border-color)] rounded-xl text-[var(--text-primary)] text-xs font-semibold transition-colors">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full 2xl:max-w-[1600px] mx-auto space-y-6 pb-8">
      {/* Header */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6">
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
          Admin Control Center
        </h1>
        <p className="text-[var(--text-secondary)] text-xs sm:text-sm mt-1">
          Manage plan access, platform availability, AI credit grants, and scheduler controls.
        </p>
      </div>

      {/* Super Admin AI Credit Granting Banner */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-600 dark:text-indigo-400">
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">Grant User AI Credits</h2>
            <p className="text-xs text-[var(--text-secondary)]">Set or grant free AI credits by Unique User ID or UUID.</p>
          </div>
        </div>

        <form onSubmit={handleGrantCredits} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end pt-2">
          <div className="sm:col-span-6 space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1">
              <Search className="h-3.5 w-3.5 text-[#2563EB]" /> User Unique ID / UUID
            </label>
            <input
              type="text"
              value={targetUniqueId}
              onChange={(e) => setTargetUniqueId(e.target.value)}
              placeholder="e.g. USR-108273 or UUID"
              className="min-h-[44px] w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-base md:text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
            />
          </div>

          <div className="sm:col-span-3 space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Free Credit Value</label>
            <input
              type="number"
              min="0"
              value={freeCreditValue}
              onChange={(e) => setFreeCreditValue(Number(e.target.value))}
              placeholder="100"
              className="min-h-[44px] w-full bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-base md:text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono font-bold"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={grantingCredits}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {grantingCredits ? (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Gift className="h-4 w-4" /> Grant AI Credits
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Plan Feature Access Matrix Setup Card */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#2563EB]/10 border border-[#2563EB]/20 rounded-xl text-[#2563EB]">
              <Building className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight">Plan Channel Access Matrix</h2>
              <p className="text-xs text-[var(--text-secondary)]">Configure enabled channels for Free, Pro, and Enterprise plans.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSavePlanMatrix}
            disabled={savingMatrix}
            className="min-h-[44px] px-5 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            {savingMatrix ? 'Saving Matrix...' : 'Save Plan Matrix'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
          {(['FREE', 'PRO', 'ENTERPRISE'] as const).map((plan) => {
            const allowed = planMatrix[plan]?.allowedPlatforms || [];

            return (
              <div key={plan} className="bg-[var(--bg-input)]/50 border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
                  <span className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">{plan} Plan</span>
                  <span className="text-xs text-[#2563EB] font-semibold font-mono px-2.5 py-0.5 bg-[#2563EB]/10 border border-[#2563EB]/20 rounded-full">
                    {allowed.length} Allowed
                  </span>
                </div>

                <div className="space-y-2.5">
                  <label className="text-xs text-[var(--text-secondary)] font-semibold block">Allowed Channels</label>
                  <div className="flex flex-col gap-2.5">
                    {(['INSTAGRAM', 'FACEBOOK', 'LINKEDIN', 'X'] as const).map((plt) => {
                      const isEnabled = allowed.includes(plt);

                      return (
                        <button
                          key={plt}
                          type="button"
                          onClick={() => handleTogglePlatformInPlan(plan, plt)}
                          className={`min-h-[44px] w-full py-2.5 px-3.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-between cursor-pointer ${
                            isEnabled
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/40'
                              : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-slate-400'
                          }`}
                        >
                          <span className="text-xs font-bold tracking-wide">{plt}</span>
                          <span className={`text-[10px] px-2.5 py-0.5 rounded-lg font-bold uppercase tracking-wider border ${
                            isEnabled 
                              ? 'bg-emerald-600 text-white border-emerald-600' 
                              : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]'
                          }`}>
                            {isEnabled ? 'Enabled' : 'Hidden'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Platform Availability & Live Status Controls (Tri-State Manager) */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-600 dark:text-emerald-400">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight">Platform Availability Controls</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Set each channel to Live, Coming Soon, or Hidden across the app.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSavePlatformStatus}
            disabled={savingPlatformStatus}
            className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0 flex items-center justify-center gap-2"
          >
            {savingPlatformStatus ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving Status...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Save Statuses</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
          {[
            { id: 'INSTAGRAM', name: 'Instagram (Business Graph API)', desc: 'Reels, Feed photos & Carousels' },
            { id: 'LINKEDIN', name: 'LinkedIn (Personal Profile)', desc: 'Member profile posting' },
            { id: 'LINKEDIN_COMMUNITY', name: 'LinkedIn (Company Pages)', desc: 'Organization pages (Community Management API)' },
            { id: 'FACEBOOK', name: 'Facebook (Business Pages)', desc: 'Page posts, photos, video updates' },
            { id: 'X', name: 'X (Twitter API v2)', desc: 'Direct posts and threads' },
            { id: 'YOUTUBE', name: 'YouTube Shorts', desc: 'Video shorts & channel uploads' },
            { id: 'THREADS', name: 'Threads', desc: 'Meta Threads content sharing' },
            { id: 'PINTEREST', name: 'Pinterest', desc: 'Pins, boards, and graphic links' },
            { id: 'REDDIT', name: 'Reddit', desc: 'Community submissions & discussions' },
            { id: 'BLUESKY', name: 'Bluesky', desc: 'AT Protocol decentralized feeds' },
            { id: 'MASTODON', name: 'Mastodon', desc: 'ActivityPub federated social network' },
          ].map((plt) => {
            const currentStatus = platformStatus[plt.id] || 'COMING_SOON';

            return (
              <div key={plt.id} className="bg-[var(--bg-input)]/50 border border-[var(--border-color)] rounded-xl p-4 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">{plt.name}</span>
                    <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                      currentStatus === 'ENABLED'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : currentStatus === 'COMING_SOON'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        currentStatus === 'ENABLED'
                          ? 'bg-emerald-500'
                          : currentStatus === 'COMING_SOON'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`} />
                      {currentStatus === 'ENABLED' ? 'Live' : currentStatus === 'COMING_SOON' ? 'Soon' : 'Hidden'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1">{plt.desc}</p>
                </div>

                {/* 3-Way Tri-State Switch */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl">
                  <button
                    type="button"
                    onClick={() => handleSetPlatformStatus(plt.id, 'ENABLED')}
                    className={`min-h-[38px] py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center ${
                      currentStatus === 'ENABLED'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Live
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetPlatformStatus(plt.id, 'COMING_SOON')}
                    className={`min-h-[38px] py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center ${
                      currentStatus === 'COMING_SOON'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Soon
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetPlatformStatus(plt.id, 'DISABLED')}
                    className={`min-h-[38px] py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer text-center ${
                      currentStatus === 'DISABLED'
                        ? 'bg-rose-600 text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Off
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Master Scheduling Dispatcher Banner */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center flex-wrap gap-2.5">
            <div className="p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-600 dark:text-indigo-400">
              <AlarmClock className="h-5 w-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">Auto-Pilot Master Switch</h2>
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
              dispatcherEnabled
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dispatcherEnabled ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              {dispatcherEnabled ? 'Active' : 'Disabled'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Controls whether creators can configure and run recurring Auto-Pilot schedules across the workspace.
          </p>
        </div>

        {/* Master Toggle Switch */}
        <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3.5">
          <div className="text-left md:text-right">
            <span className="text-xs font-bold text-[var(--text-primary)] block">Global Auto-Pilot</span>
            <span className="text-[11px] text-[var(--text-secondary)] block">{dispatcherEnabled ? 'ON' : 'OFF'}</span>
          </div>
          <button
            onClick={handleToggleMasterDispatcher}
            disabled={togglingMaster}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center focus:outline-none text-indigo-500 disabled:opacity-50 cursor-pointer"
            aria-label="Toggle Global Auto-Pilot"
          >
            {dispatcherEnabled ? (
              <ToggleRight className="h-11 w-11 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <ToggleLeft className="h-11 w-11 text-slate-400 dark:text-slate-600" />
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Dynamic Feature Flags */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-bold flex items-center gap-2 pb-3 border-b border-[var(--border-color)] text-[var(--text-primary)]">
              <Settings className="h-4 w-4 text-[#2563EB]" />
              Feature Flags
            </h2>

            <div className="divide-y divide-[var(--border-color)]">
              {features.map((feat) => {
                const isUpdating = updatingFeature === feat.feature;
                return (
                  <div key={feat.id} className="py-3.5 flex items-center justify-between gap-4 first:pt-0 last:pb-0">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] capitalize truncate">{feat.feature.replace('-', ' ')}</p>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Requires Premium: 
                        <span className={`ml-1 font-bold ${feat.isPremium ? 'text-[#2563EB]' : 'text-[var(--text-secondary)]'}`}>
                          {feat.isPremium ? 'Yes' : 'No'}
                        </span>
                      </span>
                    </div>

                    <button
                      onClick={() => handleTogglePremium(feat.feature, feat.isPremium)}
                      disabled={isUpdating}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center focus:outline-none text-indigo-500 disabled:opacity-50 cursor-pointer shrink-0"
                      aria-label={`Toggle ${feat.feature}`}
                    >
                      {feat.isPremium ? (
                        <ToggleRight className="h-10 w-10 text-[#2563EB]" />
                      ) : (
                        <ToggleLeft className="h-10 w-10 text-slate-400 dark:text-slate-600" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Dispatcher Cycle Trigger */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2 pb-3 border-b border-[var(--border-color)] text-[var(--text-primary)]">
              <Radio className="h-4 w-4 text-[#2563EB]" />
              Manual Scheduler Run
            </h2>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Manually run a cycle to evaluate active recurring schedules and enqueue upcoming content generation tasks.
            </p>

            <button
              onClick={handleTriggerDispatcherNow}
              disabled={runningDispatcher || !dispatcherEnabled}
              className="min-h-[44px] w-full flex items-center justify-center gap-2 py-3 bg-[#2563EB] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {runningDispatcher ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Running Cycle...
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4" /> Run Scheduler Now
                </>
              )}
            </button>

            {reports.length > 0 && (
              <div className="space-y-3 mt-4 pt-4 border-t border-[var(--border-color)]">
                <span className="text-[11px] text-[var(--text-secondary)] font-semibold uppercase tracking-wider block">Run Results</span>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {reports.map((rep, idx) => (
                    <div key={idx} className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3 flex items-start justify-between gap-3 text-[11px]">
                      <div className="space-y-1 min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate">{rep.name || 'Scheduled Run'}</p>
                        {rep.userId && <p className="text-[var(--text-secondary)] font-mono truncate">User: {rep.userId}</p>}
                        {rep.postId && <p className="text-[#2563EB] font-mono truncate">Post ID: {rep.postId}</p>}
                      </div>
                      <span className={`font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${
                        rep.status === 'SUCCESS'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                      }`}>
                        {rep.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
