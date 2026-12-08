'use client';

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Play, Pause, RotateCcw, CheckSquare, Square, Plus } from 'lucide-react';

interface FocusTask {
  id: string;
  text: string;
  done: boolean;
}

const FOCUS_KEY = 'tg_focus_tasks_v1';

const MODES = [
  { id: 'focus', label: 'Focus', minutes: 25 },
  { id: 'short', label: 'Short Break', minutes: 5 },
  { id: 'long', label: 'Long Break', minutes: 15 },
] as const;

export default function FocusScreen() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'focus' | 'short' | 'long'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);

  const [tasks, setTasks] = useState<FocusTask[]>(() => {
    try {
      const raw = localStorage.getItem(FOCUS_KEY);
      return raw ? (JSON.parse(raw) as FocusTask[]) : [];
    } catch {
      return [];
    }
  });
  const [newTask, setNewTask] = useState('');

  useEffect(() => {
    localStorage.setItem(FOCUS_KEY, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (mode === 'focus') setSessions((s) => s + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode]);

  const switchMode = (next: 'focus' | 'short' | 'long') => {
    const cfg = MODES.find((m) => m.id === next)!;
    setMode(next);
    setRunning(false);
    setSecondsLeft(cfg.minutes * 60);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const addTask = () => {
    if (!newTask.trim()) return;
    setTasks((prev) => [...prev, { id: `f_${Date.now()}`, text: newTask.trim(), done: false }]);
    setNewTask('');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform md:hidden"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
        <h1 className="text-[17px] font-bold text-center truncate">Focus</h1>
        <div className="flex items-center justify-end">
          <span className="px-2.5 py-1 rounded-full bg-tg-surface border border-tg-border/15 text-[11px] font-semibold text-tg-blue">
            {sessions} done
          </span>
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-5 space-y-4 text-center">
          <div className="flex bg-tg-bg rounded-xl p-1 border border-tg-border/15">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => switchMode(m.id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  mode === m.id ? 'bg-tg-blue text-white' : 'text-tg-text-secondary'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="text-5xl font-bold tracking-tight tabular-nums py-2">
            {mins}:{secs}
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="px-6 py-2.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{running ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode(mode)}
              className="p-2.5 rounded-xl bg-tg-bg border border-tg-border/15 text-tg-text-secondary hover:text-tg-text"
              aria-label="Reset"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
            Today&apos;s Priorities ({tasks.filter((t) => t.done).length}/{tasks.length})
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTask()}
              placeholder="Add focus task..."
              className="flex-1 px-3 py-2 rounded-xl bg-tg-surface border border-tg-border/15 text-xs focus:outline-none focus:border-tg-blue/50"
            />
            <button
              type="button"
              onClick={addTask}
              className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="space-y-1.5">
            {tasks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                }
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
      </div>
    </div>
  );
}
