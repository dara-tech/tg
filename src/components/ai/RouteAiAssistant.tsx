'use client';

import { useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { X, ArrowUp, Loader2 } from 'lucide-react';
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
    if (pathname.includes('/books')) {
      const books = useBooksStore.getState().books || [];
      parts.push(
        `Books (${books.length}): ${books
          .slice(0, 8)
          .map((b) => `"${b.title}" (p.${(b.currentPage || 0) + 1}/${b.pages?.length || 0})`)
          .join(', ')}`
      );
    } else if (pathname.includes('/habits')) {
      const h = useHabitSavingStore.getState();
      const habitsSummary = h.habits
        .slice(0, 6)
        .map((habit) => `"${habit.title}" (${getHabitStreak(habit.completedDates)}d streak)`)
        .join(', ');
      const totalSaved = h.savingGoals.reduce((sum, g) => sum + (g.currentAmount || 0), 0);
      parts.push(
        `Habits (${h.habits.length}): ${habitsSummary || 'none'}; Saving goals (${h.savingGoals.length}): $${totalSaved} saved`
      );
    } else if (pathname.includes('/erp') || pathname.includes('/spending')) {
      const meta = localStorage.getItem('tg_bank_statement_meta_v1');
      if (meta) parts.push(`Bank Statement Meta: ${meta.slice(0, 600)}`);
    } else if (pathname.includes('/notes')) {
      const rawNotes = localStorage.getItem('tg_notes_v1') || localStorage.getItem('notes-storage');
      if (rawNotes) parts.push(`Notes snapshot: ${rawNotes.slice(0, 1200)}`);
    } else if (pathname.includes('/dialogs')) {
      const dialogs = useDialogsStore.getState().dialogs || [];
      const unread = dialogs.filter((d) => d.unreadCount > 0).length;
      parts.push(`Chats: ${dialogs.length} total, ${unread} unread`);
    }
  } catch {}
  return parts.join('\n');
}

export function RouteAiAssistant() {
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [viewport, setViewport] = useState<{ top: number; height: number } | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const meta = getRouteMeta(pathname);
  const vvShrank = Boolean(
    viewport && typeof window !== 'undefined' && window.innerHeight - viewport.height > 100
  );
  const isKeyboardOpen = vvShrank || inputFocused;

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
          className="fixed inset-x-0 z-50 bg-black/40 backdrop-blur-xs flex items-end justify-center sm:items-center p-0 sm:p-4"
          style={
            viewport
              ? {
                  top: `${viewport.top}px`,
                  height: `${viewport.height}px`,
                  paddingBottom: vvShrank ? '0px' : 'var(--keyboard-height, 0px)',
                }
              : {
                  top: 0,
                  bottom: 0,
                  paddingBottom: vvShrank ? '0px' : 'var(--keyboard-height, 0px)',
                }
          }
        >
          <div className="w-full max-w-md bg-tg-bg text-tg-text rounded-t-3xl sm:rounded-3xl border border-tg-border/20 shadow-2xl flex flex-col max-h-[85%] overflow-hidden">
            <div className="px-4 py-3 border-b border-tg-border/15 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src="/icons/ask-ai-clay.jpg" alt="Ask AI" className="w-5 h-5 rounded-full object-cover scale-125" />
                <span className="text-sm font-semibold">Ask AI</span>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue">
                  {meta.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-full bg-tg-surface flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 min-h-[220px] overflow-y-auto p-4 space-y-3">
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

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className={`p-2.5 border-t border-tg-border/15 ${
                isKeyboardOpen ? 'pb-2.5' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'
              }`}
            >
              <div className="bg-tg-surface border border-tg-border/20 rounded-full pl-4 pr-2 py-1.5 shadow-sm focus-within:border-tg-blue/60 transition-colors flex items-center gap-2">
                <span className="inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-tg-blue/12 text-tg-blue shrink-0">
                  @{meta.label}
                </span>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  placeholder={`Ask about ${meta.label}...`}
                  className="flex-1 min-w-0 bg-transparent text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  onMouseDown={(e) => e.preventDefault()}
                  onTouchStart={(e) => e.preventDefault()}
                  className="w-8 h-8 rounded-full bg-tg-blue text-white flex items-center justify-center disabled:opacity-35 shrink-0 active:scale-95 transition-transform"
                  aria-label="Send"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
