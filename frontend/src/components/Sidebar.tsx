'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LayoutDashboard, 
  PenTool, 
  User as UserIcon,
  Settings,
  Sliders,
  LogOut,
  MoreVertical,
  CreditCard,
  MessageSquare,
  BookOpen,
  Layers,
  AlarmClock,
  Share2,
  BarChart3,
  Plus,
  Menu,
  X
} from 'lucide-react';
import ApiService from '@/services/apiService';
import CONFIG from '@/config';
import { STORAGE_KEYS } from '@/config/constants';
import socketClient from '@/utils/socket';
import BrandLogo from './BrandLogo';

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [credits, setCredits] = useState<number | null>(null);
  const [plan, setPlan] = useState<string>('FREE');
  const [role, setRole] = useState<string>('USER');
  const [userName, setUserName] = useState<string>('Creator');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const user = await ApiService.getMe();
        if (user) {
          setCredits(user.aiCredits);
          setPlan(user.plan);
          setRole(user.role || 'USER');
          setUserName(user.name || 'Creator');
        }
      } catch (err) {
        console.error('Failed to fetch user profile:', err);
      }
    };

    fetchProfile();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void fetchProfile();
    }, CONFIG.POLLING_INTERVAL_MS);

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      clearInterval(interval);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER_ID);
    socketClient.disconnect();
    router.push('/login');
  };

  const workspaceNav = [
    { name: 'Home', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Create', href: '/composer', icon: PenTool },
    { name: 'Posts', href: '/posts', icon: Layers },
    { name: 'Auto-Pilot', href: '/schedules', icon: AlarmClock },
    { name: 'Analytics', href: '/analytics', icon: BarChart3 },
    { name: 'Auto-Engage', href: '/engagement', icon: MessageSquare },
  ];

  const configNav = [
    { name: 'Channels', href: '/accounts', icon: Share2 },
    { name: 'Brand & Settings', href: '/settings', icon: Settings },
    { name: 'Docs', href: '/docs', icon: BookOpen },
  ];

  const adminNav = role.toUpperCase() === 'SUPER_ADMIN' || role.toUpperCase() === 'ADMIN' 
    ? [{ name: 'Admin', href: '/admin', icon: Sliders }] 
    : [];

  const renderNavSection = (label: string, items: { name: string; href: string; icon: React.ComponentType<{ className?: string }> }[], isMobileDrawer = false) => (
    <div className="space-y-1.5">
      <span className="text-[11px] font-bold text-[var(--text-secondary)]/70 uppercase tracking-wider px-3 block">
        {label}
      </span>
      <nav className="space-y-0.5">
        {items.map((link) => {
          const Icon = link.icon;
          const isActive = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => {
                if (isMobileDrawer && onCloseMobile) onCloseMobile();
              }}
              className={`min-h-[44px] lg:min-h-[38px] flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-150 group relative text-sm ${
                isActive
                  ? 'font-bold bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                  : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-input)]'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-[#2563EB] rounded-r-full" />
              )}
              <Icon className={`h-4 w-4 shrink-0 ${
                isActive ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
              }`} />
              <span className="tracking-tight truncate">{link.name}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );

  const renderSidebarBody = (isMobileDrawer = false) => (
    <>
      <div className="space-y-6 overflow-y-auto flex-1 scrollbar-none pr-1">
        {/* Unified Brand Header */}
        <div className="flex items-center justify-between px-1.5 py-0.5">
          <BrandLogo href="/" size="md" />
          {isMobileDrawer && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="h-11 w-11 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {renderNavSection('Workspace', workspaceNav, isMobileDrawer)}
        {renderNavSection('Setup', configNav, isMobileDrawer)}
        {adminNav.length > 0 && renderNavSection('System', adminNav, isMobileDrawer)}
      </div>

      {/* Sleek Compact Footer Profile Card with Dropdown Menu */}
      <div className="relative pt-3 border-t border-[var(--border-color)]" ref={menuRef}>
        <div className="bg-[var(--bg-input)]/70 border border-[var(--border-color)] rounded-2xl p-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-9 h-9 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] flex items-center justify-center text-[#2563EB] font-bold shrink-0">
              <UserIcon className="h-4 w-4" />
            </div>
            <div className="overflow-hidden flex-1 min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)] truncate leading-tight">{userName}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[10px] bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] px-1.5 py-0.5 rounded font-bold uppercase">
                  {role.toUpperCase() === 'SUPER_ADMIN' || role.toUpperCase() === 'ADMIN' ? role.replace('_', ' ') : `${plan}`}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                  · {role.toUpperCase() === 'SUPER_ADMIN' || role.toUpperCase() === 'ADMIN' ? '∞' : (credits !== null ? `${credits} cr` : '...')}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="h-9 w-9 rounded-xl bg-[var(--bg-card)] hover:bg-[#2563EB]/10 border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[#2563EB] flex items-center justify-center transition-all cursor-pointer shrink-0"
            title="Account menu"
            aria-label="Account menu"
          >
            <MoreVertical className="h-4 w-4" />
          </button>
        </div>

        {/* Profile Popover Menu */}
        {showProfileMenu && (
          <div className="absolute bottom-16 right-0 w-52 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl shadow-xl p-1.5 z-50 animate-fadeIn space-y-1">
            <Link
              href="/profile"
              onClick={() => {
                setShowProfileMenu(false);
                if (isMobileDrawer && onCloseMobile) onCloseMobile();
              }}
              className="min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-all"
            >
              <CreditCard className="h-4 w-4 text-[#2563EB]" />
              <span>Account & Billing</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setShowProfileMenu(false);
                if (isMobileDrawer && onCloseMobile) onCloseMobile();
                handleLogout();
              }}
              className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer text-left"
            >
              <LogOut className="h-4 w-4" />
              <span>Log Out</span>
            </button>
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Rail Sidebar */}
      <aside className="hidden lg:flex sticky top-0 left-0 h-screen w-60 bg-[var(--bg-card)] border-r border-[var(--border-color)] text-[var(--text-primary)] flex-col justify-between p-4 z-40 shrink-0">
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[120] lg:hidden flex animate-fadeIn"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-[82vw] max-w-[300px] h-full bg-[var(--bg-card)] border-r border-[var(--border-color)] text-[var(--text-primary)] flex flex-col justify-between p-4 pb-safe shadow-2xl z-10">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}

export function MobileBottomNav({ onOpenMore }: { onOpenMore: () => void }) {
  const pathname = usePathname();
  const moreRoutes = ['/analytics', '/engagement', '/accounts', '/settings', '/profile', '/docs', '/admin'];
  const isMoreActive = moreRoutes.some((r) => pathname?.startsWith(r));

  const tabs = [
    { name: 'Home', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Posts', href: '/posts', icon: Layers },
    { name: 'Create', href: '/composer', icon: Plus, isPrimary: true },
    { name: 'Auto-Pilot', href: '/schedules', icon: AlarmClock },
  ];

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-[var(--bg-card)]/95 backdrop-blur-xl border-t border-[var(--border-color)] px-2 pt-1.5 pb-safe flex items-center justify-around shadow-lg"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = pathname === tab.href;

        if (tab.isPrimary) {
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="min-w-[56px] min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#2563EB] hover:bg-blue-600 text-white shadow-md shadow-blue-500/25 flex items-center justify-center gap-1.5 text-xs font-bold active:scale-95 transition-transform"
            >
              <Icon className="h-4.5 w-4.5 stroke-[2.5]" />
              <span>{tab.name}</span>
            </Link>
          );
        }

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
              isActive
                ? 'font-bold text-[#2563EB] dark:text-[#60A5FA]'
                : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="h-4.5 w-4.5" />
            <span className="leading-none">{tab.name}</span>
          </Link>
        );
      })}

      <button
        type="button"
        onClick={onOpenMore}
        className={`min-w-[56px] min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer ${
          isMoreActive
            ? 'font-bold text-[#2563EB] dark:text-[#60A5FA]'
            : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Menu className="h-4.5 w-4.5" />
        <span className="leading-none">More</span>
      </button>
    </nav>
  );
}

export default Sidebar;
