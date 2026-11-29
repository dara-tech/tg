'use client';
import { useState } from 'react';
import {
  Flame,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Home,
  BarChart2,
  Plus,
  Users,
  User,
  ArrowRight,
  Sparkles,
  Camera,
  CheckCircle2,
} from 'lucide-react';
import type { MealScanResult, FriendActivity } from '../types';

interface FuelcastDashboardViewProps {
  onOpenScanner: () => void;
  loggedMeals: MealScanResult[];
  dailyGoalCalories?: number;
  caloriesConsumed?: number;
}

export function FuelcastDashboardView({
  onOpenScanner,
  loggedMeals,
  dailyGoalCalories = 2100,
  caloriesConsumed = 230,
}: FuelcastDashboardViewProps) {
  const [activeDateIndex, setActiveDateIndex] = useState<number>(3); // Wednesday 15
  const [currentTab, setCurrentTab] = useState<'home' | 'analytics' | 'community' | 'profile'>('home');

  const daysList = [
    { day: 'Sun', date: 12 },
    { day: 'Mon', date: 13 },
    { day: 'Tue', date: 14 },
    { day: 'Wed', date: 15 },
    { day: 'Thu', date: 16 },
    { day: 'Fri', date: 17 },
    { day: 'Sat', date: 18 },
  ];

  // Dynamically compute consumed macros + logged meals
  const additionalKcal = loggedMeals.reduce((acc, m) => acc + m.totalCalories, 0);
  const totalEaten = caloriesConsumed + additionalKcal;
  const caloriesLeft = Math.max(0, dailyGoalCalories - totalEaten);
  const goalProgressPct = Math.min(100, Math.round((totalEaten / dailyGoalCalories) * 100));

  // Circular gauge circumference (radius = 36)
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * goalProgressPct) / 100;

  // Macros calculation
  const additionalCarbs = loggedMeals.reduce((acc, m) => acc + m.totalCarbs, 0);
  const additionalPro = loggedMeals.reduce((acc, m) => acc + m.totalProtein, 0);
  const additionalFat = loggedMeals.reduce((acc, m) => acc + m.totalFat, 0);

  const carbsVal = 139 + additionalCarbs;
  const proVal = 178 + additionalPro;
  const fatVal = 54 + additionalFat;

  return (
    <div className="w-full min-h-[100dvh] bg-black text-white flex flex-col select-none">
      {/* ── Top Bar ── */}
      <div className="safe-top px-4 pt-3 pb-2.5 flex items-center justify-between border-b border-white/10 sticky top-0 bg-black/95 backdrop-blur-xl z-20">
        {/* Fuelcast Logo + Wordmark */}
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 text-white flex items-center justify-center">
            <svg viewBox="0 0 40 40" fill="none" className="w-full h-full">
              <path d="M6 10L18 6V20L6 16V10Z" fill="currentColor" />
              <path d="M6 30L18 34V20L6 24V30Z" fill="currentColor" />
              <path d="M34 10L22 6V20L34 16V10Z" fill="currentColor" />
              <path d="M34 30L22 34V20L34 24V30Z" fill="currentColor" />
            </svg>
          </div>
          <span className="text-xl font-black tracking-tight text-white">Fuelcast</span>
        </div>

        {/* Right Action Icons: Streak, Refresh, Avatar */}
        <div className="flex items-center gap-2.5">
          {/* Streak Badge */}
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-white shadow-xs">
            <Flame className="w-3.5 h-3.5 text-orange-500 fill-current" />
            <span>8</span>
          </div>

          <button
            onClick={() => window.location.reload()}
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition-all"
            aria-label="Refresh"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="w-8 h-8 rounded-full overflow-hidden border border-white/20 shrink-0">
            <img
              src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"
              alt="Profile"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* ── Main Body ── */}
      <div className="flex-1 px-4 py-4 space-y-5 max-w-lg mx-auto w-full pb-28">
        {/* ── Calendar Date Strip ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-white/70 px-1">
            <button
              onClick={() => setActiveDateIndex((prev) => Math.max(0, prev - 1))}
              className="p-1 hover:text-white"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-white text-xs font-bold">
              Wednesday, 15 Mar 2026
            </span>
            <button
              onClick={() => setActiveDateIndex((prev) => Math.min(daysList.length - 1, prev + 1))}
              className="p-1 hover:text-white"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Days Row */}
          <div className="grid grid-cols-7 gap-1.5">
            {daysList.map((d, i) => {
              const isActive = i === activeDateIndex;
              return (
                <button
                  key={d.day}
                  onClick={() => setActiveDateIndex(i)}
                  className={`flex flex-col items-center py-2 px-1 rounded-2xl transition-all ${
                    isActive
                      ? 'bg-white text-black font-extrabold shadow-lg shadow-white/10'
                      : 'text-white/60 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="text-[10px] font-medium">{d.day}</span>
                  <span className="text-sm font-bold mt-0.5">{d.date}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Today at a Glance Card ── */}
        <div className="bg-[#1c1c1e] border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-base">🚀</span>
              <div>
                <h2 className="text-sm font-bold text-white leading-tight">
                  Today at a Glance
                </h2>
                <p className="text-[11px] text-white/60 font-medium">
                  Calories and macros for today
                </p>
              </div>
            </div>
            <button className="text-white/40 hover:text-white p-1">
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* Calorie Stats & Circular Gauge */}
          <div className="flex items-center justify-between py-2">
            <div>
              <span className="text-4xl font-black text-white tracking-tight">
                {caloriesLeft}
              </span>
              <p className="text-xs font-semibold text-white/60 mt-0.5">
                Calories Left
              </p>
            </div>

            {/* Circular Ring Gauge */}
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 88 88">
                {/* Background Ring */}
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="8"
                />
                {/* Progress Ring */}
                <circle
                  cx="44"
                  cy="44"
                  r={radius}
                  fill="none"
                  stroke="#ff5c00"
                  strokeWidth="8"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-black text-white">
                  {dailyGoalCalories}
                </span>
                <span className="text-[8px] font-bold text-white/60 uppercase">
                  Goal
                </span>
              </div>
            </div>
          </div>

          {/* 3 Macro Progress Bars */}
          <div className="space-y-3 pt-2 border-t border-white/5">
            {/* Carbs */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span className="text-white/80">Crabs</span>
                <span className="text-white">
                  <span className="font-bold">{carbsVal}</span>
                  <span className="text-white/50 text-[10px]"> / 250g</span>
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (carbsVal / 250) * 100)}%` }}
                  className="h-full bg-[#ff5c00] rounded-full transition-all duration-500"
                />
              </div>
            </div>

            {/* Protein */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span className="text-white/80">Protein</span>
                <span className="text-white">
                  <span className="font-bold">{proVal}</span>
                  <span className="text-white/50 text-[10px]"> / 200g</span>
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (proVal / 200) * 100)}%` }}
                  className="h-full bg-[#8b5cf6] rounded-full transition-all duration-500"
                />
              </div>
            </div>

            {/* Fat */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1">
                <span className="text-white/80">Fat</span>
                <span className="text-white">
                  <span className="font-bold">{fatVal}</span>
                  <span className="text-white/50 text-[10px]"> / 50g</span>
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, (fatVal / 50) * 100)}%` }}
                  className="h-full bg-[#06b6d4] rounded-full transition-all duration-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ── Friend Activity Section ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Friend Activity</h3>
            <button className="text-xs text-white/50 hover:text-white flex items-center gap-1 font-semibold">
              <span>See All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Putri Asadel Post Card */}
          <div className="bg-[#1c1c1e] border border-white/10 rounded-3xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80"
                  alt="Putri Asadel"
                  className="w-9 h-9 rounded-full object-cover border border-white/20"
                />
                <div>
                  <h4 className="text-xs font-bold text-white">Putri Asadel</h4>
                  <p className="text-[10px] text-white/50">
                    8:20 AM • Sedjiwa Coffee
                  </p>
                </div>
              </div>
              <button className="text-white/40 hover:text-white p-1">
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-white/90 font-medium">
              Post-run lunch hit different today ☕🍳
            </p>

            {/* Friend's Meal Photo */}
            <div className="w-full h-40 rounded-2xl overflow-hidden border border-white/10 shadow-md">
              <img
                src="https://images.unsplash.com/photo-1540420773420-3366772f4999?w=800&auto=format&fit=crop&q=80"
                alt="Post-run lunch"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Post Nutrition Summary */}
            <div className="flex items-center justify-between text-[11px] font-semibold text-white/80 pt-1">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-2.5 rounded-full bg-orange-500" />
                <span>Calories</span>
                <span className="text-white font-bold">620 kcal</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-2.5 rounded-full bg-[#ff5c00]" />
                <span>Crabs</span>
                <span className="text-white font-bold">72g</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-2.5 rounded-full bg-[#8b5cf6]" />
                <span>Protein</span>
                <span className="text-white font-bold">38g</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-2.5 rounded-full bg-[#06b6d4]" />
                <span>Fat</span>
                <span className="text-white font-bold">21g</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Fuelcast Bottom Navigation Bar ── */}
      <div className="fixed bottom-0 left-0 right-0 safe-bottom bg-black/95 backdrop-blur-xl border-t border-white/10 px-6 py-2.5 z-40 flex items-center justify-between max-w-lg mx-auto">
        <button
          onClick={() => setCurrentTab('home')}
          className={`flex flex-col items-center gap-1 p-1 ${
            currentTab === 'home' ? 'text-white' : 'text-white/40 hover:text-white'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="w-1 h-1 rounded-full bg-orange-500" />
        </button>

        <button
          onClick={() => setCurrentTab('analytics')}
          className={`flex flex-col items-center gap-1 p-1 ${
            currentTab === 'analytics' ? 'text-white' : 'text-white/40 hover:text-white'
          }`}
        >
          <BarChart2 className="w-5 h-5" />
        </button>

        {/* Central Floating Orange Plus Button (Launches Scanner) */}
        <button
          onClick={onOpenScanner}
          className="w-13 h-13 -mt-6 rounded-full bg-[#ff5c00] hover:bg-[#ff6e1a] text-white flex items-center justify-center shadow-xl shadow-orange-500/40 active:scale-95 transition-transform border-4 border-black"
          aria-label="Scan Food"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>

        <button
          onClick={() => setCurrentTab('community')}
          className={`flex flex-col items-center gap-1 p-1 ${
            currentTab === 'community' ? 'text-white' : 'text-white/40 hover:text-white'
          }`}
        >
          <Users className="w-5 h-5" />
        </button>

        <button
          onClick={() => setCurrentTab('profile')}
          className={`flex flex-col items-center gap-1 p-1 ${
            currentTab === 'profile' ? 'text-white' : 'text-white/40 hover:text-white'
          }`}
        >
          <User className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
