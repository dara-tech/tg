import { callGeminiText } from './plannerAi.service';

export interface AutoChatDraftInput {
  targetName: string;
  instruction: string;
  tone: string;
  scheduledAt: number;
}

function parseMessage(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(text.slice(objStart, objEnd + 1)) as { message?: unknown };
      const message = String(parsed?.message ?? '').trim();
      if (message) return message.slice(0, 1500);
    } catch {
      // fall through to raw text
    }
  }

  const fallback = text.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  if (!fallback) throw new Error('AI did not return a message.');
  return fallback.split('\n').slice(0, 6).join('\n').slice(0, 1500);
}

export async function generateAutoChatMessage(input: AutoChatDraftInput): Promise<string> {
  const when = new Date(input.scheduledAt).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const prompt = `You are writing one short Telegram message that I will send later from my own account.

Recipient: ${input.targetName}
What the message should be about (my instruction): ${input.instruction}
Tone: ${input.tone}
Scheduled send time: ${when}

Return ONLY a JSON object: {"message": "..."}

Rules:
- Write in the same language as the instruction (keep Khmer/English mixing if the instruction mixes them).
- Sound like a real person texting, not an assistant or a template.
- 1 to 4 short sentences, under 400 characters. No markdown, no quotes around the message, no hashtags.
- At most 2 emoji, and only if the tone is Warm, Friendly or Playful.
- Do not invent facts, names, places or promises that are not in the instruction.
- No placeholders like [name] unless the instruction gives one.`;

  const raw = await callGeminiText(prompt, 500);
  return parseMessage(raw);
}

export interface AutoChatTemplateInput {
  instruction: string;
  tone: string;
}

export interface AutoChatTemplateDraft {
  name: string;
  message: string;
}

function parseTemplate(raw: string): AutoChatTemplateDraft {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const objStart = text.indexOf('{');
  const objEnd = text.lastIndexOf('}');
  if (objStart !== -1 && objEnd > objStart) {
    try {
      const parsed = JSON.parse(text.slice(objStart, objEnd + 1)) as {
        name?: unknown;
        message?: unknown;
      };
      const message = String(parsed?.message ?? '').trim().slice(0, 1500);
      if (message) {
        const name = String(parsed?.name ?? '').trim().slice(0, 40) || 'My template';
        return { name, message };
      }
    } catch {
      // fall through to raw text
    }
  }

  return { name: 'My template', message: parseMessage(text) };
}

export async function generateAutoChatTemplate(
  input: AutoChatTemplateInput
): Promise<AutoChatTemplateDraft> {
  const prompt = `You are writing one short reusable Telegram message template that I will send later from my own account.

What the template should be about (my instruction): ${input.instruction}
Tone: ${input.tone}

Return ONLY a JSON object: {"name": "...", "message": "..."}

Rules:
- "name": 2 to 4 words, short label for the template (e.g. "Good morning wish").
- "message": the reusable message text. 1 to 4 short sentences, under 400 characters. No markdown, no quotes around the message, no hashtags.
- Write in the same language as the instruction (keep Khmer/English mixing if the instruction mixes them).
- The text will be sent repeatedly, so avoid one-time specifics like today's date or "see you tomorrow"; keep it reusable.
- Sound like a real person texting, not an assistant.
- At most 2 emoji, and only if the tone is Warm, Friendly or Playful.
- Do not invent facts, names, places or promises that are not in the instruction.
- No placeholders like [name] unless the instruction gives one.`;

  const raw = await callGeminiText(prompt, 500);
  return parseTemplate(raw);
}
