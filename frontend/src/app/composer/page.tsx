'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useIsClient } from '@/utils/useIsClient';
import {
  Sparkles,
  Upload,
  Send,
  Calendar,
  X,
  ShieldAlert,
  Info,
  CheckCircle2,
  FileText,
  User as UserIcon,
  MessageSquare,
  Repeat,
  Heart,
  Share2,
  AlarmClock,
  PenTool,
  Clock,
  Zap,
  SlidersHorizontal,
  ChevronRight,
  Maximize2,
  Minimize2,
  Edit2,
  Trash2,
  Link2,
  Tag as TagIcon,
  Globe,
  Ticket,
  MoreHorizontal,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Wand2,
  Image as ImageIcon,
  RefreshCw,
  Compass,
  Square,
  Monitor,
  Smartphone,
  TrendingUp,
  ArrowRight,
  Plus,
} from 'lucide-react';
import Link from 'next/link';
import ApiService from '@/services/apiService';
import CONFIG from '@/config';
import { useToast } from '@/context/ToastContext';
import LiquidUploadButton from '@/components/LiquidUploadButton';
import PlatformIcon from '@/components/PlatformIcon';
import ChannelTargetChips from '@/components/ChannelTargetChips';
import CarouselSlideDeck from '@/components/CarouselSlideDeck';
import { SocialAccount, User, type AIGeneratedResult } from '@/lib/api';
import { getErrorMessage, type ApiLikeError } from '@/utils/errorHelpers';
import OnboardingModal from '@/components/OnboardingModal';
import { RichPromptEditor } from '@/components/RichPromptEditor';
import {
  getPlatformDefinition,
  getPlatformDefinitions,
  PLATFORM_REGISTRY,
  type PlatformId,
  type PlatformDefinition,
} from '@/config/platforms';
import { SOCIAL_PLATFORMS, DEFAULT_ALLOWED_PLATFORMS, ALL_PLATFORMS, type PlatformKey, IMAGE_ASPECT_RATIOS, type ImageAspectRatio, ASPECT_RATIO_PRESETS } from '@/constants/platforms';
import {
  extractPlaceholdersFromResponse,
  getNextPeakScheduleValue,
  extractRepurposeDraftData,
} from '@/utils/composerHelpers';
import { resolveEngagementSubmitPrefs } from '@/utils/profileAndEngagementHelpers';
import accountEvents from '@/utils/accountEvents';
import socketClient from '@/utils/socket';
import { STORAGE_KEYS } from '@/config/constants';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  togglePlatformAction,
  setSelectedPlatforms,
  setTopicAction,
  setToneAction,
  setInputSourceAction,
  setArticleUrlAction,
  setEmojiDensityAction,
  setHashtagCountAction,
  setFormatStyleAction,
  setContentLengthAction,
  setDraftForPlatformAction,
  setAllDraftsAction,
  setComposerModeAction,
  resetDraftsAndInputsAction,
} from '@/store/composerSlice';

const ASPECT_RATIO_ICONS: Record<ImageAspectRatio, React.ComponentType<{ className?: string }>> = {
  [IMAGE_ASPECT_RATIOS.SQUARE]: Square,
  [IMAGE_ASPECT_RATIOS.LANDSCAPE]: Monitor,
  [IMAGE_ASPECT_RATIOS.PORTRAIT]: Smartphone,
};

const PRESET_PROMPTS = [
  { label: 'Product Launch', text: 'Write an announcement launching our new software dashboard, highlighting productivity and clean integrations.' },
  { label: 'Tech Tip', text: 'Share a weekly tip explaining the benefits of decoupling API queries into structured client services.' },
  { label: 'Client Review', text: 'Draft a thank-you note highlighting a recent client success story and expressing appreciation for their feedback.' },
  { label: 'Progress Update', text: 'Summarize our engineering progress this week, detailing backend performance improvements.' },
];

const TONE_OPTIONS = [
  { value: 'STORYTELLING', label: 'Storytelling', hint: 'Story Case Study & Product Breakdown' },
  { value: 'ENGAGING', label: 'Engaging', hint: 'Engaging & Conversational' },
  { value: 'PROFESSIONAL', label: 'Professional', hint: 'Professional Business' },
  { value: 'CASUAL', label: 'Casual', hint: 'Casual & Friendly' },
  { value: 'HUMOROUS', label: 'Humorous', hint: 'Humorous & Witty' },
  { value: 'PROMOTIONAL', label: 'Promotional', hint: 'Promotional & Direct' },
];

export default function ComposerPage() {
  const dispatch = useAppDispatch();
  const reduxComposer = useAppSelector((state) => state.composer);

  const composerMode = reduxComposer.composerMode;
  const topic = reduxComposer.topic;
  const tone = reduxComposer.tone;
  const platforms = reduxComposer.selectedPlatforms;
  const inputSource = reduxComposer.inputSource;
  const articleUrl = reduxComposer.articleUrl;
  const emojiDensity = reduxComposer.emojiDensity;
  const hashtagCount = reduxComposer.hashtagCount;
  const formatStyle = reduxComposer.formatStyle;
  const contentLength = reduxComposer.contentLength || 'BALANCED';
  const generatedDrafts = reduxComposer.generatedDrafts;

  const setComposerMode = (mode: 'SINGLE' | 'RECURRING') => dispatch(setComposerModeAction(mode));
  const setTopic = (val: string | ((prev: string) => string)) => {
    if (typeof val === 'function') {
      const next = val(reduxComposer.topic);
      dispatch(setTopicAction(next));
    } else {
      dispatch(setTopicAction(val));
    }
  };
  const setTone = (val: string) => dispatch(setToneAction(val));
  const setInputSource = (src: 'PROMPT' | 'URL') => dispatch(setInputSourceAction(src));
  const setArticleUrl = (val: string) => dispatch(setArticleUrlAction(val));
  const setEmojiDensity = (val: string) => dispatch(setEmojiDensityAction(val));
  const setHashtagCount = (val: string) => dispatch(setHashtagCountAction(val));
  const setFormatStyle = (val: string) => dispatch(setFormatStyleAction(val));
  const setContentLength = (val: string) => dispatch(setContentLengthAction(val));
  const setGeneratedDrafts = (
    drafts: Record<string, string> | ((prev: Record<string, string>) => Record<string, string>)
  ) => {
    if (typeof drafts === 'function') {
      const next = drafts(reduxComposer.generatedDrafts);
      dispatch(setAllDraftsAction(next));
    } else {
      dispatch(setAllDraftsAction(drafts));
    }
  };

  const [uploading, setUploading] = useState(false);
  const [mediaFileUrl, setMediaFileUrl] = useState<string>('');
  const [mediaType, setMediaType] = useState<'IMAGE' | 'VIDEO' | null>(null);
  const [mediaMode, setMediaMode] = useState<'AI_IMAGE' | 'UPLOAD' | 'NONE'>('AI_IMAGE');
  const [generatingAiImage, setGeneratingAiImage] = useState<boolean>(false);
  const [aiImagePrompt, setAiImagePrompt] = useState<string>('');
  const [extractedVisualMeta, setExtractedVisualMeta] = useState<AIGeneratedResult['visualMeta']>(null);
  const [renderTypography, setRenderTypography] = useState<boolean>(true);
  const [imageAspectRatio, setImageAspectRatio] = useState<ImageAspectRatio>(IMAGE_ASPECT_RATIOS.SQUARE);
  const [firstComment, setFirstComment] = useState<string>('');

  const [generating, setGenerating] = useState(false);
  const [composerAngles, setComposerAngles] = useState<Array<{ id: string; badge: string; title: string; prompt: string }>>([]);
  const [aiLimitReached, setAiLimitReached] = useState(false);

  // Per-platform toggle between Visual Carousel View and Raw Text Editor
  const [previewDisplayMode, setPreviewDisplayMode] = useState<Record<string, 'CAROUSEL' | 'TEXT'>>({});

  const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
  const [selectedPreviewPlatform, setSelectedPreviewPlatform] = useState<PlatformKey>('LINKEDIN');
  const portalMounted = useIsClient();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [mobileTab, setMobileTab] = useState<'WRITE' | 'PREVIEW' | 'SCHEDULE'>('WRITE');

  // Publish Mode State
  const [publishMode, setPublishMode] = useState<'NOW' | 'SCHEDULE'>('NOW');

  // Post Card 3-Dot Actions Menu
  const [showCardMenu, setShowCardMenu] = useState(false);
  const cardMenuRef = useRef<HTMLDivElement>(null);

  // User Profile & Universal AI Persona States
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showPersonaModal, setShowPersonaModal] = useState(false);

  type UserPlaceholder = { id: string; name: string; value: string };
  const [savedPlaceholders, setSavedPlaceholders] = useState<UserPlaceholder[]>([
    { id: 'def_1', name: 'link', value: '' },
    { id: 'def_2', name: 'name', value: '' },
    { id: 'def_3', name: 'website', value: '' },
    { id: 'def_4', name: 'promo_code', value: '' },
    { id: 'def_5', name: 'author_name', value: '' },
  ]);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [showSmartTagsSheet, setShowSmartTagsSheet] = useState(false);
  const [smartTagsSheetMode, setSmartTagsSheetMode] = useState<'LIST' | 'FORM'>('LIST');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tagNameInput, setTagNameInput] = useState('');
  const [tagCategoryInput, setTagCategoryInput] = useState<'link' | 'text' | 'website' | 'code' | 'author' | 'cta'>('link');
  const [tagValueInput, setTagValueInput] = useState('');

  const [trendingHashtags, setTrendingHashtags] = useState<Array<{ tag: string; reachMultiplier: string }>>([]);

  // Granular Destination Selection (Personal Profile vs Company Page(s))
  const [connectedAccounts, setConnectedAccounts] = useState<SocialAccount[]>([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  const [connectedPlatforms, setConnectedPlatforms] = useState<PlatformKey[]>([]);
  const [allowedPlatforms, setAllowedPlatforms] = useState<PlatformKey[]>([...DEFAULT_ALLOWED_PLATFORMS]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [initialChecked, setInitialChecked] = useState(false);

  const [scheduledDate, setScheduledDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showFirstCommentDrawer, setShowFirstCommentDrawer] = useState(false);
  const toast = useToast();
  const isFetchingRef = useRef(false);

  useEffect(() => {
    const fetchPlaceholders = async () => {
      try {
        const res = await ApiService.get('/api/placeholders');
        const placeholdersList = extractPlaceholdersFromResponse(res);
        if (placeholdersList.length > 0) {
          setSavedPlaceholders(placeholdersList);
          const map: Record<string, string> = {};
          placeholdersList.forEach((p: UserPlaceholder) => {
            if (p.value) map[p.name.toUpperCase()] = p.value;
          });
          setVariableValues(map);
        }
      } catch (err) {
        console.warn('[Composer] Could not fetch placeholders from backend:', err);
      }
    };

    const fetchTrendingTags = async () => {
      try {
        const res = await ApiService.getTrendingHashtags();
        if (res?.hashtags) {
          setTrendingHashtags(res.hashtags);
        }
      } catch (e) {
        console.warn('[Composer] Could not fetch trending tags:', e);
      }
    };

    fetchPlaceholders();
    fetchTrendingTags();

    // Check URL query parameters for 1-Click loops
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const promptParam = params.get('prompt');
      const hookParam = params.get('hook');
      const tagsParam = params.get('tags');
      const scheduleTimeParam = params.get('scheduleTime');
      const scheduleParam = params.get('schedule');
      const repurposeParam = params.get('repurpose');

      if (promptParam) {
        setTopic(promptParam);
        dispatch(setTopicAction(promptParam));
      }

      if (hookParam) {
        setTopic(hookParam);
        dispatch(setTopicAction(hookParam));
        toast.info('Viral Hook loaded into composer');
      }

      if (tagsParam) {
        setTopic((prev) => {
          const newTopic = prev ? `${prev}\n\n${tagsParam}` : tagsParam;
          dispatch(setTopicAction(newTopic));
          return newTopic;
        });
        toast.info('Trending hashtags appended');
      }

      if (scheduleTimeParam === 'today-peak' || scheduleParam === 'peak') {
        queueMicrotask(() => {
          setPublishMode('SCHEDULE');
          setScheduledDate(getNextPeakScheduleValue());
          toast.info('Auto-filled with 5:45 PM Peak Window');
        });
      }

      if (repurposeParam) {
        ApiService.getPostById(repurposeParam)
          .then((post) => {
            if (!post) return;
            const repurposed = extractRepurposeDraftData(post);
            if (repurposed.topic) {
              setTopic(repurposed.topic);
              dispatch(setTopicAction(repurposed.topic));
            }
            if (Object.keys(repurposed.drafts).length > 0) {
              dispatch(setAllDraftsAction(repurposed.drafts));
            }
            if (repurposed.platforms.length > 0) {
              dispatch(setSelectedPlatforms(repurposed.platforms as PlatformKey[]));
            }
            if (repurposed.mediaUrl) {
              setMediaFileUrl(repurposed.mediaUrl);
              setMediaType(repurposed.mediaType);
            }
            if (repurposed.tone) {
              dispatch(setToneAction(repurposed.tone));
            }
            toast.info('Post loaded into composer to repurpose');
          })
          .catch((err) => {
            console.warn('[Composer] Could not load post to repurpose:', err);
          });
      }
    }
  }, []);

  const syncPlaceholders = async (newList: UserPlaceholder[]) => {
    setSavedPlaceholders(newList);
    const map: Record<string, string> = {};
    newList.forEach((p) => {
      if (p.value) map[p.name.toUpperCase()] = p.value;
    });
    setVariableValues(map);
    try {
      await ApiService.post('/api/placeholders', { placeholders: newList });
    } catch (err) {
      console.warn('[Composer] Could not sync placeholders to backend:', err);
    }
  };

  const handleDeletePlaceholder = async (item: UserPlaceholder) => {
    const updated = savedPlaceholders.filter(p => p.id !== item.id);
    setSavedPlaceholders(updated);
    toast.success(`Deleted {{${item.name}}}`);
    try {
      await ApiService.delete(`/api/placeholders/${item.id}`);
    } catch (err) {
      await syncPlaceholders(updated);
    }
  };

  const handleSavePlaceholder = async (cleanKey: string, value: string) => {
    if (editingId) {
      const updated = savedPlaceholders.map(item => item.id === editingId ? { ...item, name: cleanKey, value } : item);
      setSavedPlaceholders(updated);
      toast.success(`Updated {{${cleanKey}}}`);
      setEditingId(null);
      try {
        await ApiService.put(`/api/placeholders/${editingId}`, { name: cleanKey, value });
      } catch (err) {
        await syncPlaceholders(updated);
      }
    } else {
      const newItem: UserPlaceholder = { id: Date.now().toString(), name: cleanKey, value };
      const updated = [...savedPlaceholders, newItem];
      setSavedPlaceholders(updated);
      toast.success(`Added {{${cleanKey}}}`);
      try {
        await ApiService.post('/api/placeholders', { placeholders: updated });
      } catch (err) {
        await syncPlaceholders(updated);
      }
    }
  };

  const getPlaceholderIcon = (name: string) => {
    const key = name.toLowerCase();
    if (key.includes('link') || key.includes('url')) return <Link2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />;
    if (key.includes('web') || key.includes('site') || key.includes('domain')) return <Globe className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
    if (key.includes('code') || key.includes('promo') || key.includes('coupon')) return <Ticket className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    if (key.includes('author') || key.includes('user') || key.includes('creator')) return <UserIcon className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />;
    if (key.includes('cta')) return <Zap className="w-3.5 h-3.5 text-[#0ea5e9] shrink-0" />;
    return <TagIcon className="w-3.5 h-3.5 text-[#0ea5e9] shrink-0" />;
  };

  const toUnicodeBold = (text: string): string => {
    if (!text) return '';
    const normalUpper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const boldUpper = ['𝗔', '𝗕', '𝗖', '𝗗', '𝗘', '𝗙', '𝗚', '𝗛', '𝗜', '𝗝', '𝗞', '𝗟', '𝗠', '𝗡', '𝗢', '𝗣', '𝗤', '𝗥', '𝗦', '𝗧', '𝗨', '𝗩', '𝗪', '𝗫', '𝗬', '𝗭'];
    const normalLower = 'abcdefghijklmnopqrstuvwxyz';
    const boldLower = ['𝗮', '𝗯', '𝗰', '𝗱', '𝗲', '𝗳', '𝗴', '𝗵', '𝗶', '𝗷', '𝗸', '𝗹', '𝗺', '𝗻', '𝗼', '𝗽', '𝗾', '𝗿', '𝘀', '𝘁', '𝘂', '𝘃', '𝘄', '𝘅', '𝘆', '𝘇'];
    const normalDigit = '0123456789';
    const boldDigit = ['𝟬', '𝟭', '𝟮', '𝟯', '𝟰', '𝟱', '𝟲', '𝟳', '𝟴', '𝟵'];

    return text.split('').map((char) => {
      const uIdx = normalUpper.indexOf(char);
      if (uIdx !== -1) return boldUpper[uIdx];
      const lIdx = normalLower.indexOf(char);
      if (lIdx !== -1) return boldLower[lIdx];
      const dIdx = normalDigit.indexOf(char);
      if (dIdx !== -1) return boldDigit[dIdx];
      return char;
    }).join('');
  };

  const toAsciiSimple = (str: string): string => {
    if (!str) return '';
    const boldUpper = ['𝗔', '𝗕', '𝗖', '𝗗', '𝗘', '𝗙', '𝗚', '𝗛', '𝗜', '𝗝', '𝗞', '𝗟', '𝗠', '𝗡', '𝗢', '𝗣', '𝗤', '𝗥', '𝗦', '𝗧', '𝗨', '𝗩', '𝗪', '𝗫', '𝗬', '𝗭'];
    const boldLower = ['𝗮', '𝗯', '𝗰', '𝗱', '𝗲', '𝗳', '𝗴', '𝗵', '𝗶', '𝗷', '𝗸', '𝗹', '𝗺', '𝗻', '𝗼', '𝗽', '𝗾', '𝗿', '𝘀', '𝘁', '𝘂', '𝘃', '𝘄', '𝘅', '𝘆', '𝘇'];
    const boldDigit = ['𝟬', '𝟭', '𝟮', '𝟯', '𝟰', '𝟱', '𝟲', '𝟳', '𝟴', '𝟵'];

    let res = str;
    boldUpper.forEach((b, i) => { res = res.replaceAll(b, String.fromCharCode(65 + i)); });
    boldLower.forEach((b, i) => { res = res.replaceAll(b, String.fromCharCode(97 + i)); });
    boldDigit.forEach((b, i) => { res = res.replaceAll(b, String.fromCharCode(48 + i)); });
    return res.toLowerCase();
  };

  const formatTagValueForPlatform = (phName: string, rawVal: string, platform: PlatformKey) => {
    const val = rawVal.trim();
    const key = phName.toLowerCase();
    if (key.includes('link') || key.includes('url') || key.includes('web') || key.includes('site') || key.includes('cta')) {
      const formattedUrl = val.startsWith('http://') || val.startsWith('https://') ? val : `https://${val}`;
      const formattedVal = formattedUrl;
      return { formattedVal, labelWithPrefix: formattedVal };
    }
    if (key.includes('code') || key.includes('promo') || key.includes('coupon')) {
      const formattedVal = platform === 'LINKEDIN' || platform === 'FACEBOOK' ? toUnicodeBold(val) : val;
      return { formattedVal, labelWithPrefix: formattedVal };
    }
    if (key.includes('author') || key.includes('creator') || key.includes('user')) {
      const formattedVal = platform === 'LINKEDIN' || platform === 'FACEBOOK' ? toUnicodeBold(val) : val;
      return { formattedVal, labelWithPrefix: formattedVal };
    }
    const formattedVal = platform === 'LINKEDIN' || platform === 'FACEBOOK' ? toUnicodeBold(val) : val;
    return { formattedVal, labelWithPrefix: formattedVal };
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreenPreview(false);
    };
    if (isFullscreenPreview) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreenPreview]);


  // Click outside to close post card 3-dot menu
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showCardMenu && cardMenuRef.current && !cardMenuRef.current.contains(e.target as Node)) {
        setShowCardMenu(false);
      }
    };
    if (showCardMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showCardMenu]);

  // User timezone helper

  const userTimezone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Kolkata';

  const formatFriendlySchedule = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const target = new Date(dateStr);
      if (isNaN(target.getTime())) return '';
      const now = new Date();
      const isToday = target.toDateString() === now.toDateString();
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const isTomorrow = target.toDateString() === tomorrow.toDateString();

      const timePart = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      if (isToday) return `Today at ${timePart}`;
      if (isTomorrow) return `Tomorrow at ${timePart}`;
      return `${target.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} at ${timePart}`;
    } catch {
      return '';
    }
  };

  const applySchedulePreset = (type: 'TOMORROW_MORNING' | 'TODAY_PEAK' | 'IN_2_HOURS') => {
    setPublishMode('SCHEDULE');
    const pad = (n: number) => n.toString().padStart(2, '0');
    const d = new Date();

    if (type === 'TOMORROW_MORNING') {
      d.setDate(d.getDate() + 1);
      d.setHours(9, 30, 0, 0);
      setScheduledDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:30`);
      toast.info('Set to Tomorrow 9:30 AM (Peak morning window)');
    } else if (type === 'TODAY_PEAK') {
      if (d.getHours() >= 17 && d.getMinutes() >= 30) {
        d.setDate(d.getDate() + 1);
        toast.info('Set to Tomorrow 5:45 PM (Peak evening window)');
      } else {
        toast.info('Set to Today 5:45 PM (Peak evening window)');
      }
      d.setHours(17, 45, 0, 0);
      setScheduledDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T17:45`);
    } else if (type === 'IN_2_HOURS') {
      d.setTime(d.getTime() + 2 * 60 * 60 * 1000);
      d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
      setScheduledDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
      toast.info('Set for 2 hours from now');
    }
  };

  const insertPlaceholderAtCursor = (placeholder: string) => {
    const editor = document.querySelector('[contentEditable][data-placeholder]') as HTMLElement;
    let currentTopic = topic || '';
    
    if (editor) {
      const div = document.createElement('div');
      div.innerHTML = editor.innerHTML;
      const liveText = Array.from(div.childNodes).map(node => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as HTMLElement;
          if (el.classList.contains('inline-chip')) return `{{${el.dataset.name}}}`;
          return el.textContent || '';
        }
        return '';
      }).join('');
      if (liveText !== undefined && liveText !== '') {
        currentTopic = liveText;
      }
    }

    const trimmed = currentTopic.trim();
    const newText = trimmed ? `${trimmed} ${placeholder}` : placeholder;
    setTopic(newText);
  };

  const fetchAccounts = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const [accounts, user] = await Promise.all([
        ApiService.getConnectedAccounts(),
        ApiService.getMe(),
      ]);

      if (user) {
        setCurrentUser(user);
        if (user.id && typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_KEYS.USER_ID, user.id);
          socketClient.joinUserRoom(user.id);
          PLATFORM_REGISTRY.forEach((platform) => socketClient.checkPlatform(platform.id, user.id));
        }
      }

      const userAllowed = Array.isArray(user?.allowedPlatforms)
        ? user.allowedPlatforms.map((platform: string) => platform.toUpperCase() as PlatformKey)
        : [...DEFAULT_ALLOWED_PLATFORMS];
      setAllowedPlatforms(userAllowed);

      if (Array.isArray(accounts)) {
        setConnectedAccounts(accounts);
        const activeAccounts = accounts.filter((acc) => acc.isActive !== false);
        const activePlatforms = activeAccounts
          .map((acc) => acc.platform.toUpperCase() as PlatformKey)
          .filter((p) => userAllowed.includes(p));
        setConnectedPlatforms(activePlatforms);

        // Auto-select single-account destinations only. Platforms with multiple accounts start with 0 selected
        const activeIds = activeAccounts.map((a) => a.id);
        const singleAccountIds = activeAccounts
          .filter((acc) => {
            const platAccounts = activeAccounts.filter(
              (a) => a.platform?.toUpperCase() === acc.platform?.toUpperCase()
            );
            return platAccounts.length === 1;
          })
          .map((a) => a.id);

        setSelectedAccountIds((prev) =>
          prev.length > 0 ? prev.filter((id) => activeIds.includes(id)) : singleAccountIds
        );

        if (activePlatforms.length > 0) {
          const currentSelected = reduxComposer.selectedPlatforms || [];
          const validSelected = currentSelected.filter((p) => activePlatforms.includes(p) && userAllowed.includes(p));
          if (validSelected.length > 0) {
            dispatch(setSelectedPlatforms(validSelected));
          } else {
            dispatch(setSelectedPlatforms(activePlatforms));
          }
        } else {
          dispatch(setSelectedPlatforms([]));
        }
      }
    } catch (err) {
      console.error('Failed to load connected accounts:', err);
    } finally {
      setLoadingAccounts(false);
      setInitialChecked(true);
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    socketClient.connect();
    queueMicrotask(() => {
      void fetchAccounts();
    });
    window.addEventListener('focus', fetchAccounts);
    const pollInterval = setInterval(fetchAccounts, CONFIG.POLLING_INTERVAL_MS);

    const unsubscribeSocket = socketClient.onAccountStatusChange((payload) => {
      fetchAccounts();
      if (payload.platform) socketClient.checkPlatform(payload.platform);
    });

    const unsubscribePlatformStatus = socketClient.onPlatformCheck((payload) => {
      const connected = payload.connected ?? payload.isConnected;
      if (connected) {
        setConnectedPlatforms((prev) => Array.from(new Set([...prev, payload.platform as PlatformKey])));
      } else {
        setConnectedPlatforms((prev) => prev.filter((item) => item !== payload.platform));
      }
      setInitialChecked(true);
    });

    const unsubscribeNotification = socketClient.onNotification((notif) => {
      if (notif.type === 'success') toast.success(notif.message);
      else if (notif.type === 'error' || notif.type === 'warning') toast.error(notif.message);
      else toast.info(notif.message);
    });

    const unsubscribeEvents = accountEvents.subscribe((event) => {
      fetchAccounts();
      if (event.platform) socketClient.checkPlatform(event.platform);
    });

    return () => {
      window.removeEventListener('focus', fetchAccounts);
      clearInterval(pollInterval);
      unsubscribeSocket();
      unsubscribePlatformStatus();
      unsubscribeNotification();
      unsubscribeEvents();
    };
  }, [fetchAccounts]);

  const handlePresetSelect = (presetText: string) => setTopic(presetText);
  const getCharCount = (plt: PlatformKey) => generatedDrafts[plt]?.length || 0;

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploadRes = await ApiService.uploadMedia(file);
      if (uploadRes && uploadRes.fileUrl) {
        setMediaFileUrl(uploadRes.fileUrl);
        setMediaType(uploadRes.mediaType);
        toast.success('Media uploaded successfully!');
      }
    } catch (err) {
      toast.error('Failed to upload file.');
    } finally {
      setUploading(false);
    }
  };

  const [isEnhancing, setIsEnhancing] = useState(false);

  const [diagnosingVirality, setDiagnosingVirality] = useState(false);
  const [viralityResult, setViralityResult] = useState<
    (Awaited<ReturnType<typeof ApiService.diagnosePost>> & {
      score?: number;
      hookScore?: number;
      improvedHook?: string;
    }) | null
  >(null);

  const handleDiagnoseVirality = async (platform: PlatformKey) => {
    const draft = generatedDrafts[platform] || topic;
    if (!draft || !draft.trim()) {
      toast.error('Please generate or write content first to diagnose virality.');
      return;
    }
    setDiagnosingVirality(true);
    try {
      const res = await ApiService.diagnosePost({ content: draft, platform });
      if (res && res.success) {
        setViralityResult(res);
        toast.success(`Virality Score: ${res.viralityScore}/100!`);
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to diagnose virality.'));
    } finally {
      setDiagnosingVirality(false);
    }
  };

  const handleEnhancePrompt = async () => {
    if (!topic || !topic.trim()) {
      toast.error('Please enter a rough thought or topic first.');
      return;
    }
    setIsEnhancing(true);
    try {
      const result = await ApiService.enhancePrompt(topic, platforms[0] || 'GENERAL', tone);
      if (result.enhancedPrompt) {
        setTopic(result.enhancedPrompt);
        if (result.angles && result.angles.length > 0) {
          setComposerAngles(result.angles);
          toast.success('Generated 3 viral angle suggestions below!');
        } else {
          toast.success('Prompt magic-enhanced!');
        }
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to enhance prompt.'));
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleGenerateAiImage = async (overrideRatio?: ImageAspectRatio) => {
    const promptToUse = aiImagePrompt.trim() || topic.trim();
    if (!promptToUse) {
      toast.error('Please enter a topic in Step 1 or write an image prompt.');
      return;
    }
    const ratioToUse = overrideRatio || imageAspectRatio;
    if (overrideRatio && overrideRatio !== imageAspectRatio) {
      setImageAspectRatio(overrideRatio);
    }
    setGeneratingAiImage(true);
    try {
      const activeDraft = generatedDrafts[selectedPreviewPlatform] || Object.values(generatedDrafts).find(t => t && t.trim().length > 0) || '';
      const brandName = currentUser?.name || (currentUser?.brandContext ? currentUser.brandContext.split(/[,.\n]/)[0].slice(0, 30).trim() : '');
      const res = await ApiService.generateSampleVisual(promptToUse, brandName, activeDraft, tone, renderTypography, ratioToUse);
      if (res && res.imageUrl) {
        setMediaFileUrl(res.imageUrl);
        setMediaType('IMAGE');
        toast.success(`AI image (${ratioToUse}) generated and attached to your post.`);
      } else {
        toast.error('Failed to generate AI image.');
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to generate AI image.'));
    } finally {
      setGeneratingAiImage(false);
    }
  };

  const handleAIGenerate = async () => {
    if (inputSource === 'PROMPT' && !topic) {
      toast.error('Please enter a topic or prompt first.');
      return;
    }
    if (inputSource === 'URL' && !articleUrl) {
      toast.error('Please enter an Article/Blog URL first.');
      return;
    }

    setGenerating(true);
    setAiLimitReached(false);
    try {
      let finalTopic = topic;
      savedPlaceholders.forEach((ph) => {
        const key = ph.name.toUpperCase();
        const rawVal = (variableValues[key] || ph.value || '').trim();
        if (rawVal) {
          finalTopic = finalTopic.replaceAll(new RegExp(`\\{\\{${ph.name}\\}\\}`, 'gi'), rawVal);
        }
      });

      const generated = (await ApiService.generateAiContent(
        finalTopic, tone, platforms,
        { emojiDensity, hashtagCount, formatStyle, contentLength, articleUrl: inputSource === 'URL' ? articleUrl : '' }
      )) as AIGeneratedResult & Record<string, unknown>;

      if (generated) {
        const draftMap: Record<string, string | undefined> = generated.adaptedPosts || {};
        setGeneratedDrafts(
          platforms.reduce<Record<string, string>>((drafts, platform) => {
            const directVal = generated[platform];
            let draft = draftMap[platform] || (typeof directVal === 'string' ? directVal : '') || generated.content || '';
            draft = draft.replace(/\[([^\]]+)\]\(((?:https?:\/\/|www\.)[^\s)]+)\)/gi, (_m: string, _g1: string, g2: string) => g2.startsWith('www.') ? `https://${g2}` : g2);

            if (platform === 'INSTAGRAM' || platform === 'X') {
              draft = draft.replace(/\*\*(.*?)\*\*/g, '$1').replace(/\*(.*?)\*/g, '$1');
            }

            savedPlaceholders.forEach((ph) => {
              const key = ph.name.toUpperCase();
              const rawVal = (variableValues[key] || ph.value || '').trim();
              const phKey = ph.name.toLowerCase();
              const isUrlTag = phKey.includes('link') || phKey.includes('url') || phKey.includes('web') || phKey.includes('site') || phKey.includes('cta');

              if (rawVal) {
                const { formattedVal } = formatTagValueForPlatform(ph.name, rawVal, platform);
                draft = draft.replaceAll(new RegExp(`\\{\\{${ph.name}\\}\\}`, 'gi'), formattedVal);
                draft = draft.replace(/\{\{[^}]+\}\}/g, (match: string) => match.toLowerCase().includes(ph.name.toLowerCase()) ? formattedVal : match);
                if (!isUrlTag && (platform === 'LINKEDIN' || platform === 'FACEBOOK')) {
                  const boldVal = toUnicodeBold(rawVal);
                  if (draft.includes(rawVal) && !draft.includes(boldVal)) {
                    draft = draft.replaceAll(rawVal, boldVal);
                  }
                }
              }
            });

            savedPlaceholders.forEach((ph) => {
              const key = ph.name.toUpperCase();
              const rawVal = (variableValues[key] || ph.value || '').trim();
              const tagInPrompt = topic.toLowerCase().includes(`{{${ph.name.toLowerCase()}}}`);
              const asciiDraft = toAsciiSimple(draft);
              const asciiVal = toAsciiSimple(rawVal);
              const cleanVal = rawVal.replace(/^https?:\/\//i, '').trim();
              const asciiCleanVal = toAsciiSimple(cleanVal);
              const isAlreadyPresent = asciiDraft.includes(asciiVal) || (asciiCleanVal && asciiDraft.includes(asciiCleanVal));

              if (rawVal && tagInPrompt && !isAlreadyPresent) {
                const { labelWithPrefix } = formatTagValueForPlatform(ph.name, rawVal, platform);
                draft += `\n\n${labelWithPrefix}`;
              }
            });

            draft = draft.replace(/\{\{[^}]+\}\}/g, '').trim();
            drafts[platform] = draft;
            return drafts;
          }, {})
        );

        if (generated.visualMeta) {
          setExtractedVisualMeta(generated.visualMeta);
          if (generated.visualMeta.visualPrompt && !aiImagePrompt.trim()) {
            setAiImagePrompt(generated.visualMeta.visualPrompt);
          }
        }

        toast.success('AI content generated for selected platforms!');
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
          setMobileTab('PREVIEW');
        }
      }
    } catch (err: unknown) {
      if ((err as ApiLikeError)?.response?.status === 429) setAiLimitReached(true);
      else toast.error(getErrorMessage(err, 'Failed to generate content.'));
    } finally {
      setGenerating(false);
    }
  };

  const hasZeroSelectedActivePlatform = platforms.some((p) => {
    const accountsForP = connectedAccounts.filter(
      (acc) => acc.platform?.toUpperCase() === p.toUpperCase()
    );
    if (accountsForP.length > 1) {
      const selectedCount = accountsForP.filter((acc) => selectedAccountIds.includes(acc.id)).length;
      return selectedCount === 0;
    }
    return false;
  });

  const handleSchedulePost = async () => {
    const platformDraftMap: Record<string, string> = {};
    let hasAnyDraft = false;

    if (platforms.length === 0) {
      toast.error('Please select at least one target social channel.');
      return;
    }

    if (hasZeroSelectedActivePlatform) {
      toast.error('Please select at least one account or page in the channel dropdown.');
      return;
    }

    platforms.forEach((p) => {
      let draftText = generatedDrafts[p] || topic;
      Object.entries(variableValues).forEach(([key, val]) => {
        if (val.trim()) draftText = draftText.replaceAll(`{{${key}}}`, val.trim());
      });
      if (draftText) {
        platformDraftMap[p] = draftText;
        hasAnyDraft = true;
      }
    });

    if (!hasAnyDraft) {
      toast.error('Post content cannot be empty.');
      return;
    }

    if (publishMode === 'SCHEDULE' && !scheduledDate) {
      toast.error('Please select a date and time to schedule.');
      return;
    }

    setSubmitting(true);
    try {
      const savedEng = typeof window !== 'undefined' ? localStorage.getItem('engagement_studio_settings') : null;
      const engPrefs = resolveEngagementSubmitPrefs(savedEng, firstComment);

      const payload = {
        content: JSON.stringify(platformDraftMap),
        mediaUrls: mediaFileUrl ? [mediaFileUrl] : [],
        mediaType: mediaType || null,
        targetPlatforms: platforms,
        targetAccountIds: selectedAccountIds,
        scheduledAt: publishMode === 'SCHEDULE' ? new Date(scheduledDate).toISOString() : null,
        publishNow: publishMode === 'NOW',
        firstComment: engPrefs.firstComment,
        autoLike: engPrefs.autoLike,
      };

      await ApiService.createPost(payload);
      toast.success(publishMode === 'NOW' ? 'Post published successfully!' : 'Post scheduled successfully!');

      setTopic('');
      dispatch(setTopicAction(''));
      setGeneratedDrafts({});
      setMediaFileUrl('');
      setMediaType(null);
      setScheduledDate('');
      setFirstComment('');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to schedule post.'));
    } finally {
      setSubmitting(false);
    }
  };

  const togglePlatform = (p: PlatformKey) => {
    const isConnected = connectedPlatforms.includes(p);
    if (!isConnected) {
      toast.info(`Please connect your ${p} account first.`);
      return;
    }
    const isSelecting = !platforms.includes(p);
    dispatch(togglePlatformAction(p));
    if (isSelecting) socketClient.checkPlatform(p);
  };

  const handleToggleAccount = (accountId: string, platformId: PlatformKey) => {
    setSelectedAccountIds((prev) => {
      const isSelected = prev.includes(accountId);
      const next = isSelected ? prev.filter((id) => id !== accountId) : [...prev, accountId];
      return next;
    });
    if (!platforms.includes(platformId)) {
      dispatch(togglePlatformAction(platformId));
    }
  };

  const handleTextChange = (plt: PlatformKey, val: string) => {
    dispatch(setDraftForPlatformAction({ platform: plt, content: val }));
  };

  // Allowed platforms on the plan are always available to compose for.
  // ChannelTargetChips displays offline status and prompts account connection when appropriate.
  const selectablePlatforms = getPlatformDefinitions(allowedPlatforms);
  const mediaRequiredPlatforms = platforms.filter(p => getPlatformDefinition(p).requiresMedia);

  if (!initialChecked) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3.5 animate-fadeIn">
        <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/20 flex items-center justify-center text-[#2563EB]">
          <Sparkles className="w-5 h-5 animate-pulse" />
        </div>
        <div className="text-center space-y-0.5">
          <p className="text-xs font-bold text-[var(--text-primary)]">Loading workspace...</p>
          <p className="text-[11px] text-[var(--text-secondary)]">Verifying connected channels & Smart Tags</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 pb-8 animate-fadeIn w-full max-w-full 2xl:max-w-[1600px] mx-auto">
      {/* Crisp Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-color)]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] tracking-tight">New Post</h1>
          <p className="text-[var(--text-secondary)] text-xs mt-0.5 font-medium">
            Write one idea, adapt it for each channel, and publish or schedule.
          </p>
        </div>

        <Link
          href="/schedules"
          className="inline-flex items-center justify-between sm:justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-secondary)] hover:text-[#2563EB] transition-colors shrink-0"
        >
          <span className="flex items-center gap-1.5">
            <AlarmClock className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Recurring Auto-Pilot</span>
          </span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Sticky Mobile 3-Tab Switcher (<lg) */}
      {(() => {
        const hasAnyDraft = platforms.some((p) => Boolean(generatedDrafts[p]?.trim()));
        return (
          <div className="lg:hidden sticky top-0 z-20 -mx-1 px-1 py-1.5 bg-[var(--bg-app)]/95 backdrop-blur-md">
            <div className="grid grid-cols-3 gap-1 p-1 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl shadow-xs">
              <button
                type="button"
                onClick={() => setMobileTab('WRITE')}
                className={`min-h-[40px] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mobileTab === 'WRITE'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Write</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('PREVIEW')}
                className={`min-h-[40px] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mobileTab === 'PREVIEW'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Preview</span>
                {hasAnyDraft && (
                  <span className={`w-1.5 h-1.5 rounded-full ${mobileTab === 'PREVIEW' ? 'bg-white' : 'bg-emerald-500'}`} />
                )}
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('SCHEDULE')}
                className={`min-h-[40px] rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  mobileTab === 'SCHEDULE'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule</span>
              </button>
            </div>
          </div>
        );
      })()}

      <div className="space-y-6 animate-fadeIn">
          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">

            {/* Left Column: Controls */}
            <div className={`lg:col-span-7 space-y-5 xl:col-span-7 ${mobileTab === 'PREVIEW' ? 'hidden lg:block' : 'block'}`}>

              {/* Step 1: Prompt Input */}
              <div className={`bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 md:p-6 space-y-4 shadow-xs ${mobileTab === 'WRITE' ? 'block' : 'hidden lg:block'}`}>
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-2">
                    <Sparkles className="h-4 w-4" /> 1. Topic & Voice
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowPersonaModal(true)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-xl bg-[var(--bg-input)] hover:bg-[#2563EB]/10 border border-[var(--border-color)] hover:border-[#2563EB]/30 text-xs font-bold text-[var(--text-primary)] hover:text-[#2563EB] transition-colors cursor-pointer shrink-0"
                    title="Customize or switch your brand voice and niche"
                  >
                    <Compass className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    <span className="truncate max-w-[130px] sm:max-w-[200px]">
                      {currentUser?.brandContext ? currentUser.brandContext : 'Default Voice'}
                    </span>
                    <span className="text-[#2563EB] font-bold">· Edit</span>
                  </button>
                </div>

                {/* Input Mode Switcher + Starter Presets */}
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-color)]/70 flex-wrap gap-2">
                  <div className="inline-flex p-1 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => setInputSource('PROMPT')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        inputSource === 'PROMPT'
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Custom Prompt
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputSource('URL')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        inputSource === 'URL'
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Article URL
                    </button>
                  </div>

                  {/* Starter Presets */}
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none max-w-full">
                    <span className="text-[11px] font-bold text-[var(--text-secondary)] shrink-0">Ideas:</span>
                    {[
                      { label: 'Product Launch', text: 'Excited to announce the launch of our new product feature! Here is why we built it and what it unlocks for users:' },
                      { label: 'Tech Insight', text: '3 critical lessons we learned while scaling our background processing architecture:' },
                      { label: 'Growth Story', text: 'How we increased user engagement by 400% in 30 days without spending a dollar on ads:' },
                    ].map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setTopic(p.text)}
                        className="min-h-[34px] text-[11px] font-bold px-2.5 py-1 bg-[var(--bg-input)] hover:bg-[#2563EB] hover:text-white text-[var(--text-secondary)] border border-[var(--border-color)] rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* If URL Mode Active, show Article URL input */}
                {inputSource === 'URL' && (
                  <div className="p-3.5 bg-[var(--bg-input)]/70 border border-[#2563EB]/40 rounded-xl space-y-1.5 animate-fadeIn">
                    <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
                      Article / Blog Post URL to Summarize
                    </label>
                    <input
                      type="url"
                      value={articleUrl}
                      onChange={(e) => setArticleUrl(e.target.value)}
                      placeholder="https://techcrunch.com/2026/08/new-ai-architecture-launch..."
                      className="w-full text-xs bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl px-3.5 py-2.5 outline-none focus:border-[#2563EB] font-medium"
                    />
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap relative">
                    <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5 text-[#2563EB]" /> Post Prompt & Topic
                    </label>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* 1. Improve with AI Button */}
                      <button
                        type="button"
                        onClick={handleEnhancePrompt}
                        disabled={isEnhancing || !topic || !topic.trim()}
                        className="min-h-[38px] bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold rounded-xl px-3 py-1.5 transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                        title="AI will improve and structure your prompt for better engagement"
                      >
                        <Wand2 className={`w-3.5 h-3.5 ${isEnhancing ? 'animate-spin' : ''}`} />
                        <span>{isEnhancing ? 'Improving...' : 'Improve with AI'}</span>
                      </button>

                      {/* 2. Unified Smart Tags Sheet Trigger */}
                      <button
                        type="button"
                        onClick={() => {
                          setSmartTagsSheetMode('LIST');
                          setEditingId(null);
                          setShowSmartTagsSheet(true);
                        }}
                        className="min-h-[38px] bg-[var(--bg-input)] hover:bg-[#2563EB]/10 text-[var(--text-primary)] hover:text-[#2563EB] border border-[var(--border-color)] hover:border-[#2563EB]/30 text-xs font-bold rounded-xl px-3 py-1.5 transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <TagIcon className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Smart Tags</span>
                        {savedPlaceholders.length > 0 && (
                          <span className="bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA] text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            {savedPlaceholders.length}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  <RichPromptEditor
                    value={topic}
                    onChange={setTopic}
                    placeholder="E.g. {{link}} Write an announcement post about our new feature..."
                    savedPlaceholders={savedPlaceholders}
                    variableValues={variableValues}
                    onUpdateVariableValue={(key, val) => {
                      const map = { ...variableValues };
                      map[key] = val;
                      setVariableValues(map);
                    }}
                    getPlaceholderIcon={getPlaceholderIcon}
                  />

                  {/* AI Post Ideas (Clean Non-Blocking Inline Cards with Full Light/Dark Mode) */}
                  {composerAngles && composerAngles.length > 0 && (
                    <div className="mt-2.5 p-3 bg-[var(--bg-input)]/40 border border-[var(--border-color)] rounded-2xl animate-fadeIn space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span className="text-xs font-extrabold text-[var(--text-primary)]">
                            Suggested Post Ideas:
                          </span>
                          <span className="text-[10px] text-[var(--text-secondary)] font-medium">
                            (Click any idea to use it)
                          </span>
                        </div>
                        <button 
                          type="button" 
                          onClick={() => setComposerAngles([])}
                          className="text-[11px] text-[var(--text-secondary)] hover:text-red-500 font-bold px-2 py-0.5 rounded-lg hover:bg-[var(--bg-card)] transition-all cursor-pointer"
                          title="Dismiss suggestions"
                        >
                          ✕ Dismiss
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        {composerAngles.map((angle) => (
                          <button
                            key={angle.id}
                            type="button"
                            onClick={() => {
                              setTopic(angle.prompt);
                              toast.success(`Applied ${angle.badge}!`);
                            }}
                            className="text-left p-3 bg-[var(--bg-card)] hover:bg-blue-50/50 dark:hover:bg-blue-950/20 border border-[var(--border-color)] hover:border-[#2563EB] rounded-xl transition-all group cursor-pointer shadow-xs"
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[11px] font-extrabold text-[#2563EB] bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800/60 px-2 py-0.5 rounded-md flex items-center gap-1">
                                {angle.badge}
                              </span>
                              <span className="text-[10px] font-bold text-[#2563EB] opacity-0 group-hover:opacity-100 transition-opacity">
                                Use this idea →
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] leading-relaxed font-medium transition-colors">
                              {angle.prompt}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 1-Click Trending Hashtags Strip (Solid Primary Royal Blue Button Color) */}
                  {trendingHashtags.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-2 pb-1.5 custom-scrollbar">
                      <span className="text-xs font-extrabold text-[var(--text-primary)] uppercase tracking-wider shrink-0 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Trending:</span>
                      </span>
                      {trendingHashtags.map((t, idx) => {
                        const isAlreadyAdded = topic.includes(t.tag);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (isAlreadyAdded) {
                                toast.info(`${t.tag} is already in your prompt!`);
                                return;
                              }
                              const newTopic = topic ? `${topic} ${t.tag}` : t.tag;
                              setTopic(newTopic);
                              dispatch(setTopicAction(newTopic));
                              toast.success(`Added ${t.tag}`);
                            }}
                            className={`text-xs font-bold px-3.5 py-1.5 rounded-xl border shrink-0 cursor-pointer transition-all shadow-xs flex items-center gap-1.5 ${
                              isAlreadyAdded
                                ? 'bg-emerald-600 text-white border-emerald-600 font-extrabold shadow-sm'
                                : 'bg-[#2563EB] text-white hover:bg-blue-700 border-[#2563EB] shadow-xs'
                            }`}
                            title={`Reach multiplier: ${t.reachMultiplier}`}
                          >
                            <span className="font-extrabold">{isAlreadyAdded ? '✓' : '+'}</span>
                            <span>{t.tag}</span>
                            <span className={`text-[11px] font-bold ${isAlreadyAdded ? 'text-white/80' : 'text-blue-100'}`}>({t.reachMultiplier})</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Active Variable Values Quick-Fill Bar (Only visible when user HAS {{variables}} in prompt) */}
                  {(() => {
                    const matchedVars = Array.from(new Set((topic.match(/\{\{([a-zA-Z0-9_]+)\}\}/g) || []).map(m => m.replace(/[{}]/g, '').toUpperCase())));
                    if (matchedVars.length === 0) return null;
                    return (
                      <div className="p-3.5 bg-[var(--bg-input)]/70 border border-[#2563EB]/25 rounded-2xl space-y-2.5 animate-fadeIn">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-[#2563EB] uppercase tracking-wider flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                            Selected Variables in Prompt ({matchedVars.length})
                          </span>
                          <span className="text-[10px] text-[var(--text-secondary)] font-medium">Values auto-replace on publish</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {matchedVars.map((vName) => {
                            const val = variableValues[vName] ?? '';
                            return (
                              <div key={vName} className="flex items-center bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl px-3 py-1.5 gap-2 focus-within:border-[#2563EB]">
                                <span className="text-[11px] font-extrabold text-[#2563EB] shrink-0">{`{{${vName}}}`}:</span>
                                <input
                                  type="text"
                                  value={val}
                                  onChange={(e) => {
                                    const nextMap = { ...variableValues, [vName]: e.target.value };
                                    setVariableValues(nextMap);
                                  }}
                                  placeholder={`Enter ${vName.toLowerCase()} value...`}
                                  className="w-full bg-transparent text-xs text-[var(--text-primary)] focus:outline-none placeholder:text-[var(--text-secondary)]/50 font-medium"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Target Channels & Destinations (Directly Visible with Smart Page Dropdown) */}
                  <div className="pt-4 border-t border-[var(--border-color)] space-y-2.5">
                    <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
                      Target Channels & Destinations
                    </label>
                    <ChannelTargetChips
                      selectablePlatforms={selectablePlatforms}
                      connectedPlatforms={connectedPlatforms}
                      connectedAccounts={connectedAccounts}
                      selectedPlatforms={platforms}
                      selectedAccountIds={selectedAccountIds}
                      onTogglePlatform={togglePlatform}
                      onToggleAccount={handleToggleAccount}
                    />
                  </div>

                  {/* Tone Horizontal Pills (1-Tap Selection) */}
                  <div className="pt-3 border-t border-[var(--border-color)] space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                        Writing Tone
                      </label>
                      <span className="text-[11px] font-medium text-[#2563EB]">
                        {TONE_OPTIONS.find((t) => t.value === tone)?.hint || ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                      {TONE_OPTIONS.map((t) => {
                        const active = tone === t.value;
                        return (
                          <button
                            key={t.value}
                            type="button"
                            onClick={() => setTone(t.value)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 border ${
                              active
                                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                                : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/30'
                            }`}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* More Writing Options Accordion */}
                  <div className="pt-2 border-t border-[var(--border-color)]">
                    <button
                      type="button"
                      onClick={() => setShowAdvanced(!showAdvanced)}
                      className="w-full min-h-[40px] flex items-center justify-between py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[#2563EB] transition-colors cursor-pointer group"
                    >
                      <span className="flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
                        <span>Length, Format, Emojis & Hashtags</span>
                      </span>
                      <span className="flex items-center gap-1 text-[11px] font-bold text-[var(--text-secondary)] group-hover:text-[#2563EB]">
                        {showAdvanced ? 'Hide' : 'Customize'}
                        {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </span>
                    </button>

                    {showAdvanced && (
                      <div className="mt-2 p-3.5 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-2xl space-y-3.5 animate-fadeIn">

                        {/* 2. Post Length & Format Layout Dropdowns */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-color)]/60">
                          {/* Post Length Dropdown */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
                              Post Length
                            </label>
                            <div className="relative">
                              <select
                                value={contentLength}
                                onChange={(e) => setContentLength(e.target.value)}
                                className="w-full appearance-none bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-bold rounded-xl px-4 py-2.5 pr-10 outline-none focus:border-[#2563EB] cursor-pointer transition-all shadow-xs"
                              >
                                <option value="CONCISE">Concise (Short & punchy &lt; 280 chars)</option>
                                <option value="BALANCED">Balanced (Standard 1-2 paragraphs)</option>
                                <option value="LONG_FORM">Deep Dive (Detailed long-form post)</option>
                              </select>
                              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-[var(--text-secondary)]">
                                <ChevronDown className="w-4 h-4" />
                              </div>
                            </div>
                          </div>

                          {/* Format Layout Dropdown */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
                              Format Layout
                            </label>
                            <div className="relative">
                              <select
                                value={formatStyle || 'PARAGRAPHS'}
                                onChange={(e) => setFormatStyle(e.target.value)}
                                className="w-full appearance-none bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-bold rounded-xl px-4 py-2.5 pr-10 outline-none focus:border-[#2563EB] cursor-pointer transition-all shadow-xs"
                              >
                                <option value="PARAGRAPHS">Standard Paragraphs (Prose layout)</option>
                                <option value="BULLETS">Bullet Points (Structured layout)</option>
                                <option value="ONE_LINERS">Punchy One-Liners (Spaced layout)</option>
                                <option value="CAROUSEL">Carousel Slide Deck (Slide structure)</option>
                              </select>
                              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-[var(--text-secondary)]">
                                <ChevronDown className="w-4 h-4" />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 3. Emoji Density & Hashtag Strategy Dropdowns */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-color)]/60">
                          {/* Emoji Density Dropdown */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
                              Emoji Density
                            </label>
                            <div className="relative">
                              <select
                                value={emojiDensity || 'BALANCED'}
                                onChange={(e) => setEmojiDensity(e.target.value)}
                                className="w-full appearance-none bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-bold rounded-xl px-4 py-2.5 pr-10 outline-none focus:border-[#2563EB] cursor-pointer transition-all shadow-xs"
                              >
                                <option value="MINIMAL">Minimal (0-1 subtle emojis)</option>
                                <option value="BALANCED">Standard (2-4 natural emojis)</option>
                                <option value="EXPRESSIVE">Expressive (5+ vibrant emojis)</option>
                              </select>
                              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-[var(--text-secondary)]">
                                <ChevronDown className="w-4 h-4" />
                              </div>
                            </div>
                          </div>

                          {/* Hashtag Strategy Dropdown */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wider block">
                              Hashtag Strategy
                            </label>
                            <div className="relative">
                              <select
                                value={hashtagCount || 'FOCUSED'}
                                onChange={(e) => setHashtagCount(e.target.value)}
                                className="w-full appearance-none bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] text-xs font-bold rounded-xl px-4 py-2.5 pr-10 outline-none focus:border-[#2563EB] cursor-pointer transition-all shadow-xs"
                              >
                                <option value="NONE">None (0 hashtags - clean text)</option>
                                <option value="FOCUSED">Focused (2-3 targeted hashtags)</option>
                                <option value="MAX_REACH">Max Reach (5-8 trending hashtags)</option>
                              </select>
                              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-[var(--text-secondary)]">
                                <ChevronDown className="w-4 h-4" />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAIGenerate}
                    disabled={generating || !topic || platforms.length === 0}
                    className="flex-1 min-h-[46px] flex items-center justify-center gap-2 py-3 px-4 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl font-bold text-xs sm:text-sm transition-all disabled:opacity-50 shadow-sm cursor-pointer"
                  >
                    {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    <span>{generating ? 'Drafting Previews...' : 'Generate Channel Previews'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab('PREVIEW')}
                    className="lg:hidden min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>Preview</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Step 2: Post Images / Media */}
              <div className={`bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 md:p-6 shadow-xs space-y-4 ${mobileTab === 'WRITE' ? 'block' : 'hidden lg:block'}`}>
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#2563EB]">
                    <ImageIcon className="h-4 w-4" /> 2. Image & Media
                  </div>
                  <span className="text-[10px] bg-blue-50 dark:bg-blue-900/30 text-[#2563EB] font-bold px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                    Optional
                  </span>
                </div>

                {/* 3-Way Mode Switcher: AI Image | Upload | Text Only */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMediaMode('AI_IMAGE');
                    }}
                    className={`min-h-[44px] py-2 px-2.5 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      mediaMode === 'AI_IMAGE'
                        ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                        : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI Image</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMediaMode('UPLOAD');
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-center font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      mediaMode === 'UPLOAD'
                        ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                        : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMediaMode('NONE');
                      setMediaFileUrl('');
                      setMediaType(null);
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-center font-extrabold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      mediaMode === 'NONE'
                        ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                        : 'bg-[var(--bg-input)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
                    }`}
                  >
                    <span>No Image</span>
                  </button>
                </div>

                {/* Dynamic Content based on mediaMode */}
                {mediaMode === 'AI_IMAGE' && (
                  <div className="bg-[var(--bg-input)]/50 border border-[var(--border-color)] rounded-2xl p-4 space-y-3.5 animate-fadeIn">
                    {mediaFileUrl && mediaType === 'IMAGE' ? (
                      <div className="space-y-3">
                        <div className="relative h-48 w-full bg-slate-900 rounded-xl overflow-hidden group border border-[var(--border-color)] flex items-center justify-center">
                          <img src={mediaFileUrl} alt="AI Generated Graphic" className="h-full w-full object-contain" />
                          <div className="absolute top-2 right-2 bg-black/70 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md flex items-center gap-1 shadow">
                            <Sparkles className="w-3 h-3 text-amber-400" /> AI Generated ({imageAspectRatio})
                          </div>
                        </div>

                        {/* Phase 3: Quick Aspect Ratio Switcher on generated card */}
                        <div className="flex items-center justify-between p-2 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-xl text-[11px]">
                          <span className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">Format:</span>
                          <div className="flex items-center gap-1">
                            {ASPECT_RATIO_PRESETS.map(({ ratio, label }) => {
                              const active = imageAspectRatio === ratio;
                              const IconComp = ASPECT_RATIO_ICONS[ratio];
                              return (
                                <button
                                  key={ratio}
                                  type="button"
                                  disabled={generatingAiImage}
                                  onClick={() => {
                                    if (ratio !== imageAspectRatio) {
                                      handleGenerateAiImage(ratio);
                                    }
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50 ${
                                    active
                                      ? 'bg-[#2563EB] text-white shadow-xs'
                                      : 'bg-[var(--bg-card)] hover:bg-[#2563EB]/10 text-[var(--text-secondary)] hover:text-[#2563EB] border border-[var(--border-color)]'
                                  }`}
                                  title={`Switch format to ${label} and regenerate`}
                                >
                                  <IconComp className="w-2.5 h-2.5" />
                                  <span>{ratio}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-bold text-emerald-500 flex items-center gap-1">
                            ✓ Attached to your post preview
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleGenerateAiImage()}
                              disabled={generatingAiImage}
                              className="text-xs font-bold px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white transition-all cursor-pointer shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                            >
                              {generatingAiImage ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                              <span>{generatingAiImage ? 'Generating...' : 'Re-generate'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMediaFileUrl('');
                                setMediaType(null);
                              }}
                              className="text-xs font-bold px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 transition-all cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider block">
                              Image Style or Custom Visual Prompt (Optional)
                            </label>
                            {aiImagePrompt && (
                              <button
                                type="button"
                                onClick={() => setAiImagePrompt('')}
                                className="text-[10px] text-slate-400 hover:text-rose-500 font-bold transition-colors cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <textarea
                            rows={3}
                            value={aiImagePrompt}
                            onChange={(e) => setAiImagePrompt(e.target.value)}
                            placeholder={topic ? `Using topic: "${topic.slice(0, 45)}..." (or describe specific visual style, colors, lighting, subjects)` : 'e.g. Modern minimal 3D isometric tech illustration, dark glassmorphic dashboard, glowing cyan accents, clean studio lighting'}
                            className="w-full text-xs bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl p-3 outline-none focus:border-[#2563EB] font-medium leading-relaxed resize-y min-h-[76px] custom-scrollbar"
                          />
                          {/* Quick visual style presets */}
                          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-0.5">
                            {[
                              { label: '3D Isometric', cue: '3D isometric render, translucent glassmorphism, soft studio lighting' },
                              { label: 'Editorial Photo', cue: 'Realistic editorial photography, 35mm lens, natural daylight, candid' },
                              { label: 'Vector Minimal', cue: 'Clean flat vector illustration, bold geometric shapes, high contrast' },
                              { label: 'Cyber Dark', cue: 'Dark mode aesthetic, neon cyan and deep indigo glow, cinematic rim light' },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setAiImagePrompt((prev) => {
                                    const trimmed = prev.trim();
                                    if (!trimmed) return preset.cue;
                                    if (trimmed.includes(preset.cue)) return trimmed;
                                    return `${trimmed}, ${preset.cue}`;
                                  });
                                }}
                                className="px-2 py-1 bg-[var(--bg-input)] hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-[#2563EB] border border-[var(--border-color)] rounded-lg text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap transition-all cursor-pointer shrink-0"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>

                          {extractedVisualMeta && (
                            <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#2563EB]/5 border border-[#2563EB]/20 rounded-xl text-[11px] animate-fadeIn">
                              <span className="font-extrabold text-[#2563EB] flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                                <span>{extractedVisualMeta.categoryPill || 'VISUAL BLUEPRINT'}</span>
                              </span>
                              <span className="text-[10px] text-[var(--text-secondary)] font-medium truncate max-w-[200px]" title={extractedVisualMeta.heroHook}>
                                Hook: &ldquo;{extractedVisualMeta.heroHook?.slice(0, 32)}...&rdquo;
                              </span>
                            </div>
                          )}

                          {/* Phase 2: Typography Overlay Toggle */}
                          <div className="flex items-center justify-between p-2 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-xl">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-bold text-[var(--text-primary)]">Vector Typography Overlay</span>
                              <span className="text-[10px] text-[var(--text-secondary)] font-medium hidden sm:inline">(Hero Hook & Brand Logo)</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setRenderTypography(!renderTypography)}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer ${
                                renderTypography
                                  ? 'bg-[#2563EB] text-white shadow-xs'
                                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-color)]'
                              }`}
                            >
                              {renderTypography ? 'Overlay ON' : 'Raw Art Only'}
                            </button>
                          </div>

                          {/* Phase 3: Multi-Channel Aspect Ratio Selector */}
                          <div className="space-y-1.5 p-2.5 bg-[var(--bg-input)]/60 border border-[var(--border-color)] rounded-xl">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[var(--text-primary)]">Canvas Format & Ratio</span>
                              <span className="text-[10px] text-[#2563EB] font-extrabold">
                                {ASPECT_RATIO_PRESETS.find((p) => p.ratio === imageAspectRatio)?.resolution || '1080×1080 (Feed)'}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                              {ASPECT_RATIO_PRESETS.map(({ ratio, label, channel }) => {
                                const active = imageAspectRatio === ratio;
                                const IconComp = ASPECT_RATIO_ICONS[ratio];
                                return (
                                  <button
                                    key={ratio}
                                    type="button"
                                    onClick={() => setImageAspectRatio(ratio)}
                                    className={`py-2 px-1.5 rounded-xl text-center transition-all cursor-pointer border flex flex-col items-center justify-center gap-0.5 ${
                                      active
                                        ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                                        : 'bg-[var(--bg-card)] border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[#2563EB]/40'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1 text-[11px] font-extrabold">
                                      <IconComp className="w-3 h-3" />
                                      <span>{label}</span>
                                    </div>
                                    <span className={`text-[9px] font-medium leading-none ${active ? 'text-blue-100' : 'text-[var(--text-secondary)]'}`}>
                                      {channel}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleGenerateAiImage()}
                          disabled={generatingAiImage || (!topic.trim() && !aiImagePrompt.trim())}
                          className="w-full py-3 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {generatingAiImage ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              <span>Generating AI Image from Prompt...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4" />
                              <span>Generate AI Image from Prompt</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {mediaMode === 'UPLOAD' && (
                  <div className="animate-fadeIn">
                    <LiquidUploadButton
                      currentMediaUrl={mediaFileUrl}
                      currentMediaType={mediaType}
                      onMediaSelect={(url, type) => {
                        setMediaFileUrl(url);
                        setMediaType(type);
                      }}
                      onUploadSuccess={(url, type) => {
                        setMediaFileUrl(url);
                        setMediaType(type);
                      }}
                      onRemove={() => {
                        setMediaFileUrl('');
                        setMediaType(null);
                      }}
                    />
                  </div>
                )}

                {mediaMode === 'NONE' && (
                  <div className="bg-[var(--bg-input)]/40 border border-[var(--border-color)] rounded-xl p-3.5 text-center space-y-1 animate-fadeIn">
                    <p className="text-xs font-bold text-[var(--text-primary)]">Text Only Post</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Your post will be published without images.</p>
                  </div>
                )}
              </div>

              {/* Step 3: Publish & Schedule */}
              <div className={`bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl p-4 sm:p-5 md:p-6 shadow-xs space-y-5 ${mobileTab === 'SCHEDULE' ? 'block' : 'hidden lg:block'}`}>
                {/* Header with Step Identity & Destination Count */}
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#2563EB]">
                    <Send className="h-4 w-4" /> 3. Publish & Schedule
                  </div>
                  <div className="flex items-center gap-1.5">
                    {platforms.length > 0 ? (
                      <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> {platforms.length} {platforms.length === 1 ? 'Channel' : 'Channels'}
                      </span>
                    ) : (
                      <span className="text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold px-2.5 py-0.5 rounded-full border border-amber-500/20">
                        No Channel Selected
                      </span>
                    )}
                  </div>
                </div>

                {/* 1. Segmented Hero Switcher */}
                <div className="p-1 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-2xl grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPublishMode('NOW')}
                    className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      publishMode === 'NOW'
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/50'
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                    <span>Publish Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPublishMode('SCHEDULE');
                      if (!scheduledDate) {
                        applySchedulePreset('TOMORROW_MORNING');
                      }
                    }}
                    className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                      publishMode === 'SCHEDULE'
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]/50'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Schedule Later</span>
                  </button>
                </div>

                {/* 2. Intelligent Scheduling Matrix (Visible when Schedule Mode is Selected) */}
                {publishMode === 'SCHEDULE' && (
                  <div className="bg-[var(--bg-input)]/50 border border-[#2563EB]/25 rounded-2xl p-4 space-y-3.5 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-extrabold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Recommended Release Time</span>
                      </label>
                      <span className="text-[10px] text-[var(--text-secondary)] font-medium flex items-center gap-1">
                        <Globe className="w-3 h-3 text-[#2563EB]" />
                        <span className="truncate max-w-[140px] sm:max-w-none">{userTimezone}</span>
                      </span>
                    </div>

                    {/* 1-Click Smart Presets */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => applySchedulePreset('TOMORROW_MORNING')}
                        className="p-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[#2563EB] hover:bg-[#2563EB]/5 text-left transition-all cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-extrabold text-[#2563EB] uppercase">Morning Peak</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-500 font-bold">Best Reach</span>
                        </div>
                        <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[#2563EB]">Tomorrow 9:30 AM</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => applySchedulePreset('TODAY_PEAK')}
                        className="p-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[#2563EB] hover:bg-[#2563EB]/5 text-left transition-all cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-extrabold text-[#2563EB] uppercase">Evening Rush</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-500 font-bold">High Clicks</span>
                        </div>
                        <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[#2563EB]">5:45 PM Peak</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => applySchedulePreset('IN_2_HOURS')}
                        className="p-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[#2563EB] hover:bg-[#2563EB]/5 text-left transition-all cursor-pointer group"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-extrabold text-[#2563EB] uppercase">Quick Buffer</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-500 font-bold">Auto Delay</span>
                        </div>
                        <p className="text-xs font-extrabold text-[var(--text-primary)] group-hover:text-[#2563EB]">In 2 Hours</p>
                      </button>
                    </div>

                    {/* Custom DateTime Input & Friendly Summary */}
                    <div className="pt-2 border-t border-[var(--border-color)]/70 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">Custom Date & Time</span>
                        {scheduledDate && (
                          <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            ✓ {formatFriendlySchedule(scheduledDate)}
                          </span>
                        )}
                      </div>
                      <input
                        type="datetime-local"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl px-4 py-2.5 text-xs font-bold focus:border-[#2563EB] outline-none shadow-2xs"
                      />
                    </div>
                  </div>
                )}

                {/* 3. Post-Publish Options (Collapsible First Comment Drawer) */}
                <div className="border border-[var(--border-color)] rounded-2xl overflow-hidden bg-[var(--bg-input)]/30">
                  <button
                    type="button"
                    onClick={() => setShowFirstCommentDrawer(!showFirstCommentDrawer)}
                    className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between hover:bg-[var(--bg-input)]/60 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-[var(--text-primary)] block">Post-Publish Options · First Comment</span>
                        <span className="text-[11px] text-[var(--text-secondary)] font-medium">Keep links out of the main post to protect reach</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {firstComment.trim() ? (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                          Active
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                          Optional
                        </span>
                      )}
                      {showFirstCommentDrawer ? <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" /> : <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />}
                    </div>
                  </button>

                  {(showFirstCommentDrawer || Boolean(firstComment.trim())) && (
                    <div className="p-4 pt-1 border-t border-[var(--border-color)]/60 space-y-2 bg-[var(--bg-card)]/50 animate-fadeIn">
                      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                        Algorithm reach drops up to 40% when external links are inside the main post body. OmniSync will automatically post this comment 5 seconds after release.
                      </p>
                      <textarea
                        value={firstComment}
                        onChange={(e) => setFirstComment(e.target.value)}
                        placeholder="e.g. 🔗 Here is the link to download the blueprint: https://... (or 'Drop a comment below and I will DM you the playbook!')"
                        rows={2}
                        className="w-full text-xs bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl p-3 outline-none focus:border-[#2563EB] font-medium leading-relaxed"
                      />
                    </div>
                  )}
                </div>

                {/* Validation Warnings (Non-intrusive Helper Badges above CTA) */}
                {platforms.length === 0 && (
                  <div className="flex items-center gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-700 dark:text-amber-400 text-xs font-bold animate-fadeIn">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>Please select at least one target social destination in Step 1 to enable publishing.</span>
                  </div>
                )}

                {platforms.length > 0 && hasZeroSelectedActivePlatform && (
                  <div className="flex items-center gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-700 dark:text-amber-400 text-xs font-bold animate-fadeIn">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>Please select at least one account or page in the channel dropdown above.</span>
                  </div>
                )}

                {publishMode === 'SCHEDULE' && !scheduledDate && (
                  <div className="flex items-center gap-2 p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-[#2563EB] text-xs font-bold animate-fadeIn">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>Select a 1-click preset or pick a target time above to finalize scheduling.</span>
                  </div>
                )}

                {/* 4. Single Master Action Button (The Undisputed Primary CTA) */}
                <button
                  type="button"
                  onClick={handleSchedulePost}
                  disabled={
                    submitting ||
                    (publishMode === 'SCHEDULE' && !scheduledDate) ||
                    platforms.length === 0 ||
                    hasZeroSelectedActivePlatform
                  }
                  className={`w-full py-4 px-6 rounded-2xl font-extrabold text-sm sm:text-base transition-all flex items-center justify-center gap-2.5 shadow-lg cursor-pointer ${
                    submitting ||
                    (publishMode === 'SCHEDULE' && !scheduledDate) ||
                    platforms.length === 0 ||
                    hasZeroSelectedActivePlatform
                      ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-60 shadow-none'
                      : 'bg-[#2563EB] hover:bg-blue-600 text-white shadow-blue-500/25 active:scale-[0.99]'
                  }`}
                >
                  {submitting ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>{publishMode === 'NOW' ? 'Publishing Live Post...' : 'Scheduling Post...'}</span>
                    </>
                  ) : publishMode === 'NOW' ? (
                    <>
                      <Zap className="w-5 h-5" />
                      <span>
                        {platforms.length > 1
                          ? `Publish to ${platforms.length} Channels Now`
                          : platforms.length === 1
                          ? `Publish to ${platforms[0]} Now`
                          : 'Publish Live Post Now'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Calendar className="w-5 h-5" />
                      <span>
                        {scheduledDate
                          ? `Schedule Post for ${formatFriendlySchedule(scheduledDate)}`
                          : 'Select Schedule Time Above'}
                      </span>
                    </>
                  )}
                </button>
              </div>

            </div>

            {/* Right Column: Realistic Social Media Preview Feed */}
            <div className={`lg:col-span-5 space-y-5 xl:col-span-5 ${mobileTab === 'PREVIEW' ? 'block' : 'hidden lg:block'}`}>
              <div className="lg:sticky lg:top-6">
                <div className="flex items-center justify-between mb-3.5 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Social Feed Preview</h2>
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Edit2 className="w-2.5 h-2.5" /> Editable Draft
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsFullscreenPreview(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-[var(--border-color)] hover:border-[#2563EB] text-xs font-extrabold text-[var(--text-secondary)] hover:text-[#2563EB] transition-all cursor-pointer shadow-2xs shrink-0"
                    title="Open Full View live device modal preview"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Full View</span>
                  </button>
                </div>

                {/* Engagement Diagnostics Card (When analyzed) */}
                {viralityResult && (
                  <div className="mb-4 p-4 bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-purple-500/10 border border-[#2563EB]/30 rounded-2xl space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#2563EB] uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-[#2563EB]" /> Post Quality & Engagement Score
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#2563EB] text-white">
                        {viralityResult.viralityScore || viralityResult.score || 85}/100
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block uppercase">Opening Hook</span>
                        <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                          {viralityResult.breakdown?.hookScore || viralityResult.hookScore || 88}%
                        </span>
                      </div>
                      <div className="p-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block uppercase">Readability</span>
                        <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {viralityResult.breakdown?.readabilityScore || 92}%
                        </span>
                      </div>
                      <div className="p-2 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-xl">
                        <span className="text-[10px] text-[var(--text-secondary)] font-bold block uppercase">Call to Action</span>
                        <span className="text-xs font-extrabold text-purple-600 dark:text-purple-400">
                          {viralityResult.breakdown?.ctaScore || 80}%
                        </span>
                      </div>
                    </div>
                    {viralityResult.improvedHook && (
                      <div className="p-2.5 bg-[var(--bg-card)] border border-blue-500/20 rounded-xl space-y-1">
                        <span className="text-[10px] text-[#2563EB] font-extrabold uppercase tracking-wider block">Suggested Opening Line:</span>
                        <p className="text-xs font-medium text-[var(--text-primary)] italic">&ldquo;{viralityResult.improvedHook}&rdquo;</p>
                      </div>
                    )}
                  </div>
                )}

                {platforms.length === 0 ? (
                  <div className="bg-[var(--bg-card)] border border-[var(--border-color)] border-dashed rounded-3xl p-12 text-center space-y-3">
                    <div className="w-12 h-12 bg-[var(--bg-input)] rounded-full flex items-center justify-center mx-auto mb-2"><Info className="h-5 w-5 text-[var(--text-secondary)]" /></div>
                    <p className="text-[var(--text-primary)] text-sm font-bold">No Preview Available</p>
                    <p className="text-[var(--text-secondary)] text-xs">Select target channels and generate drafts to see how they look.</p>
                  </div>
                ) : (() => {
                  const activePlatform: PlatformKey = platforms.includes(selectedPreviewPlatform)
                    ? selectedPreviewPlatform
                    : (platforms[0] || 'LINKEDIN');
                  const activePlatformDef = getPlatformDefinition(activePlatform);
                  const isCarouselFormat = (formatStyle && formatStyle.toUpperCase().startsWith('CAROUSEL')) || (generatedDrafts[activePlatform] && /(?:SLIDE|Slide)\s*\d+/i.test(generatedDrafts[activePlatform]));
                  const currentMode = previewDisplayMode[activePlatform] || (isCarouselFormat ? 'CAROUSEL' : 'TEXT');

                  const brandDisplayName = currentUser?.name || (currentUser?.brandContext ? currentUser.brandContext.split(/[,.\n]/)[0].slice(0, 24).trim() : 'Your Brand');
                  const brandHandle = `@${brandDisplayName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'brand'}`;

                  const charLimit = activePlatform === SOCIAL_PLATFORMS.X ? 280 : activePlatform === SOCIAL_PLATFORMS.LINKEDIN ? 3000 : activePlatform === SOCIAL_PLATFORMS.INSTAGRAM ? 2200 : 5000;
                  const charCount = (generatedDrafts[activePlatform] || '').length;
                  const isOverLimit = charCount > charLimit;

                  return (
                    <div className="space-y-3 animate-fadeIn">
                      {/* Platform Switcher Tab Bar */}
                      <div className="flex items-center justify-between gap-2 p-1.5 bg-[var(--bg-input)]/80 border border-[var(--border-color)] rounded-2xl">
                        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none flex-1">
                          {platforms.map((platformKey) => {
                            const def = getPlatformDefinition(platformKey);
                            const isSelected = activePlatform === platformKey;
                            const hasDraft = Boolean(generatedDrafts[platformKey] && generatedDrafts[platformKey].trim().length > 0);

                            return (
                              <button
                                key={platformKey}
                                type="button"
                                onClick={() => setSelectedPreviewPlatform(platformKey)}
                                className={`flex items-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-[#2563EB] text-white shadow-xs'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)]'
                                }`}
                              >
                                <PlatformIcon platform={platformKey} className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : def.accentClass}`} />
                                <span>{def.label}</span>
                                {hasDraft && (
                                  <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-emerald-500'}`} title="Draft Ready" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {/* Expand All Channels Grid Button */}
                        {platforms.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setIsFullscreenPreview(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-[var(--border-color)] hover:border-[#2563EB] text-[11px] font-extrabold text-[var(--text-secondary)] hover:text-[#2563EB] transition-all cursor-pointer shadow-2xs shrink-0"
                            title="Compare and edit all channels side-by-side"
                          >
                            <Maximize2 className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span className="hidden sm:inline">Compare All</span>
                          </button>
                        )}
                      </div>

                      {/* Active Social Media Card Preview */}
                      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl overflow-hidden shadow-sm transition-all hover:shadow-md">
                        {/* Mock Header with Channel Icon & Carousel Switcher */}
                        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]/50">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 via-indigo-500 to-purple-500 p-[2px]">
                              {currentUser?.avatarUrl ? (
                                <img src={currentUser.avatarUrl} alt="Avatar" className="w-full h-full rounded-full border-2 border-[var(--bg-card)] object-cover" />
                              ) : (
                                <div className="w-full h-full rounded-full border-2 border-[var(--bg-card)] bg-[var(--bg-input)] flex items-center justify-center font-extrabold text-xs text-[#2563EB]">
                                  {brandDisplayName.charAt(0).toUpperCase()}
                                </div>
                              )}
                            </div>
                            <div className="leading-tight">
                              <p className="text-[13px] font-extrabold text-[var(--text-primary)] flex items-center gap-1">
                                {brandDisplayName} <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                              </p>
                              <p className="text-[11px] text-[var(--text-secondary)] font-medium">
                                {brandHandle} • Active {activePlatformDef.label} Preview
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Carousel View Mode Toggle */}
                            {isCarouselFormat && (
                              <div className="flex items-center bg-[var(--bg-input)] p-0.5 rounded-lg border border-[var(--border-color)] text-[10px] font-extrabold mr-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDisplayMode(prev => ({ ...prev, [activePlatform]: 'CAROUSEL' }))}
                                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                                    currentMode === 'CAROUSEL'
                                      ? 'bg-[#2563EB] text-white shadow-xs'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  Slides
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPreviewDisplayMode(prev => ({ ...prev, [activePlatform]: 'TEXT' }))}
                                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                                    currentMode === 'TEXT'
                                      ? 'bg-[#2563EB] text-white shadow-xs'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  Text
                                </button>
                              </div>
                            )}

                            <PlatformIcon platform={activePlatform} className={`w-5 h-5 opacity-70 ${activePlatformDef.accentClass}`} />
                            
                            <div className="relative" ref={cardMenuRef}>
                              <button
                                type="button"
                                onClick={() => setShowCardMenu(!showCardMenu)}
                                className="p-1 rounded-lg hover:bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all cursor-pointer"
                                title="Post options & Full View"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {showCardMenu && (
                                <div className="absolute right-0 top-full mt-1.5 w-52 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl shadow-xl z-50 p-1.5 space-y-1 animate-fadeIn backdrop-blur-xl">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowCardMenu(false);
                                      setIsFullscreenPreview(true);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-extrabold text-[var(--text-primary)] hover:bg-[#2563EB]/10 hover:text-[#2563EB] transition-all text-left cursor-pointer"
                                  >
                                    <Maximize2 className="w-3.5 h-3.5 text-[#2563EB]" />
                                    <span>Full View Preview</span>
                                  </button>

                                  {mediaFileUrl && (
                                    <a
                                      href={mediaFileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => setShowCardMenu(false)}
                                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--text-primary)] hover:bg-[#2563EB]/10 hover:text-[#2563EB] transition-all text-left cursor-pointer"
                                    >
                                      <ImageIcon className="w-3.5 h-3.5 text-indigo-500" />
                                      <span>View Image Full Size</span>
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowCardMenu(false);
                                      const text = generatedDrafts[activePlatform] || '';
                                      if (text) {
                                        navigator.clipboard.writeText(text);
                                        toast.success(`Copied ${activePlatformDef.label} draft to clipboard!`);
                                      } else {
                                        toast.info('Draft is empty.');
                                      }
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-all text-left cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                                    <span>Copy Post Text</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowCardMenu(false);
                                      handleDiagnoseVirality(activePlatform);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-input)] transition-all text-left cursor-pointer"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                    <span>Check Virality Score</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Post Body: Platform-tailored layout */}
                        {currentMode === 'CAROUSEL' ? (
                          <div className="p-3 bg-[var(--bg-card)]">
                            <CarouselSlideDeck
                              text={generatedDrafts[activePlatform] || ''}
                              onTextChange={(newText) => handleTextChange(activePlatform, newText)}
                              platformLabel={activePlatformDef.label}
                            />
                          </div>
                        ) : (
                          <>
                            <div className="px-4 py-3 bg-[var(--bg-card)]">
                              <textarea
                                value={generatedDrafts[activePlatform] || ''}
                                onChange={(e) => handleTextChange(activePlatform, e.target.value)}
                                placeholder={`Write or customize your ${activePlatformDef.label} post content here...`}
                                className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-slate-500 border-none outline-none resize-none leading-relaxed min-h-[140px] focus:ring-0"
                                rows={generatedDrafts[activePlatform] ? Math.min(14, generatedDrafts[activePlatform].split('\n').length + 2) : 6}
                              />
                            </div>

                            {mediaFileUrl && (
                              <div className="w-full bg-[var(--bg-input)] border-t border-[var(--border-color)]/50 flex items-center justify-center p-2 min-h-[220px] max-h-[380px]">
                                {mediaType === 'VIDEO' ? (
                                  <video src={mediaFileUrl} controls className="w-full max-h-[360px] object-contain rounded-xl" />
                                ) : (
                                  <img src={mediaFileUrl} alt="Attached Media" className="w-full max-h-[360px] object-contain rounded-xl" />
                                )}
                              </div>
                            )}
                          </>
                        )}

                        {/* Social Action Bar */}
                        <div className="flex items-center justify-between px-5 py-2.5 text-[var(--text-secondary)] border-t border-[var(--border-color)]/30">
                          <div className="flex items-center gap-6">
                            <Heart className="w-[18px] h-[18px] cursor-pointer hover:text-rose-500 transition-colors" />
                            <MessageSquare className="w-[18px] h-[18px] cursor-pointer hover:text-blue-500 transition-colors" />
                            <Repeat className="w-[18px] h-[18px] cursor-pointer hover:text-green-500 transition-colors" />
                          </div>
                          <div className="flex items-center gap-4">
                            <Bookmark className="w-[18px] h-[18px] cursor-pointer hover:text-amber-500 transition-colors" />
                            <Share2 className="w-[18px] h-[18px] cursor-pointer hover:text-indigo-500 transition-colors" />
                          </div>
                        </div>

                        {/* Character Limit & Virality Diagnostics Action Bar */}
                        <div className="px-4 py-2.5 bg-[var(--bg-input)]/50 border-t border-[var(--border-color)]/30 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDiagnoseVirality(activePlatform)}
                              disabled={diagnosingVirality}
                              className="text-[11px] font-extrabold text-[#2563EB] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                              <span>{diagnosingVirality ? 'Analyzing...' : 'Check Post Score'}</span>
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-[11px] font-bold ${isOverLimit ? 'text-rose-500' : 'text-[var(--text-secondary)]'}`}>
                              {charCount} / {charLimit}
                            </span>
                            <div className="w-16 h-1.5 bg-[var(--border-color)] rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all ${isOverLimit ? 'bg-rose-500' : charCount > charLimit * 0.9 ? 'bg-amber-500' : 'bg-[#2563EB]'}`}
                                style={{ width: `${Math.min(100, (charCount / charLimit) * 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Mobile Next/Back Thumb Bar inside Preview Tab */}
                <div className="lg:hidden flex items-center gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => setMobileTab('WRITE')}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-color)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                  >
                    ← Edit Topic
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab('SCHEDULE')}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <span>Next: Schedule & Publish</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>

      {/* Full Screen Modal View: Swipeable Horizontal Carousel on Mobile, Grid on Desktop */}
      {isFullscreenPreview && portalMounted && createPortal(
        <div className="fixed inset-0 z-[999999] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-5 md:p-8 overflow-hidden animate-fadeIn">
          <div className="relative bg-[var(--bg-card)] border border-[var(--border-color)] rounded-t-3xl sm:rounded-3xl w-full sm:w-[94vw] max-w-7xl h-[92dvh] sm:h-[90vh] max-h-[900px] overflow-hidden flex flex-col shadow-2xl pointer-events-auto">

            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 border-b border-[var(--border-color)] bg-[var(--bg-card)] shrink-0 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-[#2563EB]/10 rounded-xl border border-[#2563EB]/20 text-[#2563EB] shrink-0">
                  <Maximize2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-lg font-bold text-[var(--text-primary)] flex items-center gap-2 truncate">
                    <span>Channel Previews</span>
                    <span className="text-[11px] bg-[#2563EB]/10 text-[#2563EB] px-2.5 py-0.5 rounded-full font-bold shrink-0">
                      {platforms.length} {platforms.length === 1 ? 'Channel' : 'Channels'}
                    </span>
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] truncate hidden sm:block">
                    Compare, refine, and customize drafts across all active channels
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] sm:hidden">
                    Swipe horizontally to compare channels
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFullscreenPreview(false)}
                className="min-h-[40px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
              >
                <Minimize2 className="h-4 w-4" />
                <span>Done</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 md:p-8 overflow-y-auto flex-1 min-h-0 bg-[var(--bg-input)] custom-scrollbar flex flex-col justify-start pb-safe">
              {platforms.length === 0 ? (
                <div className="bg-[var(--bg-card)] border border-[var(--border-color)] border-dashed rounded-2xl p-10 text-center space-y-3 max-w-lg mx-auto my-auto shadow-xs">
                  <div className="w-12 h-12 bg-[var(--bg-input)] rounded-full flex items-center justify-center mx-auto mb-2">
                    <Info className="h-5 w-5 text-[var(--text-secondary)]" />
                  </div>
                  <p className="text-[var(--text-primary)] text-base font-bold">No Social Channels Selected</p>
                  <p className="text-[var(--text-secondary)] text-sm">Close this view and select channels to preview drafts.</p>
                </div>
              ) : (
                <div
                  className={`flex lg:grid gap-4 lg:gap-6 items-stretch w-full overflow-x-auto lg:overflow-visible snap-x snap-mandatory pb-2 lg:pb-0 ${
                    platforms.length === 1
                      ? 'lg:grid-cols-1 lg:max-w-4xl lg:mx-auto'
                      : platforms.length === 2
                      ? 'lg:grid-cols-2'
                      : 'lg:grid-cols-3'
                  }`}
                >
                  {platforms.map((platform: PlatformKey) => {
                    const platformDefinition = getPlatformDefinition(platform);
                    const charCount = getCharCount(platform);
                    return (
                      <div
                        key={platform}
                        className="w-[86vw] sm:w-[70vw] lg:w-full shrink-0 snap-center bg-[var(--bg-card)] border border-[var(--border-color)] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xs space-y-4 sm:space-y-5 flex flex-col lg:h-full"
                      >
                        {/* Editor Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-color)] shrink-0">
                          <div className="flex items-center gap-2.5">
                            <PlatformIcon platform={platform} className={`h-6 w-6 ${platformDefinition.accentClass}`} />
                            <span className="text-sm sm:text-base font-bold text-[var(--text-primary)]">{platformDefinition.label}</span>
                          </div>
                          {platformDefinition.characterLimit && (
                            <span className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg ${charCount > platformDefinition.characterLimit ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20' : 'bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-color)]'}`}>
                              {charCount} / {platformDefinition.characterLimit}
                            </span>
                          )}
                        </div>

                        {/* Editor Body or Carousel Slide Deck */}
                        <div className="space-y-4 flex-1 flex flex-col w-full">
                          <div className="space-y-2 flex-1 flex flex-col">
                            <label className="text-[11px] text-[#2563EB] font-bold uppercase tracking-wider block shrink-0">Caption & Slide Editor</label>

                            {(formatStyle && formatStyle.toUpperCase().startsWith('CAROUSEL')) || (generatedDrafts[platform] && /(?:SLIDE|Slide)\s*\d+/i.test(generatedDrafts[platform])) ? (
                              <div className="flex-1">
                                <CarouselSlideDeck
                                  text={generatedDrafts[platform] || ''}
                                  onTextChange={(newText) => handleTextChange(platform, newText)}
                                  platformLabel={platformDefinition.label}
                                />
                              </div>
                            ) : (
                              <textarea
                                value={generatedDrafts[platform] || ''}
                                onChange={(e) => handleTextChange(platform, e.target.value)}
                                placeholder={`Type or edit complete content for ${platform} here...`}
                                className="w-full flex-1 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl p-4 text-base md:text-sm text-[var(--text-primary)] focus:outline-none focus:border-[#2563EB] leading-relaxed font-sans min-h-[220px] sm:min-h-[280px] overflow-y-auto resize-none placeholder:opacity-50 transition-all custom-scrollbar"
                              />
                            )}
                          </div>

                          {/* Attached Media */}
                          {mediaFileUrl && (
                            <div className="space-y-2 pt-3 border-t border-[var(--border-color)] shrink-0">
                              <label className="text-[11px] text-[#2563EB] font-bold uppercase tracking-wider block">Attached Media</label>
                              <div className="rounded-xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-input)] max-h-[240px] flex items-center justify-center p-2">
                                {mediaType === 'VIDEO' ? (
                                  <video src={mediaFileUrl} controls className="w-full max-h-[220px] object-contain rounded-lg" />
                                ) : (
                                  <img src={mediaFileUrl} alt="Attached Media" className="w-full max-h-[220px] object-contain rounded-lg" />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Unified Smart Tags Bottom Sheet (Mobile) / Modal (Desktop) */}
      {portalMounted && showSmartTagsSheet && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 animate-fadeIn"
          onClick={() => {
            setShowSmartTagsSheet(false);
            setEditingId(null);
            setSmartTagsSheetMode('LIST');
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--bg-card)] border-t sm:border border-[var(--border-color)] rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md p-5 pb-safe space-y-4 shadow-2xl relative max-h-[82dvh] flex flex-col"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-color)] mx-auto sm:hidden shrink-0" />

            <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3 shrink-0">
              <div className="flex items-center gap-2">
                {smartTagsSheetMode === 'FORM' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSmartTagsSheetMode('LIST');
                      setEditingId(null);
                    }}
                    className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1 rounded-lg hover:bg-[var(--bg-input)] cursor-pointer"
                  >
                    ← Back
                  </button>
                )}
                <span className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                  <TagIcon className="w-4 h-4 text-[#2563EB]" />
                  <span>
                    {smartTagsSheetMode === 'LIST'
                      ? 'Smart Tags'
                      : editingId
                      ? 'Edit Smart Tag'
                      : 'New Smart Tag'}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {smartTagsSheetMode === 'LIST' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setTagNameInput('');
                      setTagValueInput('');
                      setSmartTagsSheetMode('FORM');
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Tag</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowSmartTagsSheet(false);
                    setEditingId(null);
                    setSmartTagsSheetMode('LIST');
                  }}
                  aria-label="Close Smart Tags"
                  className="h-9 w-9 rounded-xl hover:bg-[var(--bg-input)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {smartTagsSheetMode === 'LIST' ? (
              <div className="overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                <p className="text-[11px] text-[var(--text-secondary)] px-1 pb-1">
                  Tap a tag to insert <code className="text-[#2563EB] font-bold">{`{{tag}}`}</code> into your prompt.
                </p>
                {savedPlaceholders.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      insertPlaceholderAtCursor(`{{${item.name}}}`);
                      setShowSmartTagsSheet(false);
                    }}
                    className="min-h-[52px] flex items-center justify-between p-2.5 bg-[var(--bg-input)]/50 hover:bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                        {getPlaceholderIcon(item.name)}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[var(--text-primary)] block truncate">
                          {`{{${item.name.toUpperCase()}}}`}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)] truncate block">
                          {item.value || 'Tap to insert into prompt'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setTagNameInput(item.name);
                          setTagValueInput(item.value);
                          setSmartTagsSheetMode('FORM');
                        }}
                        aria-label={`Edit ${item.name}`}
                        className="h-9 w-9 text-[var(--text-secondary)] hover:text-[#2563EB] hover:bg-[#2563EB]/10 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlaceholder(item)}
                        aria-label={`Delete ${item.name}`}
                        className="h-9 w-9 text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!tagNameInput.trim()) return;
                  const cleanKey = tagNameInput.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
                  handleSavePlaceholder(cleanKey, tagValueInput.trim());
                  setTagNameInput('');
                  setTagValueInput('');
                  setSmartTagsSheetMode('LIST');
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--text-secondary)] uppercase">Tag Name</label>
                  <input
                    type="text"
                    value={tagNameInput}
                    onChange={(e) => setTagNameInput(e.target.value)}
                    placeholder="e.g. link"
                    className="w-full min-h-[44px] text-base md:text-sm bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl px-3.5 py-2.5 outline-none focus:border-[#2563EB]"
                    autoFocus
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--text-secondary)] uppercase">Default Value (Optional)</label>
                  <input
                    type="text"
                    value={tagValueInput}
                    onChange={(e) => setTagValueInput(e.target.value)}
                    placeholder="e.g. https://omnisyncapp.com"
                    className="w-full min-h-[44px] text-base md:text-sm bg-[var(--bg-input)] border border-[var(--border-color)] text-[var(--text-primary)] rounded-xl px-3.5 py-2.5 outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSmartTagsSheetMode('LIST');
                      setEditingId(null);
                    }}
                    className="min-h-[44px] px-4 py-2 bg-[var(--bg-input)] text-[var(--text-secondary)] rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!tagNameInput.trim()}
                    className="min-h-[44px] px-5 py-2 bg-[#2563EB] hover:bg-blue-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Save Tag
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Universal AI Persona & Niche Setup Wizard */}
      <OnboardingModal
        isOpen={showPersonaModal}
        onClose={() => setShowPersonaModal(false)}
        onSaved={(newCtx, newName) => {
          setCurrentUser((prev) => (prev ? { ...prev, brandContext: newCtx, name: newName || prev.name } : null));
          toast.success('Brand Voice & Niche updated! Single Post Composer is now tuned to this voice.');
        }}
        initialBrandContext={currentUser?.brandContext || ''}
        initialName={currentUser?.name || ''}
      />
    </div>
  );
}