'use client';

import React, { useState } from 'react';
import { Flame, Shield, Rocket, Crown, Gem, Check, Lock } from 'lucide-react';

interface Milestone {
  days: number;
  label: string;
  title: string;
  subtitle: string;
  gradient: string;
  shadow: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const MILESTONES: Milestone[] = [
  {
    days: 3,
    label: '3d',
    title: 'First Spark',
    subtitle: '3-day consistency unlocked',
    gradient: 'from-amber-400 via-orange-500 to-rose-500',
    shadow: 'shadow-[0_8px_20px_rgba(249,115,22,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Flame,
  },
  {
    days: 7,
    label: '7d',
    title: 'Week Warrior',
    subtitle: '7-day habit shield earned',
    gradient: 'from-emerald-300 via-emerald-500 to-teal-600',
    shadow: 'shadow-[0_8px_20px_rgba(16,185,129,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Shield,
  },
  {
    days: 14,
    label: '14d',
    title: 'Momentum',
    subtitle: '2 weeks of pure focus',
    gradient: 'from-sky-300 via-blue-500 to-indigo-600',
    shadow: 'shadow-[0_8px_20px_rgba(59,130,246,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Rocket,
  },
  {
    days: 30,
    label: '30d',
    title: 'Habit Master',
    subtitle: '30-day lifestyle locked in',
    gradient: 'from-fuchsia-400 via-purple-500 to-violet-600',
    shadow: 'shadow-[0_8px_20px_rgba(168,85,247,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Crown,
  },
  {
    days: 90,
    label: '90d',
    title: 'Diamond Legend',
    subtitle: '90-day elite consistency',
    gradient: 'from-pink-300 via-rose-500 to-purple-600',
    shadow: 'shadow-[0_8px_20px_rgba(236,72,153,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)]',
    Icon: Gem,
  },
];

export function StreakRoadmap({ bestStreak }: { bestStreak: number }) {
  const nextMilestone = MILESTONES.find((m) => m.days > bestStreak) || MILESTONES[MILESTONES.length - 1];
  const [selectedDays, setSelectedDays] = useState<number>(nextMilestone.days);
  const selected = MILESTONES.find((m) => m.days === selectedDays) || nextMilestone;

  const progressPct = Math.min(100, Math.round((bestStreak / nextMilestone.days) * 100));

  return (
    <div className="rounded-2xl bg-[#111216] border border-white/10 p-4 space-y-4 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">Goal Roadmap</h3>
          <p className="text-[11px] text-white/50">
            {bestStreak >= nextMilestone.days
              ? 'All milestones unlocked!'
              : `${nextMilestone.days - bestStreak}d left to ${nextMilestone.title}`}
          </p>
        </div>
        <div className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-emerald-400">
          {bestStreak}d Streak
        </div>
      </div>

      {/* Interactive Clay Nodes */}
      <div className="relative flex items-center justify-between gap-2 pt-1 pb-2 overflow-x-auto scrollbar-hide">
        {/* Connecting Track */}
        <div className="absolute left-6 right-6 top-7 h-1 bg-white/10 rounded-full -z-0" />

        {MILESTONES.map((m) => {
          const unlocked = bestStreak >= m.days;
          const isSelected = selectedDays === m.days;
          const Icon = m.Icon;

          return (
            <button
              key={m.days}
              type="button"
              onClick={() => setSelectedDays(m.days)}
              className="relative z-10 flex flex-col items-center gap-1.5 min-w-[54px] group focus:outline-none"
            >
              {/* 3D Clay Icon */}
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                  unlocked
                    ? `bg-gradient-to-br ${m.gradient} ${m.shadow} text-white`
                    : 'bg-[#1B1D24] border border-white/10 text-white/35 shadow-[inset_0_2px_4px_rgba(255,255,255,0.08)]'
                } ${isSelected ? 'scale-110 ring-2 ring-white/80 ring-offset-2 ring-offset-[#111216]' : 'group-hover:scale-105'}`}
              >
                <Icon className="w-5 h-5 drop-shadow" />
                {unlocked && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <span className={`text-[11px] font-semibold ${unlocked ? 'text-white' : 'text-white/45'}`}>
                {m.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Milestone Detail Card */}
      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-white">{selected.title}</span>
            {bestStreak < selected.days && <Lock className="w-3 h-3 text-white/40" />}
          </div>
          <p className="text-[11px] text-white/55 truncate mt-0.5">{selected.subtitle}</p>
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
