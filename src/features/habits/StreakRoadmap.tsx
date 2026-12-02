'use client';

import React, { useState } from 'react';
import { Check } from 'lucide-react';

interface Milestone {
  hours: number;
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
    label: '24h',
    title: 'Day 1',
    insight: 'First 24h complete. Sleep & morning energy improve.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Fire/3D/fire_3d.png',
  },
  {
    hours: 72,
    label: '72h',
    title: 'Spark',
    insight: 'Brain fog lifts and willpower gets noticeably stronger.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Sparkles/3D/sparkles_3d.png',
  },
  {
    hours: 168,
    label: '7d',
    title: 'Warrior',
    insight: 'Testosterone & drive peak; confidence and focus rise.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Shield/3D/shield_3d.png',
  },
  {
    hours: 336,
    label: '14d',
    title: 'Momentum',
    insight: 'Deep mental clarity, calm mood, and steady energy.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Rocket/3D/rocket_3d.png',
  },
  {
    hours: 720,
    label: '30d',
    title: 'Master',
    insight: 'New neural pathways locked in. Discipline feels natural.',
    iconUrl: 'https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Crown/3D/crown_3d.png',
  },
  {
    hours: 2160,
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
  const selected = MILESTONES.find((m) => m.hours === selectedHours) || nextMilestone;

  const progressPct = Math.min(100, Math.round((currentHours / nextMilestone.hours) * 100));

  return (
    <div className="rounded-2xl bg-[#111216] border border-white/10 p-3.5 space-y-3 shadow-xl">
      {/* Minimal Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-white/90 tracking-tight">Roadmap</span>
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
              onClick={() => setSelectedHours(m.hours)}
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

      {/* 1 to 90 Day-by-Day Road Line */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono text-white/45">
          <span>Day {Math.min(90, bestStreak)} / 90</span>
          <span>{Math.min(100, Math.round((bestStreak / 90) * 100))}%</span>
        </div>
        <div className="relative flex items-center gap-1 overflow-x-auto scrollbar-hide py-1">
          {Array.from({ length: 90 }, (_, idx) => {
            const day = idx + 1;
            const done = day <= bestStreak;
            const isCurrent = day === bestStreak + 1 || (bestStreak >= 90 && day === 90);
            return (
              <div key={day} className="flex items-center shrink-0">
                <div
                  title={`Day ${day}`}
                  className={`rounded-full transition-all ${
                    done
                      ? 'w-2 h-2 bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]'
                      : isCurrent
                        ? 'w-2.5 h-2.5 bg-white ring-2 ring-emerald-400/60'
                        : 'w-1.5 h-1.5 bg-white/15'
                  }`}
                />
                {day < 90 && (
                  <div className={`w-1.5 h-0.5 ${done ? 'bg-emerald-400/60' : 'bg-white/10'}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Insight Bar */}
      <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 flex items-center justify-between gap-3">
        <p className="text-[11px] text-white/70 truncate">
          <span className="font-bold text-white mr-1.5">{selected.title}:</span>
          {selected.insight}
        </p>
        <span className="text-[11px] font-mono font-bold text-emerald-400 shrink-0">{progressPct}%</span>
      </div>
    </div>
  );
}
