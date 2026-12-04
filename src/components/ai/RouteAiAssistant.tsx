'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { X, Loader2, Orbit } from 'lucide-react';
import { MessageInput } from '@/features/conversations/MessageInput';
import { AiGraphModal } from './AiGraphModal';
import { useBooksStore } from '@/store/books.store';
import { useHabitSavingStore, getHabitStreak } from '@/store/habitSaving.store';
import { useDialogsStore } from '@/store/dialogs.store';
import { useUIStore } from '@/store/ui.store';
import { toast } from '@/components/ui/Toast';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="px-1 py-0.5 rounded bg-tg-bg/80 font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

function renderFormattedMessage(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (/^#{1,3}\s+/.test(trimmed)) {
          return (
            <div key={idx} className="font-semibold text-[13px] pt-0.5">
              {renderInlineMarkdown(trimmed.replace(/^#{1,3}\s+/, ''))}
            </div>
          );
        }
        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span className="text-tg-blue mt-0.5">•</span>
              <span className="flex-1">{renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ''))}</span>
            </div>
          );
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
          if (match) {
            return (
              <div key={idx} className="flex items-start gap-1.5 pl-1">
                <span className="text-tg-blue font-medium shrink-0">{match[1]}</span>
                <span className="flex-1">{renderInlineMarkdown(match[2])}</span>
              </div>
            );
          }
        }
        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

function getRouteMeta(pathname: string): { label: string; chips: string[] } {
  if (pathname.includes('/books')) {
    return {
      label: 'My Book',
      chips: ['Summarize my current book', 'What page am I on?', 'Recommend next reading'],
    };
  }
  if (pathname.includes('/erp') || pathname.includes('/spending')) {
    return {
      label: 'Bank & Spending',
      chips: ['Analyze my statement', 'What is my net flow?', 'Tips to save more'],
    };
  }
  if (pathname.includes('/notes')) {
    return {
      label: 'Notes',
      chips: ['Summarize my notes', 'Find action items', 'Organize my ideas'],
    };
  }
  if (pathname.includes('/habits')) {
    return {
      label: 'Habits',
      chips: ['How is my streak?', 'Motivate me today', 'Tips to stay consistent'],
    };
  }
  if (pathname.includes('/calendar')) {
    return {
      label: 'Calendar',
      chips: ['Plan my day', 'Prioritize my tasks', 'Time-blocking tips'],
    };
  }
  return {
    label: 'Telegram',
    chips: ['Summarize unread chats', 'Draft a quick reply', 'What can you do here?'],
  };
}

function getRouteContext(pathname: string): string {
  const parts: string[] = [`Current route: ${pathname}`];
  try {
    // 1. Books
    const books = useBooksStore.getState().books || [];
    if (books.length > 0) {
      parts.push(
        `Books (${books.length}): ${books
          .slice(0, 8)
          .map((b) => `"${b.title}" (p.${(b.currentPage || 0) + 1}/${b.pages?.length || 0})`)
          .join(', ')}`
      );
    }

    // 2. Habits & Saving Goals
    const h = useHabitSavingStore.getState();
    if (h.habits.length > 0 || h.savingGoals.length > 0) {
      const habitsSummary = h.habits
        .slice(0, 6)
        .map((habit) => `"${habit.title}" (${getHabitStreak(habit.completedDates)}d streak)`)
        .join(', ');
      const totalSaved = h.savingGoals.reduce((sum, g) => sum + (g.currentAmount || 0), 0);
      parts.push(
        `Habits (${h.habits.length}): ${habitsSummary || 'none'}; Saving goals (${h.savingGoals.length}): $${totalSaved} saved`
      );
    }

    // 3. Bank & Spending
    const meta = localStorage.getItem('tg_bank_statement_meta_v1');
    if (meta) parts.push(`Bank Statement Meta: ${meta.slice(0, 600)}`);
    const txRaw = localStorage.getItem('tg_bank_transactions_v1');
    if (txRaw) {
      const txs = JSON.parse(txRaw) as Array<{ date?: string; type?: string; amount?: number; currency?: string; description?: string; category?: string }>;
      if (txs.length > 0) {
        parts.push(
          `Bank Transactions (${txs.length} total, latest 8):\n${txs
            .slice(0, 8)
            .map((t) => `- ${t.date} ${t.type === 'credit' ? '+' : '-'}${t.amount} ${t.currency} [${t.category}] ${t.description}`)
            .join('\n')}`
        );
      }
    }

    // 4. Notes
    const rawNotes = localStorage.getItem('tg_notes_v1') || localStorage.getItem('notes-storage');
    if (rawNotes) parts.push(`Notes snapshot: ${rawNotes.slice(0, 1200)}`);

    // 5. Telegram Chats
    const dialogs = useDialogsStore.getState().dialogs || [];
    if (dialogs.length > 0) {
      const unreadDialogs = dialogs.filter((d) => d.unreadCount > 0);
      parts.push(`Telegram Chats: ${dialogs.length} total, ${unreadDialogs.length} unread`);
      if (unreadDialogs.length > 0) {
        parts.push(
          `Unread chats:\n${unreadDialogs
            .slice(0, 15)
            .map((d) => `- ${d.title} (${d.unreadCount} unread): "${(d.lastMessage || '').slice(0, 120)}"`)
            .join('\n')}`
        );
      }
      parts.push(
        `Recent chats:\n${dialogs
          .slice(0, 10)
          .map((d) => `- ${d.title}: "${(d.lastMessage || '').slice(0, 100)}"`)
          .join('\n')}`
      );
    }
  } catch {}
  return parts.join('\n');
}

export function RouteAiAssistant() {
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [viewport, setViewport] = useState<{ top: number; height: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const meta = getRouteMeta(pathname);
  const isKeyboardOpen = Boolean(
    viewport && typeof window !== 'undefined' && window.innerHeight - viewport.height > 100
  );

  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) {
      setViewport(null);
      return;
    }
    const vv = window.visualViewport;
    const syncViewport = () => {
      setViewport({
        top: vv.offsetTop,
        height: vv.height,
      });
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    const apiKey =
      useUIStore.getState().geminiKeys?.find((k) => k.enabled && k.key)?.key ||
      (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_GEMINI_API_KEY : '') ||
      '';

    if (!apiKey) {
      toast('Gemini API Key missing. Configure it in Settings.', 'error');
      return;
    }

    const nextMessages: ChatMsg[] = [...messages, { role: 'user', text: query }];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    inputRef.current?.focus();
    setLoading(true);

    try {
      const context = getRouteContext(pathname);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: `You are a concise, helpful in-app AI assistant. Use the live app context below to answer accurately.\n\n${context}`,
                },
              ],
            },
            contents: nextMessages.slice(-8).map((m) => ({
              role: m.role === 'user' ? 'user' : 'model',
              parts: [{ text: m.text }],
            })),
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini error (${res.status})`);
      const data = await res.json();
      const reply =
        data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') ||
        'No response.';
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'AI request failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed right-4 bottom-24 z-40 w-12 h-12 rounded-full bg-tg-surface shadow-lg border border-tg-border/20 overflow-hidden flex items-center justify-center active:scale-95 transition-transform"
          title={`Ask AI (${meta.label})`}
          aria-label="Ask AI"
        >
          <img src="/icons/ask-ai-clay.jpg" alt="Ask AI" className="w-full h-full object-cover scale-150" />
        </button>
      )}

      {open && (
        <div
          className="fixed inset-x-0 z-50 bg-tg-bg text-tg-text flex flex-col"
          style={
            viewport
              ? {
                  top: `${viewport.top}px`,
                  height: `${viewport.height}px`,
                  paddingBottom: isKeyboardOpen ? '0px' : 'var(--keyboard-height, 0px)',
                }
              : {
                  top: 0,
                  bottom: 0,
                  paddingBottom: 'var(--keyboard-height, 0px)',
                }
          }
        >
          <div className="w-full h-full flex flex-col overflow-hidden">
            <div className="relative px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-md flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <img src="/icons/ask-ai-clay.jpg" alt="Ask AI" className="w-6 h-6 rounded-full object-cover scale-125" />
                <span className="text-base font-semibold">Ask AI</span>
              </div>
              <span className="absolute left-1/2 -translate-x-1/2 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue">
                {meta.label}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGraphOpen(true)}
                  className="w-8 h-8 rounded-full bg-tg-surface flex items-center justify-center active:scale-95 transition-transform"
                  title="3D AI Module Graph"
                  aria-label="3D AI Module Graph"
                >
                  <Orbit className="w-4 h-4 text-tg-blue" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-full bg-tg-surface flex items-center justify-center active:scale-95 transition-transform"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs text-tg-text-secondary">
                    Aware of your current <strong>{meta.label}</strong> screen. Ask anything or tap a prompt:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {meta.chips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void sendMessage(chip)}
                        className="text-[11px] font-medium px-3 py-1.5 rounded-full bg-tg-surface border border-tg-border/20 hover:border-tg-blue/40 text-tg-text transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-tg-blue text-white whitespace-pre-wrap'
                        : 'bg-tg-surface border border-tg-border/15 text-tg-text'
                    }`}
                  >
                    {m.role === 'assistant' ? renderFormattedMessage(m.text) : m.text}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-tg-text-hint">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking...</span>
                </div>
              )}
            </div>

            <MessageInput
              onSend={(text) => void sendMessage(text)}
              onSendFiles={() => {}}
              onCancelReply={() => {}}
              onCancelEdit={() => {}}
              canSendMedia={false}
              canSendStickers={false}
              canSendPolls={false}
            />
          </div>
        </div>
      )}

      <AiGraphModal
        open={graphOpen}
        onClose={() => setGraphOpen(false)}
        onAskModule={(prompt) => void sendMessage(prompt)}
      />
    </>
  );
}
