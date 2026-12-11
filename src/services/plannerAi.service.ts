import { useUIStore } from '@/store/ui.store';

export interface BreakdownItem {
  title: string;
  estMinutes: number;
}

export interface BreakdownInput {
  title: string;
  why?: string;
  deadline: string; // YYYY-MM-DD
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

function parseBreakdown(raw: string): BreakdownItem[] {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end === -1) throw new Error('AI did not return a JSON task list.');
  const parsed = JSON.parse(text.slice(start, end + 1));
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('AI returned an empty task list.');
  }
  return parsed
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

export async function breakdownGoalWithAI(input: BreakdownInput): Promise<BreakdownItem[]> {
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

  const prompt = `You are a pragmatic project planner inside a personal planning app.

Break this goal into an ordered, actionable task list.

Goal: ${input.title}
${input.why ? `Why it matters: ${input.why}` : ''}
Deadline: ${input.deadline} (${daysLeft} day(s) from today)

Rules:
- 5 to 12 tasks, ordered from first action to finish.
- Each task must be concrete and completable in one sitting (15–120 minutes).
- estMinutes must be a number between 15 and 180.
- Vary effort types; include a small first task (15–30 min) to build momentum.
- Write task titles in the same language as the goal text.
- Return ONLY a JSON array, no explanations. Example format:
[{"title":"Draft outline","estMinutes":30},{"title":"Write section 1","estMinutes":60}]`;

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
            maxOutputTokens: 2000,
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
