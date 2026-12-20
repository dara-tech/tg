import { callGeminiText } from '@/services/plannerAi.service';
import {
  getDailySavingTarget,
  toDateKey,
  useHabitSavingStore,
  type HabitFrequency,
} from '@/store/habitSaving.store';
import { usePlannerStore } from '@/store/planner.store';

export type HabitCategory =
  | 'sleep'
  | 'hydration'
  | 'movement'
  | 'nutrition'
  | 'focus'
  | 'money'
  | 'mind'
  | 'other';

export interface HabitSuggestion {
  title: string;
  frequency: HabitFrequency;
  timeOfDay: string;
  goal: string;
  why: string;
  category: HabitCategory;
}

export interface HabitContext {
  dateLine: string;
  routineLine: string;
  savingLine: string;
  calendarLine: string;
  goalsLine: string;
  existingTitles: string[];
  promptContext: string;
}

export interface HabitAiInput {
  focus: string[];
  note: string;
}

const CALENDAR_STORAGE_KEY = 'tg_calendar_events_v3';

const CATEGORY_DEFAULT_GOAL: Record<HabitCategory, string> = {
  sleep: 'Better sleep',
  hydration: 'Hydration',
  movement: 'More energy',
  nutrition: 'Eat better',
  focus: 'Focus',
  money: 'Save money',
  mind: 'Calm mind',
  other: 'Wellbeing',
};

const VALID_CATEGORIES = new Set(Object.keys(CATEGORY_DEFAULT_GOAL));
const TIME_SLOTS = ['Morning', 'Midday', 'Afternoon', 'Evening', 'Anytime'];

function shiftDate(base: Date, deltaDays: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + deltaDays);
  return d;
}

function fmtMoney(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return rounded.toLocaleString('en-US', {
    maximumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
  });
}

export function buildHabitContext(now: Date = new Date()): HabitContext {
  const habitState = useHabitSavingStore.getState();
  const habits = habitState.habits;
  const todayKey = toDateKey(now);
  const doneToday = habits.filter((h) => h.completedDates.includes(todayKey)).length;
  const existingTitles = habits.map((h) => h.title);

  let routineLine = 'No habits tracked yet';
  if (habits.length > 0) {
    let missedWeekdays = 0;
    for (let i = 1; i <= 6; i++) {
      const d = shiftDate(now, -i);
      const dow = d.getDay();
      if (dow === 0 || dow === 6) continue;
      const key = toDateKey(d);
      if (!habits.some((h) => h.completedDates.includes(key))) missedWeekdays++;
    }
    const parts = [
      `${habits.length} habit${habits.length === 1 ? '' : 's'} tracked`,
      `${doneToday} done today`,
    ];
    if (missedWeekdays > 0) {
      parts.push(`missed ${missedWeekdays} weekday${missedWeekdays === 1 ? '' : 's'} recently`);
    }
    routineLine = parts.join(' · ');
  }

  const savingGoals = habitState.savingGoals;
  const activeSaving = savingGoals
    .filter((g) => g.currentAmount < g.targetAmount)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  let savingLine = 'No saving goals yet';
  if (activeSaving.length > 0) {
    const g = activeSaving[0];
    const remaining = Math.max(0, g.targetAmount - g.currentAmount);
    const daily = getDailySavingTarget(g);
    savingLine = `"${g.title}" · $${fmtMoney(remaining)} to go${
      daily > 0 ? ` · $${fmtMoney(daily)}/day needed` : ''
    }${activeSaving.length > 1 ? ` · +${activeSaving.length - 1} more` : ''}`;
  } else if (savingGoals.length > 0) {
    savingLine = 'All saving goals reached';
  }

  let events: Array<{ date?: string; time?: string }> = [];
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CALENDAR_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) events = parsed;
    }
  } catch {
    events = [];
  }

  const todayEvents = events.filter((e) => e?.date === todayKey);
  let busiest: { count: number; date: Date } | null = null;
  for (let i = 1; i <= 7; i++) {
    const d = shiftDate(now, i);
    const key = toDateKey(d);
    const count = events.filter((e) => e?.date === key).length;
    if (count >= 3 && (!busiest || count > busiest.count)) {
      busiest = { count, date: d };
    }
  }

  let calendarLine = 'No events this week';
  if (todayEvents.length > 0 || busiest) {
    const parts: string[] = [];
    if (todayEvents.length > 0) {
      const times = todayEvents
        .map((e) => (typeof e.time === 'string' ? e.time : ''))
        .filter(Boolean)
        .sort();
      parts.push(
        `${todayEvents.length} event${todayEvents.length === 1 ? '' : 's'} today${
          times[0] ? ` · first at ${times[0]}` : ''
        }`
      );
    } else {
      parts.push('No events today');
    }
    if (busiest) {
      const weekday = busiest.date.toLocaleDateString('en-US', { weekday: 'short' });
      parts.push(`busiest ${weekday} (${busiest.count} events)`);
    }
    calendarLine = parts.join(' · ');
  }

  const plannerGoals = usePlannerStore.getState().goals;
  const activePlanner = plannerGoals
    .map((g) => {
      const deadlineMs = new Date(`${g.deadline}T23:59:59`).getTime();
      const daysLeft = Number.isFinite(deadlineMs)
        ? Math.ceil((deadlineMs - now.getTime()) / 86_400_000)
        : Number.POSITIVE_INFINITY;
      return { title: g.title, daysLeft };
    })
    .filter((g) => g.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  let goalsLine = 'No active planner goals';
  if (activePlanner.length > 0) {
    const next = activePlanner[0];
    const when =
      next.daysLeft <= 0
        ? 'next deadline is today'
        : `next deadline in ${next.daysLeft} day${next.daysLeft === 1 ? '' : 's'}`;
    goalsLine = `${activePlanner.length} active goal${activePlanner.length === 1 ? '' : 's'} · ${when}`;
  } else if (plannerGoals.length > 0) {
    goalsLine = `${plannerGoals.length} goal${plannerGoals.length === 1 ? '' : 's'} in planner`;
  }

  const hour = now.getHours();
  const period = hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
  const dateLine = `${now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })}, ${String(hour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} (${period})`;

  const promptContext = [
    `Date & time: ${dateLine}`,
    `Routine: ${routineLine}`,
    `Saving plan: ${savingLine}`,
    `Calendar: ${calendarLine}`,
    `Planner goals: ${goalsLine}`,
    `Existing habits: ${
      existingTitles.length > 0 ? existingTitles.map((t) => `"${t}"`).join(', ') : 'none'
    }`,
  ].join('\n');

  return { dateLine, routineLine, savingLine, calendarLine, goalsLine, existingTitles, promptContext };
}

function normalizeSuggestions(raw: unknown, existingTitles: string[]): HabitSuggestion[] {
  if (!Array.isArray(raw)) return [];
  const existing = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const seen = new Set<string>();
  const out: HabitSuggestion[] = [];

  for (const item of raw as Array<Record<string, unknown>>) {
    const title = String(item?.title ?? '')
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 64);
    if (!title) continue;
    const key = title.toLowerCase();
    if (existing.has(key) || seen.has(key)) continue;
    seen.add(key);

    const frequency: HabitFrequency =
      String(item?.frequency ?? '').toLowerCase() === 'weekdays' ? 'weekdays' : 'daily';
    const catRaw = String(item?.category ?? '').toLowerCase();
    const category: HabitCategory = VALID_CATEGORIES.has(catRaw)
      ? (catRaw as HabitCategory)
      : 'other';
    const todRaw = String(item?.timeOfDay ?? '').trim().toLowerCase();
    const timeOfDay = TIME_SLOTS.find((t) => t.toLowerCase() === todRaw) ?? 'Anytime';
    const why = String(item?.why ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const goal =
      String(item?.goal ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 28) || CATEGORY_DEFAULT_GOAL[category];

    out.push({ title, frequency, timeOfDay, goal, why, category });
    if (out.length >= 6) break;
  }
  return out;
}

function parseSuggestions(raw: string, existingTitles: string[]): HabitSuggestion[] {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(text.slice(objStart, objEnd + 1)) as { habits?: unknown };
      const habits = normalizeSuggestions(parsed?.habits, existingTitles);
      if (habits.length > 0) return habits;
    } catch {
      // fall through to array parsing
    }
  }

  const arrStart = text.indexOf('[');
  const arrEnd = text.lastIndexOf(']');
  if (arrStart !== -1 && arrEnd > arrStart) {
    try {
      const habits = normalizeSuggestions(JSON.parse(text.slice(arrStart, arrEnd + 1)), existingTitles);
      if (habits.length > 0) return habits;
    } catch {
      // fall through to error
    }
  }
  throw new Error('AI did not return usable habit suggestions. Try again.');
}

export async function suggestHealthyHabits(
  input: HabitAiInput,
  context?: HabitContext
): Promise<HabitSuggestion[]> {
  const ctx = context ?? buildHabitContext();
  const focusLine = input.focus.length > 0 ? input.focus.join(', ') : 'Not specified';
  const note = input.note.replace(/\s+/g, ' ').trim().slice(0, 240);

  const prompt = `You are a supportive habit coach inside a personal Habit & Saving app.
Suggest exactly 4 small, healthy habits that fit this user's real context.

Context:
${ctx.promptContext}
What they want to improve: ${focusLine}
${note ? `Their note: "${note}"` : ''}

Return ONLY a JSON object with this shape:
{"habits":[{"title":"...","frequency":"daily","timeOfDay":"Morning","goal":"Better sleep","why":"...","category":"sleep"}]}

Rules:
- 4 habits total. Each takes 2–15 minutes and is concrete and measurable ("Walk 10 minutes after lunch", never "Exercise more").
- Build positive routines; no shame, no guilt, no medical or dosage claims.
- Do not duplicate or overlap the existing habits listed above.
- category must be one of: sleep, hydration, movement, nutrition, focus, money, mind, other. Use distinct categories across the 4 habits.
- At most one money habit, and if a saving goal has a daily pace, use that exact pace (e.g. "Move $5 to savings each evening").
- frequency is "daily" or "weekdays" (use weekdays only if the habit only makes sense on workdays).
- timeOfDay is one of: Morning, Midday, Afternoon, Evening, Anytime.
- goal is a short 1–2 word benefit label (e.g. "Better sleep", "More energy", "Save money").
- why is one sentence under 20 words explaining why THIS habit fits THIS user's context (reference their habit counts, saving pace, calendar load or goal deadline where relevant).
- title: max 7 words, sentence case, no emoji, no quotes, no trailing period.
- Write titles and why in the same language as the user's note/focus if non-English, otherwise in English.`;

  const text = await callGeminiText(prompt, 1500);
  return parseSuggestions(text, ctx.existingTitles);
}
