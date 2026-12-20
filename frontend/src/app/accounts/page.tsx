'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import {
  ExternalLink,
  Unlink,
  Building2,
  User,
  Plus,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  X,
} from 'lucide-react';
import ApiService from '@/services/apiService';
import CONFIG from '@/config';
import { SocialAccount } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import LoadingScreen from '@/components/LoadingScreen';
import accountEvents, { ACCOUNT_EVENT_TYPES } from '@/utils/accountEvents';
import socketClient from '@/utils/socket';
import { STORAGE_KEYS } from '@/config/constants';
import { useIsClient } from '@/utils/useIsClient';
import { getErrorMessage } from '@/utils/errorHelpers';
import { DEFAULT_ALLOWED_PLATFORMS } from '@/constants/platforms';

function InstagramIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

function FacebookIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function LinkedinIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

function XIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 4l11.733 16h4.267l-11.733 -16z" />
      <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
    </svg>
  );
}

function getTokenHealth(account: SocialAccount): {
  label: string;
  tone: 'healthy' | 'warning' | 'danger';
  dotClass: string;
  textClass: string;
} {
  if (account.isActive === false) {
    return {
      label: 'Disconnected · Reconnect required',
      tone: 'danger',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (!account.expiresAt) {
    return {
      label: 'Healthy · Active',
      tone: 'healthy',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  const msLeft = new Date(account.expiresAt).getTime() - Date.now();
  if (msLeft <= 0) {
    return {
      label: 'Token expired · Reconnect',
      tone: 'danger',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-600 dark:text-rose-400',
    };
  }
  const hoursLeft = Math.floor(msLeft / (1000 * 60 * 60));
  const daysLeft = Math.floor(hoursLeft / 24);
  if (daysLeft <= 7) {
    const countdown = daysLeft >= 1 ? `${daysLeft}d left` : `${Math.max(1, hoursLeft)}h left`;
    return {
      label: `Expiring soon · ${countdown}`,
      tone: 'warning',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    label: `Healthy · ${daysLeft}d left`,
    tone: 'healthy',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  };
}

const PLATFORMS = [
  {
    id: 'LINKEDIN' as const,
    name: 'LinkedIn',
    icon: LinkedinIcon,
    badgeBg: 'bg-[#0A66C2]/10 text-[#0A66C2] dark:text-[#60A5FA]',
    desc: 'Publish posts, carousels, and first comments to your LinkedIn profile or company pages.',
  },
  {
    id: 'INSTAGRAM' as const,
    name: 'Instagram',
    icon: InstagramIcon,
    badgeBg: 'bg-[#E1306C]/10 text-[#E1306C]',
    desc: 'Publish feed photos, carousels, and Reels to connected business or creator accounts.',
  },
  {
    id: 'X' as const,
    name: 'X (Twitter)',
    icon: XIcon,
    badgeBg: 'bg-slate-500/10 text-[var(--text-primary)]',
    desc: 'Post concise updates, threads, and media under 280-character feed limits.',
  },
  {
    id: 'FACEBOOK' as const,
    name: 'Facebook Page',
    icon: FacebookIcon,
    badgeBg: 'bg-[#1877F2]/10 text-[#1877F2] dark:text-[#60A5FA]',
    desc: 'Share updates, photos, and videos directly to managed Facebook Business Pages.',
  },
];

export default function SocialAccountsPage() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [simulateMode, setSimulateMode] = useState(false);
  const [showDeveloperDrawer, setShowDeveloperDrawer] = useState(false);
  const [pendingDisconnect, setPendingDisconnect] = useState<{
    accountId: string;
    username: string;
    platformName: string;
  } | null>(null);
  const portalMounted = useIsClient();
  const [allowedPlatforms, setAllowedPlatforms] = useState<string[]>([...DEFAULT_ALLOWED_PLATFORMS]);
  const [platformStatus, setPlatformStatus] = useState<Record<string, 'ENABLED' | 'COMING_SOON' | 'DISABLED'>>({
    INSTAGRAM: 'ENABLED',
    LINKEDIN: 'ENABLED',
    LINKEDIN_COMMUNITY: 'COMING_SOON',
    FACEBOOK: 'COMING_SOON',
    X: 'COMING_SOON',
  });
  const toast = useToast();
  const isFetchingRef = useRef(false);

  const fetchAccounts = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const activeAccounts = await ApiService.getConnectedAccounts();
      if (Array.isArray(activeAccounts)) {
        setAccounts(activeAccounts);
      }
    } catch (err) {
      console.error('Failed to query connected accounts:', err);
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    socketClient.connect();

    const initPageData = async () => {
      setLoading(true);
      try {
        const [meRes, activeAccounts, platformStatusRes] = await Promise.all([
          ApiService.getMe(),
          ApiService.getConnectedAccounts(),
          ApiService.getPlatformStatusMatrix().catch(() => ({})),
        ]);

        if (platformStatusRes && Object.keys(platformStatusRes).length > 0) {
          setPlatformStatus((prev) => ({ ...prev, ...platformStatusRes }));
        }

        if (meRes) {
          if (meRes.id && typeof window !== 'undefined') {
            localStorage.setItem(STORAGE_KEYS.USER_ID, meRes.id);
            socketClient.joinUserRoom(meRes.id);
          }
          if (Array.isArray(meRes.allowedPlatforms)) {
            setAllowedPlatforms(meRes.allowedPlatforms.map((p: string) => p.toUpperCase()));
          } else {
            setAllowedPlatforms([...DEFAULT_ALLOWED_PLATFORMS]);
          }
        } else {
          setAllowedPlatforms([...DEFAULT_ALLOWED_PLATFORMS]);
        }

        if (Array.isArray(activeAccounts)) {
          setAccounts(activeAccounts);
        }
      } catch (err) {
        console.warn('Failed to load accounts permissions:', err);
        setAllowedPlatforms([...DEFAULT_ALLOWED_PLATFORMS]);
      } finally {
        setLoading(false);
      }

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const connected = params.get('connected');
        const error = params.get('error');

        if (connected) {
          toast.success(`Connected your ${connected} account.`);
          accountEvents.notifyAccountChange(ACCOUNT_EVENT_TYPES.CONNECTED, connected.toUpperCase());
          window.history.replaceState({}, document.title, window.location.pathname);
        } else if (error) {
          toast.error(`Connection error: ${decodeURIComponent(error)}`);
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
    };

    initPageData();

    window.addEventListener('focus', fetchAccounts);
    const unsubscribeSocket = socketClient.onAccountStatusChange(() => {
      fetchAccounts();
    });
    const unsubscribeEvents = accountEvents.subscribe(() => {
      fetchAccounts();
    });
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchAccounts();
    }, CONFIG.POLLING_INTERVAL_MS);

    return () => {
      window.removeEventListener('focus', fetchAccounts);
      unsubscribeSocket();
      unsubscribeEvents();
      clearInterval(pollInterval);
    };
  }, [fetchAccounts, toast]);

  const handleConnect = async (
    platform: 'INSTAGRAM' | 'LINKEDIN' | 'X' | 'FACEBOOK',
    accountType: 'PERSONAL' | 'ORGANIZATION' = 'PERSONAL'
  ) => {
    const actionKey = `${platform}_${accountType}`;
    setActionLoading(actionKey);

    if (simulateMode) {
      try {
        let username = `mock_${platform.toLowerCase()}_creator`;
        if (platform === 'LINKEDIN') {
          username = accountType === 'ORGANIZATION' ? 'Avenar (Company Page)' : 'Ayush Raj (Personal Profile)';
        }

        await ApiService.connectMockAccount(platform, username, accountType);
        toast.success(`Linked sandbox ${platform} ${accountType === 'ORGANIZATION' ? 'Company Page' : 'account'}.`);
        accountEvents.notifyAccountChange(ACCOUNT_EVENT_TYPES.CONNECTED, platform);
        fetchAccounts();
      } catch (mockErr) {
        console.error('Mock connect failed:', mockErr);
        toast.error('Failed to connect sandbox account.');
      } finally {
        setActionLoading(null);
      }
      return;
    }

    try {
      const authUrl = await ApiService.getOAuthUrl(platform, accountType);
      if (authUrl) {
        window.location.assign(authUrl);
      } else {
        toast.error('Failed to generate authorization URL.');
      }
    } catch (err: unknown) {
      console.error('OAuth URL Generation Error:', err);
      toast.error(getErrorMessage(err, 'Failed to start account connection.'));
    } finally {
      setActionLoading(null);
    }
  };

  const confirmDisconnect = async () => {
    if (!pendingDisconnect) return;
    const { accountId, platformName } = pendingDisconnect;
    setActionLoading(accountId);
    try {
      await ApiService.disconnectAccount(accountId);
      toast.success(`Disconnected ${platformName} account.`);
      accountEvents.notifyAccountChange(ACCOUNT_EVENT_TYPES.DISCONNECTED, platformName.toUpperCase());
      setPendingDisconnect(null);
      fetchAccounts();
    } catch (err) {
      console.error('Disconnect Error:', err);
      toast.error('Failed to disconnect account.');
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <LoadingScreen
        message="Checking connected channels..."
        subMessage="Syncing accounts and token health"
      />
    );
  }

  const isSandboxEnabled = process.env.NEXT_PUBLIC_ENABLE_SANDBOX === 'true';

  const visiblePlatforms = PLATFORMS.filter((plt) => platformStatus[plt.id] !== 'DISABLED');
  const livePlatforms = visiblePlatforms.filter((plt) => (platformStatus[plt.id] || 'COMING_SOON') === 'ENABLED');
  const comingSoonPlatforms = visiblePlatforms.filter((plt) => (platformStatus[plt.id] || 'COMING_SOON') !== 'ENABLED');

  return (
    <div className="space-y-6 pb-8 animate-fadeIn w-full max-w-4xl mx-auto">
      {/* Crisp Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-color)]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Channels
          </h1>
          <p className="text-[var(--text-secondary)] mt-0.5 text-xs sm:text-sm font-medium">
            Connect your social accounts and monitor token health.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAccounts}
          className="min-h-[40px] self-start sm:self-auto px-3.5 py-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>Refresh Status</span>
        </button>
      </div>

      {/* Group 1: Available Channels (Stripe/Linear List-Row Layout) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Available Channels ({livePlatforms.length})
          </h2>
          <span className="text-xs text-[var(--text-secondary)]">
            {accounts.filter((a) => a.isActive !== false).length} connected
          </span>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl divide-y divide-[var(--border-color)] shadow-xs overflow-hidden">
          {livePlatforms.map((plt) => {
            const Icon = plt.icon;
            const platformAccounts = accounts.filter((acc) => acc.platform?.toUpperCase() === plt.id);
            const isLinked = platformAccounts.length > 0;
            const isPlanAllowed = allowedPlatforms.includes(plt.id);
            const isOrgComingSoon = (platformStatus['LINKEDIN_COMMUNITY'] || 'COMING_SOON') !== 'ENABLED';

            return (
              <div key={plt.id} className="p-4 sm:p-5 space-y-4">
                {/* Channel Row Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${plt.badgeBg}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">{plt.name}</h3>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                          <span className={`w-1.5 h-1.5 rounded-full ${isLinked ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                          {isLinked ? `${platformAccounts.length} linked` : 'Not linked'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">{plt.desc}</p>
                    </div>
                  </div>

                  {/* Primary Connect Action when Unlinked */}
                  {!isLinked && (
                    <div className="shrink-0">
                      {!isPlanAllowed ? (
                        <Link
                          href="/profile"
                          className="min-h-[44px] px-4 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/25 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>View Plan Access</span>
                        </Link>
                      ) : plt.id === 'LINKEDIN' ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleConnect('LINKEDIN', 'PERSONAL')}
                            disabled={Boolean(actionLoading)}
                            className="min-h-[44px] px-4 py-2 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {actionLoading === 'LINKEDIN_PERSONAL' ? (
                              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                              <User className="w-4 h-4" />
                            )}
                            <span>Connect Profile</span>
                          </button>

                          {!isOrgComingSoon && (
                            <button
                              type="button"
                              onClick={() => handleConnect('LINKEDIN', 'ORGANIZATION')}
                              disabled={Boolean(actionLoading)}
                              className="min-h-[44px] px-4 py-2 bg-[var(--bg-input)] hover:bg-[#2563EB]/10 text-[var(--text-primary)] hover:text-[#2563EB] border border-[var(--border-color)] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Building2 className="w-4 h-4" />
                              <span>Connect Pages</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnect(plt.id)}
                          disabled={Boolean(actionLoading)}
                          className="min-h-[44px] w-full sm:w-auto px-4 py-2 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {actionLoading === `${plt.id}_PERSONAL` ? (
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <ExternalLink className="w-4 h-4" />
                          )}
                          <span>Connect {plt.name}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Connected Account Sub-Rows */}
                {isLinked && (
                  <div className="space-y-2 sm:pl-14">
                    {platformAccounts.map((linkedAccount) => {
                      const isOrg = linkedAccount.accountType === 'ORGANIZATION';
                      const isAccLoading = actionLoading === linkedAccount.id;
                      const health = getTokenHealth(linkedAccount);

                      return (
                        <div
                          key={linkedAccount.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-xl p-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {linkedAccount.avatarUrl ? (
                              <img
                                src={linkedAccount.avatarUrl}
                                alt={linkedAccount.username}
                                className="w-9 h-9 rounded-xl object-cover border border-[var(--border-color)] shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl border border-[#2563EB]/20 bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                                {isOrg ? <Building2 className="w-4 h-4" /> : <User className="w-4 h-4" />}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                                  {linkedAccount.username}
                                </p>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                                  {isOrg ? 'Page' : 'Profile'}
                                </span>
                              </div>
                              <div className={`flex items-center gap-1.5 mt-0.5 text-[11px] font-semibold ${health.textClass}`}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${health.dotClass}`} />
                                <span>{health.label}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 shrink-0">
                            {health.tone !== 'healthy' && (
                              <button
                                type="button"
                                onClick={() => handleConnect(plt.id, isOrg ? 'ORGANIZATION' : 'PERSONAL')}
                                disabled={Boolean(actionLoading)}
                                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold cursor-pointer"
                              >
                                Reconnect
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setPendingDisconnect({
                                  accountId: linkedAccount.id,
                                  username: linkedAccount.username,
                                  platformName: plt.name,
                                })
                              }
                              disabled={isAccLoading}
                              aria-label={`Disconnect ${linkedAccount.username}`}
                              className="min-h-[44px] px-3 py-2 bg-[var(--bg-card)] hover:bg-rose-500/10 border border-[var(--border-color)] hover:border-rose-500/30 text-[var(--text-secondary)] hover:text-rose-500 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Unlink className="h-3.5 w-3.5" />
                              <span>Disconnect</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {/* Additional LinkedIn Profile/Page or Re-sync Row */}
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      {plt.id === 'LINKEDIN' ? (
                        <>
                          {!platformAccounts.some((a) => a.accountType === 'PERSONAL') && (
                            <button
                              type="button"
                              onClick={() => handleConnect('LINKEDIN', 'PERSONAL')}
                              disabled={Boolean(actionLoading)}
                              className="min-h-[40px] px-3.5 py-1.5 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Personal Profile</span>
                            </button>
                          )}

                          {!isOrgComingSoon && (
                            <button
                              type="button"
                              onClick={() => handleConnect('LINKEDIN', 'ORGANIZATION')}
                              disabled={Boolean(actionLoading)}
                              className="min-h-[40px] px-3.5 py-1.5 bg-[var(--bg-input)] hover:bg-[#2563EB]/10 border border-[var(--border-color)] text-[var(--text-primary)] hover:text-[#2563EB] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              <span>
                                {platformAccounts.some((a) => a.accountType === 'ORGANIZATION')
                                  ? 'Re-sync Company Pages'
                                  : 'Connect Company Page'}
                              </span>
                            </button>
                          )}

                          {isOrgComingSoon && !platformAccounts.some((a) => a.accountType === 'ORGANIZATION') && (
                            <span className="text-[11px] font-medium text-[var(--text-secondary)] px-2.5 py-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-color)]">
                              LinkedIn Company Pages · Coming Soon
                            </span>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnect(plt.id)}
                          disabled={Boolean(actionLoading)}
                          className="min-h-[40px] px-3.5 py-1.5 bg-[var(--bg-input)] hover:bg-[#2563EB]/10 border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[#2563EB] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Refresh / Re-sync {plt.name}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Group 2: Coming Soon Channels */}
      {comingSoonPlatforms.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] px-0.5">
            Coming Soon
          </h2>
          <div className="flex flex-wrap gap-2">
            {comingSoonPlatforms.map((plt) => {
              const Icon = plt.icon;
              return (
                <div
                  key={plt.id}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)] opacity-80"
                >
                  <Icon className="w-4 h-4" />
                  <span>{plt.name}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-input)] text-[var(--text-secondary)]">
                    Soon
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Group 3: Collapsible Developer Sandbox Toggle */}
      {isSandboxEnabled && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDeveloperDrawer(!showDeveloperDrawer)}
            className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${simulateMode ? 'bg-amber-500' : 'bg-slate-400'}`} />
              <span>Advanced · Developer Sandbox Mode</span>
            </span>
            {showDeveloperDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showDeveloperDrawer && (
            <div className="px-4 pb-4 pt-2 border-t border-[var(--border-color)] flex items-center justify-between gap-4">
              <p className="text-xs text-[var(--text-secondary)]">
                Link simulated local accounts without initiating live OAuth redirects.
              </p>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={simulateMode}
                  onChange={(e) => setSimulateMode(e.target.checked)}
                  className="accent-[#2563EB] h-4 w-4 cursor-pointer"
                />
                <span>Enable</span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* 2-Tap Disconnect Confirm Bottom Sheet */}
      {portalMounted && pendingDisconnect && createPortal(
        <div
          onClick={() => setPendingDisconnect(null)}
          className="fixed inset-0 z-[9999] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--bg-card)] border-t sm:border border-[var(--border-color)] rounded-t-3xl sm:rounded-2xl w-full sm:max-w-sm p-5 pb-safe space-y-4 shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-color)] mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">Disconnect Account?</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {pendingDisconnect.username} ({pendingDisconnect.platformName})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingDisconnect(null)}
                aria-label="Cancel disconnect"
                className="h-9 w-9 rounded-xl hover:bg-[var(--bg-input)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Scheduled posts targeting this account will pause until you reconnect it.
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDisconnect(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--bg-input)] text-[var(--text-primary)] text-xs font-bold cursor-pointer"
              >
                Keep Connected
              </button>
              <button
                type="button"
                onClick={confirmDisconnect}
                disabled={Boolean(actionLoading)}
                className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {actionLoading === pendingDisconnect.accountId ? 'Disconnecting...' : 'Disconnect'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
