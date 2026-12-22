'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { 
  Sparkles, 
  Send, 
  X, 
  Minus, 
  Maximize2, 
  ArrowUpRight, 
  RefreshCw,
} from 'lucide-react';
import { User, Post, SocialAccount } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { generateNovaCopilotReply } from '@/utils/novaHelpers';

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

  // Reasoning Engine: Evaluates user query cleanly via generateNovaCopilotReply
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

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsThinking(true);

    setTimeout(() => {
      const reply = generateNovaCopilotReply({
        query,
        user,
        posts,
        accounts,
        selectedPlatform,
        peakSlots,
      });

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: reply.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action: reply.action,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setIsThinking(false);
    }, 350);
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
