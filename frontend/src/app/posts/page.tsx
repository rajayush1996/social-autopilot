'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useIsClient } from '@/utils/useIsClient';
import {
  Calendar,
  Trash2,
  Clock,
  Info,
  CalendarDays,
  AlertCircle,
  RefreshCw,
  Edit3,
  CheckCircle2,
  X,
  Hash,
  Copy,
  BarChart2,
  ThumbsUp,
  MessageSquare,
  Share2,
  Eye,
  Sparkles,
  ExternalLink,
  Image as ImageIcon,
  Upload,
  Search,
  List,
  Plus,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import ApiService from '@/services/apiService';
import { Post } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import {
  DEFAULT_ALLOWED_PLATFORMS,
  type PlatformKey,
} from '@/constants/platforms';
import { getErrorMessage } from '@/utils/errorHelpers';
import { formatDateTime, formatDate } from '@/utils/date';
import {
  resolveUploadedMediaType,
  shouldDeleteInsteadOfCancel,
  extractReadablePromptInfo,
} from '@/utils/postHelpers';
import { parseCarouselSlides } from '@/components/CarouselSlideDeck';
import socketClient from '@/utils/socket';
import LoadingScreen from '@/components/LoadingScreen';

// Custom Instagram icon component to avoid missing lucide exports
function InstagramPlatformIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

// Custom Linkedin icon component to avoid missing lucide exports
function LinkedinPlatformIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

// Custom X (Twitter) icon component to avoid missing lucide exports
function XPlatformIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 4l11.733 16h4.267l-11.733 -16z" />
      <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
    </svg>
  );
}
function parsePostContent(contentStr: string): { isJson: boolean; map: Record<string, string>; text: string } {
  if (!contentStr) return { isJson: false, map: {}, text: '' };
  try {
    const parsed = JSON.parse(contentStr);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const cleanMap: Record<string, string> = {};
      Object.entries(parsed).forEach(([k, v]) => {
        if (!k.startsWith('_') && typeof v === 'string') {
          cleanMap[k] = v;
        }
      });
      return { isJson: true, map: cleanMap, text: '' };
    }
  } catch {
    // plain text
  }
  return { isJson: false, map: {}, text: contentStr };
}

function getPostPreviewText(contentStr: string): string {
  const parsed = parsePostContent(contentStr);
  if (!parsed.isJson) return parsed.text;
  const firstVal = Object.values(parsed.map).find((v) => v && v.trim().length > 0);
  return firstVal || contentStr;
}

function toLocalDatetimeInputString(dateInput: string | Date | undefined | null): string {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => n.toString().padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export default function PostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'LIST' | 'CALENDAR'>('LIST');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'SCHEDULED' | 'PUBLISHED' | 'DRAFT' | 'CANCELLED' | 'FAILED'>('ALL');
  const [selectedPlatformFilter, setSelectedPlatformFilter] = useState<'ALL' | 'LINKEDIN' | 'INSTAGRAM' | 'X' | 'FACEBOOK'>('ALL');
  const [allowedPlatforms, setAllowedPlatforms] = useState<string[]>([...DEFAULT_ALLOWED_PLATFORMS]);
  const [, setConnectedPlatforms] = useState<string[]>([]);
  const [viralityDiagnosis, setViralityDiagnosis] = useState<Awaited<ReturnType<typeof ApiService.diagnosePost>> | null>(null);
  const [diagnosingVirality, setDiagnosingVirality] = useState(false);
  
  // Modal / Drawer state
  const portalMounted = useIsClient();
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [expandedPromptIds, setExpandedPromptIds] = useState<Record<string, boolean>>({});
  const [drawerPromptExpanded, setDrawerPromptExpanded] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const toast = useToast();

  // Inline Post Content Editor state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState<string>('');
  const [savingPostId, setSavingPostId] = useState<string | null>(null);

  // Inline Schedule Time Editor state
  const [isEditingScheduledTime, setIsEditingScheduledTime] = useState(false);
  const [newScheduledTime, setNewScheduledTime] = useState('');
  const [savingTime, setSavingTime] = useState(false);

  const [syncingMetricsId, setSyncingMetricsId] = useState<string | null>(null);
  const [generatingImageId, setGeneratingImageId] = useState<string | null>(null);
  const [uploadingMediaId, setUploadingMediaId] = useState<string | null>(null);

  const handleSyncMetrics = async (postId: string) => {
    setSyncingMetricsId(postId);
    try {
      const metrics = await ApiService.syncPostMetrics(postId);
      if (metrics) {
        setSelectedPost((prev) => (prev && prev.id === postId ? { ...prev, ...metrics } : prev));
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...metrics } : p)));
        toast.success(metrics.isLiveSynced ? 'Live metrics synced from LinkedIn API!' : 'Engagement metrics updated!');
      }
    } catch {
      toast.error('Failed to sync metrics from platform.');
    } finally {
      setSyncingMetricsId(null);
    }
  };

  const handleGenerateAiVisual = async (postId: string) => {
    setGeneratingImageId(postId);
    try {
      const res = await ApiService.generatePostImage(postId);
      if (res && res.imageUrl) {
        setSelectedPost((prev) => (prev && prev.id === postId ? { ...prev, mediaUrls: [res.imageUrl], mediaType: 'IMAGE' } : prev));
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, mediaUrls: [res.imageUrl], mediaType: 'IMAGE' } : p)));
        toast.success('🎨 AI Visual Graphic generated and attached to post!');
      }
    } catch {
      toast.error('Failed to generate AI visual graphic.');
    } finally {
      setGeneratingImageId(null);
    }
  };

  const handleUploadDrawerMedia = async (postId: string, file: File) => {
    setUploadingMediaId(postId);
    try {
      const uploadRes = await ApiService.uploadMedia(file);
      const url = uploadRes?.fileUrl || (uploadRes as { url?: string })?.url;
      const mediaType = resolveUploadedMediaType(uploadRes);
      if (url) {
        await ApiService.updatePostMedia(postId, [url], mediaType);
        setSelectedPost((prev) => (prev && prev.id === postId ? { ...prev, mediaUrls: [url], mediaType } : prev));
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, mediaUrls: [url], mediaType } : p)));
        toast.success('📁 Custom media uploaded and attached!');
      }
    } catch {
      toast.error('Failed to upload custom media.');
    } finally {
      setUploadingMediaId(null);
    }
  };

  const handleRemoveDrawerMedia = async (postId: string) => {
    try {
      await ApiService.updatePostMedia(postId, []);
      setSelectedPost((prev) => (prev && prev.id === postId ? { ...prev, mediaUrls: [], mediaType: null } : prev));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, mediaUrls: [], mediaType: null } : p)));
      toast.success('🗑️ Media attachment removed.');
    } catch {
      toast.error('Failed to remove media.');
    }
  };

  const handleDiagnosePost = async (post: Post) => {
    setDiagnosingVirality(true);
    setViralityDiagnosis(null);
    try {
      const res = await ApiService.diagnosePost({
        content: post.content,
        platform: post.targetPlatforms[0] || 'LINKEDIN',
      });
      setViralityDiagnosis(res);
      toast.success('AI Virality Diagnosis Complete!');
    } catch {
      toast.error('Failed to run virality diagnostic.');
    } finally {
      setDiagnosingVirality(false);
    }
  };

  const handleSavePostEdit = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    setSavingPostId(postId);
    try {
      await ApiService.updatePost(postId, { content: editingContent });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, content: editingContent } : p)));
      if (selectedPost && selectedPost.id === postId) {
        setSelectedPost({ ...selectedPost, content: editingContent });
      }
      toast.success('Post content updated successfully!');
      setEditingPostId(null);
    } catch {
      toast.error('Failed to save post edit.');
    } finally {
      setSavingPostId(null);
    }
  };

  const handleSaveScheduledTime = async (postId: string) => {
    if (!newScheduledTime) return;
    setSavingTime(true);
    try {
      const isoDate = new Date(newScheduledTime).toISOString();
      await ApiService.updatePost(postId, { scheduledAt: isoDate });
      if (selectedPost && selectedPost.id === postId) {
        setSelectedPost({ ...selectedPost, scheduledAt: isoDate });
      }
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, scheduledAt: isoDate } : p)));
      toast.success('Scheduled release time updated successfully!');
      setIsEditingScheduledTime(false);
    } catch {
      toast.error('Failed to update scheduled time.');
    } finally {
      setSavingTime(false);
    }
  };

  const fetchPosts = async () => {
    try {
      const postsList = await ApiService.getPosts();
      setPosts(postsList);
    } catch (err) {
      console.error('Failed to fetch posts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      void fetchPosts();
    });

    Promise.all([
      ApiService.getMe().catch(() => null),
      ApiService.getConnectedAccounts().catch(() => []),
    ]).then(([me, accs]) => {
      if (me && Array.isArray(me.allowedPlatforms)) {
        setAllowedPlatforms(me.allowedPlatforms.map((p: string) => p.toUpperCase()));
      }
      if (Array.isArray(accs)) {
        const active = accs
          .filter((a) => a.isActive !== false)
          .map((a) => a.platform?.toUpperCase());
        setConnectedPlatforms(active);
      }
    });

    socketClient.connect();

    const handleUpdateEvent = () => {
      fetchPosts();
    };

    socketClient.on('notification:new', handleUpdateEvent);
    socketClient.on('post:updated', handleUpdateEvent);

    // Auto-refresh interval every 30 seconds (only when visible) to catch background worker state changes
    const intervalId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetchPosts();
    }, 30000);

    return () => {
      socketClient.off('notification:new', handleUpdateEvent);
      socketClient.off('post:updated', handleUpdateEvent);
      clearInterval(intervalId);
    };
  }, []);

  const handleCancelSchedule = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation(); // Avoid opening details drawer

    setCancellingId(postId);
    try {
      await ApiService.cancelPost(postId);
      toast.success('Post scheduled publication cancelled successfully.');
      fetchPosts();
      if (selectedPost?.id === postId) setSelectedPost(null);
    } catch (err) {
      console.error('Cancellation Error:', err);
      toast.error('Failed to cancel post.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleDeletePost = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();

    setCancellingId(postId);
    try {
      await ApiService.deletePost(postId);
      toast.success('Post deleted successfully.');
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      if (selectedPost?.id === postId) setSelectedPost(null);
    } catch (err) {
      console.error('Delete Error:', err);
      toast.error('Failed to delete post.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleRetryPost = async (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    setRetryingId(postId);
    try {
      await ApiService.retryPost(postId);
      toast.success('Post re-queued for publishing!');
      fetchPosts();
      if (selectedPost?.id === postId) setSelectedPost(null);
    } catch (err: unknown) {
      console.error('Retry Error:', err);
      toast.error(getErrorMessage(err, 'Failed to retry post execution.'));
    } finally {
      setRetryingId(null);
    }
  };

  const filteredPosts = posts.filter((post) => {
    let statusMatch = true;
    if (filterTab === 'ALL') statusMatch = true;
    else if (filterTab === 'SCHEDULED') statusMatch = post.status === 'SCHEDULED' || post.status === 'PUBLISHING';
    else if (filterTab === 'DRAFT') statusMatch = post.status === 'DRAFT';
    else if (filterTab === 'PUBLISHED') statusMatch = post.status === 'PUBLISHED' || post.status === 'PARTIALLY_PUBLISHED';
    else if (filterTab === 'CANCELLED') statusMatch = post.status === 'CANCELLED';
    else if (filterTab === 'FAILED') statusMatch = post.status === 'FAILED' || post.status === 'PARTIALLY_PUBLISHED';
    else statusMatch = post.status === filterTab;

    let platformMatch = true;
    if (selectedPlatformFilter !== 'ALL') {
      platformMatch = post.targetPlatforms?.includes(selectedPlatformFilter as PlatformKey);
    }

    let searchMatch = true;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const preview = getPostPreviewText(post.content || '').toLowerCase();
      searchMatch = preview.includes(q) || post.id.toLowerCase().includes(q);
    }

    return statusMatch && platformMatch && searchMatch;
  });

  const getPostFormatBadge = (post: Post) => {
    const textToAnalyze = getPostPreviewText(post.content || '');
    const formatProp = post.formatStyle || post.format;
    const isExplicitCarousel = formatProp && ['CAROUSEL', 'SLIDES', 'SLIDE_BY_SLIDE'].includes(String(formatProp).toUpperCase());
    const slides = parseCarouselSlides(textToAnalyze);
    const isCarouselContent = slides.length > 1 || /(?:SLIDE|Slide|\bSlide\b)\s*\d+/i.test(textToAnalyze);

    if (isExplicitCarousel || isCarouselContent) {
      const countLabel = slides.length > 1 ? `${slides.length} slides` : 'Carousel';
      return (
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#2563EB]/10 text-[#2563EB]">
          {countLabel}
        </span>
      );
    }

    return null;
  };

  const getPlatformIcon = (platform: string) => {
    switch (platform.toUpperCase()) {
      case 'INSTAGRAM': return <InstagramPlatformIcon className="h-3.5 w-3.5 text-pink-400" />;
      case 'LINKEDIN': return <LinkedinPlatformIcon className="h-3.5 w-3.5 text-blue-400" />;
      case 'X':
      case 'TWITTER': return <XPlatformIcon className="h-3.5 w-3.5 text-slate-300" />;
      default: return null;
    }
  };

  if (loading) {
    return (
      <LoadingScreen 
        message="Querying social queue & history..." 
        subMessage="Loading published records, scheduled dispatches, and drafts"
      />
    );
  }

  // Group posts by date for Calendar view
  const groupedByDate = filteredPosts.reduce<Record<string, Post[]>>((acc, post) => {
    const rawDate = post.scheduledAt || post.publishedAt || post.createdAt;
    const d = rawDate ? new Date(rawDate) : new Date();
    const key = isNaN(d.getTime())
      ? 'Unscheduled'
      : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    if (!acc[key]) acc[key] = [];
    acc[key].push(post);
    return acc;
  }, {});

  return (
    <div className="space-y-5 pb-8 animate-fadeIn w-full max-w-full 2xl:max-w-[1600px] mx-auto relative">
      {/* Crisp Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-color)]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Posts
          </h1>
          <p className="text-[var(--text-secondary)] mt-0.5 text-xs sm:text-sm font-medium">
            Review upcoming, draft, published, and failed posts across channels.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex p-1 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setViewMode('LIST')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'LIST'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('CALENDAR')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'CALENDAR'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>

          <Link
            href="/composer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Post</span>
          </Link>
        </div>
      </div>

      {/* Search & Sticky Filter Bar */}
      <div className="sticky top-0 z-10 -mx-1 px-1 py-2 bg-[var(--bg-app)]/95 backdrop-blur-md space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search posts or ID..."
              className="w-full min-h-[42px] pl-10 pr-8 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl text-base md:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Channel Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
            {(() => {
              const postPlatformSet = new Set(
                posts.flatMap((p) => (Array.isArray(p.targetPlatforms) ? p.targetPlatforms : [])).map((plat) => String(plat).toUpperCase())
              );
              const effectiveFilterPlatforms = Array.from(
                new Set([...allowedPlatforms, ...Array.from(postPlatformSet)])
              );

              return [
                { key: 'ALL', label: 'All' },
                { key: 'LINKEDIN', label: 'LinkedIn' },
                { key: 'INSTAGRAM', label: 'Instagram' },
                { key: 'X', label: 'X' },
                { key: 'FACEBOOK', label: 'Facebook' },
              ]
                .filter((c) => c.key === 'ALL' || effectiveFilterPlatforms.includes(c.key))
                .map(({ key, label }) => {
                  const isSelected = selectedPlatformFilter === key;
                  const count = key === 'ALL'
                    ? posts.length
                    : posts.filter((p) => p.targetPlatforms?.includes(key as PlatformKey)).length;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedPlatformFilter(key as typeof selectedPlatformFilter)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                          : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[#2563EB]/40'
                      }`}
                    >
                      <span>{label}</span>
                      <span className={`text-[10px] px-1.5 rounded-full font-mono ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                });
            })()}
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex border-b border-[var(--border-color)] gap-5 overflow-x-auto scrollbar-none">
          {([
            { id: 'ALL', label: 'All' },
            { id: 'SCHEDULED', label: 'Upcoming' },
            { id: 'PUBLISHED', label: 'Published' },
            { id: 'DRAFT', label: 'Drafts' },
            { id: 'FAILED', label: 'Failed' },
            { id: 'CANCELLED', label: 'Cancelled' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`min-h-[38px] pb-2.5 text-xs font-bold relative transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filterTab === tab.id ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
              {filterTab === tab.id && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#2563EB] rounded-t-full" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Posts Content */}
      {filteredPosts.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-[var(--border-color)] rounded-2xl bg-[var(--bg-card)] space-y-3">
          <CalendarDays className="h-10 w-10 text-[var(--text-secondary)] mx-auto opacity-60" />
          <div className="space-y-1">
            <p className="text-[var(--text-primary)] font-bold text-sm">No matching posts</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {searchQuery ? 'Try clearing your search or switching filters.' : 'Create a new post to start building your queue.'}
            </p>
          </div>
          <Link
            href="/composer"
            className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Post</span>
          </Link>
        </div>
      ) : viewMode === 'CALENDAR' ? (
        <div className="space-y-5">
          {Object.entries(groupedByDate).map(([dateHeading, dayPosts]) => (
            <div key={dateHeading} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{dateHeading}</span>
                </h3>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {dayPosts.length} {dayPosts.length === 1 ? 'post' : 'posts'}
                </span>
              </div>

              <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl divide-y divide-[var(--border-color)] shadow-xs overflow-hidden">
                {dayPosts.map((post) => {
                  const preview = getPostPreviewText(post.content || '');
                  const statusDot =
                    post.status === 'PUBLISHED'
                      ? 'bg-emerald-500'
                      : post.status === 'FAILED'
                      ? 'bg-rose-500'
                      : post.status === 'SCHEDULED'
                      ? 'bg-[#2563EB]'
                      : 'bg-amber-500';
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => {
                        setSelectedPost(post);
                        setDrawerPromptExpanded(false);
                      }}
                      className="w-full min-h-[56px] p-4 flex items-center justify-between gap-3 hover:bg-[var(--bg-input)]/50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDot}`} />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                            {preview || 'Untitled post'}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            <span>{post.status}</span>
                            <span>·</span>
                            <span>{post.targetPlatforms.join(', ')}</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-mono text-[var(--text-secondary)] shrink-0">
                        {post.scheduledAt
                          ? new Date(post.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : post.publishedAt
                          ? new Date(post.publishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Draft'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPosts.map((post) => {
            const previewText = getPostPreviewText(post.content || '');
            const promptInfo = extractReadablePromptInfo(post.aiPrompt);
            const isPromptExpanded = Boolean(expandedPromptIds[post.id]);
            const statusColor =
              post.status === 'PUBLISHED'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : post.status === 'PUBLISHING'
                ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20 animate-pulse'
                : post.status === 'FAILED'
                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                : post.status === 'CANCELLED'
                ? 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)]'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';

            return (
              <div
                key={post.id}
                onClick={() => {
                        setSelectedPost(post);
                        setDrawerPromptExpanded(false);
                      }}
                className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 cursor-pointer flex flex-col justify-between shadow-xs transition-all hover:border-[#2563EB]/40"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-center justify-between mb-3 gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border uppercase tracking-wider ${statusColor}`}>
                        {post.status}
                      </span>
                      {getPostFormatBadge(post)}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigator.clipboard.writeText(post.id);
                          toast.success(`Copied ID: ${post.id.slice(0, 8)}`);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-input)] hover:bg-[#2563EB]/10 border border-[var(--border-color)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[#2563EB] cursor-pointer"
                        title={`Post ID: ${post.id}`}
                      >
                        <Hash className="w-3 h-3 text-[#2563EB]" />
                        <span>{post.id.slice(0, 8)}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {post.targetPlatforms.map((plt) => (
                        <div key={plt} className="p-1.5 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-lg flex items-center justify-center">
                          {getPlatformIcon(plt)}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Content & Thumbnail */}
                  <div className="flex gap-3.5">
                    <div className="flex-1 min-w-0 space-y-2">
                      {editingPostId === post.id ? (
                        <div className="space-y-2 bg-[var(--bg-input)] p-3 rounded-xl border border-[#2563EB]" onClick={(e) => e.stopPropagation()}>
                          <textarea
                            rows={4}
                            value={editingContent}
                            onChange={(e) => setEditingContent(e.target.value)}
                            className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2.5 text-base md:text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB] resize-none leading-relaxed"
                            placeholder="Edit post content..."
                          />
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setEditingPostId(null); }}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleSavePostEdit(e, post.id)}
                              disabled={savingPostId === post.id}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {savingPostId === post.id ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-xs sm:text-sm text-[var(--text-primary)] line-clamp-3 leading-relaxed">
                            {previewText}
                          </p>
                          {promptInfo.hasPrompt && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="rounded-xl bg-[var(--bg-input)]/70 border border-[var(--border-color)] px-2.5 py-1.5 space-y-1.5"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPromptIds((prev) => ({
                                    ...prev,
                                    [post.id]: !prev[post.id],
                                  }))
                                }
                                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="text-[11px] text-[var(--text-secondary)] truncate">
                                  <span className="font-bold text-[#2563EB]">Prompt: </span>
                                  {promptInfo.previewSnippet}
                                </span>
                                <span className="text-[10px] font-bold text-[#2563EB] flex items-center gap-0.5 shrink-0">
                                  {isPromptExpanded ? (
                                    <>
                                      <span>Hide</span>
                                      <ChevronUp className="w-3 h-3" />
                                    </>
                                  ) : (
                                    <>
                                      <span>View</span>
                                      <ChevronDown className="w-3 h-3" />
                                    </>
                                  )}
                                </span>
                              </button>
                              {isPromptExpanded && (
                                <div className="pt-1.5 border-t border-[var(--border-color)] space-y-2 animate-fadeIn">
                                  {promptInfo.scheduleName && (
                                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB]">
                                      Auto-Pilot: {promptInfo.scheduleName}
                                    </span>
                                  )}
                                  <p className="text-[11px] text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed break-words">
                                    {promptInfo.cleanPrompt}
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(promptInfo.cleanPrompt);
                                        toast.success('Prompt copied!');
                                      }}
                                      className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] hover:border-[#2563EB]/40 cursor-pointer flex items-center gap-1"
                                    >
                                      <Copy className="w-3 h-3" /> Copy Prompt
                                    </button>
                                    <Link
                                      href={`/composer?prompt=${encodeURIComponent(promptInfo.cleanPrompt)}`}
                                      className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB]/15"
                                    >
                                      Reuse in Composer
                                    </Link>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                            <span className="text-[11px] text-[var(--text-secondary)] font-medium flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {post.scheduledAt ? formatDateTime(post.scheduledAt) : post.publishedAt ? formatDateTime(post.publishedAt) : 'Draft'}
                            </span>

                            {(post.status === 'SCHEDULED' || post.status === 'DRAFT') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingPostId(post.id);
                                  setEditingContent(post.content);
                                }}
                                className="min-h-[32px] flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:underline bg-[#2563EB]/10 px-2.5 py-1 rounded-lg cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3" />
                                <span>Edit</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {post.mediaUrls && post.mediaUrls.length > 0 && (
                      <div className="w-20 h-20 rounded-xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)] shrink-0">
                        {post.mediaType === 'VIDEO' ? (
                          <video src={post.mediaUrls[0]} muted className="w-full h-full object-cover" />
                        ) : (
                          <img src={post.mediaUrls[0]} alt="Attachment" className="w-full h-full object-cover" />
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                {post.status === 'PUBLISHED' && (
                  <div className="mt-4 pt-3 border-t border-[var(--border-color)] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPost(post);
                      }}
                      className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>View Logs & Metrics</span>
                    </button>
                  </div>
                )}

                {(post.status === 'FAILED' || post.status === 'PARTIALLY_PUBLISHED' || post.status === 'DRAFT' || post.status === 'SCHEDULED') && (
                  <div className="mt-4 pt-3 border-t border-[var(--border-color)] flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPost(post);
                      }}
                      className="text-xs text-[var(--text-secondary)] hover:text-[#2563EB] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Info className="h-3.5 w-3.5" />
                      <span>Details</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) =>
                          shouldDeleteInsteadOfCancel(post.status)
                            ? handleDeletePost(e, post.id)
                            : handleCancelSchedule(e, post.id)
                        }
                        disabled={cancellingId === post.id}
                        className="min-h-[36px] flex items-center gap-1 px-3 py-1.5 bg-[var(--bg-input)] hover:bg-rose-500/10 border border-[var(--border-color)] hover:border-rose-500/30 text-[var(--text-secondary)] hover:text-rose-500 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{cancellingId === post.id ? '...' : shouldDeleteInsteadOfCancel(post.status) ? 'Delete' : 'Cancel'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleRetryPost(e, post.id)}
                        disabled={retryingId === post.id}
                        className="min-h-[36px] flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${retryingId === post.id ? 'animate-spin' : ''}`} />
                        <span>
                          {retryingId === post.id
                            ? 'Running...'
                            : post.status === 'FAILED' || post.status === 'PARTIALLY_PUBLISHED'
                            ? 'Retry'
                            : 'Publish Now'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Details Inspector: Bottom Sheet on Mobile, Side Drawer on Desktop */}
      {selectedPost && portalMounted && createPortal(
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedPost(null); }}
          className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-xs flex items-end sm:items-stretch justify-end animate-fadeIn cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--bg-card)] h-[90dvh] sm:h-full w-full sm:max-w-xl rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-[var(--border-color)] p-5 sm:p-7 pb-safe flex flex-col justify-between shadow-2xl overflow-y-auto cursor-default z-[100000] relative"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-color)] mx-auto mb-3 sm:hidden shrink-0" />
              <div className="space-y-6">
                {/* Drawer Header */}
                <div className="flex items-center justify-between pb-4 border-b border-[var(--border-color)]">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-base text-[var(--text-primary)]">Post Details & Logs</h3>
                      <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                        selectedPost.status === 'PUBLISHED'
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                          : selectedPost.status === 'FAILED'
                          ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                          : 'bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/20'
                      }`}>
                        {selectedPost.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-[var(--text-secondary)] font-mono bg-[var(--bg-input)] px-2.5 py-0.5 rounded-md border border-[var(--border-color)] inline-flex items-center gap-1">
                        <Hash className="w-3 h-3 text-[#2563EB]" />
                        <span className="text-[var(--text-primary)] font-bold">{selectedPost.id}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(selectedPost.id);
                          toast.success('Copied full Post ID to clipboard!');
                        }}
                        className="p-1 text-[var(--text-secondary)] hover:text-[#2563EB] hover:bg-[var(--bg-input)] rounded-md transition-all cursor-pointer border border-transparent hover:border-[var(--border-color)]"
                        title="Copy full Post ID"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPost(null)}
                    aria-label="Close post details"
                    className="h-10 w-10 rounded-xl bg-[var(--bg-input)] hover:bg-rose-500/10 border border-[var(--border-color)] hover:border-rose-500/30 text-[var(--text-primary)] hover:text-rose-500 transition-all cursor-pointer flex items-center justify-center shrink-0"
                    title="Close details"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Target Channels Badge Row */}
                <div className="space-y-1.5">
                  <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Target Channels</span>
                  <div className="flex flex-wrap gap-2">
                    {selectedPost.targetPlatforms?.map((p) => (
                      <span key={p} className="inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl text-xs font-bold">
                        {getPlatformIcon(p)}
                        <span>{p}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Rich Post Metadata Cards Grid */}
                <div className="grid grid-cols-2 gap-3">
                  {/* Tone Badge */}
                  <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3 space-y-1">
                    <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Tone</span>
                    <span className="text-xs font-bold text-[var(--text-primary)] capitalize block">
                      {selectedPost.tone ? selectedPost.tone.toLowerCase() : 'Standard'}
                    </span>
                  </div>

                  {/* Generation Source Badge */}
                  <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3 space-y-1">
                    <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Source</span>
                    <span className="text-xs font-bold text-[var(--text-primary)] block">
                      {selectedPost.aiGenerated ? 'AI Drafted' : 'Manual Input'}
                    </span>
                  </div>

                  {/* Scheduled Release Time */}
                  {selectedPost.scheduledAt && (
                    <div className={`bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3 space-y-2 ${isEditingScheduledTime ? 'col-span-2' : ''}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Scheduled Release Time</span>
                        {selectedPost.status === 'SCHEDULED' && !isEditingScheduledTime && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingScheduledTime(true);
                              setNewScheduledTime(toLocalDatetimeInputString(selectedPost.scheduledAt));
                            }}
                            className="text-[11px] text-[#2563EB] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" /> Edit Time
                          </button>
                        )}
                      </div>

                      {isEditingScheduledTime ? (
                        <div className="space-y-2 pt-1">
                          <input
                            type="datetime-local"
                            value={newScheduledTime}
                            onChange={(e) => setNewScheduledTime(e.target.value)}
                            className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl px-3 py-1.5 text-xs font-mono font-bold focus:outline-none focus:border-[#2563EB]"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setIsEditingScheduledTime(false)}
                              className="px-2.5 py-1 bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)] rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveScheduledTime(selectedPost.id)}
                              disabled={savingTime}
                              className="px-3.5 py-1 bg-[#2563EB] text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1"
                            >
                              {savingTime ? 'Saving...' : 'Save Time'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                          {formatDateTime(selectedPost.scheduledAt)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Published Timestamp */}
                  {selectedPost.publishedAt && (
                    <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-3 space-y-1">
                      <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Published Timestamp</span>
                      <span className="text-xs font-bold text-emerald-500 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        {formatDateTime(selectedPost.publishedAt)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Collapsible Prompt Given Section (hidden in full until clicked) */}
                {(() => {
                  const modalPrompt = extractReadablePromptInfo(selectedPost.aiPrompt);
                  if (!modalPrompt.hasPrompt) return null;
                  return (
                    <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setDrawerPromptExpanded((prev) => !prev)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-card)]/40 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] text-[#2563EB] font-bold uppercase tracking-wider block">
                            Prompt Given {modalPrompt.scheduleName ? `· ${modalPrompt.scheduleName}` : ''}
                          </span>
                          {!drawerPromptExpanded && (
                            <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                              {modalPrompt.previewSnippet}
                            </p>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-[#2563EB] flex items-center gap-1 shrink-0">
                          {drawerPromptExpanded ? 'Hide Full Prompt' : 'Click to Expand'}
                          {drawerPromptExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                      </button>

                      {drawerPromptExpanded && (
                        <div className="px-4 pb-3.5 pt-2 border-t border-[var(--border-color)] space-y-2.5 animate-fadeIn">
                          <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed break-words">
                            {modalPrompt.cleanPrompt}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(modalPrompt.cleanPrompt);
                                toast.success('Prompt copied!');
                              }}
                              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] cursor-pointer flex items-center gap-1"
                            >
                              <Copy className="w-3 h-3" /> Copy
                            </button>
                            <Link
                              href={`/composer?prompt=${encodeURIComponent(modalPrompt.cleanPrompt)}`}
                              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#2563EB]/10 text-[#2563EB] hover:bg-[#2563EB]/15"
                            >
                              Reuse Prompt in Composer
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Post Content Display (Multi-Platform Tabs or Plain Text) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Caption Content</span>
                    {editingPostId !== selectedPost.id && selectedPost.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPostId(selectedPost.id);
                          setEditingContent(selectedPost.content);
                        }}
                        className="text-[11px] text-[#2563EB] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" /> Edit Content
                      </button>
                    )}
                  </div>

                  {editingPostId === selectedPost.id ? (
                    <div className="space-y-2">
                      <textarea
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        className="w-full bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-2xl p-4 text-xs leading-relaxed font-sans focus:outline-none focus:border-[#2563EB] min-h-[140px]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPostId(null)}
                          className="px-3 py-1.5 bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-color)] rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleSavePostEdit(e, selectedPost.id)}
                          disabled={savingPostId === selectedPost.id}
                          className="px-4 py-1.5 bg-[#2563EB] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {savingPostId === selectedPost.id ? 'Saving...' : 'Save Edit'}
                        </button>
                      </div>
                    </div>
                  ) : parsePostContent(selectedPost.content || '').isJson ? (
                    /* Multi-Platform Caption Tabs */
                    <div className="space-y-3 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl p-4">
                      {Object.entries(parsePostContent(selectedPost.content || '').map).map(([platformKey, platformCaption]) => (
                        <div key={platformKey} className="space-y-1.5">
                          <div className="flex items-center gap-2 text-xs font-extrabold text-[#2563EB] border-b border-[var(--border-color)] pb-1">
                            {getPlatformIcon(platformKey)}
                            <span>{platformKey} CAPTION</span>
                          </div>
                          <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed pt-1">
                            {platformCaption}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl p-4 text-xs text-[var(--text-primary)] leading-relaxed font-sans whitespace-pre-wrap">
                      {selectedPost.content}
                    </div>
                  )}
                </div>

                {/* Interactive Media Asset Deck (AI Visual Generation & Custom Media Upload) */}
                <div className="space-y-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--text-primary)]">
                      <ImageIcon className="h-4 w-4 text-[#2563EB]" />
                      <span>VISUAL MEDIA ASSET</span>
                    </div>
                    {selectedPost.mediaUrls && selectedPost.mediaUrls.length > 0 ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                        Media Attached
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-input)] text-[var(--text-secondary)]">
                        No Media (Text Only)
                      </span>
                    )}
                  </div>

                  {selectedPost.mediaUrls && selectedPost.mediaUrls.length > 0 ? (
                    <div className="space-y-3 pt-1">
                      <div className="rounded-xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)] max-h-60 flex justify-center items-center p-2 relative group">
                        {selectedPost.mediaType === 'VIDEO' ? (
                          <video src={selectedPost.mediaUrls[0]} controls className="max-h-56 object-contain rounded-lg w-full" />
                        ) : (
                          <img src={selectedPost.mediaUrls[0]} alt="Attachment Preview" className="max-h-56 object-contain rounded-lg w-full shadow-sm" />
                        )}
                      </div>

                      {/* Action buttons under attached media */}
                      {(selectedPost.status === 'SCHEDULED' || selectedPost.status === 'DRAFT') && (
                        <div className="flex items-center gap-2 justify-end pt-1">
                          <label className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--border-color)] text-[var(--text-secondary)] border border-[var(--border-color)] flex items-center gap-1.5 cursor-pointer transition-all">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingMediaId === selectedPost.id ? 'Uploading...' : 'Replace Media'}</span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              className="hidden"
                              disabled={uploadingMediaId === selectedPost.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadDrawerMedia(selectedPost.id, f);
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => handleGenerateAiVisual(selectedPost.id)}
                            disabled={generatingImageId === selectedPost.id}
                            className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-[#2563EB]/10 hover:bg-[#2563EB]/20 text-[#2563EB] border border-[#2563EB]/30 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className={`w-3.5 h-3.5 ${generatingImageId === selectedPost.id ? 'animate-spin' : ''}`} />
                            <span>{generatingImageId === selectedPost.id ? 'Generating...' : 'Regenerate AI Visual'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveDrawerMedia(selectedPost.id)}
                            className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/25 flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Dotted Empty Dropzone with 1-Click Action Buttons */
                    <div className="border border-dashed border-[var(--border-color)] rounded-xl p-4 text-center space-y-3 bg-[var(--bg-input)]/50">
                      <p className="text-xs text-[var(--text-secondary)] font-medium">
                        Boost your LinkedIn reach by 2x-3x by attaching an eye-catching visual graphic or custom media.
                      </p>

                      {(selectedPost.status === 'SCHEDULED' || selectedPost.status === 'DRAFT') && (
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleGenerateAiVisual(selectedPost.id)}
                            disabled={generatingImageId === selectedPost.id}
                            className="text-xs font-extrabold px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className={`w-4 h-4 ${generatingImageId === selectedPost.id ? 'animate-spin' : ''}`} />
                            <span>{generatingImageId === selectedPost.id ? 'Generating Visual...' : 'Generate AI Visual (Flux)'}</span>
                          </button>

                          <label className="text-xs font-bold px-3.5 py-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--border-color)] text-[var(--text-primary)] border border-[var(--border-color)] flex items-center gap-2 cursor-pointer transition-all">
                            <Upload className="w-4 h-4 text-[#2563EB]" />
                            <span>{uploadingMediaId === selectedPost.id ? 'Uploading...' : 'Upload Custom Media'}</span>
                            <input
                              type="file"
                              accept="image/*,video/*"
                              className="hidden"
                              disabled={uploadingMediaId === selectedPost.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadDrawerMedia(selectedPost.id, f);
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Auto-Post First Comment & Auto-Like Autopilot Shield Card */}
                <div className="space-y-2.5 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 shadow-xs">
                  <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--text-primary)]">
                      <MessageSquare className="h-4 w-4 text-[#2563EB]" />
                      <span>AUTO-COMMENT & AUTO-LIKE SHIELD</span>
                    </div>
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      Autopilot Active
                    </span>
                  </div>

                  <div className="space-y-2 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-start gap-2.5 bg-[var(--bg-input)] p-3 rounded-xl border border-[var(--border-color)]">
                      <ThumbsUp className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-bold text-[var(--text-primary)] text-xs">Auto-Like & Algorithm Signal</p>
                        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {selectedPost.aiPrompt?.includes('AutoLike:false')
                            ? '⚪ Auto-Like disabled by user for this dispatch.'
                            : selectedPost.status === 'PUBLISHED'
                            ? '✅ Tri-Shield Auto-Like registered post-publication with human jitter delay.'
                            : '⚡ Auto-Like will trigger 35s–65s post-publication with anti-bot human jitter.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 bg-[var(--bg-input)] p-3 rounded-xl border border-[var(--border-color)]">
                      <MessageSquare className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                      <div>
                        <p className="font-bold text-[var(--text-primary)] text-xs">Auto-Post First Comment (Reach Protection)</p>
                        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] font-mono bg-[var(--bg-card)] p-2 rounded-lg border border-[var(--border-color)] mt-1">
                          {selectedPost.firstComment || (selectedPost.aiPrompt?.includes('FirstComment:') ? selectedPost.aiPrompt.split('FirstComment:')[1]?.trim() : '💬 Official product links & Call-To-Action posted as first comment 4s after publication.')}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Post Engagement & Performance Analytics Deck (For Published Posts) */}
                {selectedPost.status === 'PUBLISHED' && (
                  <div className="space-y-3 bg-[var(--bg-input)] border border-[#2563EB]/30 rounded-2xl p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-[#2563EB]">
                        <BarChart2 className="h-4 w-4" />
                        <span>LIVE ENGAGEMENT & PERFORMANCE METRICS</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSyncMetrics(selectedPost.id)}
                        disabled={syncingMetricsId === selectedPost.id}
                        className="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-[#2563EB]/10 hover:bg-[#2563EB]/20 text-[#2563EB] border border-[#2563EB]/30 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        title="Fetch latest Likes and Comments directly from LinkedIn API"
                      >
                        <RefreshCw className={`w-3 h-3 ${syncingMetricsId === selectedPost.id ? 'animate-spin' : ''}`} />
                        <span>{syncingMetricsId === selectedPost.id ? 'Syncing...' : 'Sync Live'}</span>
                      </button>
                    </div>

                    {/* Engagement Metric Grid */}
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2.5 text-center">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block flex items-center justify-center gap-1">
                          <Eye className="w-3 h-3 text-[#2563EB]" /> Reach
                        </span>
                        <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                          {selectedPost.views || selectedPost.impressions || 0}
                        </p>
                      </div>

                      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2.5 text-center">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block flex items-center justify-center gap-1">
                          <ThumbsUp className="w-3 h-3 text-blue-500" /> Likes
                        </span>
                        <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                          {selectedPost.likes || 0}
                        </p>
                      </div>

                      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2.5 text-center">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block flex items-center justify-center gap-1">
                          <MessageSquare className="w-3 h-3 text-emerald-500" /> Comments
                        </span>
                        <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                          {selectedPost.comments || 0}
                        </p>
                      </div>

                      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-2.5 text-center">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block flex items-center justify-center gap-1">
                          <Share2 className="w-3 h-3 text-purple-500" /> Shares
                        </span>
                        <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                          {selectedPost.shares || 0}
                        </p>
                      </div>
                    </div>

                    {/* Direct Live Link Button */}
                    {selectedPost.socialPostLogs?.find(l => l.externalPostUrl)?.externalPostUrl && (
                      <div className="pt-2">
                        <a
                          href={selectedPost.socialPostLogs.find(l => l.externalPostUrl)?.externalPostUrl || '#'}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full py-2 px-3 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                        >
                          <span>View Live Post on {selectedPost.targetPlatforms[0] || 'LinkedIn'}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}

                    {/* AI Virality Diagnostic Button */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => handleDiagnosePost(selectedPost)}
                        disabled={diagnosingVirality}
                        className="w-full py-2 px-3 bg-[var(--bg-card)] hover:bg-[#2563EB]/10 border border-[#2563EB]/30 text-[#2563EB] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className={`w-3.5 h-3.5 ${diagnosingVirality ? 'animate-spin' : ''}`} />
                        <span>{diagnosingVirality ? 'Analyzing Post...' : 'Run Post Score & Hook Check'}</span>
                      </button>
                    </div>

                    {/* Virality Diagnostic Results Card */}
                    {viralityDiagnosis && (
                      <div className="space-y-2.5 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl p-3.5 mt-2 animate-in fade-in duration-300">
                        <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
                          <span className="text-xs font-extrabold text-[var(--text-primary)]">Virality Score</span>
                          <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                            viralityDiagnosis.viralityScore >= 80 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                          }`}>
                            {viralityDiagnosis.viralityScore}/100
                          </span>
                        </div>

                        {/* Breakdown Scores */}
                        <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                          <div className="p-1.5 bg-[var(--bg-input)] rounded-lg">
                            <span className="text-[var(--text-secondary)] font-bold block">Hook Score</span>
                            <span className="font-extrabold text-[#2563EB]">{viralityDiagnosis.breakdown?.hookScore}/100</span>
                          </div>
                          <div className="p-1.5 bg-[var(--bg-input)] rounded-lg">
                            <span className="text-[var(--text-secondary)] font-bold block">Readability</span>
                            <span className="font-extrabold text-emerald-500">{viralityDiagnosis.breakdown?.readabilityScore}/100</span>
                          </div>
                          <div className="p-1.5 bg-[var(--bg-input)] rounded-lg">
                            <span className="text-[var(--text-secondary)] font-bold block">CTA Trigger</span>
                            <span className="font-extrabold text-purple-500">{viralityDiagnosis.breakdown?.ctaScore}/100</span>
                          </div>
                        </div>

                        {/* Hook Critique */}
                        {viralityDiagnosis.breakdown?.hookCritique && (
                          <div className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-input)] p-2 rounded-lg leading-relaxed">
                            <span className="font-bold text-[var(--text-primary)]">Hook Critique: </span>
                            {viralityDiagnosis.breakdown.hookCritique}
                          </div>
                        )}

                        {/* Improved Viral Hook Suggestion */}
                        {viralityDiagnosis.improvedViralHook && (
                          <div className="text-[11px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 p-2.5 rounded-lg leading-relaxed space-y-1">
                            <span className="font-extrabold flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-emerald-500" />
                              AI Recommended High-Impact Hook:
                            </span>
                            <p className="font-medium italic">&ldquo;{viralityDiagnosis.improvedViralHook}&rdquo;</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Per-Platform Publication History Logs */}
                <div className="space-y-3">
                  <span className="text-[10px] text-[var(--text-secondary)] font-bold uppercase tracking-wider block">Platform Publication Logs</span>
                  
                  {!selectedPost.socialPostLogs || selectedPost.socialPostLogs.length === 0 ? (
                    <div className="bg-[var(--bg-input)] p-4 text-center text-xs text-[var(--text-secondary)] rounded-2xl border border-[var(--border-color)]">
                      No publication history logs recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedPost.socialPostLogs.map((log) => {
                        const success = log.status === 'SUCCESS';
                        return (
                          <div key={log.id} className="bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {getPlatformIcon(log.platform)}
                                <span className="text-xs font-bold text-[var(--text-primary)]">{log.platform}</span>
                              </div>
                              <span className={`text-[9px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                                success 
                                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                                  : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                              }`}>
                                {log.status}
                              </span>
                            </div>

                            {success ? (
                              <div className="text-[11px] text-[var(--text-secondary)] space-y-1 pt-1">
                                <p><span className="font-bold">External Post ID:</span> {log.externalPostId || 'N/A'}</p>
                                {log.externalPostUrl && (
                                  <a
                                    href={log.externalPostUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#2563EB] font-bold hover:underline inline-flex items-center gap-1 mt-1"
                                  >
                                    View Live Publication ↗
                                  </a>
                                )}
                              </div>
                            ) : (
                              <div className="text-[11px] text-rose-500 flex items-start gap-1.5 pt-1">
                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                <p className="leading-relaxed"><span className="font-bold">Failure Details:</span> {log.errorMessage || 'Unknown execution error'}</p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Actions Bar */}
              <div className="pt-4 border-t border-[var(--border-color)] flex items-center justify-between gap-3 mt-6">
                <span className="text-[11px] text-[var(--text-secondary)] font-medium">
                  Created: {formatDate(selectedPost.createdAt)}
                </span>

                <div className="flex items-center gap-2">
                  {(selectedPost.status === 'DRAFT' || selectedPost.status === 'SCHEDULED' || selectedPost.status === 'FAILED' || selectedPost.status === 'PARTIALLY_PUBLISHED') && (
                    <button
                      type="button"
                      onClick={(e) => handleRetryPost(e, selectedPost.id)}
                      disabled={retryingId === selectedPost.id}
                      className="flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${retryingId === selectedPost.id ? 'animate-spin' : ''}`} />
                      <span>{retryingId === selectedPost.id ? 'Publishing...' : 'Publish Now'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => handleDeletePost(e, selectedPost.id)}
                    disabled={cancellingId === selectedPost.id}
                    className="flex items-center gap-1.5 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-500 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {cancellingId === selectedPost.id ? 'Deleting...' : 'Delete Post'}
                  </button>
                </div>
              </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}