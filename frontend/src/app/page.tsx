'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Menu,
  X,
  Sun,
  Moon,
  Clock,
  Layers,
  MessageSquare,
  Image as ImageIcon,
  Zap,
  Calendar,
  FileText,
} from 'lucide-react';
import ApiService from '@/services/apiService';
import { APP_BRAND, STORAGE_KEYS } from '@/config/constants';
import { useTheme } from '@/context/ThemeContext';
import UserProfileDropdown from '@/components/UserProfileDropdown';
import { useIsClient } from '@/utils/useIsClient';
import BrandLogo from '@/components/BrandLogo';

type SampleTopicKey = 'LAUNCH' | 'LESSON' | 'TIP';
type PreviewChannelKey = 'LINKEDIN' | 'INSTAGRAM' | 'X' | 'FACEBOOK';

const PLAYGROUND_TOPICS: {
  key: SampleTopicKey;
  label: string;
  prompt: string;
  previews: Record<
    PreviewChannelKey,
    { format: string; text: string; note: string; charCount: string }
  >;
}[] = [
  {
    key: 'LAUNCH',
    label: 'Product Launch',
    prompt: 'We just launched v2.0 with draft-first approval emails and automatic LinkedIn link comments.',
    previews: {
      LINKEDIN: {
        format: 'Story + First Comment',
        charCount: '248 chars',
        note: 'External link automatically moved to First Comment to protect feed reach.',
        text: `We rebuilt our publishing workflow around one rule: automation should never publish a post you haven't approved.\n\nToday v2.0 is live:\n• Drafts land in your inbox before going live\n• Links move safely to your first comment\n\nWhat slows down your weekly posting most?`,
      },
      INSTAGRAM: {
        format: '4-Slide Carousel Caption',
        charCount: '192 chars',
        note: 'Pair with a 1080×1350 visual card generated automatically.',
        text: `Stop spending Sunday night formatting the same post 4 times.\n\nSwipe through how we turn 1 rough note into tailored posts in under 60 seconds.\n\nSave this for your next launch week. #CreatorWorkflow #SocialMediaTips`,
      },
      X: {
        format: 'Crisp Single Post',
        charCount: '168 / 280',
        note: 'Fits cleanly under the 280-character feed limit.',
        text: `Just shipped v2.0 of our social workflow:\n\n1 rough idea → native LinkedIn, IG & X drafts in 30s.\n\nAI drafts arrive before publish time so you stay in control.`,
      },
      FACEBOOK: {
        format: 'Page Update',
        charCount: '175 chars',
        note: 'Formatted for conversational Page engagement.',
        text: `Big update for busy founders & creators: v2.0 is now live! Write your update once, preview how it looks on every channel, and schedule your whole week in minutes.`,
      },
    },
  },
  {
    key: 'LESSON',
    label: 'Founder Lesson',
    prompt: '3 lessons we learned talking to 50 solo founders about staying consistent online.',
    previews: {
      LINKEDIN: {
        format: 'Structured Breakdown',
        charCount: '264 chars',
        note: 'High-skimmability line spacing for mobile LinkedIn readers.',
        text: `After speaking with 50 founders, consistency never fails because of a lack of ideas.\n\nIt fails because formatting, resizing images, and switching tabs takes 45 minutes a day.\n\n1. Capture ideas in 1 line\n2. Batch-review morning drafts\n3. Let slots handle timing\n\nWhich step trips you up?`,
      },
      INSTAGRAM: {
        format: 'Visual Quote Post',
        charCount: '164 chars',
        note: 'Includes balanced hashtags & save trigger.',
        text: `You don't need 10 more content ideas.\n\nYou need a repeatable 10-minute workflow that ships the ones you already have.\n\n#FounderLife #BuildInPublic #ContentConsistency`,
      },
      X: {
        format: 'Punchy Hook',
        charCount: '154 / 280',
        note: 'Direct opening line optimized for reposts.',
        text: `Talked to 50 founders about posting consistently.\n\nNone lacked ideas.\nAll hated reformatting the same post 4 times.\n\nFix the workflow, not your motivation.`,
      },
      FACEBOOK: {
        format: 'Community Discussion',
        charCount: '182 chars',
        note: 'Ends with an open discussion prompt.',
        text: `A surprising takeaway from 50 founder interviews: staying consistent online isn't a creativity problem—it's a time-switching problem. How many hours do you spend scheduling each week?`,
      },
    },
  },
  {
    key: 'TIP',
    label: 'Quick Tip',
    prompt: 'Why putting links inside the main LinkedIn caption lowers impressions and how to fix it.',
    previews: {
      LINKEDIN: {
        format: 'Tactical Tip + Auto-Comment',
        charCount: '215 chars',
        note: 'Auto-Engage queues the link into Comment #1 after 5–10s.',
        text: `Quick LinkedIn reach fix:\n\nExternal links inside your main caption often keep readers from staying on the feed.\n\nKeep the story native in the post body, then drop your link cleanly in the first comment.\n\n[Link queued automatically for First Comment]`,
      },
      INSTAGRAM: {
        format: 'Tutorial Carousel',
        charCount: '158 chars',
        note: 'Short hook designed for mobile dwell time.',
        text: `Posting links the wrong way quietly cuts your reach in half.\n\nHere's the 2-step checklist we use on every post before hitting schedule.\n\n#GrowthTips #LinkedInStrategy`,
      },
      X: {
        format: 'Short Takeaway',
        charCount: '139 / 280',
        note: 'Zero clutter, sharp contrast.',
        text: `Simple reach rule:\n\nPut the value in the post.\nPut the external link in the reply.\n\nBetter dwell time, cleaner feed, more clicks.`,
      },
      FACEBOOK: {
        format: 'Quick Advice Card',
        charCount: '149 chars',
        note: 'Friendly format for Business Page followers.',
        text: `Sharing a blog post or product link today? Try keeping your main caption focused on the key takeaway and placing the URL right below in the comments.`,
      },
    },
  },
];

const CORE_CHANNELS = [
  { key: 'LINKEDIN', name: 'LinkedIn', detail: 'Profiles & Pages' },
  { key: 'INSTAGRAM', name: 'Instagram', detail: 'Feed & Carousels' },
  { key: 'X', name: 'X (Twitter)', detail: 'Short Posts & Media' },
  { key: 'FACEBOOK', name: 'Facebook', detail: 'Business Pages' },
];

const EXPANSION_CHANNELS = ['Threads', 'YouTube', 'Pinterest', 'Reddit', 'Bluesky'];

export default function Home() {
  const { theme, toggleTheme } = useTheme();
  const isClient = useIsClient();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedTopicKey, setSelectedTopicKey] = useState<SampleTopicKey>('LAUNCH');
  const [selectedChannelKey, setSelectedChannelKey] = useState<PreviewChannelKey>('LINKEDIN');

  const [platformStatus, setPlatformStatus] = useState<Record<string, 'ENABLED' | 'COMING_SOON' | 'DISABLED'>>({
    INSTAGRAM: 'ENABLED',
    LINKEDIN: 'ENABLED',
    FACEBOOK: 'COMING_SOON',
    X: 'COMING_SOON',
  });

  useEffect(() => {
    ApiService.getPlatformStatusMatrix()
      .then((statusMap) => {
        if (statusMap && Object.keys(statusMap).length > 0) {
          setPlatformStatus(statusMap);
        }
      })
      .catch(() => {});

    const token = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) : null;
    if (token) {
      ApiService.getMe()
        .then(() => {
          setIsLoggedIn(true);
        })
        .catch(() => {
          localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
          localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
          localStorage.removeItem(STORAGE_KEYS.USER_ID);
          setIsLoggedIn(false);
        });
    } else {
      queueMicrotask(() => setIsLoggedIn(false));
    }
  }, []);

  if (!isClient) {
    return <div className="min-h-screen bg-[var(--bg-app)]" />;
  }

  const activeTopic = PLAYGROUND_TOPICS.find((t) => t.key === selectedTopicKey) || PLAYGROUND_TOPICS[0];
  const activePreview = activeTopic.previews[selectedChannelKey];

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] font-sans selection:bg-blue-500/20 overflow-x-hidden">
      {/* Crisp Sticky Navbar */}
      <header className="sticky top-0 z-50 border-b border-[var(--border-color)] bg-[var(--bg-card)]/90 backdrop-blur-xl transition-colors">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <BrandLogo href="/" size="sm" subtitleText={APP_BRAND.STUDIO_SUBTITLE} />

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[var(--text-secondary)]">
            <a href="#playground" className="hover:text-[var(--text-primary)] transition-colors">Live Preview</a>
            <a href="#how-it-works" className="hover:text-[var(--text-primary)] transition-colors">How It Works</a>
            <a href="#features" className="hover:text-[var(--text-primary)] transition-colors">Features</a>
            <a href="#pricing" className="hover:text-[var(--text-primary)] transition-colors">Pricing</a>
            <Link href="/docs" className="hover:text-[var(--text-primary)] transition-colors">Docs</Link>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              onClick={toggleTheme}
              type="button"
              aria-label="Toggle Light and Dark Theme"
              className="hidden sm:flex h-10 w-10 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] items-center justify-center hover:border-[#2563EB]/40 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-[#2563EB]" />
              )}
            </button>

            {isLoggedIn ? (
              <>
                <Link
                  href="/dashboard"
                  className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <span>Open Studio</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <div className="hidden sm:block">
                  <UserProfileDropdown />
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex h-10 px-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-input)] text-[var(--text-primary)] text-sm font-semibold items-center justify-center transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <span>Start Free</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden h-11 w-11 -mr-1.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-4 space-y-2 animate-fadeIn">
            {[
              { label: 'Live Preview', href: '#playground' },
              { label: 'How It Works', href: '#how-it-works' },
              { label: 'Features', href: '#features' },
              { label: 'Pricing', href: '#pricing' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-input)]"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/docs"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-input)]"
            >
              Docs
            </Link>

            <div className="pt-2 border-t border-[var(--border-color)] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-2 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#2563EB]" />}
                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              {!isLoggedIn && (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-input)] text-sm font-bold text-[var(--text-primary)] flex items-center justify-center"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-12 pb-12 sm:pt-20 sm:pb-16 text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)] shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Built for LinkedIn, Instagram, X &amp; Facebook</span>
        </div>

        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-[1.12] text-[var(--text-primary)] max-w-4xl mx-auto">
          Write one idea. Publish tailored posts everywhere.
        </h1>

        <p className="text-sm sm:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
          Turn a quick prompt or article link into platform-ready posts—formatted natively for each feed, previewed before publishing, and scheduled on autopilot.
        </p>

        {/* Primary CTA Row (Stacked full-width on phones) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2 max-w-md sm:max-w-none mx-auto">
          <Link
            href={isLoggedIn ? '/composer' : '/signup'}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2"
          >
            <span>{isLoggedIn ? 'Create New Post' : 'Start Free — 30 AI Credits'}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#playground"
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] hover:bg-[var(--bg-input)] text-[var(--text-primary)] font-semibold text-sm transition-colors flex items-center justify-center gap-2"
          >
            <span>See Live Example</span>
          </a>
        </div>

        <p className="text-xs text-[var(--text-secondary)] font-medium">
          Official OAuth login · Review drafts before they go live · No credit card required
        </p>

        {/* Honest Channel Matrix */}
        <div className="pt-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-3xl mx-auto">
            {CORE_CHANNELS.filter((c) => (platformStatus[c.key] || 'COMING_SOON') !== 'DISABLED').map((ch) => {
              const isLive = (platformStatus[ch.key] || 'COMING_SOON') === 'ENABLED';
              return (
                <div
                  key={ch.key}
                  className="p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] text-left flex items-start justify-between gap-2"
                >
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">{ch.name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">{ch.detail}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isLive
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isLive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    {isLive ? 'Live' : 'Soon'}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            More coming soon: {EXPANSION_CHANNELS.join(' · ')}
          </p>
        </div>
      </section>

      {/* Interactive Live Preview Playground */}
      <section id="playground" className="max-w-5xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24">
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-6 md:p-8 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-color)] pb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                See How One Idea Adapts Per Channel
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Pick a sample topic, then tap a platform tab to inspect the tailored output.
              </p>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {PLAYGROUND_TOPICS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSelectedTopicKey(t.key)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedTopicKey === t.key
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Input Prompt Side */}
            <div className="lg:col-span-5 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-xl p-4 space-y-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                Your 1-Line Input
              </span>
              <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                &ldquo;{activeTopic.prompt}&rdquo;
              </p>
              <div className="pt-2 border-t border-[var(--border-color)] flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)] font-medium">
                <span>Brand voice applied</span>
                <span>·</span>
                <span>Tailored per feed</span>
              </div>
            </div>

            {/* Platform Preview Side */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['LINKEDIN', 'INSTAGRAM', 'X', 'FACEBOOK'] as PreviewChannelKey[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSelectedChannelKey(ch)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedChannelKey === ch
                        ? 'bg-[var(--bg-card)] border-[#2563EB] text-[#2563EB]'
                        : 'bg-[var(--bg-input)]/50 border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {ch === 'X' ? 'X (Twitter)' : ch.charAt(0) + ch.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              <div className="bg-[var(--bg-app)] border border-[var(--border-color)] rounded-xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#2563EB]">{activePreview.format}</span>
                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">{activePreview.charCount}</span>
                </div>
                <p className="text-sm text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
                  {activePreview.text}
                </p>
                <div className="pt-2.5 border-t border-[var(--border-color)] text-xs text-[var(--text-secondary)] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>{activePreview.note}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works in 3 Steps */}
      <section id="how-it-works" className="max-w-5xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24 space-y-8">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            From idea to published in 3 simple steps
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Set up your workflow once, then focus on sharing good work.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {[
            {
              step: '01',
              title: 'Connect your channels',
              desc: 'Link LinkedIn, Instagram, X, or Facebook using official OAuth—no password sharing.',
            },
            {
              step: '02',
              title: 'Set your voice & slots',
              desc: 'Save your brand niche once and pick the days and times your audience is active.',
            },
            {
              step: '03',
              title: 'Approve or auto-publish',
              desc: 'Review generated drafts before they go live, or schedule posts across every feed at once.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 space-y-2.5"
            >
              <span className="text-xs font-mono font-bold text-[#2563EB]">{item.step}</span>
              <h3 className="text-base font-bold text-[var(--text-primary)]">{item.title}</h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4 Core Features */}
      <section id="features" className="max-w-5xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24 space-y-8">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Everything needed for steady organic growth
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Built to save hours each week without losing your authentic voice.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {[
            {
              icon: FileText,
              title: 'Smart Channel Adaptation',
              desc: 'One topic or article link automatically adapts to LinkedIn long-form, Instagram carousels, and short X posts.',
            },
            {
              icon: Clock,
              title: 'Draft-First Auto-Pilot',
              desc: 'Recurring schedules generate drafts at your review time first, so nothing publishes without your sign-off.',
            },
            {
              icon: MessageSquare,
              title: 'Safe Link & First-Comment Rules',
              desc: 'Keep external URLs cleanly in the first comment on LinkedIn with built-in daily safety caps.',
            },
            {
              icon: ImageIcon,
              title: 'Visual Cards & Optimized Media',
              desc: 'Upload images/videos optimized on Cloudflare R2 or generate carousel slides and visuals inside the studio.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-5 sm:p-6 flex items-start gap-4"
              >
                <div className="h-10 w-10 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[var(--text-primary)]">{feat.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{feat.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing (Aligned with Backend FREE / PRO / ENTERPRISE Matrix) */}
      <section id="pricing" className="max-w-5xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24 space-y-8">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Simple plans that grow with you
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Start free with 30 AI credits. Upgrade anytime when you need higher volume or extra channels.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              name: 'Free',
              price: '$0',
              period: '/month',
              badge: null,
              desc: 'For creators testing a calm multi-channel routine.',
              cta: isLoggedIn ? 'Current Workspace' : 'Start Free',
              href: isLoggedIn ? '/dashboard' : '/signup',
              highlight: false,
              items: [
                '30 AI generation credits / mo',
                'LinkedIn & Instagram publishing',
                'Media optimization & scheduling',
                'Auto first-comment support',
              ],
            },
            {
              name: 'Pro',
              price: '$19',
              period: '/month',
              badge: 'Popular',
              desc: 'For active founders & marketers publishing weekly.',
              cta: isLoggedIn ? 'View Plan' : 'Get Started with Pro',
              href: isLoggedIn ? '/profile' : '/signup',
              highlight: true,
              items: [
                '500 AI generation credits / mo',
                'Recurring Auto-Pilot schedules',
                'Carousel slides & AI visuals',
                'Post hook score & analytics',
              ],
            },
            {
              name: 'Enterprise',
              price: '$49',
              period: '/month',
              badge: null,
              desc: 'For teams running every social channel at scale.',
              cta: isLoggedIn ? 'Manage Plan' : 'Start Enterprise',
              href: isLoggedIn ? '/profile' : '/signup',
              highlight: false,
              items: [
                '9,999 AI generation credits / mo',
                'All live channels (incl. X & Facebook)',
                'Company Pages & multi-account',
                'Priority queue & support',
              ],
            },
          ].map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl p-6 flex flex-col justify-between space-y-6 bg-[var(--bg-card)] border ${
                plan.highlight
                  ? 'border-[#2563EB] ring-1 ring-[#2563EB]/25 shadow-sm'
                  : 'border-[var(--border-color)]'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">{plan.name}</h3>
                  {plan.badge && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#2563EB]/10 text-[#2563EB]">
                      {plan.badge}
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold text-[var(--text-primary)]">{plan.price}</span>
                  <span className="text-xs text-[var(--text-secondary)]">{plan.period}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{plan.desc}</p>
                <ul className="space-y-2.5 pt-2 border-t border-[var(--border-color)]">
                  {plan.items.map((item) => (
                    <li key={item} className="flex items-center gap-2 text-xs text-[var(--text-primary)] font-medium">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.href}
                className={`min-h-[44px] w-full rounded-xl text-sm font-bold flex items-center justify-center transition-colors ${
                  plan.highlight
                    ? 'bg-[#2563EB] hover:bg-blue-600 text-white'
                    : 'bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-[var(--text-primary)]'
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Final Conversion Banner */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-16">
        <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-6 sm:p-10 text-center space-y-4">
          <h2 className="text-xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Ready to simplify your weekly social workflow?
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto">
            Create your free account in 30 seconds and publish your first multi-channel post today.
          </p>
          <div className="pt-1">
            <Link
              href={isLoggedIn ? '/composer' : '/signup'}
              className="inline-flex min-h-[48px] px-7 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white font-bold text-sm items-center justify-center gap-2 transition-colors"
            >
              <span>{isLoggedIn ? 'Open Studio' : 'Create Free Account'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Structured Footer */}
      <footer className="border-t border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-xs">
          <div className="col-span-2 md:col-span-1 space-y-2.5">
            <BrandLogo href="/" size="sm" subtitleText={APP_BRAND.STUDIO_SUBTITLE} />
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Write once, adapt natively, and publish across your social channels on schedule.
            </p>
            <p className="text-[11px] font-semibold text-[var(--text-primary)]">
              OmniSync&trade; is a product by Avenar.
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">Product</p>
            <ul className="space-y-1.5 text-[var(--text-secondary)]">
              <li><a href="#playground" className="hover:text-[var(--text-primary)]">Live Preview</a></li>
              <li><a href="#how-it-works" className="hover:text-[var(--text-primary)]">How It Works</a></li>
              <li><a href="#features" className="hover:text-[var(--text-primary)]">Features</a></li>
              <li><a href="#pricing" className="hover:text-[var(--text-primary)]">Pricing</a></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">Workspace</p>
            <ul className="space-y-1.5 text-[var(--text-secondary)]">
              <li><Link href="/docs" className="hover:text-[var(--text-primary)]">Documentation</Link></li>
              <li><Link href="/login" className="hover:text-[var(--text-primary)]">Sign In</Link></li>
              <li><Link href="/signup" className="hover:text-[var(--text-primary)]">Create Account</Link></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">Legal &amp; Support</p>
            <ul className="space-y-1.5 text-[var(--text-secondary)]">
              <li><Link href="/privacy" className="hover:text-[var(--text-primary)]">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-[var(--text-primary)]">Terms of Service</Link></li>
              <li><Link href="/data-deletion" className="hover:text-[var(--text-primary)]">Data Deletion</Link></li>
              <li><a href="mailto:support@omnisyncapp.com" className="hover:text-[var(--text-primary)]">support@omnisyncapp.com</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[var(--border-color)]/70 py-4 px-4 sm:px-6 text-center text-[11px] text-[var(--text-secondary)]">
          &copy; {new Date().getFullYear()} Avenar. All rights reserved. OmniSync&trade; is owned and operated by Avenar.
        </div>
      </footer>
    </div>
  );
}
