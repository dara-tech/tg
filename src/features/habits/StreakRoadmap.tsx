'use client';

import React, { useState } from 'react';
import { Check, ChevronRight, X } from 'lucide-react';

interface Milestone {
  hours: number;
  day?: number;
  label: string;
  title: string;
  insight: string;
  iconUrl: string;
}

const MILESTONES: Milestone[] = [
  {
    hours: 12,
    label: '12h',
    title: 'Reset',
    insight: 'Urge control & dopamine baseline stabilization begins.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/High%20voltage/3D/high_voltage_3d.png',
  },
  {
    hours: 24,
    day: 1,
    label: '24h',
    title: 'Day 1',
    insight: 'First 24h complete. Sleep & morning energy improve.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png',
  },
  {
    hours: 72,
    day: 3,
    label: '72h',
    title: 'Spark',
    insight: 'Brain fog lifts and willpower gets noticeably stronger.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Sparkles/3D/sparkles_3d.png',
  },
  {
    hours: 168,
    day: 7,
    label: '7d',
    title: 'Warrior',
    insight: 'Testosterone & drive peak; confidence and focus rise.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Shield/3D/shield_3d.png',
  },
  {
    hours: 336,
    day: 14,
    label: '14d',
    title: 'Momentum',
    insight: 'Deep mental clarity, calm mood, and steady energy.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Rocket/3D/rocket_3d.png',
  },
  {
    hours: 720,
    day: 30,
    label: '30d',
    title: 'Master',
    insight: 'New neural pathways locked in. Discipline feels natural.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Crown/3D/crown_3d.png',
  },
  {
    hours: 2160,
    day: 90,
    label: '90d',
    title: 'Legend',
    insight: 'Full 90-day transformation: peak vitality and mastery.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Gem%20stone/3D/gem_stone_3d.png',
  },
];

export function StreakRoadmap({
  bestStreak = 0,
  totalHours,
}: {
  bestStreak?: number;
  totalHours?: number;
}) {
  const currentHours = totalHours ?? bestStreak * 24;
  const nextMilestone = MILESTONES.find((m) => m.hours > currentHours) || MILESTONES[MILESTONES.length - 1];
  const [selectedHours, setSelectedHours] = useState<number>(nextMilestone.hours);
  const [showFullMap, setShowFullMap] = useState<boolean>(false);
  const [animateIn, setAnimateIn] = useState<boolean>(false);
  const [selectedTarget, setSelectedTarget] = useState<number>(1);
  const selected = MILESTONES.find((m) => m.hours === selectedHours) || nextMilestone;

  React.useEffect(() => {
    if (!showFullMap) {
      setAnimateIn(false);
      return;
    }
    const id = requestAnimationFrame(() => setAnimateIn(true));
    return () => cancelAnimationFrame(id);
  }, [showFullMap]);

  const progressPct = Math.min(100, Math.round((currentHours / nextMilestone.hours) * 100));

  return (
    <>
      <div
        onClick={() => setShowFullMap(true)}
        className="rounded-2xl bg-tg-surface border border-tg-border/20 p-3.5 space-y-3 shadow-sm cursor-pointer active:scale-[0.99] transition-transform"
      >
        {/* Minimal Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tg-text-secondary">Roadmap</span>
            <ChevronRight className="w-3 h-3 text-tg-text-hint" />
          </div>
          <span className="text-[11px] font-mono font-semibold text-tg-text-hint">
            <span className="text-tg-blue">{currentHours}h</span> / {nextMilestone.label}
          </span>
        </div>

        {/* Horizontal Scroll-Right 3D Clay Icons */}
        <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-hide pb-0.5 snap-x">
          {MILESTONES.map((m) => {
            const unlocked = currentHours >= m.hours;
            const isSelected = selectedHours === m.hours;

            return (
              <button
                key={m.hours}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedHours(m.hours);
                }}
                className={`snap-start shrink-0 w-[62px] py-1.5 flex flex-col items-center gap-1.5 transition-all focus:outline-none ${
                  isSelected ? 'scale-110' : 'opacity-85 hover:opacity-100'
                }`}
              >
                <div className="relative">
                  <img
                    src={m.iconUrl}
                    alt={m.title}
                    className={`w-10 h-10 object-contain drop-shadow-md transition-all ${
                      unlocked ? 'opacity-100' : 'opacity-35 grayscale'
                    }`}
                  />
                  {unlocked && (
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-tg-blue text-white flex items-center justify-center shadow">
                      <Check className="w-2 h-2 stroke-[3]" />
                    </span>
                  )}
                </div>
                <span className={`text-[10px] font-mono font-bold ${unlocked ? 'text-tg-blue' : 'text-tg-text-hint'}`}>
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Insight + quiet progress hairline */}
        <div className="rounded-xl bg-tg-bg/60 border border-tg-border/15 px-3.5 py-2.5 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-tg-text-hint">
              {selected.title}
            </span>
            <span className="text-[10px] font-mono font-semibold text-tg-blue">{progressPct}%</span>
          </div>
          <p className="text-[11px] text-tg-text-secondary leading-relaxed">{selected.insight}</p>
          <div className="h-[2px] rounded-full bg-tg-border/30 overflow-hidden">
            <div
              className="h-full rounded-full bg-tg-blue transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Full-Screen 90-Day Roadmap Modal */}
      {showFullMap && (
        <div className="fixed inset-0 z-[100] bg-tg-bg text-tg-text flex flex-col">
          <header className="relative z-20 shrink-0 bg-transparent pt-[max(env(safe-area-inset-top),8px)]">
            <div className="relative h-[52px] px-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowFullMap(false)}
                className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center hover:bg-tg-bg-secondary shrink-0"
                aria-label="Close Roadmap"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="absolute left-1/2 -translate-x-1/2 text-[15px] font-semibold text-tg-text pointer-events-none">
                90-Day Roadmap
              </span>
              <span className="px-2 text-xs font-mono font-semibold text-tg-blue">
                Day {Math.min(90, bestStreak)} / 90
              </span>
            </div>
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-4">
            {/* Hero Flame + Streak Title */}
            <div className="flex flex-col items-center justify-center text-center pt-1 pb-2 space-y-1.5">
              <img
                src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                alt="Streak Flame"
                className="w-16 h-16 object-contain"
              />
              <h2 className="text-xl font-bold text-tg-text">
                {bestStreak} {bestStreak === 1 ? 'Day' : 'Days'} Streak
              </h2>
              <p className="text-xs text-tg-text-secondary">Your energy is getting stronger.</p>
            </div>

            {/* Highest Streak Banner */}
            <div className="rounded-t-2xl bg-tg-text text-tg-bg px-4 py-2 text-center text-[11px] font-medium flex items-center justify-center gap-1.5">
              <span>You have the highest streak of <strong className="font-bold">{bestStreak} Days</strong></span>
              <img
                src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                alt="Fire"
                className="w-3.5 h-3.5 object-contain"
              />
            </div>

            {/* Monthly Calendar Card */}
            <div className="-mt-4 rounded-2xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
              <div className="text-center text-xs font-bold text-tg-text">
                {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-tg-text-hint">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-2 gap-x-1 text-center">
                {(() => {
                  const now = new Date();
                  const year = now.getFullYear();
                  const month = now.getMonth();
                  const todayDate = now.getDate();
                  const firstDay = new Date(year, month, 1).getDay();
                  const daysInMonth = new Date(year, month + 1, 0).getDate();
                  const cells: React.ReactNode[] = [];

                  for (let i = 0; i < firstDay; i++) {
                    cells.push(<div key={`empty-${i}`} />);
                  }
                  for (let d = 1; d <= daysInMonth; d++) {
                    const isToday = d === todayDate;
                    const isDone = d < todayDate && todayDate - d <= bestStreak;
                    const isFuture = d > todayDate;
                    cells.push(
                      <div key={d} className="flex flex-col items-center gap-1">
                        <span
                          className={`text-[10px] font-medium ${
                            isToday ? 'text-tg-blue font-bold' : 'text-tg-text-secondary'
                          }`}
                        >
                          {isToday ? 'Today' : d}
                        </span>
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center ${
                            isToday
                              ? 'border-2 border-dashed border-tg-blue bg-tg-blue/10'
                              : ''
                          }`}
                        >
                          {isDone ? (
                            <img
                              src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                              alt="Done"
                              className="w-5 h-5 object-contain"
                            />
                          ) : isFuture ? (
                            <span className="text-[11px] opacity-35">🔒</span>
                          ) : !isToday ? (
                            <span className="w-4 h-4 rounded-full border border-tg-border/30 flex items-center justify-center text-[8px] text-tg-text-hint">
                              ✕
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  }
                  return cells;
                })()}
              </div>
            </div>

            {/* ALL BADGES */}
            <div className="space-y-2.5 pt-1">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-tg-text-secondary px-1">
                All Badges
              </h3>
              <div className="grid grid-cols-5 gap-2.5">
                {MILESTONES.map((m) => {
                  const unlocked = currentHours >= m.hours;
                  const isSelected = selectedTarget === (m.day ?? 0);
                  return (
                    <button
                      key={m.hours}
                      type="button"
                      onClick={() => setSelectedTarget(m.day ?? 0)}
                      className={`rounded-2xl p-2 bg-tg-surface border flex flex-col items-center gap-1 transition-transform active:scale-95 ${
                        isSelected ? 'border-tg-blue' : 'border-tg-border/15'
                      }`}
                    >
                      <img
                        src={m.iconUrl}
                        alt={m.title}
                        className={`w-9 h-9 object-contain ${unlocked ? 'opacity-100' : 'opacity-35 grayscale'}`}
                      />
                      <span className="text-[9px] font-semibold text-tg-text-secondary truncate w-full text-center">
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const m = MILESTONES.find((item) => (item.day ?? 0) === selectedTarget);
                if (!m) return null;
                return (
                  <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3 flex items-center gap-3 shadow-sm">
                    <img src={m.iconUrl} alt={m.title} className="w-9 h-9 object-contain shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-tg-text">
                        {m.title} ({m.label})
                      </div>
                      <p className="text-[11px] text-tg-text-secondary leading-snug">{m.insight}</p>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Bottom Action */}
            <button
              type="button"
              onClick={() => setShowFullMap(false)}
              className="w-full py-3.5 rounded-2xl bg-tg-blue text-white font-semibold text-sm shadow-sm active:scale-[0.99] transition-transform"
            >
              Back to Habit Tracker
            </button>
          </div>
        </div>
      )}
    </>
  );
}
