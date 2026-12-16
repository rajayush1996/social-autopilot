import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_COMPOSER_PLATFORMS, type PlatformId } from '@/config/platforms';
import { ALL_PLATFORMS } from '@/constants/platforms';
import { STORAGE_KEYS, COMPOSER_DEFAULTS } from '@/config/constants';

export type PlatformKey = PlatformId;

export interface ComposerState {
  selectedPlatforms: PlatformKey[];
  topic: string;
  tone: string;
  inputSource: 'PROMPT' | 'URL';
  articleUrl: string;
  emojiDensity: string;
  hashtagCount: string;
  formatStyle: string;
  contentLength: string;
  generatedDrafts: Record<string, string>;
  composerMode: 'SINGLE' | 'RECURRING';
}

const STORAGE_KEY = STORAGE_KEYS.COMPOSER_STATE;

const LEGACY_EMOJI_MAP: Record<string, string> = {
  NONE: 'MINIMAL',
  LOW: 'MINIMAL',
  MEDIUM: 'BALANCED',
  HIGH: 'EXPRESSIVE',
};

const LEGACY_HASHTAG_MAP: Record<string, string> = {
  FEW: 'FOCUSED',
  MODERATE: 'FOCUSED',
  RICH: 'MAX_REACH',
  HEAVY: 'MAX_REACH',
};

const LEGACY_FORMAT_MAP: Record<string, string> = {
  SINGLE: 'PARAGRAPHS',
  STANDARD: 'PARAGRAPHS',
};

const normalizeEnum = (val: string | undefined, map: Record<string, string>, fallback: string): string => {
  if (!val) return fallback;
  const upper = val.toUpperCase();
  return map[upper] || upper;
};

const loadPersistedState = (): Partial<ComposerState> => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Failed to parse persisted composer state:', e);
  }
  return {};
};

const initialPersisted = loadPersistedState();

const sanitizeInitialPlatforms = (persisted?: PlatformKey[]): PlatformKey[] => {
  if (!Array.isArray(persisted) || persisted.length === 0) return DEFAULT_COMPOSER_PLATFORMS;
  const valid = persisted.filter((p) => ALL_PLATFORMS.includes(p));
  return valid.length > 0 ? valid : DEFAULT_COMPOSER_PLATFORMS;
};

const initialState: ComposerState = {
  selectedPlatforms: sanitizeInitialPlatforms(initialPersisted.selectedPlatforms),
  topic: initialPersisted.topic || '',
  tone: initialPersisted.tone || COMPOSER_DEFAULTS.TONE,
  inputSource: initialPersisted.inputSource || COMPOSER_DEFAULTS.INPUT_SOURCE,
  articleUrl: initialPersisted.articleUrl || '',
  emojiDensity: normalizeEnum(initialPersisted.emojiDensity, LEGACY_EMOJI_MAP, COMPOSER_DEFAULTS.EMOJI_DENSITY),
  hashtagCount: normalizeEnum(initialPersisted.hashtagCount, LEGACY_HASHTAG_MAP, COMPOSER_DEFAULTS.HASHTAG_COUNT),
  formatStyle: normalizeEnum(initialPersisted.formatStyle, LEGACY_FORMAT_MAP, COMPOSER_DEFAULTS.FORMAT_STYLE),
  contentLength: initialPersisted.contentLength || COMPOSER_DEFAULTS.CONTENT_LENGTH,
  generatedDrafts: initialPersisted.generatedDrafts || {},
  composerMode: initialPersisted.composerMode || COMPOSER_DEFAULTS.MODE,
};

const saveToLocalStorage = (state: ComposerState) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Failed to persist composer state:', e);
  }
};

export const composerSlice = createSlice({
  name: 'composer',
  initialState,
  reducers: {
    setSelectedPlatforms: (state, action: PayloadAction<PlatformKey[]>) => {
      state.selectedPlatforms = action.payload;
      saveToLocalStorage(state);
    },
    togglePlatformAction: (state, action: PayloadAction<PlatformKey>) => {
      const p = action.payload;
      if (state.selectedPlatforms.includes(p)) {
        state.selectedPlatforms = state.selectedPlatforms.filter(item => item !== p);
      } else {
        state.selectedPlatforms.push(p);
      }
      saveToLocalStorage(state);
    },
    setTopicAction: (state, action: PayloadAction<string>) => {
      state.topic = action.payload;
      saveToLocalStorage(state);
    },
    setToneAction: (state, action: PayloadAction<string>) => {
      state.tone = action.payload;
      saveToLocalStorage(state);
    },
    setInputSourceAction: (state, action: PayloadAction<'PROMPT' | 'URL'>) => {
      state.inputSource = action.payload;
      saveToLocalStorage(state);
    },
    setArticleUrlAction: (state, action: PayloadAction<string>) => {
      state.articleUrl = action.payload;
      saveToLocalStorage(state);
    },
    setEmojiDensityAction: (state, action: PayloadAction<string>) => {
      state.emojiDensity = action.payload;
      saveToLocalStorage(state);
    },
    setHashtagCountAction: (state, action: PayloadAction<string>) => {
      state.hashtagCount = action.payload;
      saveToLocalStorage(state);
    },
    setFormatStyleAction: (state, action: PayloadAction<string>) => {
      state.formatStyle = action.payload;
      saveToLocalStorage(state);
    },
    setContentLengthAction: (state, action: PayloadAction<string>) => {
      state.contentLength = action.payload;
      saveToLocalStorage(state);
    },
    setDraftForPlatformAction: (state, action: PayloadAction<{ platform: PlatformKey; content: string }>) => {
      state.generatedDrafts[action.payload.platform] = action.payload.content;
      saveToLocalStorage(state);
    },
    setAllDraftsAction: (state, action: PayloadAction<Record<string, string>>) => {
      state.generatedDrafts = action.payload;
      saveToLocalStorage(state);
    },
    setComposerModeAction: (state, action: PayloadAction<'SINGLE' | 'RECURRING'>) => {
      state.composerMode = action.payload;
      saveToLocalStorage(state);
    },
    resetDraftsAndInputsAction: (state) => {
      state.topic = '';
      state.articleUrl = '';
      state.generatedDrafts = {};
      saveToLocalStorage(state);
    },
  },
});

export const {
  setSelectedPlatforms,
  togglePlatformAction,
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
} = composerSlice.actions;

export default composerSlice.reducer;
