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
  const selected = MILESTONES.find((m) => m.hours === selectedHours) || nextMilestone;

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
          <header className="relative z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 pt-[env(safe-area-inset-top)]">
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

          <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4">
            <div className="grid grid-cols-5 gap-2.5">
              {Array.from({ length: 90 }, (_, idx) => {
                const day = idx + 1;
                const done = day <= bestStreak;
                const isCurrent = day === bestStreak + 1 || (bestStreak >= 90 && day === 90);
                const milestone = MILESTONES.find((m) => m.day === day);

                return (
                  <div
                    key={day}
                    className={`rounded-2xl p-2 flex flex-col items-center justify-center gap-1 min-h-[64px] border transition-all ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                        : isCurrent
                          ? 'bg-tg-surface border-tg-blue/50 text-tg-text shadow-sm'
                          : 'bg-tg-surface/50 border-tg-border/15 text-tg-text-hint'
                    }`}
                  >
                    {milestone ? (
                      <img
                        src={milestone.iconUrl}
                        alt={milestone.title}
                        className={`w-7 h-7 object-contain ${done ? 'opacity-100' : 'opacity-40 grayscale'}`}
                      />
                    ) : (
                      <span className="text-xs font-mono font-bold">{day}</span>
                    )}
                    <span className="text-[9px] font-medium opacity-75">
                      {milestone ? milestone.title : `Day ${day}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
