import { useUIStore } from '@/store/ui.store';

export interface BreakdownItem {
  title: string;
  estMinutes: number;
}

export interface BreakdownResult {
  context: string;
  tasks: BreakdownItem[];
}

export type BreakdownGranularity = 'standard' | 'micro';

export interface BreakdownInput {
  title: string;
  why?: string;
  deadline: string; // YYYY-MM-DD
  people?: string[];
  granularity?: BreakdownGranularity;
}

export interface TaskBreakdownInput {
  goalTitle: string;
  taskTitle: string;
  why?: string;
  people?: string[];
}

export interface TitleInput {
  title: string;
  why?: string;
  context?: string;
  deadline: string;
  people?: string[];
}

function getClientGeminiKey(): string {
  const storeKey = useUIStore.getState().aiApiKey?.trim();
  if (storeKey) return storeKey;
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string> })?.env;
    if (metaEnv?.VITE_GEMINI_API_KEY) return metaEnv.VITE_GEMINI_API_KEY;
    if (metaEnv?.NEXT_PUBLIC_GEMINI_API_KEY) return metaEnv.NEXT_PUBLIC_GEMINI_API_KEY;
  } catch {
    // ignore
  }
  return '';
}

export async function callGeminiText(prompt: string, maxOutputTokens: number): Promise<string> {
  let apiKey = getClientGeminiKey();
  if (!apiKey) {
    throw new Error('Gemini API key missing. Add a key in Settings → AI keys, then try again.');
  }

  const call = (key: string) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

  let res = await call(apiKey);
  if (res.status === 429) {
    const nextKey = useUIStore.getState().rotateGeminiKey();
    if (nextKey && nextKey !== apiKey) {
      apiKey = nextKey;
      res = await call(apiKey);
    }
  }

  if (!res.ok) {
    const bodyText = await res.text().catch(() => '');
    throw new Error(
      `Gemini API error ${res.status}${res.statusText ? ` ${res.statusText}` : ''}${
        bodyText ? `\n${bodyText.slice(0, 400)}` : ''
      }`
    );
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

function normalizeTasks(
  raw: unknown,
  granularity: BreakdownGranularity = 'standard'
): BreakdownItem[] {
  if (!Array.isArray(raw)) return [];
  const micro = granularity === 'micro';
  const min = micro ? 5 : 15;
  const max = micro ? 30 : 180;
  return raw
    .map((item: { title?: unknown; estMinutes?: unknown }) => ({
      title: String(item?.title ?? '').trim(),
      estMinutes: Number(item?.estMinutes ?? (micro ? 10 : 45)),
    }))
    .filter((item) => item.title.length > 0)
    .slice(0, micro ? 30 : 24)
    .map((item) => ({
      title: item.title,
      estMinutes: Math.min(
        max,
        Math.max(min, Math.round(item.estMinutes / 5) * 5 || (micro ? 10 : 45))
      ),
    }));
}

function parseBreakdown(raw: string, granularity: BreakdownGranularity = 'standard'): BreakdownResult {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(text.slice(objStart, objEnd + 1)) as {
        context?: unknown;
        tasks?: unknown;
      };
      const tasks = normalizeTasks(parsed?.tasks, granularity);
      if (tasks.length > 0) {
        return { context: String(parsed?.context ?? '').trim(), tasks };
      }
    } catch {
      // fall through to array parsing
    }
  }

  const arrStart = text.indexOf('[');
  const arrEnd = text.lastIndexOf(']');
  if (arrStart !== -1 && arrEnd > arrStart) {
    const tasks = normalizeTasks(JSON.parse(text.slice(arrStart, arrEnd + 1)), granularity);
    if (tasks.length === 0) throw new Error('AI returned an empty task list.');
    return { context: '', tasks };
  }
  throw new Error('AI did not return a usable plan.');
}

export async function breakdownGoalWithAI(input: BreakdownInput): Promise<BreakdownResult> {
  const daysLeft = Math.max(
    1,
    Math.ceil(
      (new Date(`${input.deadline}T23:59:59`).getTime() - Date.now()) / 86_400_000
    )
  );

  const peopleLine =
    input.people && input.people.length > 0
      ? `People involved: ${input.people.join(', ')} (assign them in where it makes sense)`
      : '';

  const longHorizon = daysLeft > 60;
  const midHorizon = daysLeft > 21 && daysLeft <= 60;
  const micro = input.granularity === 'micro';

  const taskCountRule = micro
    ? `- 18 to 30 micro-steps that span the whole ${daysLeft}-day timeline. Each step must be one tiny, atomic action a person can start immediately without thinking, 5–20 minutes long. Start with a 5-minute first step. Break big milestones into several consecutive small steps.`
    : longHorizon
    ? `- 12 to 20 tasks that span the whole ${daysLeft}-day timeline: an early setup phase, recurring weekly checkpoint/milestone tasks across the middle weeks (name the week, e.g. "Week 4 milestone: ..."), and a final-week wrap-up. The app spreads tasks evenly from today to the deadline, so each task is one milestone step.`
    : midHorizon
    ? `- 8 to 16 tasks paced across the ${daysLeft}-day timeline: start with setup, add checkpoints in the middle, finish with the last big push before the deadline. The app spreads them evenly across the timeline.`
    : '- 5 to 12 tasks, ordered from first action to finish.';

  const sizeRule = micro
    ? '- Each step takes 5–20 minutes; estMinutes is a number 5–30, in multiples of 5.'
    : '- Each task completable in one sitting (15–120 minutes); estMinutes is a number 15–180.';
  const momentumRule = micro
    ? '- The very first step should take under 10 minutes (e.g., "Open the app and pick 5 phrases").'
    : '- Start with one small task (15–30 min) to build momentum.';

  const prompt = `You are a pragmatic project planner inside a personal planning app.

Turn this goal into a short strategy and an ordered ${micro ? 'list of micro-steps' : 'task list'} that both align with the goal and the full timeline.

Goal: ${input.title}
${input.why ? `Why it matters: ${input.why}` : ''}
${peopleLine}
Deadline: ${input.deadline} (${daysLeft} day(s) from today — plan for this whole horizon, not just the next few days)

Return ONLY a JSON object with this shape:
{
  "context": "2-4 sentences: the practical approach to reach this goal across the whole ${daysLeft}-day timeline${longHorizon || midHorizon ? ' (mention the cadence, e.g. weekly milestones)' : ''}. Reference the goal and the people involved. Same language as the goal. No lists, no markdown.",
  "tasks": [{"title": "${micro ? 'Tiny concrete step' : 'Concrete task'}", "estMinutes": ${micro ? 10 : 30}}]
}

Rules for tasks:
${taskCountRule}
${sizeRule}
${momentumRule}
- When people are involved, name the owner inside the task title where it fits (e.g., "Send draft to Dara for review").
- Every step must clearly serve the goal — no generic filler.
- Write in the same language as the goal text.`;

  const text = await callGeminiText(prompt, micro ? 3200 : 2200);
  return parseBreakdown(text, input.granularity);
}

function parseSteps(raw: string): BreakdownItem[] {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(text.slice(objStart, objEnd + 1)) as { steps?: unknown };
      const steps = normalizeTasks(parsed?.steps, 'micro').slice(0, 5);
      if (steps.length > 0) return steps;
    } catch {
      // fall through to array parsing
    }
  }

  const arrStart = text.indexOf('[');
  const arrEnd = text.lastIndexOf(']');
  if (arrStart !== -1 && arrEnd > arrStart) {
    const steps = normalizeTasks(JSON.parse(text.slice(arrStart, arrEnd + 1)), 'micro').slice(0, 5);
    if (steps.length === 0) throw new Error('AI returned an empty step list.');
    return steps;
  }
  throw new Error('AI did not return usable steps.');
}

export async function breakdownTaskWithAI(input: TaskBreakdownInput): Promise<BreakdownItem[]> {
  const peopleLine =
    input.people && input.people.length > 0 ? `People involved: ${input.people.join(', ')}` : '';
  const prompt = `You are a pragmatic project planner inside a personal planning app.

Split ONE task into a short ordered list of micro-steps so it becomes easy to start and finish.

Goal: ${input.goalTitle}
${input.why ? `Why it matters: ${input.why}` : ''}
${peopleLine}
Task to split: ${input.taskTitle}

Return ONLY a JSON object with this shape:
{"steps": [{"title": "Tiny concrete step", "estMinutes": 10}]}

Rules:
- 3 to 5 steps, ordered from first action to done.
- Each step takes 5–20 minutes; estMinutes is a number 5–30, in multiples of 5.
- Steps must be atomic actions (open a file, draft one section, send one message), not vague phases.
- The first step should take under 10 minutes.
- Keep the original meaning of the task; do not add unrelated work.
- Write in the same language as the task text.`;

  const text = await callGeminiText(prompt, 800);
  return parseSteps(text);
}

export async function regenerateGoalTitle(input: TitleInput): Promise<string> {
  const prompt = `You are an editor naming a personal goal inside a planning app.

Current title: ${input.title}
${input.why ? `Description: ${input.why}` : ''}
${input.context ? `Strategy context: ${input.context}` : ''}
Deadline: ${input.deadline}
${input.people && input.people.length > 0 ? `People involved: ${input.people.join(', ')}` : ''}

Return ONLY a JSON object: {"title": "..."}

Rules:
- Write a sharper title: concrete, specific, motivating.
- Keep the original meaning and the same language as the current title.
- Maximum 12 words or 70 characters, no emoji, no quotes inside, no trailing period.`;

  const raw = await callGeminiText(prompt, 200);
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(text.slice(objStart, objEnd + 1)) as { title?: unknown };
      const title = String(parsed?.title ?? '').trim();
      if (title) return title.replace(/^["'“”]+|["'“”]+$/g, '').trim();
    } catch {
      // fall through to raw text
    }
  }

  const fallback = text.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  if (!fallback) throw new Error('AI did not return a title.');
  return fallback.split('\n')[0].slice(0, 120);
}
