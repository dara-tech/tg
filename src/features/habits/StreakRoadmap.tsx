'use client';

import React, { useState } from 'react';
import { Flame, Shield, Rocket, Crown, Gem, Zap, Sparkles, Check, Lock } from 'lucide-react';

interface Milestone {
  hours: number;
  label: string;
  title: string;
  insight: string;
  gradient: string;
  shadow: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const MILESTONES: Milestone[] = [
  {
    hours: 12,
    label: '12h',
    title: 'First Reset',
    insight: 'Urge control & dopamine baseline stabilization begins.',
    gradient: 'from-amber-300 via-orange-400 to-rose-400',
    shadow: 'shadow-[0_8px_20px_rgba(251,146,60,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Zap,
  },
  {
    hours: 24,
    label: '24h',
    title: 'Day 1 Clear',
    insight: 'First full 24 hours complete. Sleep & morning energy improve.',
    gradient: 'from-amber-400 via-orange-500 to-rose-500',
    shadow: 'shadow-[0_8px_20px_rgba(249,115,22,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Flame,
  },
  {
    hours: 72,
    label: '72h',
    title: '3-Day Spark',
    insight: 'Brain fog lifts and willpower resistance gets noticeably stronger.',
    gradient: 'from-lime-300 via-emerald-500 to-teal-500',
    shadow: 'shadow-[0_8px_20px_rgba(16,185,129,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Sparkles,
  },
  {
    hours: 168,
    label: '7d',
    title: 'Week Warrior',
    insight: 'Testosterone & drive peak; confidence and focus rise.',
    gradient: 'from-emerald-300 via-emerald-500 to-teal-600',
    shadow: 'shadow-[0_8px_20px_rgba(16,185,129,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Shield,
  },
  {
    hours: 336,
    label: '14d',
    title: 'Momentum',
    insight: 'Deep mental clarity, calm mood, and steady daily energy.',
    gradient: 'from-sky-300 via-blue-500 to-indigo-600',
    shadow: 'shadow-[0_8px_20px_rgba(59,130,246,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Rocket,
  },
  {
    hours: 720,
    label: '30d',
    title: 'Habit Master',
    insight: 'New neural pathways locked in. Discipline feels natural.',
    gradient: 'from-fuchsia-400 via-purple-500 to-violet-600',
    shadow: 'shadow-[0_8px_20px_rgba(168,85,247,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Crown,
  },
  {
    hours: 2160,
    label: '90d',
    title: 'Diamond Legend',
    insight: 'Full 90-day transformation: peak vitality and self-mastery.',
    gradient: 'from-pink-300 via-rose-500 to-purple-600',
    shadow: 'shadow-[0_8px_20px_rgba(236,72,153,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Gem,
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
  const hoursLeft = Math.max(0, nextMilestone.hours - currentHours);

  return (
    <div className="rounded-2xl bg-[#111216] border border-white/10 p-4 space-y-3.5 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">Goal Roadmap</h3>
          <p className="text-[11px] text-white/50">
            {currentHours >= nextMilestone.hours
              ? 'All milestones unlocked!'
              : `${hoursLeft}h left to ${nextMilestone.title}`}
          </p>
        </div>
        <div className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-emerald-400 font-mono">
          {currentHours}h
        </div>
      </div>

      {/* Horizontal Scroll-Right Clay Nodes + Insights */}
      <div className="flex items-stretch gap-2.5 overflow-x-auto scrollbar-hide pb-1 snap-x">
        {MILESTONES.map((m) => {
          const unlocked = currentHours >= m.hours;
          const isSelected = selectedHours === m.hours;
          const Icon = m.Icon;

          return (
            <button
              key={m.hours}
              type="button"
              onClick={() => setSelectedHours(m.hours)}
              className={`snap-start shrink-0 w-[132px] rounded-2xl p-3 text-left border transition-all flex flex-col gap-2 ${
                isSelected
                  ? 'bg-white/[0.07] border-white/25'
                  : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-transform ${
                    unlocked
                      ? `bg-gradient-to-br ${m.gradient} ${m.shadow} text-white`
                      : 'bg-[#1B1D24] border border-white/10 text-white/35 shadow-[inset_0_2px_4px_rgba(255,255,255,0.08)]'
                  }`}
                >
                  <Icon className="w-4.5 h-4.5 drop-shadow" />
                  {unlocked && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-black flex items-center justify-center">
                      <Check className="w-2 h-2 stroke-[3]" />
                    </span>
                  )}
                </div>
                <span className={`text-[11px] font-mono font-bold ${unlocked ? 'text-emerald-400' : 'text-white/45'}`}>
                  {m.label}
                </span>
              </div>

              <div>
                <div className="flex items-center gap-1">
                  <span className="text-xs font-bold text-white truncate">{m.title}</span>
                  {!unlocked && <Lock className="w-2.5 h-2.5 text-white/35 shrink-0" />}
                </div>
                <p className="text-[10px] text-white/50 line-clamp-2 mt-0.5 leading-snug">{m.insight}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Milestone Progress */}
      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] font-bold text-white">{selected.title}</span>
          <p className="text-[10px] text-white/55 truncate">{selected.insight}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-xs font-mono font-bold text-emerald-400">{progressPct}%</span>
          <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden mt-1">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 to-teal-400 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
