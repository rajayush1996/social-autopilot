export interface BrandOptionPersona {
  id: string;
  label: string;
  icon: string;
  desc: string;
}

export interface BrandOptionNiche {
  id: string;
  label: string;
  icon: string;
  defaultSnippet: string;
}

export interface BrandOptionIntent {
  id: string;
  label: string;
  icon: string;
  desc: string;
}

export const PERSONAS: BrandOptionPersona[] = [
  { id: 'FOUNDER', label: 'Founder / Builder', icon: '👨‍💻', desc: 'Building software, startups, or digital products' },
  { id: 'CREATOR', label: 'Content Creator', icon: '🎨', desc: 'Growing an audience & sharing ideas' },
  { id: 'SPIRITUAL', label: 'Spiritual / Mindfulness Guide', icon: '🧘', desc: 'Sharing inner peace, meditation & sacred wisdom' },
  { id: 'FITNESS', label: 'Fitness & Wellness Coach', icon: '⚡', desc: 'Workouts, healthy habits & physical vitality' },
  { id: 'BUSINESS', label: 'Agency / Business Brand', icon: '💼', desc: 'B2B services, client growth & enterprise scale' },
  { id: 'PROFESSIONAL', label: 'Industry Thought Leader', icon: '👔', desc: 'Strategic insights, leadership & career advice' },
];

export const NICHES: BrandOptionNiche[] = [
  { id: 'TECH_SAAS', label: 'Tech & SaaS', icon: '🚀', defaultSnippet: 'SaaS automation workflows, tech innovations, developer tools, and product growth.' },
  { id: 'SPIRITUAL', label: 'Spiritual & Mindfulness', icon: '🕉️', defaultSnippet: 'Daily spiritual reflections, sacred mantra insights, meditation, and inner peace grounding.' },
  { id: 'FITNESS', label: 'Health & Fitness', icon: '⚡', defaultSnippet: 'Daily workout discipline, fitness habits, nutrition, and mental resilience.' },
  { id: 'BUSINESS', label: 'Business & Startups', icon: '💼', defaultSnippet: 'Business growth, founder lessons, customer problem-solving, and market strategies.' },
  { id: 'EDUCATION', label: 'Education & Career', icon: '📚', defaultSnippet: 'Career roadmaps, professional skill development, practical advice, and interview frameworks.' },
  { id: 'DESIGN', label: 'Design & Creative', icon: '🎨', defaultSnippet: 'UI/UX design, visual storytelling, creative aesthetics, and design thinking principles.' },
  { id: 'COMMERCE', label: 'E-Commerce & Retail', icon: '🛍️', defaultSnippet: 'D2C brand building, customer experience, product launches, and retail trends.' },
  { id: 'CUSTOM', label: 'Custom Field', icon: '✍️', defaultSnippet: 'Specialized niche insights and community-focused value.' },
];

export const INTENTS: BrandOptionIntent[] = [
  { id: 'VIRAL', label: 'High Virality & Growth', icon: '📈', desc: 'Scroll-stopping hooks, relatable hot takes, and comment engagement' },
  { id: 'AUTHORITY', label: 'Deep Authority & Teardowns', icon: '🎯', desc: 'Forensic breakdowns, metrics, frameworks, and actionable case studies' },
  { id: 'INSPIRATIONAL', label: 'Mindful & Heartfelt Reflection', icon: '🙏', desc: 'Soulful wisdom, peace, gratitude, and transformational inspiration' },
  { id: 'ACTIONABLE', label: 'Actionable Step-by-Step Guides', icon: '💡', desc: 'Practical checklists, how-to blueprints, and implementation tips' },
];

export function buildBrandVoiceNarrative(personaId: string, nicheId: string, intentId: string, brandName: string): string {
  const niche = NICHES.find((n) => n.id === nicheId) || NICHES[0];
  const intent = INTENTS.find((i) => i.id === intentId) || INTENTS[0];
  const nameLabel = brandName.trim() ? `For "${brandName.trim()}": ` : '';

  if (nicheId === 'SPIRITUAL') {
    return `${nameLabel}Heartfelt spiritual reflections, sacred mantras, meditation wisdom, and inner peace grounding. We connect seekers with tranquility and resilience amidst the chaos of daily life. Tone is warm, reverent, peaceful, and universally inspiring.`;
  }
  if (nicheId === 'FITNESS') {
    return `${nameLabel}Actionable fitness routines, daily habit discipline, nutrition principles, and mental toughness. We empower health enthusiasts to stay consistent and energized. Tone is high-energy, motivating, and practical.`;
  }
  if (nicheId === 'TECH_SAAS') {
    return `${nameLabel}Modern software workflows, developer productivity, product teardowns, and engineering best practices. We help tech builders eliminate bottlenecks and build high-scale solutions. Tone is authoritative, insightful, and clear.`;
  }
  if (nicheId === 'BUSINESS') {
    return `${nameLabel}Real-world business strategies, founder playbooks, customer friction solving, and sustainable revenue growth. Tone is strategic, data-driven, and actionable.`;
  }

  return `${nameLabel}${niche.defaultSnippet} Focused on ${intent.desc.toLowerCase()}. Tone is authentic, high-signal, and value-packed.`;
}

/**
 * Infer initial Persona, Niche, and Intent chip selections from saved brandContext text
 * without overwriting manual customizations.
 */
export function inferBrandSelectionsFromContext(text?: string | null): {
  personaId: string;
  nicheId: string;
  intentId: string;
} {
  const ctx = String(text || '').trim();
  if (!ctx) {
    return { personaId: 'FOUNDER', nicheId: 'TECH_SAAS', intentId: 'VIRAL' };
  }

  let personaId = 'FOUNDER';
  let nicheId = 'TECH_SAAS';
  let intentId = 'VIRAL';

  if (/\b(shiva|mahadev|spiritual|om|mantra|peace|meditat\w*|mindful\w*)\b/i.test(ctx)) {
    nicheId = 'SPIRITUAL';
    personaId = 'SPIRITUAL';
    intentId = 'INSPIRATIONAL';
  } else if (/\b(fitness|workout|gym|health|nutrition)\b/i.test(ctx)) {
    nicheId = 'FITNESS';
    personaId = 'FITNESS';
    intentId = 'ACTIONABLE';
  } else if (/\b(e-commerce|ecommerce|d2c|retail)\b/i.test(ctx)) {
    nicheId = 'COMMERCE';
    personaId = 'BUSINESS';
  } else if (/\b(ui\/ux|visual storytelling|creative aesthetics)\b/i.test(ctx)) {
    nicheId = 'DESIGN';
    personaId = 'CREATOR';
  } else if (/\b(career|education|interview|skill development)\b/i.test(ctx)) {
    nicheId = 'EDUCATION';
    personaId = 'PROFESSIONAL';
    intentId = 'ACTIONABLE';
  } else if (/\b(revenue growth|founder playbooks|business strategies|agency|enterprise)\b/i.test(ctx)) {
    nicheId = 'BUSINESS';
    personaId = 'BUSINESS';
    intentId = 'AUTHORITY';
  } else if (/\b(saas|software|tech|developer|code)\b/i.test(ctx)) {
    nicheId = 'TECH_SAAS';
    personaId = 'FOUNDER';
    intentId = 'AUTHORITY';
  } else {
    nicheId = 'CUSTOM';
  }

  return { personaId, nicheId, intentId };
}

/**
 * Update or prepend the "For \"<Brand>\": " prefix cleanly without erasing custom voice copy.
 */
export function updateBrandNameInNarrative(currentText: string, newBrandName: string): string {
  const cleanName = newBrandName.trim();
  const stripped = String(currentText || '').replace(/^For\s+"[^"]*":\s*/i, '').trimStart();
  if (!stripped) return '';
  return cleanName ? `For "${cleanName}": ${stripped}` : stripped;
}
