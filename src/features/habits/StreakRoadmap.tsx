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
        className="rounded-2xl bg-[#111216] border border-white/10 p-3.5 space-y-3 shadow-xl cursor-pointer active:scale-[0.99] transition-transform"
      >
        {/* Minimal Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-white/90 tracking-tight">Roadmap</span>
            <ChevronRight className="w-3.5 h-3.5 text-white/40" />
          </div>
          <span className="text-[11px] font-mono font-bold text-emerald-400">
            {currentHours}h / {nextMilestone.label}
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
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow">
                      <Check className="w-2 h-2 stroke-[3]" />
                    </span>
                  )}
                </div>
                <span className={`text-[10px] font-mono font-bold ${unlocked ? 'text-emerald-400' : 'text-white/50'}`}>
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Centered Quote Insight Bar */}
        <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-center space-y-1">
          <p className="text-[11px] text-white/80 italic leading-relaxed">
            “<span className="font-bold not-italic text-white mr-1">{selected.title}:</span>
            {selected.insight}”
          </p>
          <div className="text-[10px] font-mono font-bold text-emerald-400">{progressPct}%</div>
        </div>
      </div>

      {/* Full-Screen 90-Day Roadmap Modal */}
      {showFullMap && (
        <div className="fixed inset-0 z-[100] bg-tg-bg text-tg-text flex flex-col">
          <header className="relative z-20 shrink-0 bg-transparent pt-[max(0px,calc(env(safe-area-inset-top)-8px))]">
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
              <span className="px-2 text-xs font-mono font-semibold text-emerald-500">
                Day {Math.min(90, bestStreak)} / 90
              </span>
            </div>
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-5">
            {/* Hero Flame */}
            <div className="flex flex-col items-center justify-center pt-2 pb-1">
              <img
                src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                alt="Streak Flame"
                className="w-16 h-16 object-contain mix-blend-multiply animate-[bounce_3s_ease-in-out_infinite]"
              />
            </div>

            {/* 7-Day Weekly Streak Card */}
            <div className="rounded-3xl bg-tg-surface border border-tg-border/15 p-4 shadow-sm space-y-3">
              <div className="grid grid-cols-7 gap-2">
                {['Sun', 'Mon', 'Tu', 'We', 'Th', 'Fr', 'Sat'].map((dayLabel, idx) => {
                  const activeDays = bestStreak >= 7 ? 7 : bestStreak;
                  const isDone = idx < activeDays;
                  return (
                    <div key={dayLabel} className="flex flex-col items-center gap-1.5">
                      <span
                        className={`text-[11px] font-medium ${
                          isDone ? 'text-tg-blue font-semibold' : 'text-tg-text-hint'
                        }`}
                      >
                        {dayLabel}
                      </span>
                      <div
                        style={{ transitionDelay: `${idx * 60}ms` }}
                        className={`w-full h-12 rounded-2xl border flex items-center justify-center transition-all duration-500 ${
                          animateIn ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
                        } ${
                          isDone
                            ? 'bg-tg-blue/10 border-tg-blue/25'
                            : 'bg-tg-bg/60 border-tg-border/15'
                        }`}
                      >
                        {isDone && (
                          <img
                            src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                            alt="Done"
                            className="w-6 h-6 object-contain"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-tg-border/10 flex items-center justify-between">
                <span className="text-xs font-semibold text-tg-text flex items-center gap-1.5">
                  <img
                    src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png"
                    alt="Fire"
                    className="w-4 h-4 object-contain"
                  />
                  Days Streak!
                </span>
                <span className="text-sm font-mono font-bold text-tg-text">
                  {String(bestStreak).padStart(2, '0')}
                </span>
              </div>
            </div>

            {/* Streak Challenge */}
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-tg-text px-1">Streak Challenge</h3>
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 shadow-sm space-y-2.5">
                <div className="h-3 w-full rounded-full bg-tg-bg-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-tg-blue transition-all duration-700 ease-out"
                    style={{
                      width: animateIn
                        ? `${Math.min(100, Math.round((Math.min(90, bestStreak) / 90) * 100))}%`
                        : '0%',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-tg-text-secondary font-medium">
                  <span>90 days challenge</span>
                  <span>Day {Math.min(90, bestStreak)} of 90</span>
                </div>
              </div>
            </div>

            {/* Streak Stats 2-Column */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 shadow-sm flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-tg-blue/10 flex items-center justify-center shrink-0">
                  <img
                    src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Alarm%20clock/3D/alarm_clock_3d.png"
                    alt="Started"
                    className="w-6 h-6 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-tg-text truncate">
                    {new Date(Date.now() - Math.max(0, bestStreak - 1) * 86400000).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </div>
                  <div className="text-[11px] text-tg-text-hint">Streak started</div>
                </div>
              </div>
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 shadow-sm flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0">
                  <img
                    src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Trophy/3D/trophy_3d.png"
                    alt="Record"
                    className="w-6 h-6 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-tg-text truncate">
                    {bestStreak} {bestStreak === 1 ? 'day' : 'days'}
                  </div>
                  <div className="text-[11px] text-tg-text-hint">Streak record</div>
                </div>
              </div>
            </div>

            {/* Streak Milestones */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-tg-text px-1">Streak milestones</h3>
              <div className="grid grid-cols-4 gap-3">
                {[1, 7, 14, 30].map((target) => {
                  const reached = bestStreak >= target;
                  const pct = Math.min(100, Math.round((bestStreak / target) * 100));
                  const radius = 28;
                  const circumference = 2 * Math.PI * radius;
                  const offset = circumference - ((animateIn ? pct : 0) / 100) * circumference;
                  const isSelected = selectedTarget === target;
                  return (
                    <button
                      key={target}
                      type="button"
                      onClick={() => setSelectedTarget(target)}
                      className={`flex flex-col items-center gap-1.5 transition-transform active:scale-95 ${
                        isSelected ? 'scale-105' : ''
                      }`}
                    >
                      <div className="relative w-16 h-16 flex items-center justify-center">
                        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                          <circle
                            cx="32"
                            cy="32"
                            r={radius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="4"
                            className="text-tg-border/20"
                          />
                          <circle
                            cx="32"
                            cy="32"
                            r={radius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="4"
                            strokeLinecap="round"
                            strokeDasharray={circumference}
                            strokeDashoffset={offset}
                            className={`transition-all duration-700 ease-out ${
                              reached ? 'text-tg-blue' : 'text-tg-blue/60'
                            }`}
                          />
                        </svg>
                        <span
                          className={`absolute text-base font-bold ${
                            reached ? 'text-tg-blue' : 'text-tg-text-secondary'
                          }`}
                        >
                          {target}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-tg-text-secondary">
                        {target} {target === 1 ? 'day' : 'days'}
                      </span>
                      <span className="text-[9px] font-mono text-tg-text-hint">{pct}%</span>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const m = MILESTONES.find((item) => item.day === selectedTarget);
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
          </div>
        </div>
      )}
    </>
  );
}
