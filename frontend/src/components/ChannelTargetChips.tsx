'use client';

import React, { useState, useRef, useEffect } from 'react';
import { 
  Building2, 
  User, 
  ChevronDown, 
  Check, 
  AlertCircle, 
  Info,
  CheckCircle2
} from 'lucide-react';
import PlatformIcon from '@/components/PlatformIcon';
import type { PlatformDefinition } from '@/config/platforms';
import type { PlatformKey } from '@/constants/platforms';
import { SocialAccount } from '@/lib/api';

interface ChannelTargetChipsProps {
  selectablePlatforms: PlatformDefinition[];
  connectedPlatforms: string[];
  connectedAccounts: SocialAccount[];
  selectedPlatforms: PlatformKey[];
  selectedAccountIds: string[];
  onTogglePlatform: (platformId: PlatformKey) => void;
  onToggleAccount: (accountId: string, platformId: PlatformKey) => void;
  className?: string;
}

export default function ChannelTargetChips({
  selectablePlatforms,
  connectedPlatforms,
  connectedAccounts,
  selectedPlatforms,
  selectedAccountIds,
  onTogglePlatform,
  onToggleAccount,
  className = '',
}: ChannelTargetChipsProps) {
  const [openDropdownPlatform, setOpenDropdownPlatform] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpenDropdownPlatform(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Check if any active platform has 0 targets selected
  const hasZeroSelectedActivePlatform = selectedPlatforms.some((p) => {
    const accountsForP = connectedAccounts.filter(
      (acc) => acc.platform?.toUpperCase() === p.toUpperCase()
    );
    if (accountsForP.length > 1) {
      const selectedCount = accountsForP.filter((acc) => selectedAccountIds.includes(acc.id)).length;
      return selectedCount === 0;
    }
    return false;
  });

  return (
    <div className={`space-y-3 relative ${className}`} ref={dropdownRef}>
      <div className="flex flex-wrap gap-2.5 items-center">
        {selectablePlatforms.map((platform) => {
          const isConnected = connectedPlatforms.includes(platform.id);
          const platformUpper = platform.id as PlatformKey;
          const isActive = selectedPlatforms.includes(platformUpper) && isConnected;

          // All connected accounts/pages for this platform
          const accountsForPlatform = connectedAccounts.filter(
            (acc) => acc.platform?.toUpperCase() === platform.id.toUpperCase()
          );
          const hasMultiple = accountsForPlatform.length > 1;

          // Count selected accounts for this platform
          const selectedInPlatform = accountsForPlatform.filter((acc) =>
            selectedAccountIds.includes(acc.id)
          );
          const selectedCount = selectedInPlatform.length;
          const hasZeroSelection = isActive && hasMultiple && selectedCount === 0;

          const isDropdownOpen = openDropdownPlatform === platform.id;

          return (
            <div key={platform.id} className="relative">
              {/* Channel Chip with Solid Status Dot Indicator */}
              <button
                type="button"
                onClick={() => {
                  if (!isConnected) {
                    onTogglePlatform(platformUpper);
                    return;
                  }
                  if (hasMultiple) {
                    // Open/close destination dropdown popover
                    setOpenDropdownPlatform(isDropdownOpen ? null : platform.id);
                    if (!selectedPlatforms.includes(platformUpper)) {
                      onTogglePlatform(platformUpper);
                    }
                  } else {
                    onTogglePlatform(platformUpper);
                  }
                }}
                className={`relative min-h-[44px] flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer select-none ${
                  isActive
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-md shadow-blue-500/20'
                    : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-primary)] hover:border-[#2563EB]/50 hover:bg-[var(--bg-card)]'
                }`}
                title={
                  isConnected
                    ? `${platform.label} is Connected`
                    : `${platform.label} is Offline. Click to connect.`
                }
              >
                {/* Solid Status Indicator (Green = Active/Connected, Red = Offline) */}
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    isConnected
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                      : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]'
                  }`}
                />

                {/* Channel Icon & Label */}
                <div className="flex items-center gap-1.5 border-r border-current pr-2 pb-0.5 pt-0.5 border-opacity-20">
                  <PlatformIcon platform={platform.id} className="w-4 h-4" />
                  <span>{platform.label}</span>
                  {hasMultiple && (
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  )}
                </div>

                {/* Status Badge: Active / Offline / X Selected */}
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wider ${
                    isActive
                      ? hasZeroSelection
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                        : 'bg-white/20 text-white'
                      : isConnected
                      ? 'text-emerald-500 bg-emerald-500/10'
                      : 'text-rose-500 bg-rose-500/10'
                  }`}
                >
                  {hasZeroSelection
                    ? '0 Selected'
                    : hasMultiple && isActive
                    ? `${selectedCount} Selected`
                    : isConnected
                    ? 'Connected'
                    : 'Offline'}
                </span>
              </button>

              {/* Multi-Account / Company Page Picker (Bottom Sheet on Mobile, Popover on Desktop) */}
              {hasMultiple && isDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 bg-black/45 backdrop-blur-xs z-[135] sm:hidden animate-fadeIn"
                    onClick={() => setOpenDropdownPlatform(null)}
                  />
                  <div className="fixed inset-x-0 bottom-0 z-[140] sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-2 sm:z-50 w-full sm:w-72 p-4 sm:p-3 pb-safe bg-[var(--bg-card)] border-t sm:border border-[var(--border-color)] rounded-t-3xl sm:rounded-2xl shadow-2xl space-y-3 sm:space-y-2.5 animate-fadeIn">
                    <div className="w-10 h-1 rounded-full bg-[var(--border-color)] mx-auto sm:hidden" />
                    <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2 px-1">
                      <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                        <PlatformIcon platform={platform.id} className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>{platform.label} Accounts</span>
                      </span>
                      <span className="text-[11px] font-bold text-[#2563EB] dark:text-[#60A5FA]">
                        {selectedCount} of {accountsForPlatform.length}
                      </span>
                    </div>

                    {/* List of Personal Profiles & Company Pages */}
                    <div className="space-y-1.5 max-h-[45vh] sm:max-h-52 overflow-y-auto pr-0.5">
                      {accountsForPlatform.map((acc) => {
                        const isChecked = selectedAccountIds.includes(acc.id);
                        const isOrg = acc.accountType === 'ORGANIZATION';

                        return (
                          <label
                            key={acc.id}
                            className={`min-h-[44px] flex items-center justify-between p-2.5 sm:p-2 rounded-xl border text-xs cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-[#2563EB]/10 border-[#2563EB]/40 text-[var(--text-primary)] font-bold'
                                : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[#2563EB]/30'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                              <div
                                className={`w-4 h-4 rounded border flex items-center justify-center transition-colors shrink-0 ${
                                  isChecked
                                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                                    : 'border-[var(--border-color)] bg-[var(--bg-card)]'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>

                              <div className="truncate">
                                <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                                  {acc.accountName || acc.username}
                                </div>
                                <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 font-medium">
                                  {isOrg ? (
                                    <>
                                      <Building2 className="w-3 h-3 text-indigo-500 shrink-0" />
                                      <span>Page</span>
                                    </>
                                  ) : (
                                    <>
                                      <User className="w-3 h-3 text-emerald-500 shrink-0" />
                                      <span>Personal Profile</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <input
                              type="checkbox"
                              className="hidden"
                              checked={isChecked}
                              onChange={() => onToggleAccount(acc.id, platformUpper)}
                            />
                          </label>
                        );
                      })}
                    </div>

                    {/* Quick Select All / Clear / Mobile Done */}
                    <div className="pt-1 flex items-center justify-between text-xs px-1 text-[var(--text-secondary)] gap-3">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            const allIds = accountsForPlatform.map((a) => a.id);
                            const allSelected = allIds.every((id) => selectedAccountIds.includes(id));
                            allIds.forEach((id) => {
                              if (allSelected && selectedAccountIds.includes(id)) {
                                onToggleAccount(id, platformUpper);
                              } else if (!allSelected && !selectedAccountIds.includes(id)) {
                                onToggleAccount(id, platformUpper);
                              }
                            });
                          }}
                          className="min-h-[36px] font-bold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            accountsForPlatform.forEach((a) => {
                              if (selectedAccountIds.includes(a.id)) {
                                onToggleAccount(a.id, platformUpper);
                              }
                            });
                          }}
                          className="min-h-[36px] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpenDropdownPlatform(null)}
                        className="sm:hidden min-h-[36px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Zero Selection Notice Banner (Direct Warning if active channel has 0 targets selected) */}
      {hasZeroSelectedActivePlatform && (
        <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-2xl text-xs text-amber-600 dark:text-amber-400 font-medium flex items-center gap-2 animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
          <span>
            <strong>Destination Notice:</strong> Please click the channel dropdown ▾ above and select at least one account or page to publish.
          </span>
        </div>
      )}
    </div>
  );
}
