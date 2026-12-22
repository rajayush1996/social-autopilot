import { formatDateTimeFriendly } from './date.ts';
import { diagnosePost } from './recommendationEngine.ts';
import type { Post, SocialAccount, User } from '@/lib/api';

export interface NovaReplyResult {
  content: string;
  action?: {
    label: string;
    href: string;
  };
}

const OFF_TOPIC_PATTERNS: ReadonlyArray<RegExp> = [
  /\b(price list|on[- ]?road price|ex[- ]?showroom|car|cars|bike|scooter|suv|sedan|iphone|samsung|laptop)\b/i,
  /\b(write code|python|javascript|typescript|bug in code|react component|sql query)\b/i,
  /\b(calculate|solve equation|weather|forecast|recipe|cricket score|movie recommendation|capital of|flight|hotel booking)\b/i,
];

const WORKSPACE_INTENT_KEYWORDS: ReadonlyArray<string> = [
  'post',
  'queue',
  'schedule',
  'scheduled',
  'autopilot',
  'auto-pilot',
  'draft',
  'caption',
  'hook',
  'idea',
  'linkedin',
  'instagram',
  'facebook',
  'twitter',
  'reach',
  'impression',
  'engagement',
  'analytics',
  'heatmap',
  'brand',
  'voice',
  'niche',
  'tone',
  'channel',
  'account',
  'connect',
  'time',
  'timing',
  'peak',
  'audit',
  'autopsy',
  'diagnosis',
  'lead',
  'omnibrain',
  'omnisync',
  'credit',
];

export function isOffTopicNovaQuery(query: string): boolean {
  const clean = String(query || '').trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();

  const hasWorkspaceIntent = WORKSPACE_INTENT_KEYWORDS.some((kw) => lower.includes(kw));
  if (OFF_TOPIC_PATTERNS.some((rx) => rx.test(clean)) && !hasWorkspaceIntent) {
    return true;
  }

  // Catch general factual lookups (e.g. "give me...", "what is...", "who is...") unrelated to social workspace
  const looksLikeExternalLookup = /^(give me|what is|who is|where is|price of|list of|tell me about)\b/i.test(clean);
  if (looksLikeExternalLookup && !hasWorkspaceIntent) {
    return true;
  }

  return false;
}

export function generateNovaCopilotReply({
  query,
  user,
  posts,
  accounts,
  selectedPlatform = 'LINKEDIN',
  peakSlots,
}: {
  query: string;
  user: User | null;
  posts: Post[];
  accounts: SocialAccount[];
  selectedPlatform?: string;
  peakSlots?: { activePrimeWindow?: { message?: string; timeFormatted?: string } };
}): NovaReplyResult {
  const trimmed = String(query || '').trim();
  const lower = trimmed.toLowerCase();

  const safePosts = Array.isArray(posts) ? posts : [];
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const scheduledPosts = safePosts.filter((p) => p?.status === 'SCHEDULED');
  const publishedPosts = safePosts.filter((p) => p?.status === 'PUBLISHED');
  const activeAccounts = safeAccounts.filter((a) => a?.isActive !== false);
  const allowedPlatforms =
    (user as (User & { allowedPlatforms?: string[] }) | null)?.allowedPlatforms || ['LINKEDIN'];

  // 1. STRICT SECURITY & PRIVACY GUARD
  if (
    lower.includes('other user') ||
    lower.includes('other account') ||
    lower.includes('another user') ||
    lower.includes('someone else') ||
    lower.includes('kisi aur') ||
    lower.includes('dusre user') ||
    lower.includes('dusra account') ||
    lower.includes('all users') ||
    lower.includes('other people') ||
    lower.includes('admin pass') ||
    lower.includes('database dump')
  ) {
    return {
      content: `🔒 **Account Privacy & Protection:**\n\nI only access your own workspace (\`${user?.email || 'your account'}\`). I cannot inspect any other user's social channels or content.`,
    };
  }

  // 2. OFF-TOPIC / EXTERNAL LOOKUP GUARD (Never pretend workspace telemetry answered external questions!)
  if (isOffTopicNovaQuery(trimmed)) {
    return {
      content: `🎯 **Social Workspace Assistant Only:**\n\nI'm **Nova**, built for your OmniSync social pipeline (post ideas, queue health, peak timings, and analytics) — I can't look up external prices, web data, or general trivia.\n\nIf you want to create social content around *"${trimmed.slice(0, 60)}"*, tap below to draft a post in Composer — or ask about your queue, best posting times, or brand voice.`,
      action: {
        label: `Draft Post About This in Composer`,
        href: `/composer?platform=${selectedPlatform}&prompt=${encodeURIComponent(trimmed)}`,
      },
    };
  }

  // 3. AI POST DRAFT DISPATCH
  if (
    lower.includes('draft a post') ||
    lower.includes('write a post') ||
    lower.includes('generate post') ||
    lower.includes('post likh do') ||
    lower.includes('post bana do') ||
    lower.includes('write post') ||
    lower.includes('write caption')
  ) {
    const availableCredits = user?.aiCredits ?? 15;
    if (availableCredits <= 0) {
      return {
        content: `⚡ **AI Generation Credit Cap Reached:**\n\nYou have **0 AI Credits** remaining on your **${user?.plan || 'Free'} Plan**. Queue audits, peak windows, and analytics remain free.`,
        action: { label: 'View Plan & Credits', href: '/profile' },
      };
    }
    const plat = selectedPlatform || 'LINKEDIN';
    return {
      content: `✍️ **Ready to Draft for ${plat}:**\n\nYou have **${availableCredits} AI Credits** available. Open Composer to generate tailored copy, hooks, and visuals for **${plat}**.`,
      action: {
        label: `Draft on ${plat} in Composer`,
        href: `/composer?platform=${plat}&prompt=${encodeURIComponent(trimmed)}`,
      },
    };
  }

  // 4. ACCOUNTS & CHANNELS
  if (
    lower.includes('connect') ||
    lower.includes('link account') ||
    lower.includes('disconnect') ||
    lower.includes('active channel') ||
    lower.includes('channels')
  ) {
    return {
      content: `🔗 **Channel Connection Status:**\n\nYou have **${activeAccounts.length} of ${allowedPlatforms.length} allowed channels** connected.\n\n* **Connected:** ${activeAccounts.map((a) => a.platform).join(', ') || 'None linked yet'}\n* **Enabled on Plan:** ${allowedPlatforms.join(', ')}`,
      action: { label: 'Manage Channels', href: '/accounts' },
    };
  }

  // 5. BRAND VOICE & NICHE QUESTIONS
  if (lower.includes('brand') || lower.includes('voice') || lower.includes('niche')) {
    const hasBrand = Boolean(user?.brandContext && user.brandContext.trim());
    return {
      content: hasBrand
        ? `🧭 **Brand Voice Profile Active:**\n\nYour current brand voice context is active across Composer and Auto-Pilot:\n*"${user!.brandContext!.slice(0, 140)}${user!.brandContext!.length > 140 ? '...' : ''}"*\n\nYou can edit your persona, niche, or custom voice anytime in Brand & Settings.`
        : `🧭 **Brand Voice Not Set Yet:**\n\nSetting your **Brand Voice & Niche** ensures generated posts sound like you instead of generic templates.`,
      action: { label: hasBrand ? 'Edit Brand Voice' : 'Set Up Brand Voice', href: '/settings' },
    };
  }

  // 6. ANALYTICS & HEATMAP
  if (lower.includes('heatmap') || lower.includes('chart') || lower.includes('velocity curve')) {
    return {
      content: `📊 **Growth Velocity & Heatmap Telemetry:**\n\nYour 7-day cadence and hourly audience heatmap are live in Analytics for **${selectedPlatform}**.`,
      action: { label: 'Open Analytics', href: '/analytics' },
    };
  }

  // 7. QUEUE / SCHEDULE STATUS
  if (
    lower.includes('queue') ||
    lower.includes('scheduled') ||
    lower.includes('pipeline') ||
    lower.includes('kya post') ||
    lower.includes('upcoming')
  ) {
    if (scheduledPosts.length === 0) {
      return {
        content: `⚠️ **Queue Status Alert:** You currently have **0 posts scheduled** in your upcoming queue.\n\nGenerate 2–3 fresh drafts or enable an Auto-Pilot rule so your channels stay consistent.`,
        action: { label: 'Create AI Draft in Composer', href: '/composer' },
      };
    }
    const nextPost = scheduledPosts[0];
    const nextTime = nextPost.scheduledAt ? formatDateTimeFriendly(nextPost.scheduledAt) : 'Soon';
    const nextPlat = nextPost.targetPlatforms?.[0] || selectedPlatform;
    return {
      content: `📊 **Content Queue Overview:** You have **${scheduledPosts.length} post${scheduledPosts.length > 1 ? 's' : ''} scheduled**.\n\n* **Next Dispatch:** ${nextTime}\n* **Target Channel:** ${nextPlat}\n* **Preview:** "${nextPost.content.slice(0, 75)}..."`,
      action: { label: 'View Post Queue', href: '/posts' },
    };
  }

  // 8. BEST TIME / PEAK WINDOW
  if (
    lower.includes('time') ||
    lower.includes('peak') ||
    lower.includes('timing') ||
    lower.includes('kab post') ||
    lower.includes('window') ||
    lower.includes('best')
  ) {
    const plat = selectedPlatform || 'LINKEDIN';
    const primeMsg = peakSlots?.activePrimeWindow?.message;
    const primeTime =
      peakSlots?.activePrimeWindow?.timeFormatted ||
      (plat === 'INSTAGRAM' ? '8:00 PM' : plat === 'X' ? '1:15 PM' : '10:30 AM');
    return {
      content: `🕒 **Audience Peak Window (${plat}):**\n\nYour strongest engagement window is **${primeTime}**.\n\n* ${primeMsg || `Based on platform behavior and your ${publishedPosts.length} published posts, posting right before this window maximizes early feed velocity.`}`,
      action: { label: `Schedule for ${primeTime}`, href: `/composer?scheduleTime=peak&platform=${plat}` },
    };
  }

  // 9. HOOK / TOPIC IDEAS
  if (
    lower.includes('idea') ||
    lower.includes('suggest') ||
    lower.includes('topic') ||
    lower.includes('hook') ||
    lower.includes('kya likhu')
  ) {
    const plat = selectedPlatform || 'LINKEDIN';
    if (plat === 'X') {
      return {
        content: `🔥 **Top 3 High-Velocity Hooks for X:**\n\n1. *"Most creators think they need more followers. What they actually need is a clear offer."*\n2. *"How we cut manual social scheduling down to 15 minutes a week:"*\n3. *"One thing top tech accounts do differently in replies:"*`,
        action: { label: 'Draft Thread on X', href: '/composer?platform=X' },
      };
    }
    if (plat === 'INSTAGRAM') {
      return {
        content: `📸 **Top 3 Viral Hooks for Instagram:**\n\n1. *"Drop your question below and I'll send you our step-by-step checklist."*\n2. *"3 workflow habits that saved us 6 hours this week:"*\n3. *"Before vs after simplifying our publishing setup:"*`,
        action: { label: 'Draft Post on Instagram', href: '/composer?platform=INSTAGRAM' },
      };
    }
    return {
      content: `💡 **Top 3 Authentic B2B Hooks for LinkedIn:**\n\n1. *"The mistake that quietly killed reach on our first 10 posts (and what fixed it):"*\n2. *"Why we keep links in the first comment instead of the main post body:"*\n3. *"3 lessons learned building and automating our content pipeline:"*`,
      action: { label: 'Draft Hook #1 in Composer', href: '/composer?hook=The%20mistake%20that%20quietly%20killed%20reach%20on%20our%20first%2010%20posts' },
    };
  }

  // 10. PERFORMANCE AUDIT
  if (
    lower.includes('audit') ||
    lower.includes('performance') ||
    lower.includes('growth') ||
    lower.includes('analytics') ||
    lower.includes('kaisa chal')
  ) {
    const failCount = safePosts.filter((p) => p?.status === 'FAILED').length;
    const total = publishedPosts.length;
    const successRate = total > 0 ? Math.round(((total - failCount) / total) * 100) : 100;
    return {
      content: `📈 **Channel Performance Summary:**\n\n* **Published Posts:** ${total}\n* **Scheduled in Queue:** ${scheduledPosts.length}\n* **Delivery Reliability:** ${successRate}%\n* **Connected Channels:** ${activeAccounts.length} of ${allowedPlatforms.length} allowed\n* **AI Credits Left:** ${user?.aiCredits ?? 15}`,
      action: { label: 'Open Post Queue', href: '/posts' },
    };
  }

  // 11. LAST POST AUTOPSY
  if (
    lower.includes('last post') ||
    lower.includes('pichla post') ||
    lower.includes('reach kyu') ||
    lower.includes('why reach') ||
    lower.includes('impression kyu') ||
    lower.includes('autopsy') ||
    lower.includes('diagnosis') ||
    lower.includes('review post') ||
    lower.includes('post analysis') ||
    lower.includes('post kaisa tha')
  ) {
    if (publishedPosts.length === 0) {
      return {
        content: `🔬 **Post Diagnosis:**\n\nNo published posts found yet. Once you publish your first post, I can analyze its hook strength and reach bottlenecks here.`,
        action: { label: 'Create First Post', href: '/composer' },
      };
    }
    const sorted = [...publishedPosts].sort((a, b) => {
      const timeA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const timeB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return timeB - timeA;
    });
    const report = diagnosePost(sorted[0]);
    return {
      content: `🔬 **Last Post Diagnosis:**\n\n* **Post:** "${report.snippet.slice(0, 60)}..."\n* **Platform:** ${report.platform}\n* **Score:** **${report.overallScore}/100** (${report.verdictLabel})\n\n⚠️ **Bottleneck:** ${report.reachBottleneck.description}\n✨ **Suggested Hook:** "${report.improvedHook}"`,
      action: {
        label: 'Apply Hook in Composer',
        href: `/composer?hook=${encodeURIComponent(report.improvedHook)}`,
      },
    };
  }

  // 12. SOCIAL WORKSPACE FALLBACK
  return {
    content: `✨ **Workspace Status & Next Steps:**\n\n* **Scheduled Queue:** ${scheduledPosts.length} post${scheduledPosts.length === 1 ? '' : 's'} queued · **Published:** ${publishedPosts.length}\n* **Brand Voice:** ${user?.brandContext?.trim() ? 'Configured' : 'Not configured yet'}\n* **Connected Channels:** ${activeAccounts.map((a) => a.platform).join(', ') || 'None linked yet'}\n\nAsk me things like *"How is my queue health?"*, *"Give me 3 LinkedIn hooks"*, *"Best time to post"*, or *"Edit my brand voice"*.`,
    action: { label: 'Open Post Composer', href: '/composer' },
  };
}
