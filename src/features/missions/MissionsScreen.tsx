'use client';

import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  Plus,
  Search,
  Check,
  Trash2,
  X,
  MapPin,
  Calendar,
  Send,
  CheckSquare,
  Square,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { useUIStore } from '@/store/ui.store';
import { toast } from '@/components/ui/Toast';

interface MissionTask {
  id: string;
  text: string;
  done: boolean;
}

interface MissionItem {
  id: string;
  title: string;
  location: string;
  dateRange: string;
  budgetCode?: string;
  notes?: string;
  tasks: MissionTask[];
  createdAt: number;
}

const MISSIONS_KEY = 'tg_missions_v1';

export default function MissionsScreen() {
  const navigate = useNavigate();

  const [missions, setMissions] = useState<MissionItem[]>(() => {
    try {
      const raw = localStorage.getItem(MISSIONS_KEY);
      return raw ? (JSON.parse(raw) as MissionItem[]) : [];
    } catch {
      return [];
    }
  });

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [dateRange, setDateRange] = useState('');
  const [budgetCode, setBudgetCode] = useState('');
  const [notes, setNotes] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const getGeminiKey = () =>
    useUIStore.getState().geminiKeys?.find((k) => k.enabled && k.key)?.key ||
    (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_GEMINI_API_KEY : '') ||
    '';

  const handleAiChecklist = async () => {
    if (!activeMission) return;
    const apiKey = getGeminiKey();
    if (!apiKey) {
      toast('Gemini API Key missing. Configure it in Settings.', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const prompt = `Generate a concise 6-item practical field mission checklist in Cambodian Khmer (ភាសាខ្មែរ) for:
Mission: ${activeMission.title}
Location: ${activeMission.location}
Notes: ${activeMission.notes || 'none'}
Return ONLY a JSON array of strings, e.g. ["Item 1", "Item 2"].`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
          }),
        }
      );
      if (!res.ok) throw new Error('Gemini error');
      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
      const items = JSON.parse(raw) as string[];
      if (Array.isArray(items) && items.length > 0) {
        const newTasks: MissionTask[] = items.map((txt, i) => ({
          id: `t_${Date.now()}_${i}`,
          text: String(txt),
          done: false,
        }));
        setMissions((prev) =>
          prev.map((m) =>
            m.id === activeMission.id ? { ...m, tasks: [...m.tasks, ...newTasks] } : m
          )
        );
        toast(`Added ${newTasks.length} AI checklist items!`, 'success');
      }
    } catch {
      toast('AI checklist generation failed', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiReport = async () => {
    if (!activeMission) return;
    const apiKey = getGeminiKey();
    if (!apiKey) {
      toast('Gemini API Key missing. Configure it in Settings.', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const checklistSummary = activeMission.tasks
        .map((t) => `${t.done ? '[Done]' : '[Pending]'} ${t.text}`)
        .join('\n');
      const prompt = `Write a concise, formal Cambodian Khmer (ភាសាខ្មែរ) mission report for Telegram based on:
Mission: ${activeMission.title}
Location: ${activeMission.location}
Date: ${activeMission.dateRange}
Budget Code: ${activeMission.budgetCode || 'N/A'}
Notes: ${activeMission.notes || 'N/A'}
Checklist:
${checklistSummary || 'No items'}`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4 },
          }),
        }
      );
      if (!res.ok) throw new Error('Gemini error');
      const data = await res.json();
      const report = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (report) {
        await mtprotoCall('messages.sendMessage', {
          peer: { _: 'inputPeerSelf' },
          message: report,
          random_id: Math.floor(Math.random() * 1e15),
        });
        toast('AI Khmer report sent to Saved Messages!', 'success');
      }
    } catch {
      toast('AI report failed', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    localStorage.setItem(MISSIONS_KEY, JSON.stringify(missions));
  }, [missions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return missions;
    return missions.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.location.toLowerCase().includes(q) ||
        (m.budgetCode || '').toLowerCase().includes(q)
    );
  }, [missions, search]);

  const activeMission = useMemo(
    () => missions.find((m) => m.id === selectedId) || null,
    [missions, selectedId]
  );

  const handleCreateMission = () => {
    if (!title.trim()) {
      toast('Mission title is required', 'error');
      return;
    }
    const item: MissionItem = {
      id: `m_${Date.now()}`,
      title: title.trim(),
      location: location.trim() || 'Onsite',
      dateRange: dateRange.trim() || new Date().toLocaleDateString(),
      budgetCode: budgetCode.trim() || undefined,
      notes: notes.trim() || undefined,
      tasks: [],
      createdAt: Date.now(),
    };
    setMissions((prev) => [item, ...prev]);
    setCreateOpen(false);
    setSelectedId(item.id);
    setTitle('');
    setLocation('');
    setDateRange('');
    setBudgetCode('');
    setNotes('');
    toast('Mission created!', 'success');
  };

  const handleAddTask = () => {
    if (!activeMission || !newTaskText.trim()) return;
    const task: MissionTask = {
      id: `t_${Date.now()}`,
      text: newTaskText.trim(),
      done: false,
    };
    setMissions((prev) =>
      prev.map((m) => (m.id === activeMission.id ? { ...m, tasks: [...m.tasks, task] } : m))
    );
    setNewTaskText('');
  };

  const toggleTask = (taskId: string) => {
    if (!activeMission) return;
    setMissions((prev) =>
      prev.map((m) =>
        m.id === activeMission.id
          ? {
              ...m,
              tasks: m.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t)),
            }
          : m
      )
    );
  };

  const deleteMission = (id: string) => {
    setMissions((prev) => prev.filter((m) => m.id !== id));
    if (selectedId === id) setSelectedId(null);
    toast('Mission deleted', 'info');
  };

  const sendReportToTelegram = async (m: MissionItem) => {
    try {
      const doneCount = m.tasks.filter((t) => t.done).length;
      const taskLines = m.tasks.map((t) => `${t.done ? '✅' : '⬜'} ${t.text}`).join('\n');
      const text = [
        `📋 Mission: ${m.title}`,
        `📍 Location: ${m.location}`,
        `📅 Date: ${m.dateRange}`,
        m.budgetCode ? `💳 Code: ${m.budgetCode}` : '',
        m.tasks.length > 0 ? `\nChecklist (${doneCount}/${m.tasks.length}):\n${taskLines}` : '',
        m.notes ? `\n📝 Notes:\n${m.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      await mtprotoCall('messages.sendMessage', {
        peer: { _: 'inputPeerSelf' },
        message: text,
        random_id: Math.floor(Math.random() * 1e15),
      });
      toast('Mission report sent to Saved Messages!', 'success');
    } catch {
      toast('Failed to send report', 'error');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => (activeMission ? setSelectedId(null) : navigate(-1))}
            className={`w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform ${
              activeMission ? '' : 'md:hidden'
            }`}
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

        <h1 className="text-[17px] font-bold text-center truncate">
          {activeMission ? activeMission.title : 'Missions'}
        </h1>

        <div className="flex items-center justify-end">
          {!activeMission && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform"
              aria-label="New mission"
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {activeMission ? (
        <div className="p-4 space-y-4 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
          <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-xs text-tg-text-secondary">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-tg-blue" />
                {activeMission.location}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-tg-blue" />
                {activeMission.dateRange}
              </span>
              {activeMission.budgetCode && (
                <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-medium">
                  {activeMission.budgetCode}
                </span>
              )}
            </div>
            {activeMission.notes && (
              <p className="text-xs text-tg-text-secondary whitespace-pre-wrap pt-1 border-t border-tg-border/10">
                {activeMission.notes}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-tg-text-secondary uppercase tracking-wider">
                Checklist ({activeMission.tasks.filter((t) => t.done).length}/{activeMission.tasks.length})
              </h2>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleAiChecklist()}
                className="px-2.5 py-1 rounded-xl bg-tg-blue/10 text-tg-blue text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
              >
                {aiLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                <span>AI Checklist</span>
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
                placeholder="Add checklist item..."
                className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
              />
              <button
                type="button"
                onClick={handleAddTask}
                className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>

            <div className="space-y-1.5">
              {activeMission.tasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTask(t.id)}
                  className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-tg-surface border border-tg-border/15 text-left"
                >
                  {t.done ? (
                    <CheckSquare className="w-4 h-4 text-tg-blue shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-tg-text-hint shrink-0" />
                  )}
                  <span className={`text-xs flex-1 ${t.done ? 'line-through text-tg-text-hint' : 'text-tg-text'}`}>
                    {t.text}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleAiReport()}
              className="flex-1 py-2.5 rounded-xl bg-tg-surface border border-tg-blue/30 text-tg-blue text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>AI Report</span>
            </button>
            <button
              type="button"
              onClick={() => void sendReportToTelegram(activeMission)}
              className="flex-1 py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
            <button
              type="button"
              onClick={() => deleteMission(activeMission.id)}
              className="px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold flex items-center justify-center"
              aria-label="Delete mission"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-3 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
          <div className="relative">
            <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search missions..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue/50"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <p className="text-sm font-semibold text-tg-text">No missions yet</p>
              <p className="text-xs text-tg-text-secondary">
                Tap <strong>+</strong> to create your first mission.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((m) => {
                const done = m.tasks.filter((t) => t.done).length;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 text-left space-y-2 hover:border-tg-blue/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-bold text-tg-text line-clamp-2">{m.title}</h3>
                      {m.budgetCode && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue shrink-0">
                          {m.budgetCode}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-tg-text-secondary">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 text-tg-blue shrink-0" />
                        {m.location}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <Calendar className="w-3 h-3 text-tg-blue shrink-0" />
                        {m.dateRange}
                      </span>
                    </div>
                    {m.tasks.length > 0 && (
                      <div className="text-[10px] text-tg-text-hint">
                        Checklist: {done}/{m.tasks.length} done
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-tg-bg border border-tg-border/20 p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">New Mission</h2>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close">
                <X className="w-4 h-4 text-tg-text-secondary" />
              </button>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mission title (e.g. Onsite PDCA, Training, DQA)"
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location / Province"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
              <input
                type="text"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                placeholder="Date (e.g. Dec 7–11)"
                className="px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
              />
            </div>
            <input
              type="text"
              value={budgetCode}
              onChange={(e) => setBudgetCode(e.target.value)}
              placeholder="Budget / Mission code (optional)"
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes / Objective (optional)"
              rows={2}
              className="w-full px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs"
            />
            <button
              type="button"
              onClick={handleCreateMission}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Create Mission</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
