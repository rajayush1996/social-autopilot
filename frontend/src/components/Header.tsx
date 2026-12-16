'use client';

import React from 'react';
import Link from 'next/link';
import { Sun, Moon, Plus, Menu } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import NotificationBell from './NotificationBell';
import UserProfileDropdown from './UserProfileDropdown';

interface HeaderProps {
  userName?: string;
  userRole?: string;
  pageTitle?: string;
  onOpenMobileMenu?: () => void;
}

export function Header({ userName, userRole, pageTitle = 'Home', onOpenMobileMenu }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 w-full h-14 bg-[var(--bg-card)]/90 backdrop-blur-xl border-b border-[var(--border-color)] px-4 sm:px-6 lg:px-8 flex items-center justify-between transition-colors shrink-0">
      {/* Left: Mobile Drawer Trigger + Active Route Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden h-11 w-11 -ml-1.5 rounded-xl hover:bg-[var(--bg-input)] text-[var(--text-primary)] flex items-center justify-center transition-colors shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)] tracking-tight truncate">
            {pageTitle}
          </h2>
        </div>
      </div>

      {/* Right Action Bar */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Desktop Quick Post CTA (mobile uses center thumb button in bottom bar) */}
        <Link
          href="/composer"
          className="hidden sm:inline-flex h-9 px-3.5 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Post</span>
        </Link>

        {/* Real-time Notifications */}
        <NotificationBell />

        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          type="button"
          aria-label="Toggle Light and Dark Theme"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl bg-[var(--bg-input)] hover:bg-[#2563EB]/10 border border-[var(--border-color)] text-[var(--text-primary)] transition-all active:scale-95 cursor-pointer flex items-center justify-center"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-[#2563EB]" />
          )}
        </button>

        {/* User Profile Avatar Dropdown */}
        <UserProfileDropdown />
      </div>
    </header>
  );
}

export default Header;
