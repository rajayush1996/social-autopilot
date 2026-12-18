'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar, { MobileBottomNav } from './Sidebar';
import Header from './Header';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import ApiService from '@/services/apiService';
import { User, isPublicPath } from '@/lib/api';
import { ROUTE_PAGE_TITLES, STORAGE_KEYS } from '@/config/constants';
import socketClient from '@/utils/socket';
import { useIsClient } from '@/utils/useIsClient';
import { Sparkles } from 'lucide-react';

function MinimalSaaSPageLoader({ message = 'Loading workspace...' }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg-app)] transition-colors duration-200">
      {/* Top Thin Blue-Cyan Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-[var(--bg-input)] overflow-hidden">
        <div className="h-full bg-gradient-to-r from-[#2563EB] to-[#0ea5e9] w-1/3 animate-pulse" />
      </div>

      {/* Clean SaaS Loader Badge */}
      <div className="flex flex-col items-center text-center space-y-4 max-w-xs mx-auto p-6">
        <div className="relative flex items-center justify-center">
          {/* Ambient Glow */}
          <div className="absolute -inset-2 bg-gradient-to-tr from-[#2563EB]/25 to-[#0ea5e9]/20 rounded-2xl blur-lg animate-pulse" />
          
          <div className="w-14 h-14 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] shadow-xl flex items-center justify-center relative z-10 overflow-hidden p-1.5">
            <img src="/omnisync-icon.png" alt="OmniSync Logo" className="w-full h-full object-contain" />
            <div className="absolute inset-0 rounded-2xl border-2 border-[#2563EB]/30 border-t-[#2563EB] border-r-[#0ea5e9] animate-spin pointer-events-none" />
          </div>
        </div>

        {/* Clean Typography */}
        <div className="space-y-1">
          <h2 className="text-sm font-extrabold text-[var(--text-primary)] tracking-tight">
            OmniSync Social AutoPilot
          </h2>
          <p className="text-xs text-[var(--text-secondary)] font-medium">
            {message}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const mounted = useIsClient();
  const [hasToken, setHasToken] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setMobileNavOpen(false));
  }, [pathname]);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;
    const isPublic = isPublicPath(pathname);
    const isAuthRoute = pathname === '/login' || pathname === '/signup';

    if (!token) {
      queueMicrotask(() => setHasToken(false));
      if (typeof window !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.USER_ID);
      }
      if (!isPublic) {
        router.replace('/login');
      }
    } else {
      queueMicrotask(() => setHasToken(true));
      if (isAuthRoute) {
        // Verify token validity before redirecting to dashboard
        ApiService.getMe()
          .then((u) => {
            setUser(u);
            if (u?.id) {
              localStorage.setItem(STORAGE_KEYS.USER_ID, u.id);
              socketClient.joinUserRoom(u.id);
            }
            router.replace('/dashboard');
          })
          .catch(() => {
            // Invalid / expired token: clear it so user can log in without loops
            localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
            localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
            localStorage.removeItem(STORAGE_KEYS.USER_ID);
            setHasToken(false);
          });
      } else if (!isPublic) {
        ApiService.getMe()
          .then((u) => {
            setUser(u);
            if (u?.id) {
              localStorage.setItem(STORAGE_KEYS.USER_ID, u.id);
              socketClient.joinUserRoom(u.id);
            }
          })
          .catch(() => {});
      }
    }
  }, [pathname, router]);

  const isAuthPage = pathname === '/login' || pathname === '/signup';
  const isPublic = isPublicPath(pathname);

  // Automated Jugaad: Silent Background Heartbeat to keep Render awake & auto-sync queue
  useEffect(() => {
    if (!mounted || !hasToken || isPublic) return;

    // Immediate ping on mount to wake up backend and sweep due posts
    ApiService.triggerSchedulerSync().catch(() => {});

    // Silent background heartbeat every 4 minutes
    const heartbeatInterval = setInterval(() => {
      ApiService.triggerSchedulerSync().catch(() => {});
    }, 4 * 60 * 1000);

    return () => clearInterval(heartbeatInterval);
  }, [mounted, hasToken, isPublic]);

  if (!mounted) {
    return (
      <ThemeProvider>
        <ToastProvider>
          <MinimalSaaSPageLoader message="Loading workspace..." />
        </ToastProvider>
      </ThemeProvider>
    );
  }

  const showSidebar = hasToken && !isPublic;

  if (!showSidebar) {
    return (
      <ThemeProvider>
        <ToastProvider>
          <div 
            className={`min-h-screen text-[var(--text-primary)] font-sans relative overflow-hidden transition-colors bg-[var(--bg-app)] ${
              isAuthPage 
                ? 'flex items-center justify-center' 
                : ''
            }`}
            suppressHydrationWarning
          >
            {isAuthPage && (
              <>
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-[#2563EB]/10 rounded-full blur-3xl -z-10 pointer-events-none animate-pulse" />
                <div className="absolute bottom-0 left-1/3 w-[300px] h-[300px] bg-[#0ea5e9]/5 rounded-full blur-3xl -z-10 pointer-events-none" />
              </>
            )}
            {children}
          </div>
        </ToastProvider>
      </ThemeProvider>
    );
  }

  const pageTitle = ROUTE_PAGE_TITLES[pathname || ''] || 'Home';

  return (
    <ThemeProvider>
      <ToastProvider>
        <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)] font-sans w-full" suppressHydrationWarning>
          <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
          <div className="flex-1 min-w-0 min-h-screen lg:h-screen flex flex-col lg:overflow-hidden bg-[var(--bg-app)]">
            <Header
              userName={user?.name || 'Creator'}
              userRole={user?.role}
              pageTitle={pageTitle}
              onOpenMobileMenu={() => setMobileNavOpen(true)}
            />
            
            <main className="flex-1 overflow-y-auto custom-scrollbar relative" suppressHydrationWarning>
              {/* Soft Ambient Depth Highlights */}
              <div className="hidden sm:block absolute top-0 right-1/4 w-96 h-96 bg-[var(--brand-accent)]/[0.04] rounded-full blur-3xl pointer-events-none" />
              <div className="hidden sm:block absolute bottom-10 left-1/4 w-96 h-96 bg-[var(--brand-cyan)]/[0.03] rounded-full blur-3xl pointer-events-none" />
              
              <div className="min-h-full pt-5 pb-28 sm:pt-7 lg:py-8 px-4 sm:px-6 md:px-8 lg:px-10 max-w-7xl 2xl:max-w-[1600px] mx-auto space-y-6 sm:space-y-8 relative z-10" suppressHydrationWarning>
                {children}
              </div>
            </main>

            <MobileBottomNav onOpenMore={() => setMobileNavOpen(true)} />
          </div>
        </div>
      </ToastProvider>
    </ThemeProvider>
  );
}
