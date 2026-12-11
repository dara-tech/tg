import { useUIStore } from '@/store/ui.store';

export interface BreakdownItem {
  title: string;
  estMinutes: number;
}

export interface BreakdownResult {
  context: string;
  tasks: BreakdownItem[];
}

export interface BreakdownInput {
  title: string;
  why?: string;
  deadline: string; // YYYY-MM-DD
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

function normalizeTasks(raw: unknown): BreakdownItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item: { title?: unknown; estMinutes?: unknown }) => ({
      title: String(item?.title ?? '').trim(),
      estMinutes: Number(item?.estMinutes ?? 45),
    }))
    .filter((item) => item.title.length > 0)
    .slice(0, 16)
    .map((item) => ({
      title: item.title,
      estMinutes: Math.min(180, Math.max(15, Math.round(item.estMinutes / 15) * 15 || 45)),
    }));
}

function parseBreakdown(raw: string): BreakdownResult {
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
      const tasks = normalizeTasks(parsed?.tasks);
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
    const tasks = normalizeTasks(JSON.parse(text.slice(arrStart, arrEnd + 1)));
    if (tasks.length === 0) throw new Error('AI returned an empty task list.');
    return { context: '', tasks };
  }
  throw new Error('AI did not return a usable plan.');
}

export async function breakdownGoalWithAI(input: BreakdownInput): Promise<BreakdownResult> {
  let apiKey = getClientGeminiKey();
  if (!apiKey) {
    throw new Error('Gemini API key missing. Add a key in Settings → AI keys, then try again.');
  }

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

  const prompt = `You are a pragmatic project planner inside a personal planning app.

Turn this goal into a short strategy and an ordered task list that both align with the goal.

Goal: ${input.title}
${input.why ? `Why it matters: ${input.why}` : ''}
${peopleLine}
Deadline: ${input.deadline} (${daysLeft} day(s) from today)

Return ONLY a JSON object with this shape:
{
  "context": "2-4 sentences: the practical approach to reach this goal within the deadline. Reference the goal and the people involved. Same language as the goal. No lists, no markdown.",
  "tasks": [{"title": "Concrete task", "estMinutes": 30}]
}

Rules for tasks:
- 5 to 12 tasks, ordered from first action to finish.
- Each task completable in one sitting (15–120 minutes); estMinutes is a number 15–180.
- Start with one small task (15–30 min) to build momentum.
- When people are involved, name the owner inside the task title where it fits (e.g., "Send draft to Dara for review").
- Every task must clearly serve the goal — no generic filler.
- Write in the same language as the goal text.`;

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
            maxOutputTokens: 2200,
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
  const text: string = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  return parseBreakdown(text);
}
