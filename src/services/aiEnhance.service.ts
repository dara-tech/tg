import { useUIStore } from '@/store/ui.store';

export interface RecentMessage {
  sender: 'me' | 'them';
  name?: string;
  text: string;
}

export type EnhanceTone = 'standard' | 'pro-work' | 'flirt' | 'short' | 'directly' | 'pitchy';

export interface EnhanceRequest {
  text?: string;
  tone: EnhanceTone;
  recentMessages?: RecentMessage[];
}

const TONE_DESCRIPTIONS: Record<string, string> = {
  standard: 'Natural, polite, and brief (1 short sentence, max 10-14 words).',
  'pro-work': 'Professional, courteous, and concise (1 short sentence).',
  flirt: 'Playful, charming, witty 1-liner (1 short sentence, max 8-12 words).',
  short: 'Ultra-concise, punchy (under 6 words).',
  directly: 'Direct, clear, to the point with zero fluff (1 short sentence).',
  pitchy: 'Persuasive, energetic 1-liner (1 short sentence).',
};

function getClientGeminiKey(): string {
  const storeKey = useUIStore.getState().aiApiKey?.trim();
  if (storeKey) return storeKey;

  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_GEMINI_API_KEY) {
    return process.env.NEXT_PUBLIC_GEMINI_API_KEY;
  }

  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string> })?.env;
    if (metaEnv?.VITE_GEMINI_API_KEY) return metaEnv.VITE_GEMINI_API_KEY;
    if (metaEnv?.NEXT_PUBLIC_GEMINI_API_KEY) return metaEnv.NEXT_PUBLIC_GEMINI_API_KEY;
  } catch {
    // ignore
  }

  return '';
}

/** One-shot Gemini text generation with key rotation, used by note/summary helpers. */
export async function generateTextWithGemini(
  prompt: string,
  maxOutputTokens = 800,
  temperature = 0.5
): Promise<string> {
  const apiKey = getClientGeminiKey();
  if (!apiKey) {
    throw new Error('Gemini API Key missing. Please configure it in Settings.');
  }

  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature, maxOutputTokens },
  });
  const makeReq = (key: string) =>
    fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }
    );

  let res = await makeReq(apiKey);
  if (res.status === 429) {
    const nextKey = useUIStore.getState().rotateGeminiKey();
    if (nextKey && nextKey !== apiKey) {
      res = await makeReq(nextKey);
    }
  }

  if (!res.ok) {
    throw new Error(`Gemini API error: ${res.statusText || res.status}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}

async function enhanceDirectWithGemini(req: EnhanceRequest): Promise<string> {
  const apiKey = getClientGeminiKey();
  if (!apiKey) {
    throw new Error('Gemini API Key missing. Please configure it in Settings.');
  }

  const { text = '', tone = 'standard', recentMessages = [] } = req;
  const toneGuide = TONE_DESCRIPTIONS[tone] || TONE_DESCRIPTIONS.standard;

  const contextSlice = recentMessages.slice(-10);
  const contextFormatted =
    contextSlice.length > 0
      ? contextSlice
          .map((m) => `${m.sender === 'me' ? 'Me' : m.name || 'Them'}: ${m.text}`)
          .join('\n')
      : 'No prior messages in this conversation.';

  const systemInstruction = `
You are an expert AI communication and messaging enhancer inside a Telegram messaging app.
Your job is to rewrite or craft the best response for the user based on the specified tone, while fully understanding the conversational context from the last 10 messages.

Rules:
1. Keep it SHORT & PUNCHY: Telegram chat messages must be brief 1-liners (usually 1 short sentence, around 5 to 14 words). Never write long paragraphs, multiple sentences, or long-winded essays.
2. Return ONLY the final enhanced message text. Do NOT include markdown codeblocks, quotation marks around the entire message, introductory phrases like "Here is your message:", or explanations.
3. Context Awareness: Pay close attention to the last 10 messages (who said what, questions asked, current topics).
4. If the user provided a draft text, enhance and adapt that draft to the requested tone while keeping it concise.
5. If the user provided an empty or brief draft, generate a contextually relevant, natural, short 1-line reply.
6. Match the language used in the chat context (e.g., if the conversation is in Khmer, respond in natural Khmer; if in English, respond in English; if bilingual/mixed, maintain appropriate conversational code-switching).
7. Do NOT use emojis in the enhanced message unless the user's draft specifically contained them. Keep the text clean, natural, and realistic.
8. Never break character or output anything other than the message itself.
`;

  const userPrompt = `
Conversation Context (Last 10 messages):
${contextFormatted}

${text.trim() ? `User's Draft Message:\n"${text.trim()}"` : 'The user has not typed a draft yet and wants a contextually smart reply to the conversation above.'}

Requested Tone: ${tone.toUpperCase()}
Tone Guidelines: ${toneGuide}

Enhanced Message:
`;

  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

  const geminiRes = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `${systemInstruction}\n\n${userPrompt}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: tone === 'flirt' || tone === 'pitchy' ? 0.85 : 0.65,
        maxOutputTokens: 600,
      },
    }),
  });

  if (!geminiRes.ok) {
    if (geminiRes.status === 429) {
      const nextKey = useUIStore.getState().rotateGeminiKey();
      if (nextKey && nextKey !== apiKey) {
        const retryRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${nextKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }],
              generationConfig: {
                temperature: tone === 'flirt' || tone === 'pitchy' ? 0.85 : 0.65,
                maxOutputTokens: 600,
              },
            }),
          }
        );
        if (retryRes.ok) {
          const retryData = await retryRes.json();
          let retried = retryData.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (
            (retried.startsWith('"') && retried.endsWith('"')) ||
            (retried.startsWith("'") && retried.endsWith("'"))
          ) {
            retried = retried.slice(1, -1).trim();
          }
          return retried;
        }
      }
    }
    throw new Error(`Gemini API error: ${geminiRes.statusText || geminiRes.status}`);
  }

  const data = await geminiRes.json();
  let enhanced = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';

  if (
    (enhanced.startsWith('"') && enhanced.endsWith('"')) ||
    (enhanced.startsWith("'") && enhanced.endsWith("'"))
  ) {
    enhanced = enhanced.slice(1, -1).trim();
  }

  return enhanced;
}

/**
 * Enhances a message draft using /api/ai/enhance in dev, falling back to
 * direct Gemini API calls on static deployments where /api/* returns 404/405.
 */
export async function enhanceMessageWithAI(req: EnhanceRequest): Promise<string> {
  try {
    const res = await fetch('/api/ai/enhance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: req.text ?? '',
        tone: req.tone,
        recentMessages: (req.recentMessages ?? []).slice(-10),
      }),
    });

    if (res.status === 404 || res.status === 405) {
      return await enhanceDirectWithGemini(req);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Enhance failed (${res.status})`);
    }

    return data.enhanced || '';
  } catch (err) {
    // If /api/ai/enhance is unreachable or threw a non-API error, try direct Gemini if key exists
    if (getClientGeminiKey()) {
      return await enhanceDirectWithGemini(req);
    }
    throw err;
  }
}

export type NoteEnhanceMode = 'polish' | 'summarize' | 'todo' | 'translate';

const NOTE_MODE_INSTRUCTIONS: Record<NoteEnhanceMode, string> = {
  polish:
    'Fix grammar, spelling, and punctuation. Improve clarity and structure using short paragraphs, bullets, and GitHub-flavored Markdown pipe tables when the content is tabular. Preserve the original meaning and language, and keep existing tables as tables.',
  summarize:
    'Summarize the note into 3-6 clear, concise bullet points using "- " prefixes. If the note contains tabular data, include one compact Markdown pipe table with the key columns.',
  todo:
    'Extract all actionable tasks from the note as a clean Markdown checklist using "- [ ] " for each item. Keep any table from the original note intact.',
  translate:
    'Translate the note naturally between Khmer and English (if in Khmer, translate to English; if in English, translate to Khmer; if mixed, translate cleanly). Preserve the Markdown structure exactly, including headings, lists, and pipe tables.',
};

/**
 * Formats and enhances a note using Gemini directly with note-specific
 * formatting rules (instead of Telegram 1-liner chat rules).
 */
export async function enhanceNoteWithAI(content: string, mode: NoteEnhanceMode): Promise<string> {
  const apiKey = getClientGeminiKey();
  if (!apiKey) {
    throw new Error('Gemini API Key missing. Please configure it in Settings.');
  }

  const systemInstruction = `You are an expert note-taking and writing assistant.
Format the user's note cleanly and professionally.
The note editor renders GitHub-flavored Markdown. Supported syntax:
- Headings: "## Heading"
- Bold: "**text**", italic: "*text*", inline code: "\`code\`"
- Bullets: "- item", numbered lists: "1. item"
- Checklists: "- [ ] task" and "- [x] done"
- Quotes: "> text"
- Tables (pipe syntax, always with a separator row and no indentation):
  | Column A | Column B |
  | --- | --- |
  | Cell | Cell |
Rules:
1. Return ONLY the formatted note content. Do NOT wrap the output in markdown code fences or quotes, and do NOT add introductory or closing remarks.
2. Output valid Markdown that renders as-is. If the note contains structured or tabular data (lab results, schedules, comparisons, lists of records), format it as a pipe table.
3. Use clean spacing and blank lines between blocks. Preserve all important details from the original note.`;

  const userPrompt = `Task: ${NOTE_MODE_INSTRUCTIONS[mode]}

Note Content:
${content.trim()}

Formatted Output:`;

  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

  const geminiRes = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }],
        },
      ],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!geminiRes.ok) {
    if (geminiRes.status === 429) {
      const nextKey = useUIStore.getState().rotateGeminiKey();
      if (nextKey && nextKey !== apiKey) {
        const retryRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${nextKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }],
              generationConfig: {
                temperature: 0.4,
                maxOutputTokens: 2048,
              },
            }),
          }
        );
        if (retryRes.ok) {
          const retryData = await retryRes.json();
          let retried = retryData.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (
            (retried.startsWith('"') && retried.endsWith('"')) ||
            (retried.startsWith("'") && retried.endsWith("'"))
          ) {
            retried = retried.slice(1, -1).trim();
          }
          return retried;
        }
      }
    }
    throw new Error(`Gemini API error: ${geminiRes.statusText || geminiRes.status}`);
  }

  const data = await geminiRes.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}

async function callGeminiVision(prompt: string, imageBase64: string, mimeType = 'image/jpeg'): Promise<string> {
  const apiKey = getClientGeminiKey();
  if (!apiKey) {
    throw new Error('Gemini API Key missing. Please configure it in Settings → API Hub.');
  }

  const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
  const body = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: cleanBase64 } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 1500,
    },
  });

  const makeReq = (key: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });

  let res = await makeReq(apiKey);
  if (res.status === 429) {
    const nextKey = useUIStore.getState().rotateGeminiKey();
    if (nextKey && nextKey !== apiKey) {
      res = await makeReq(nextKey);
    }
  }

  if (!res.ok) {
    throw new Error(`Gemini Vision error: ${res.statusText || res.status}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
}

export async function scanBookCoverWithAI(
  imageBase64: string,
  mimeType = 'image/jpeg'
): Promise<{ title: string; author: string; totalPages: number }> {
  const prompt = `Identify the physical book from this cover photo.
Return ONLY valid JSON with keys: "title" (string), "author" (string), "totalPages" (number, estimate if unknown, default 250).
Do not wrap in markdown code fences.`;

  const raw = await callGeminiVision(prompt, imageBase64, mimeType);
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    return {
      title: String(parsed.title || 'Untitled Book'),
      author: String(parsed.author || 'Unknown Author'),
      totalPages: Number(parsed.totalPages) > 0 ? Number(parsed.totalPages) : 250,
    };
  } catch {
    return { title: 'Scanned Book', author: 'Unknown Author', totalPages: 250 };
  }
}

export type BookPageScanMode = 'quote' | 'summary' | 'translate' | 'explain';

export async function scanBookPageWithAI(
  imageBase64: string,
  mode: BookPageScanMode,
  mimeType = 'image/jpeg'
): Promise<string> {
  const modePrompts: Record<BookPageScanMode, string> = {
    quote: 'Extract the main text or key quote from this book page cleanly. Return only the extracted text.',
    summary: 'Summarize this book page into 3-5 concise, clear bullet points ("- ").',
    translate: 'Read the text on this book page and translate it naturally between English and Khmer (or Khmer to English). Return only the translation.',
    explain: 'Explain the core concept on this book page in simple, easy-to-understand terms with 1 practical takeaway.',
  };
  return await callGeminiVision(modePrompts[mode], imageBase64, mimeType);
}
