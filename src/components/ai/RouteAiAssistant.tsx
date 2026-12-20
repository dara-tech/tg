'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, Loader2, PanelRight, Plus, Trash2, X, Search, Pin, Copy, Volume2, Square, StickyNote, ArrowDown } from 'lucide-react';
import { MessageInput } from '@/features/conversations/MessageInput';
import { speakText as speakWithAppTts } from '@/services/tts.service';
import { parseVisualResponse } from './visual/schema';
import { VisualRenderer } from './visual/VisualRenderer';
import { useChatScroll } from './useChatScroll';
import {
  runIntelligencePipeline,
  type IntentAnalysis,
  type IntelligenceStep,
} from './intelligence/orchestrator';
import { useBooksStore } from '@/store/books.store';
import { useHabitSavingStore, getHabitRecentDays } from '@/store/habitSaving.store';
import { useDialogsStore } from '@/store/dialogs.store';
import { useUIStore } from '@/store/ui.store';
import { toast } from '@/components/ui/Toast';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  intent?: IntentAnalysis;
  steps?: IntelligenceStep[];
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  pinned?: boolean;
  messages: ChatMsg[];
}

const HISTORY_STORAGE_KEY = 'tg_ask_ai_history_v1';

const KHMER_PROMPTS = [
  'សង្ខេបសារ Telegram ដែលមិនទាន់អាន',
  'វិភាគរបាយការណ៍ធនាគារ និងការចំណាយ',
  'តើទម្លាប់ និងការសន្សំរបស់ខ្ញុំយ៉ាងម៉េចដែរ?',
  'សង្ខេបសៀវភៅដែលកំពុងអាន',
  'រៀបចំផែនការថ្ងៃនេះសម្រាប់ខ្ញុំ',
  'ស្វែងរកកិច្ចការសំខាន់ៗក្នុង Notes',
  'តើមានសារសំខាន់អ្វីខ្លះថ្ងៃនេះ?',
  'ជួយផ្តល់យោបល់សន្សំប្រាក់បន្ថែម',
];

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
      chips: ['Suggest healthy habits for me', 'How am I doing today?', 'Tips to stay consistent'],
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
        .map(
          (habit) =>
            `"${habit.title}" (${habit.frequency}, ${
              getHabitRecentDays(habit.completedDates).filter(Boolean).length
            } of last 7 days)`
        )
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
  const router = useRouter();
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [liveSteps, setLiveSteps] = useState<IntelligenceStep[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'pinned'>('all');
  const [visibleCount, setVisibleCount] = useState(15);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [ttsEngine, setTtsEngine] = useState<'piseth' | 'google'>(() => {
    try {
      return (localStorage.getItem('tg_ask_ai_tts_engine_v1') as 'piseth' | 'google') || 'piseth';
    } catch {
      return 'piseth';
    }
  });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakSessionRef = useRef(0);
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ChatSession[]) : [];
    } catch {
      return [];
    }
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `ai_${Date.now()}`);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const {
    containerRef,
    contentRef,
    isAtBottom,
    hasNewMessages,
    scrollToBottom,
    onNewMessage,
  } = useChatScroll();
  const inputRef = useRef<HTMLInputElement>(null);

  const randomPrompts = useMemo(() => {
    const shuffled = [...KHMER_PROMPTS].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 4);
  }, [activeSessionId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const onResize = () => {
      setTimeout(() => {
        if (isAtBottom) scrollToBottom('smooth');
      }, 60);
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, [isAtBottom, scrollToBottom]);

  useEffect(() => {
    if (messages.length === 0) return;
    setSessions((prev) => {
      const title = messages[0]?.text.slice(0, 36) || 'ការសន្ទនាថ្មី';
      const existingIdx = prev.findIndex((s) => s.id === activeSessionId);
      const updated: ChatSession = {
        id: activeSessionId,
        title,
        updatedAt: Date.now(),
        messages,
      };
      const next =
        existingIdx >= 0
          ? prev.map((s) => (s.id === activeSessionId ? updated : s))
          : [updated, ...prev];
      const trimmed = next.slice(0, 30);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
      } catch {}
      return trimmed;
    });
  }, [messages, activeSessionId]);

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast('បានចម្លង!', 'success'),
      () => toast('មិនអាចចម្លងបានទេ', 'error')
    );
  };

  const stopSpeaking = () => {
    speakSessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingIdx(null);
  };

  const splitTtsChunks = (text: string): string[] => {
    const rawParts = text.split(/(?<=[។.!?\n])\s*/).map((s) => s.trim()).filter(Boolean);
    const chunks: string[] = [];
    let buf = '';
    for (const part of rawParts) {
      if ((buf + ' ' + part).trim().length <= 180) {
        buf = (buf ? buf + ' ' : '') + part;
      } else {
        if (buf) chunks.push(buf);
        buf = part.slice(0, 180);
      }
    }
    if (buf) chunks.push(buf);
    return chunks.length > 0 ? chunks : [text.slice(0, 180)];
  };

  const fetchGeminiTtsUrl = async (chunk: string, apiKey: string): Promise<string | null> => {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: chunk }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
              },
            },
          }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) return null;
      return `data:${inline.mimeType || 'audio/wav'};base64,${inline.data}`;
    } catch {
      return null;
    }
  };

  const toggleTtsEngine = () => {
    stopSpeaking();
    setTtsEngine((prev) => {
      const next = prev === 'piseth' ? 'google' : 'piseth';
      try {
        localStorage.setItem('tg_ask_ai_tts_engine_v1', next);
      } catch {}
      return next;
    });
  };

  const speakText = async (text: string, idx: number) => {
    if (speakingIdx === idx) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    const sessionId = speakSessionRef.current;
    setSpeakingIdx(idx);

    const chunks = splitTtsChunks(text);

    if (ttsEngine === 'google') {
      const apiKey =
        useUIStore.getState().geminiKeys?.find((k) => k.enabled && k.key)?.key ||
        (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_GEMINI_API_KEY : '') ||
        '';

      if (apiKey) {
        let nextPromise: Promise<string | null> | null = fetchGeminiTtsUrl(chunks[0], apiKey);
        let playedAny = false;
        for (let i = 0; i < chunks.length; i++) {
          if (speakSessionRef.current !== sessionId) return;
          const url = await nextPromise;
          if (speakSessionRef.current !== sessionId) return;
          nextPromise = i + 1 < chunks.length ? fetchGeminiTtsUrl(chunks[i + 1], apiKey) : null;
          if (!url) break;
          playedAny = true;
          await new Promise<void>((resolve) => {
            const audio = new Audio(url);
            audioRef.current = audio;
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            audio.play().catch(() => resolve());
          });
        }
        if (playedAny) {
          if (speakSessionRef.current === sessionId) setSpeakingIdx(null);
          return;
        }
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const voices = window.speechSynthesis.getVoices();
        const khVoice = voices.find((v) => v.lang.toLowerCase().startsWith('km'));
        chunks.forEach((chunk, cIdx) => {
          const utter = new SpeechSynthesisUtterance(chunk);
          if (khVoice) utter.voice = khVoice;
          utter.lang = khVoice?.lang || 'km-KH';
          if (cIdx === chunks.length - 1) {
            utter.onend = () => {
              if (speakSessionRef.current === sessionId) setSpeakingIdx(null);
            };
            utter.onerror = () => {
              if (speakSessionRef.current === sessionId) setSpeakingIdx(null);
            };
          }
          window.speechSynthesis.speak(utter);
        });
        return;
      }
    }

    for (const chunk of chunks) {
      if (speakSessionRef.current !== sessionId) return;
      await speakWithAppTts(chunk, 'edge-piseth');
    }
    if (speakSessionRef.current === sessionId) setSpeakingIdx(null);
  };

  const saveToNotes = (text: string) => {
    try {
      const raw = localStorage.getItem('tg_notes_v1');
      const notes = raw ? (JSON.parse(raw) as any[]) : [];
      const firstLine = text.split('\n')[0].replace(/^[#*\-\s]+/, '').slice(0, 50) || 'កំណត់ត្រា AI';
      const newNote = {
        id: `note_${Date.now()}`,
        title: firstLine,
        content: text,
        updatedAt: Date.now(),
        createdAt: Date.now(),
      };
      localStorage.setItem('tg_notes_v1', JSON.stringify([newNote, ...notes]));
      toast('បានរក្សាទុកក្នុង Notes!', 'success');
    } catch {
      toast('មិនអាចរក្សាទុកក្នុង Notes បានទេ', 'error');
    }
  };

  const startNewChat = () => {
    setActiveSessionId(`ai_${Date.now()}`);
    setMessages([]);
    setHistoryOpen(false);
  };

  const selectSession = (s: ChatSession) => {
    setActiveSessionId(s.id);
    setMessages(s.messages);
    setHistoryOpen(false);
  };

  const deleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    if (activeSessionId === id) {
      setActiveSessionId(`ai_${Date.now()}`);
      setMessages([]);
    }
  };

  const togglePinSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const filteredSessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return [...sessions]
      .filter((s) => {
        if (historyFilter === 'pinned' && !s.pinned) return false;
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.messages.some((m) => m.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [sessions, historySearch, historyFilter]);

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
    onNewMessage(true);
    if (!textOverride) setInput('');
    inputRef.current?.focus();
    setLoading(true);
    setLiveSteps([{ id: 'intent', label: 'Understanding question', status: 'running' }]);

    try {
      const context = getRouteContext(pathname);
      let streamStarted = false;
      let pendingText = '';
      let rafScheduled = false;

      const flushStream = () => {
        rafScheduled = false;
        const textSnapshot = pendingText;
        setMessages((prev) => {
          if (!streamStarted) {
            streamStarted = true;
            return [...prev, { role: 'assistant', text: textSnapshot }];
          }
          const copy = [...prev];
          copy[copy.length - 1] = { ...copy[copy.length - 1], text: textSnapshot };
          return copy;
        });
      };

      const result = await runIntelligencePipeline({
        query,
        context,
        history: nextMessages.slice(-8).map((m) => ({
          role: m.role,
          content: m.text,
        })),
        apiKey,
        onProgress: (steps) => setLiveSteps(steps),
        onToken: (partial) => {
          pendingText = partial;
          if (!rafScheduled) {
            rafScheduled = true;
            requestAnimationFrame(flushStream);
          }
        },
      });
      setMessages((prev) => {
        const finalMsg: ChatMsg = {
          role: 'assistant',
          text: result.reply,
          intent: result.intent,
          steps: result.steps,
        };
        if (streamStarted && prev[prev.length - 1]?.role === 'assistant') {
          const copy = [...prev];
          copy[copy.length - 1] = finalMsg;
          return copy;
        }
        return [...prev, finalMsg];
      });
      onNewMessage();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'AI request failed', 'error');
    } finally {
      setLoading(false);
      setLiveSteps([]);
    }
  };

  return (
    <div className="h-full w-full bg-tg-bg text-tg-text flex flex-col overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 bg-tg-bg/95 backdrop-blur-xl flex items-center justify-between shrink-0 z-20">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
          aria-label="Back"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full overflow-hidden border border-tg-border/20 shrink-0">
            <img src="/icons/ask-ai-clay.jpg" alt="Ask AI" className="w-full h-full object-cover scale-150" />
          </div>
          <span className="text-[17px] font-bold tracking-tight">សួរ AI</span>
        </div>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
          aria-label="ប្រវត្តិសន្ទនា"
          title="ប្រវត្តិសន្ទនា"
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            <div ref={containerRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
              <div ref={contentRef} className="flex flex-col space-y-3">
              {messages.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center px-2 space-y-4">
                  <div className="w-16 h-16 rounded-full overflow-hidden border border-tg-border/20 ">
                    <img src="/icons/ask-ai-clay.jpg" alt="Ask AI" className="w-full h-full object-cover scale-150" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-tg-text">សួស្តី! តើខ្ញុំអាចជួយអ្វីបានខ្លះ?</h2>
                    <p className="text-xs text-tg-text-secondary">
                      ជ្រើសរើសសំណួរខាងក្រោម ឬវាយសំណួររបស់អ្នក
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 max-w-sm">
                    {randomPrompts.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void sendMessage(chip)}
                        className="text-xs font-medium px-3.5 py-2 rounded-2xl bg-tg-surface border border-tg-border/20 hover:border-tg-blue/40 text-tg-text transition-colors text-left"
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
                    {m.role === 'assistant' && m.steps && m.steps.length > 0 && (
                      <details className="mb-2 rounded-xl bg-tg-bg/60 border border-tg-border/15 px-2.5 py-1.5 text-[11px] text-tg-text-secondary">
                        <summary className="cursor-pointer select-none font-medium flex items-center justify-between gap-2">
                          <span>Intelligence Activity</span>
                          {m.intent && (
                            <span className="px-1.5 py-0.5 rounded-md bg-tg-blue/10 text-tg-blue text-[10px]">
                              L{m.intent.complexity} · {m.intent.category}
                            </span>
                          )}
                        </summary>
                        <ul className="mt-1.5 space-y-1 border-t border-tg-border/10 pt-1.5">
                          {m.steps.map((s) => (
                            <li key={s.id} className="flex items-center justify-between gap-2">
                              <span>✓ {s.label}</span>
                              {s.detail && <span className="opacity-70">{s.detail}</span>}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {m.role === 'assistant'
                      ? (() => {
                          const visual = parseVisualResponse(m.text);
                          if (visual) {
                            return <VisualRenderer response={visual} renderMarkdown={renderFormattedMessage} />;
                          }
                          const trimmed = m.text.trimStart();
                          const isStreamingThis = loading && idx === messages.length - 1;
                          const looksLikeStructured =
                            trimmed.startsWith('{') ||
                            trimmed.startsWith('```json') ||
                            trimmed.startsWith('<html') ||
                            trimmed.startsWith('<!DOCTYPE');
                          if (isStreamingThis && looksLikeStructured) {
                            return (
                              <span className="inline-flex items-center gap-1.5 text-tg-text-hint italic animate-pulse">
                                <span className="w-2 h-2 rounded-full bg-tg-blue animate-ping" />
                                <span>Preparing visual response...</span>
                              </span>
                            );
                          }
                          const cleanText = m.text
                            .replace(/```html\s*/gi, '')
                            .replace(/<br\s*\/?>/gi, '\n')
                            .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
                            .replace(/<[^>]+>/g, '')
                            .replace(/&nbsp;/gi, ' ')
                            .replace(/&amp;/gi, '&')
                            .replace(/&lt;/gi, '<')
                            .replace(/&gt;/gi, '>');
                          return (
                            <span className="transition-opacity duration-150">
                              {renderFormattedMessage(cleanText)}
                              {isStreamingThis && (
                                <span className="inline-block w-1.5 h-3.5 ml-1 align-middle rounded-full bg-tg-blue animate-pulse" />
                              )}
                            </span>
                          );
                        })()
                      : m.text}
                    {m.role === 'assistant' && m.steps && m.steps.length > 0 && (
                      <details className="mb-2 rounded-xl bg-tg-bg/60 border border-tg-border/15 px-2.5 py-1.5 text-[11px] text-tg-text-secondary">
                        <summary className="cursor-pointer select-none font-medium flex items-center justify-between gap-2">
                          <span>Intelligence Activity</span>
                          {m.intent && (
                            <span className="px-1.5 py-0.5 rounded-md bg-tg-blue/10 text-tg-blue text-[10px]">
                              L{m.intent.complexity} · {m.intent.category}
                            </span>
                          )}
                        </summary>
                        <ul className="mt-1.5 space-y-1 border-t border-tg-border/10 pt-1.5">
                          {m.steps.map((s) => (
                            <li key={s.id} className="flex items-center justify-between gap-2">
                              <span>✓ {s.label}</span>
                              {s.detail && <span className="opacity-70">{s.detail}</span>}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {m.role === 'assistant' && (
                      <div className="flex items-center gap-1.5 mt-2 pt-1.5 border-t border-tg-border/10">
                        <button
                          type="button"
                          onClick={() => copyText(m.text)}
                          className="p-1 rounded-lg text-tg-text-secondary hover:text-tg-text hover:bg-tg-bg/60 transition-colors"
                          title="ចម្លង"
                          aria-label="ចម្លង"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void speakText(m.text, idx)}
                          className={`p-1 rounded-lg transition-colors ${
                            speakingIdx === idx
                              ? 'text-red-500 bg-red-500/10'
                              : 'text-tg-text-secondary hover:text-tg-text hover:bg-tg-bg/60'
                          }`}
                          title={speakingIdx === idx ? 'បញ្ឈប់' : 'អានសំឡេង'}
                          aria-label={speakingIdx === idx ? 'បញ្ឈប់' : 'អានសំឡេង'}
                        >
                          {speakingIdx === idx ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => saveToNotes(m.text)}
                          className="p-1 rounded-lg text-tg-text-secondary hover:text-tg-blue hover:bg-tg-bg/60 transition-colors"
                          title="រក្សាទុកក្នុង Notes"
                          aria-label="រក្សាទុកក្នុង Notes"
                        >
                          <StickyNote className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={toggleTtsEngine}
                          className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-tg-bg/80 border border-tg-border/20 text-tg-text-secondary hover:text-tg-text transition-colors"
                          title="ប្តូរសំឡេង (Piseth / Google)"
                        >
                          {ttsEngine === 'piseth' ? 'Piseth' : 'Google'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && messages[messages.length - 1]?.role !== 'assistant' && (
                <div className="flex items-center gap-2 text-xs text-tg-text-hint">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{liveSteps[liveSteps.length - 1]?.label || 'Thinking...'}</span>
                </div>
              )}
              </div>
            </div>

            {(!isAtBottom || hasNewMessages) && messages.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="absolute bottom-3 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-tg-surface/95 backdrop-blur-md border border-tg-border/25  text-xs font-medium text-tg-blue hover:bg-tg-surface active:scale-95 transition-all"
                aria-label="Scroll to latest"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                {hasNewMessages && <span>សារថ្មី</span>}
              </button>
            )}

      <MessageInput
        onSend={(text) => void sendMessage(text)}
        onSendFiles={() => {}}
        onCancelReply={() => {}}
        onCancelEdit={() => {}}
        canSendMedia={false}
        canSendStickers={false}
        canSendPolls={false}
      />

      {historyOpen && (
        <div className="absolute inset-0 z-30 bg-tg-bg flex flex-col">
          <div className="px-4 py-2.5 border-b border-tg-border/15 flex items-center justify-between gap-2">
            <span className="text-sm font-bold">ប្រវត្តិសន្ទនា ({filteredSessions.length})</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={startNewChat}
                className="w-8 h-8 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform"
                aria-label="ការសន្ទនាថ្មី"
                title="ការសន្ទនាថ្មី"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="w-8 h-8 rounded-full bg-tg-surface flex items-center justify-center"
                aria-label="បិទ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-4 pt-2.5 pb-2 space-y-2 border-b border-tg-border/10">
            <div className="flex items-center gap-2 bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => {
                  setHistorySearch(e.target.value);
                  setVisibleCount(15);
                }}
                placeholder="ស្វែងរកប្រវត្តិសន្ទនា..."
                className="flex-1 bg-transparent text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none"
              />
              {historySearch && (
                <button
                  type="button"
                  onClick={() => setHistorySearch('')}
                  className="text-tg-text-hint"
                  aria-label="សម្អាត"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setHistoryFilter('all');
                  setVisibleCount(15);
                }}
                className={`text-[11px] font-medium px-3 py-1 rounded-full border transition-colors ${
                  historyFilter === 'all'
                    ? 'bg-tg-blue text-white border-tg-blue'
                    : 'bg-tg-surface text-tg-text-secondary border-tg-border/20'
                }`}
              >
                ទាំងអស់
              </button>
              <button
                type="button"
                onClick={() => {
                  setHistoryFilter('pinned');
                  setVisibleCount(15);
                }}
                className={`text-[11px] font-medium px-3 py-1 rounded-full border transition-colors ${
                  historyFilter === 'pinned'
                    ? 'bg-tg-blue text-white border-tg-blue'
                    : 'bg-tg-surface text-tg-text-secondary border-tg-border/20'
                }`}
              >
                បានខ្ទាស់
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-y-auto p-3 space-y-2"
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80 && visibleCount < filteredSessions.length) {
                setVisibleCount((c) => c + 15);
              }
            }}
          >
            {filteredSessions.length === 0 ? (
              <p className="text-xs text-tg-text-hint text-center py-10">មិនមានប្រវត្តិសន្ទនាទេ</p>
            ) : (
              filteredSessions.slice(0, visibleCount).map((s) => (
                <div
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border transition-colors cursor-pointer ${
                    s.id === activeSessionId
                      ? 'bg-tg-blue/10 border-tg-blue/30 text-tg-text'
                      : 'bg-tg-surface border-tg-border/15 text-tg-text hover:border-tg-border/30'
                  }`}
                  onClick={() => selectSession(s)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {s.pinned && <Pin className="w-3 h-3 text-tg-blue shrink-0" />}
                      <p className="text-xs font-medium truncate">{s.title}</p>
                    </div>
                    <p className="text-[10px] text-tg-text-secondary mt-0.5">
                      {s.messages.length} សារ
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePinSession(s.id);
                      }}
                      className={`p-1.5 rounded-lg ${
                        s.pinned ? 'text-tg-blue' : 'text-tg-text-hint hover:text-tg-text'
                      }`}
                      aria-label="ខ្ទាស់"
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSession(s.id);
                      }}
                      className="p-1.5 rounded-lg text-tg-text-hint hover:text-red-500"
                      aria-label="លុប"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
