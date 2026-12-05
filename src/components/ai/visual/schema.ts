export type VisualBlock =
  | { type: 'heading'; level?: 1 | 2 | 3; text: string }
  | { type: 'markdown'; text: string }
  | { type: 'alert'; variant?: 'info' | 'success' | 'warning' | 'error'; title?: string; text: string }
  | { type: 'card'; title: string; subtitle?: string; value?: string; badge?: string }
  | { type: 'grid'; columns?: 2 | 3; items: Array<{ title: string; value: string; subtitle?: string }> }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'chart'; title?: string; kind?: 'bar' | 'line'; data: Array<{ label: string; value: number }> }
  | { type: 'timeline'; items: Array<{ time: string; title: string; detail?: string }> }
  | { type: 'progress'; label: string; value: number; max?: number }
  | { type: 'code'; language?: string; code: string };

export interface VisualResponseV1 {
  version: '1.0';
  blocks: VisualBlock[];
}

export function parseVisualResponse(raw: string): VisualResponseV1 | null {
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/```json\s*([\s\S]*?)```/i);
  const candidate = jsonMatch ? jsonMatch[1].trim() : trimmed;
  if (!candidate.startsWith('{')) return null;

  try {
    const parsed = JSON.parse(candidate);
    if (
      parsed &&
      parsed.version === '1.0' &&
      Array.isArray(parsed.blocks) &&
      parsed.blocks.every((b: any) => b && typeof b.type === 'string')
    ) {
      return parsed as VisualResponseV1;
    }
  } catch {
    return null;
  }
  return null;
}
