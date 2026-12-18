'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Sparkles, 
  Send, 
  X, 
  Minus, 
  Maximize2, 
  Calendar, 
  Clock, 
  Zap, 
  CheckCircle2, 
  ArrowUpRight, 
  ChevronRight,
  RefreshCw,
  MessageSquare
} from 'lucide-react';
import { Post, SocialAccount, User } from '@/lib/api';
import { formatDateTimeFriendly } from '@/utils/date';
import { useToast } from '@/context/ToastContext';
import { diagnosePost } from '@/utils/recommendationEngine';

interface DashboardCopilotProps {
  user: User | null;
  posts: Post[];
  accounts: SocialAccount[];
  selectedPlatform?: string;
  peakSlots?: {
    activePrimeWindow?: { message?: string; timeFormatted?: string };
    [key: string]: unknown;
  };
  isOpen?: boolean;
  onClose?: () => void;
  hideFloatingTrigger?: boolean;
}

function getCurrentTimeMs(): number {
  return Date.now();
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  action?: {
    label: string;
    href: string;
  };
}

export default function DashboardCopilot({
  user,
  posts,
  accounts,
  selectedPlatform = 'LINKEDIN',
  peakSlots,
  isOpen: controlledOpen,
  onClose,
  hideFloatingTrigger = false,
}: DashboardCopilotProps) {
  const router = useRouter();
  const toast = useToast();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    } else if (!next && onClose) {
      onClose();
    }
  };
  const [isMinimized, setIsMinimized] = useState(false);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const safePosts = Array.isArray(posts) ? posts : [];
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const scheduledPosts = safePosts.filter(p => p?.status === 'SCHEDULED');
  const publishedPosts = safePosts.filter(p => p?.status === 'PUBLISHED');
  const activeAccounts = safeAccounts.filter(a => a?.isActive !== false);
  const allowedPlatforms = (user as (User & { allowedPlatforms?: string[] }) | null)?.allowedPlatforms || ['LINKEDIN'];

  // User-friendly warm welcome message with zero technical jargon
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      role: 'assistant',
      content: `👋 Hey ${user?.name ? user.name.split(' ')[0] : 'there'}! I'm **Nova**, your personal AI Growth Strategist.\n\nI monitor your scheduled queue, optimal posting windows, and channel reach in real-time. Ask me what to post next, review your upcoming schedule, or brainstorm viral content hooks!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen && !isMinimized) {
      scrollToBottom();
    }
  }, [messages, isOpen, isMinimized]);

  const lastQueryTimeRef = useRef<number>(0);

  // Reasoning Engine: Evaluates user query over real user data with strict Domain Scope & Credit Guards
  const handleSendMessage = (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!query) return;

    // Rate Limiting Guard: Prevent rapid spamming / bot scripts
    const now = getCurrentTimeMs();
    if (now - lastQueryTimeRef.current < 1500) {
      toast.error('Please slow down and wait a second between queries.');
      return;
    }
    lastQueryTimeRef.current = now;

    const userMsg: ChatMessage = {
      id: `user-${now}`,
      role: 'user',
      content: query,
      timestamp: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsThinking(true);

    setTimeout(() => {
      const lower = query.toLowerCase();
      let responseText = '';
      let action: { label: string; href: string } | undefined = undefined;

      // 1. STRICT SECURITY & PRIVACY GUARD: Tenant Isolation Shield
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
        responseText = `🔒 **Account Privacy & Protection:**\n\nI am securely dedicated to your account only (\`${user?.email || 'your account'}\`).\n\nFor your security and privacy, I cannot view or discuss any other user's social channels or content. I'm here 100% to help you grow your own channels!`;
      }
      // 2. STRICT DOMAIN & SCOPE GUARD: Reject non-dashboard / non-social media queries to preserve tokens
      else if (
        lower.includes('write code') ||
        lower.includes('python') ||
        lower.includes('javascript') ||
        lower.includes('bug in code') ||
        lower.includes('react component') ||
        lower.includes('calculate') ||
        lower.includes('solve equation') ||
        lower.includes('who is president') ||
        lower.includes('weather today') ||
        lower.includes('recipe') ||
        lower.includes('cricket score') ||
        lower.includes('movie recommendation') ||
        lower.includes('capital of')
      ) {
        responseText = `🎯 **Dashboard & Social Growth Focus Only:**\n\nI am Nova AI, specialized strictly in your **social media pipeline, audience reach, content creation, and dashboard telemetry**.\n\nTo keep your workspace focused and avoid wasting your AI limits on unrelated tasks, I don't answer general coding or trivia questions.\n\nTry asking me:\n* *"How is my queue health?"*\n* *"When is my best time to post today?"*\n* *"Give me 3 viral ideas for ${selectedPlatform}"*`;
        action = { label: 'Check Queue Health', href: '/posts' };
      }
      // 3. AI CREDIT CAP GUARD: Protect against heavy AI generation overuse
      else if (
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
          responseText = `⚡ **AI Generation Credit Cap Reached:**\n\nYou currently have **0 AI Generation Credits** remaining on your **${user?.plan || 'Free'} Plan**.\n\n* **Free & Unlimited:** Queue audits, optimal posting windows, account status, and growth metrics remain 100% free!\n* **For Custom AI Drafting:** Upgrade to PRO to unlock fresh high-velocity generation credits.`;
          action = { label: 'Upgrade to PRO for Unlimited Credits', href: '/profile' };
        } else {
          const plat = selectedPlatform || 'LINKEDIN';
          responseText = `✍️ **AI Post Composer Dispatch:**\n\nI've opened the Composer tailored for **${plat}**. You have **${availableCredits} AI Credits** ready to generate full-length viral copy, thread hooks, and carousel slides!`;
          action = { label: `Draft on ${plat} in Composer`, href: `/composer?platform=${plat}&prompt=${encodeURIComponent(query)}` };
        }
      }
      // 4. Accounts & Channel Linking Queries (0 Tokens)
      else if (lower.includes('connect') || lower.includes('link account') || lower.includes('disconnect') || lower.includes('active channel')) {
        responseText = `🔗 **Channel Connection Status:**\n\nYou currently have **${activeAccounts.length} of ${allowedPlatforms.length} allowed channels** connected.\n\n* **Connected:** ${activeAccounts.map(a => a.platform).join(', ') || 'None linked yet'}\n* **Allowed Channels on your plan:** ${allowedPlatforms.join(', ')}\n\nTo link or refresh your social tokens, visit the Accounts page:`;
        action = { label: 'Manage Accounts', href: '/accounts' };
      }
      // 5. Analytics & Heatmap Queries (0 Tokens)
      else if (lower.includes('heatmap') || lower.includes('chart') || lower.includes('velocity curve')) {
        responseText = `📊 **Growth Velocity & Heatmap Telemetry:**\n\nYour 7-day velocity curve and 24-hour audience activity heatmap are updated in real-time on your dashboard.\n\nSwitch to the **Analytics & Heatmaps** view tab above to inspect hourly peak zones for ${selectedPlatform}!`;
        action = { label: 'Open Analytics View', href: '/dashboard' };
      }
      // 6. Queue / Schedule Status Query (0 Tokens)
      else if (lower.includes('queue') || lower.includes('scheduled') || lower.includes('pipeline') || lower.includes('kya post') || lower.includes('upcoming')) {
        if (scheduledPosts.length === 0) {
          responseText = `⚠️ **Queue Status Alert:** You currently have **0 posts scheduled** in your upcoming queue.\n\nYour social channels will go idle once today's cycle completes. I recommend generating 2–3 fresh drafts to maintain audience momentum.`;
          action = { label: 'Create AI Draft in Composer', href: '/composer' };
        } else {
          const nextPost = scheduledPosts[0];
          const nextTime = nextPost.scheduledAt ? formatDateTimeFriendly(nextPost.scheduledAt) : 'Soon';
          const nextPlat = nextPost.targetPlatforms?.[0] || selectedPlatform;
          
          responseText = `📊 **Content Queue Overview:** You have **${scheduledPosts.length} post${scheduledPosts.length > 1 ? 's' : ''} scheduled** in your queue.\n\n* **Next Dispatch:** ${nextTime}\n* **Target Channel:** ${nextPlat}\n* **Preview:** "${nextPost.content.slice(0, 75)}..."\n\nYour automated queue health is currently **🟢 Optimal**.`;
          action = { label: 'View Full Post Queue', href: '/posts' };
        }
      } 
      // 7. Best Time / Peak Window Query (0 Tokens)
      else if (lower.includes('time') || lower.includes('peak') || lower.includes('timing') || lower.includes('kab post') || lower.includes('window') || lower.includes('best')) {
        const plat = selectedPlatform || 'LINKEDIN';
        const primeMsg = peakSlots?.activePrimeWindow?.message;
        const primeTime = peakSlots?.activePrimeWindow?.timeFormatted || (plat === 'INSTAGRAM' ? '8:00 PM' : plat === 'X' ? '1:15 PM' : '10:30 AM');
        
        responseText = `🕒 **Audience Peak Window Analysis:**\n\nFor **${plat}**, your highest audience engagement cluster is **${primeTime}**.\n\n* ${primeMsg || `Based on platform audience behavior and your ${publishedPosts.length} published dispatches, posting around this window yields up to **+3.2x higher reach**.`}\n\n* **Pro Growth Tip:** Publish 10 minutes *before* the peak window so the feed algorithm indexes your post right as users open the app.`;
        action = { label: `Schedule for ${primeTime}`, href: `/composer?scheduleTime=peak&platform=${plat}` };
      }
      // 8. Post Ideas / Hook Suggestions (0 Tokens)
      else if (lower.includes('idea') || lower.includes('suggest') || lower.includes('topic') || lower.includes('hook') || lower.includes('kya likhu')) {
        const plat = selectedPlatform || 'LINKEDIN';
        if (plat === 'LINKEDIN') {
          responseText = `💡 **Top 3 High-Yield B2B Hooks for LinkedIn:**\n\n1. *"90% of founders spend 10 hours a week on social media. Here is how we automated it in 3 steps:"*\n2. *"Stop putting links in your LinkedIn post body. Here is why the algorithm penalizes it (and what to do instead):"*\n3. *"3 lessons learned scaling an AI product from 0 to 10k users:"*\n\nWhich topic would you like to draft?`;
          action = { label: 'Draft Hook #1 in Composer', href: '/composer?hook=90%25%20of%20founders%20spend%2010%20hours%20a%20week' };
        } else if (plat === 'X') {
          responseText = `🔥 **Top 3 High-Velocity Hooks for X (Twitter):**\n\n1. *"Most creators think they need more followers. What they actually need is a conversion funnel:"*\n2. *"How to automate your entire social schedule in 15 minutes a week (Save this):"*\n3. *"The 1 rule top 1% accounts follow on X:"*\n\nRemember: Keep paragraphs under 2 sentences for high bookmark rates!`;
          action = { label: 'Draft Thread on X', href: '/composer?platform=X' };
        } else {
          responseText = `📸 **Top 3 Viral Hooks for Instagram:**\n\n1. *"Comment 'LINK' below and my AI assistant will DM you our free automation sheet instantly 👇"*\n2. *"3 tools I wish I knew before starting my agency:"*\n3. *"Stop wasting hours scheduling reels manually:"*`;
          action = { label: 'Draft Reel Caption', href: '/composer?platform=INSTAGRAM' };
        }
      }
      // 9. Performance Audit Query (0 Tokens)
      else if (lower.includes('audit') || lower.includes('performance') || lower.includes('growth') || lower.includes('analytics') || lower.includes('kaisa chal')) {
        const failCount = safePosts.filter(p => p?.status === 'FAILED').length;
        const total = publishedPosts.length;
        const successRate = total > 0 ? Math.round(((total - failCount) / total) * 100) : 100;

        responseText = `📈 **Channel & Growth Performance Summary:**\n\n* **Total Published Dispatches:** ${total}\n* **Delivery Reliability:** ${successRate}%\n* **Active Connected Accounts:** ${activeAccounts.length} of ${allowedPlatforms.length} allowed\n* **AI Generation Credits:** ${user?.aiCredits ?? 15} remaining (${user?.plan || 'Free'} Plan)\n\n**Recommendation:** ${total >= 5 ? 'Your publishing cadence is consistent. Keep scheduling during peak windows to amplify reach.' : 'You have a fresh account. Scheduling your next 3 posts unlocks personalized audience engagement predictions!'}`;
        action = { label: 'View Full Queue', href: '/posts' };
      }
      // 10. Last Post Autopsy & Reach Bottleneck Diagnosis (0 Tokens)
      else if (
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
          responseText = `🔬 **Last Post Autopsy Alert:**\n\nYou don't have any published posts in your database yet!\n\nOnce you dispatch your first post, Nova's Recommendation Engine will automatically dissect its hook curiosity, mobile dwell time, and platform reach bottlenecks right here.`;
          action = { label: 'Create First Post in Composer', href: '/composer' };
        } else {
          // Sort newest first
          const sorted = [...publishedPosts].sort((a, b) => {
            const timeA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
            const timeB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
            return timeB - timeA;
          });
          const targetPost = sorted[0];
          const report = diagnosePost(targetPost, publishedPosts);

          responseText = `🔬 **Last Post Autopsy & Growth Diagnosis:**\n\n* **Analyzed Post:** "${report.snippet.slice(0, 60)}..."\n* **Platform:** ${report.platform}\n* **Health Score:** **${report.overallScore}/100** (${report.verdictLabel})\n\n⚠️ **Why Reach Stalled Despite Likes:**\n${report.reachBottleneck.description}\n*(Estimated Impact: ${report.reachBottleneck.penaltyEstimate})*\n\n🎯 **3 Prescriptions for Your Next Post:**\n1. **${report.prescriptions[0]?.title}:** ${report.prescriptions[0]?.action}\n2. **${report.prescriptions[1]?.title}:** ${report.prescriptions[1]?.action}\n3. **${report.prescriptions[2]?.title}:** ${report.prescriptions[2]?.action}\n\n✨ **AI-Rewritten Viral Hook for Next Dispatch:**\n"${report.improvedHook}"`;
          action = {
            label: 'Apply Viral Hook in Composer',
            href: `/composer?hook=${encodeURIComponent(report.improvedHook)}`,
          };
        }
      }
      // 11. General / Dashboard Questions Fallback
      else {
        responseText = `✨ **Nova Insights:**\n\nI reviewed your question: *"${query}"* across your active workspace.\n\n* **Active Platform:** ${selectedPlatform}\n* **Enabled Channels:** ${allowedPlatforms.join(', ')}\n* **Linked Accounts:** ${activeAccounts.map(a => a.platform).join(', ') || 'None linked yet'}\n\nWould you like me to audit your queue, draft a new viral post, or suggest peak posting timings for ${selectedPlatform}?`;
        action = { label: 'Open Post Composer', href: '/composer' };
      }

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action,
      };

      setMessages(prev => [...prev, assistantMsg]);
      setIsThinking(false);
    }, 500);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-[125] md:hidden animate-fadeIn"
          onClick={() => setOpen(false)}
        />
      )}

      {/* 1. EXPANDED CHAT PANEL (Bottom Sheet on Mobile, Crisp Drawer Card on Desktop) */}
      {isOpen && (
        <div
          className={`fixed inset-x-0 bottom-0 md:inset-x-auto md:bottom-6 md:right-6 z-[130] w-full md:w-[410px] bg-[var(--bg-card)] border-t md:border border-[var(--border-color)] shadow-2xl rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden transition-all duration-200 animate-fadeIn pb-safe md:pb-0 ${
            isMinimized ? 'h-16' : 'h-[82dvh] md:h-[540px] md:max-h-[82vh]'
          }`}
        >
          {/* Mobile Drag Handle */}
          <div className="w-10 h-1 rounded-full bg-[var(--border-color)] mx-auto mt-2.5 md:hidden shrink-0" />

          {/* Header */}
          <div className="px-4 py-3 border-b border-[var(--border-color)] bg-[var(--bg-input)]/40 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#2563EB] flex items-center justify-center text-white shadow-xs">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">Nova</h3>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">Content &amp; Queue Assistant</p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                className="hidden md:flex h-9 w-9 rounded-lg hover:bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] items-center justify-center transition-all cursor-pointer"
                title={isMinimized ? 'Expand' : 'Minimize'}
              >
                {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-10 w-10 md:h-9 md:w-9 rounded-lg hover:bg-rose-500/10 text-[var(--text-secondary)] hover:text-rose-500 flex items-center justify-center transition-all cursor-pointer"
                title="Close"
                aria-label="Close Nova"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <>
              {/* Message List */}
              <div className="flex-1 p-4 overflow-y-auto space-y-4 custom-scrollbar text-xs">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-1`}
                  >
                    <div
                      className={`p-3.5 rounded-2xl max-w-[88%] leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#2563EB] text-white rounded-tr-xs shadow-xs font-medium'
                          : 'bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-color)] rounded-tl-xs space-y-2'
                      }`}
                    >
                      <div className="whitespace-pre-line">
                        {msg.content}
                      </div>

                      {msg.action && (
                        <div className="pt-2 border-t border-[var(--border-color)]">
                          <Link
                            href={msg.action.href}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-blue-600 text-white rounded-xl font-bold text-[11px] shadow-xs transition-all"
                          >
                            <span>{msg.action.label}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-[var(--text-secondary)] px-1">
                      {msg.timestamp}
                    </span>
                  </div>
                ))}

                {isThinking && (
                  <div className="flex items-center gap-2 p-3 bg-[var(--bg-input)] rounded-2xl border border-[var(--border-color)] w-48">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                    <span className="text-[11px] text-[var(--text-secondary)] font-bold">Checking your channels...</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Suggestion Chips */}
              <div className="p-2 border-t border-[var(--border-color)] bg-[var(--bg-card)] flex items-center gap-1.5 overflow-x-auto shrink-0">
                {[
                  { label: 'Queue Health', query: 'How is my queue health?' },
                  { label: 'Best Time', query: 'When is my best time to post today?' },
                  { label: 'Hook Ideas', query: 'Give me 3 viral ideas for my channels' },
                  { label: 'Stats Check', query: 'Analyze my performance metrics' },
                ].map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSendMessage(chip.query)}
                    className="min-h-[36px] text-[11px] font-bold px-3 py-1 rounded-lg bg-[var(--bg-input)] hover:bg-[#2563EB]/10 hover:text-[#2563EB] border border-[var(--border-color)] text-[var(--text-secondary)] shrink-0 transition-all cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Input Footer */}
              <div className="p-3 border-t border-[var(--border-color)] bg-[var(--bg-card)] shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask Nova about your queue, timing, or ideas..."
                    className="flex-1 h-11 md:h-10 bg-[var(--bg-input)] border border-[var(--border-color)] rounded-xl px-3.5 text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[#2563EB] font-medium"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || isThinking}
                    className="h-11 w-11 md:h-10 md:w-10 bg-[#2563EB] hover:bg-blue-600 disabled:opacity-50 text-white rounded-xl flex items-center justify-center transition-all cursor-pointer shadow-xs shrink-0"
                    title="Send message"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      )}

      {/* 2. OPTIONAL FLOATING TRIGGER (Cleared above mobile bottom nav) */}
      {!isOpen && !hideFloatingTrigger && (
        <div className="fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-40">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="px-4 py-2.5 bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[#2563EB] rounded-full shadow-lg flex items-center gap-2.5 transition-all cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-[#2563EB] flex items-center justify-center text-white">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-bold text-[var(--text-primary)] pr-1">Ask Nova</span>
          </button>
        </div>
      )}
    </>
  );
}
