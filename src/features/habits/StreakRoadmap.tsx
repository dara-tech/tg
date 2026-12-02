'use client';

import React, { useState } from 'react';
import { Check, X, ChevronRight } from 'lucide-react';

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
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const selected = MILESTONES.find((m) => m.hours === selectedHours) || nextMilestone;

  const progressPct = Math.min(100, Math.round((currentHours / nextMilestone.hours) * 100));

  return (
    <>
      <div
        onClick={() => setIsFullScreen(true)}
        className="rounded-2xl bg-[#111216] border border-white/10 p-3.5 space-y-3 shadow-xl cursor-pointer active:scale-[0.99] transition-transform"
      >
        {/* Minimal Header */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-white/90 tracking-tight">Roadmap</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono font-bold text-emerald-400">
              {currentHours}h / {nextMilestone.label}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-white/40" />
          </div>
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

        {/* Compact Insight Bar */}
        <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 flex items-center justify-between gap-3">
          <p className="text-[11px] text-white/70 truncate">
            <span className="font-bold text-white mr-1.5">{selected.title}:</span>
            {selected.insight}
          </p>
          <span className="text-[11px] font-mono font-bold text-emerald-400 shrink-0">{progressPct}%</span>
        </div>
      </div>

      {/* Full-Screen 90-Day Roadmap Modal */}
      {isFullScreen && (
        <div className="fixed inset-0 z-[100] bg-black text-white flex flex-col safe-top">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
            <div>
              <h2 className="text-base font-bold">90-Day Roadmap</h2>
              <p className="text-xs text-white/50 font-mono">
                Day {Math.min(90, bestStreak)} / 90 · {currentHours}h
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsFullScreen(false)}
              className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/80 hover:text-white"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* 90-Day Grid */}
            <div className="grid grid-cols-6 gap-2">
              {Array.from({ length: 90 }, (_, idx) => {
                const day = idx + 1;
                const done = day <= bestStreak;
                const isCurrent = day === bestStreak + 1 || (bestStreak >= 90 && day === 90);
                const milestone = MILESTONES.find((m) => m.hours === day * 24);

                return (
                  <div
                    key={day}
                    className={`aspect-square rounded-2xl flex flex-col items-center justify-center gap-0.5 text-xs font-mono transition-all ${
                      done
                        ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                        : isCurrent
                          ? 'bg-white/10 border border-white/50 text-white'
                          : 'bg-[#111216] border border-white/5 text-white/35'
                    }`}
                  >
                    {milestone ? (
                      <img
                        src={milestone.iconUrl}
                        alt={milestone.title}
                        className={`w-6 h-6 object-contain ${done ? '' : 'opacity-45 grayscale'}`}
                      />
                    ) : null}
                    <span className="text-[10px] font-bold">{day}</span>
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
