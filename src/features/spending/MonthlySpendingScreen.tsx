'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Car,
  ChevronLeft,
  ChevronRight,
  Film,
  HeartPulse,
  Home,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  Utensils,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  SpendingCategory,
  useSpendingStore,
} from '@/store/spending.store';
import { toast } from '@/components/ui/Toast';

const CATEGORIES: Record<
  SpendingCategory,
  { label: string; Icon: LucideIcon; color: string }
> = {
  food: { label: 'Food & Drink', Icon: Utensils, color: 'bg-amber-500' },
  transport: { label: 'Transport', Icon: Car, color: 'bg-sky-500' },
  shopping: { label: 'Shopping', Icon: ShoppingBag, color: 'bg-pink-500' },
  bills: { label: 'Bills & Utilities', Icon: Zap, color: 'bg-violet-500' },
  rent: { label: 'Rent & Housing', Icon: Home, color: 'bg-indigo-500' },
  entertainment: { label: 'Entertainment', Icon: Film, color: 'bg-emerald-500' },
  health: { label: 'Health', Icon: HeartPulse, color: 'bg-rose-500' },
  other: { label: 'Other', Icon: Package, color: 'bg-zinc-500' },
};

const KHR_PER_USD = 4000;

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(monthKey: string, delta: number) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string) {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function todayDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export default function MonthlySpendingScreen() {
  const router = useRouter();
  const {
    items,
    monthlyBudgetUSD,
    setMonthlyBudgetUSD,
    addSpending,
    deleteSpending,
  } = useSpendingStore();

  const [month, setMonth] = useState(currentMonthKey);
  const [showAdd, setShowAdd] = useState(false);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(monthlyBudgetUSD));

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'KHR'>('USD');
  const [category, setCategory] = useState<SpendingCategory>('food');
  const [date, setDate] = useState(todayDateKey);

  const monthItems = useMemo(
    () =>
      items
        .filter((i) => i.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [items, month]
  );

  const totalUSD = useMemo(
    () =>
      monthItems.reduce(
        (sum, i) => sum + (i.currency === 'USD' ? i.amount : i.amount / KHR_PER_USD),
        0
      ),
    [monthItems]
  );

  const byCategory = useMemo(() => {
    const map = new Map<SpendingCategory, number>();
    for (const i of monthItems) {
      const usd = i.currency === 'USD' ? i.amount : i.amount / KHR_PER_USD;
      map.set(i.category, (map.get(i.category) ?? 0) + usd);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [monthItems]);

  const budgetPct =
    monthlyBudgetUSD > 0 ? Math.min(100, Math.round((totalUSD / monthlyBudgetUSD) * 100)) : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) {
      toast('Enter a valid title and amount', 'info');
      return;
    }
    addSpending({
      title: title.trim(),
      amount: num,
      currency,
      category,
      date: date || todayDateKey(),
    });
    setTitle('');
    setAmount('');
    setShowAdd(false);
    toast('Expense added', 'success');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden select-none">
      {/* Header */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          <button
            type="button"
            onClick={() => router.push('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[15px] font-bold text-tg-text">Monthly Spending</span>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="w-8 h-8 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            aria-label="Add Expense"
          >
            {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 pb-24">
        <div className="max-w-2xl w-full mx-auto space-y-3.5">
          {/* Month Switcher */}
          <div className="flex items-center justify-between bg-tg-surface border border-tg-border/30 rounded-2xl px-3 py-2">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="w-8 h-8 rounded-full hover:bg-tg-bg-secondary flex items-center justify-center text-tg-text-secondary"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-tg-text">{formatMonthLabel(month)}</span>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="w-8 h-8 rounded-full hover:bg-tg-bg-secondary flex items-center justify-center text-tg-text-secondary"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Summary Card */}
          <div className="rounded-2xl bg-tg-surface border border-tg-border/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-tg-text-hint font-medium">Total Spent</p>
                <p className="text-2xl font-bold text-tg-text mt-0.5">
                  ${totalUSD.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBudgetInput(String(monthlyBudgetUSD));
                  setEditingBudget((v) => !v);
                }}
                className="px-3 py-1.5 rounded-full bg-tg-bg-secondary border border-tg-border/30 text-xs font-semibold text-tg-blue"
              >
                Budget: ${monthlyBudgetUSD}
              </button>
            </div>

            {editingBudget && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="flex-1 bg-tg-bg border border-tg-border/30 rounded-xl px-3 py-1.5 text-sm text-tg-text focus:outline-none focus:border-tg-blue"
                  placeholder="Monthly budget (USD)"
                />
                <button
                  type="button"
                  onClick={() => {
                    setMonthlyBudgetUSD(Number(budgetInput) || 0);
                    setEditingBudget(false);
                    toast('Budget updated', 'success');
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-tg-blue text-white text-xs font-semibold"
                >
                  Save
                </button>
              </div>
            )}

            <div className="space-y-1">
              <div className="h-2 rounded-full bg-tg-bg-secondary overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    budgetPct >= 90 ? 'bg-rose-500' : 'bg-tg-blue'
                  }`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
              <p className="text-[11px] text-tg-text-hint text-right">
                {budgetPct}% of ${monthlyBudgetUSD} budget
              </p>
            </div>
          </div>

          {/* Add Expense Form */}
          {showAdd && (
            <form
              onSubmit={handleAdd}
              className="rounded-2xl bg-tg-surface border border-tg-border/30 p-4 space-y-3"
            >
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What did you spend on?"
                className="w-full bg-tg-bg border border-tg-border/30 rounded-xl px-3 py-2 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount"
                  className="flex-1 bg-tg-bg border border-tg-border/30 rounded-xl px-3 py-2 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                />
                <button
                  type="button"
                  onClick={() => setCurrency((c) => (c === 'USD' ? 'KHR' : 'USD'))}
                  className="px-3.5 py-2 rounded-full bg-tg-bg-secondary border border-tg-border/30 text-xs font-bold text-tg-text"
                >
                  {currency}
                </button>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(Object.keys(CATEGORIES) as SpendingCategory[]).map((cat) => {
                  const CatIcon = CATEGORIES[cat].Icon;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-all ${
                        category === cat
                          ? 'bg-tg-blue text-white'
                          : 'bg-tg-bg-secondary text-tg-text-secondary'
                      }`}
                    >
                      <CatIcon className="w-3.5 h-3.5" />
                      <span>{CATEGORIES[cat].label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="bg-tg-bg border border-tg-border/30 rounded-xl px-3 py-1.5 text-xs text-tg-text"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-all"
                >
                  Add Expense
                </button>
              </div>
            </form>
          )}

          {/* Category Breakdown */}
          {byCategory.length > 0 && (
            <div className="rounded-2xl bg-tg-surface border border-tg-border/30 p-4 space-y-2.5">
              <p className="text-xs font-bold text-tg-text-hint uppercase tracking-wider">
                By Category
              </p>
              {byCategory.map(([cat, usd]) => {
                const pct = totalUSD > 0 ? Math.round((usd / totalUSD) * 100) : 0;
                const info = CATEGORIES[cat];
                const CatIcon = info.Icon;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-tg-text inline-flex items-center gap-1.5">
                        <CatIcon className="w-3.5 h-3.5 text-tg-text-secondary" />
                        <span>{info.label}</span>
                      </span>
                      <span className="text-tg-text-secondary font-semibold">
                        ${usd.toFixed(2)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-tg-bg-secondary overflow-hidden">
                      <div className={`h-full rounded-full ${info.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Expense List */}
          <div className="space-y-2">
            {monthItems.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-12 h-12 rounded-2xl bg-tg-surface border border-tg-border/30 flex items-center justify-center mx-auto mb-3">
                  <Wallet className="w-5 h-5 text-tg-blue" />
                </div>
                <p className="text-sm font-semibold text-tg-text">No expenses this month</p>
                <p className="text-xs text-tg-text-hint mt-1">
                  Tap + in the top right to log your first expense.
                </p>
              </div>
            ) : (
              monthItems.map((item) => {
                const info = CATEGORIES[item.category] ?? CATEGORIES.other;
                const CatIcon = info.Icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-tg-surface border border-tg-border/30 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl ${info.color}/15 flex items-center justify-center shrink-0`}>
                        <CatIcon className="w-4 h-4 text-tg-text" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-tg-text truncate">{item.title}</p>
                        <p className="text-[11px] text-tg-text-hint">
                          {info.label} · {item.date}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-bold text-tg-text">
                        {item.currency === 'USD'
                          ? `$${item.amount.toFixed(2)}`
                          : `${item.amount.toLocaleString()} ៛`}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteSpending(item.id)}
                        className="p-1.5 rounded-full text-tg-text-hint hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
