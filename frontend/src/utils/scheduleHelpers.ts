import type { Post } from '@/lib/api';
import type { ImageAspectRatio } from '@/constants/platforms';

export type ImageEngineChoice = 'AUTO' | 'FLUX' | 'BRANDED_CARD';

export interface ScheduleStyleConfig {
  formatStyle: string;
  contentLength: string;
  emojiDensity: string;
  hashtagCount: string;
}

export interface ScheduleImageConfig {
  engine: ImageEngineChoice;
  visualStyle: string;
  aspectRatio: ImageAspectRatio;
  customVisualPrompt: string;
  renderTypography: boolean;
}

export const IMAGE_ENGINE_OPTIONS: ReadonlyArray<{
  id: ImageEngineChoice;
  label: string;
  badge: string;
  hint: string;
}> = [
  {
    id: 'AUTO',
    label: 'Auto From Topic / Docs',
    badge: 'Recommended',
    hint: 'Automatically designs images directly from your Topic Instructions or uploaded Docs Journey.',
  },
  {
    id: 'FLUX',
    label: 'Rich AI Artwork',
    badge: '3D & Editorial',
    hint: 'Generates custom 3D or editorial visuals inspired by your post topic or uploaded docs.',
  },
  {
    id: 'BRANDED_CARD',
    label: 'Clean Quote / Hook Card',
    badge: 'Text Card',
    hint: 'Crisp branded graphic card displaying your post hook headline and brand watermark.',
  },
];

export const IMAGE_STYLE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  promptHint: string;
}> = [
  { id: '3D_SAAS', label: '3D SaaS Dark', promptHint: 'Isometric 3D UI product render with cobalt lighting' },
  { id: 'MINIMAL_LIGHT', label: 'Minimal Clean Light', promptHint: 'Bright minimalist desk & clean editorial composition' },
  { id: 'STUDIO_DARK', label: 'Studio Dark Code', promptHint: 'High-contrast dark mode workspace & geometric grid' },
  { id: 'EDITORIAL_PORTRAIT', label: 'Editorial Studio', promptHint: 'Warm architectural documentary lighting & shallow depth' },
];

export const IMAGE_ASPECT_OPTIONS: ReadonlyArray<{
  id: ImageAspectRatio;
  label: string;
}> = [
  { id: '1:1', label: '1:1 Square' },
  { id: '16:9', label: '16:9 Wide' },
  { id: '4:5', label: '4:5 Portrait' },
];

export function resolveInitialStyleConfig(
  raw?: Partial<ScheduleStyleConfig> | null
): ScheduleStyleConfig {
  return {
    formatStyle: raw?.formatStyle || 'DYNAMIC_AUTO',
    contentLength: raw?.contentLength || 'BALANCED',
    emojiDensity: raw?.emojiDensity || 'LOW',
    hashtagCount: raw?.hashtagCount || 'NONE',
  };
}

export function resolveInitialImageConfig(
  raw?: Partial<ScheduleImageConfig> | null
): ScheduleImageConfig {
  const rawEngine = String(raw?.engine || 'AUTO').toUpperCase();
  const engine: ImageEngineChoice =
    rawEngine === 'FLUX' || rawEngine === 'BRANDED_CARD' ? rawEngine : 'AUTO';
  const rawRatio = raw?.aspectRatio;
  const aspectRatio: ImageAspectRatio =
    rawRatio === '16:9' || rawRatio === '4:5'
      ? rawRatio
      : '1:1';

  return {
    engine,
    visualStyle: raw?.visualStyle || '3D_SAAS',
    aspectRatio,
    customVisualPrompt: typeof raw?.customVisualPrompt === 'string' ? raw.customVisualPrompt : '',
    renderTypography: raw?.renderTypography !== false,
  };
}

export function buildEffectiveVisualPrompt(
  campaignTopic: string,
  customVisualPrompt: string,
  visualStyleId: string
): string {
  const custom = customVisualPrompt.trim();
  if (custom) return custom;
  const cleanTopic = campaignTopic
    .replace(/[#*_`─]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
  if (cleanTopic.length >= 8) return cleanTopic;
  const preset = IMAGE_STYLE_PRESETS.find((p) => p.id === visualStyleId);
  return preset?.promptHint || 'Modern High-Scale SaaS Architecture & AI Automation';
}

/**
 * Find an existing scheduled post belonging specifically to the given AutomationSchedule name
 * so running one schedule never overwrites manual Composer posts or another schedule's post.
 */
export function findPendingPostForSchedule(
  posts: Array<Pick<Post, 'id' | 'status'> & { aiPrompt?: string | null }>,
  scheduleName: string
): (Pick<Post, 'id' | 'status'> & { aiPrompt?: string | null }) | undefined {
  const prefix = `Scheduled Dispatcher: ${scheduleName}`;
  return posts.find(
    (p) =>
      p.status === 'SCHEDULED' &&
      typeof p.aiPrompt === 'string' &&
      (p.aiPrompt === prefix || p.aiPrompt.startsWith(`${prefix} -`) || p.aiPrompt.startsWith(`${prefix} `))
  );
}
