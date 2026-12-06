export interface IntentAnalysis {
  objective: string;
  category:
    | 'general'
    | 'technical'
    | 'financial'
    | 'research'
    | 'educational'
    | 'creative'
    | 'data_analysis';
  complexity: 1 | 2 | 3 | 4;
  ambiguity: 'low' | 'medium' | 'high';
  expectedOutput: string;
  specialistRole?: string;
}

export interface IntelligenceStep {
  id: string;
  label: string;
  status: 'running' | 'done';
  detail?: string;
}

interface PipelineInput {
  query: string;
  context: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  apiKey: string;
  onProgress?: (steps: IntelligenceStep[], intent?: IntentAnalysis) => void;
  onToken?: (partialText: string) => void;
}

interface PipelineResult {
  reply: string;
  intent: IntentAnalysis;
  steps: IntelligenceStep[];
}

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const GEMINI_STREAM_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse';

async function callGemini(
  apiKey: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  systemInstruction?: string,
  temperature = 0.4,
  responseMimeType?: string
): Promise<string> {
  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature,
      ...(responseMimeType ? { responseMimeType } : {}),
    },
  };

  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Empty response from Gemini');
  }
  return text;
}

async function callGeminiStream(
  apiKey: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  systemInstruction: string | undefined,
  temperature: number,
  onToken?: (partialText: string) => void
): Promise<string> {
  if (!onToken) {
    return callGemini(apiKey, contents, systemInstruction, temperature);
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig: { temperature },
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const res = await fetch(`${GEMINI_STREAM_ENDPOINT}&key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    return callGemini(apiKey, contents, systemInstruction, temperature);
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;
      try {
        const chunk = JSON.parse(jsonStr);
        const delta = chunk?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          onToken(fullText);
        }
      } catch {
        // Ignore partial/malformed SSE chunk
      }
    }
  }

  if (!fullText) {
    throw new Error('Empty response from Gemini');
  }
  return fullText;
}

async function classifyIntent(
  apiKey: string,
  query: string,
  context: string
): Promise<IntentAnalysis> {
  const prompt = `Analyze this user request and return ONLY a compact JSON object matching:
{
  "objective": "short 1-sentence goal",
  "category": "general" | "technical" | "financial" | "research" | "educational" | "creative" | "data_analysis",
  "complexity": 1 | 2 | 3 | 4,
  "ambiguity": "low" | "medium" | "high",
  "expectedOutput": "text" | "table" | "chart" | "diagram" | "timeline" | "card",
  "specialistRole": "e.g. Data Analyst, Software Architect, Financial Advisor, or null"
}
Complexity guide:
1 = Direct (simple greeting, definition, quick fact, simple math)
2 = Analytical (comparison, explanation, structured summary)
3 = Complex (multi-step reasoning, architecture, debugging, deep analysis)
4 = Critical (high-impact decision, competing hypotheses, strict verification)

User query: ${query}
Page context: ${context || 'none'}`;

  try {
    const raw = await callGemini(
      apiKey,
      [{ role: 'user', parts: [{ text: prompt }] }],
      undefined,
      0.1,
      'application/json'
    );
    const parsed = JSON.parse(raw) as Partial<IntentAnalysis>;
    const complexity =
      parsed.complexity === 1 ||
      parsed.complexity === 2 ||
      parsed.complexity === 3 ||
      parsed.complexity === 4
        ? parsed.complexity
        : 2;

    return {
      objective: parsed.objective || query,
      category: parsed.category || 'general',
      complexity,
      ambiguity: parsed.ambiguity || 'low',
      expectedOutput: parsed.expectedOutput || 'text',
      specialistRole: parsed.specialistRole || undefined,
    };
  } catch {
    return {
      objective: query,
      category: 'general',
      complexity: 1,
      ambiguity: 'low',
      expectedOutput: 'text',
    };
  }
}

const VISUAL_RESPONSE_SYSTEM_PROMPT = `You are Gemini Intelligence Chat, an intelligent, helpful assistant inside a Cambodian Khmer-first workspace.
Always reply in natural Cambodian Khmer (ភាសាខ្មែរ / អក្សរខ្មែរ) unless the user explicitly asks for another language or translation.

When the answer benefits from structured visual presentation (comparisons, numerical data, timelines, progress, alerts, cards, or code), you MAY respond with a JSON object conforming to VisualResponseV1:
{
  "version": "1.0",
  "blocks": [
    { "type": "heading", "level": 2, "text": "..." },
    { "type": "markdown", "content": "..." },
    { "type": "alert", "variant": "info" | "success" | "warning" | "error", "title": "...", "content": "..." },
    { "type": "card", "title": "...", "subtitle": "...", "content": "..." },
    { "type": "table", "headers": ["..."], "rows": [["..."]] },
    { "type": "chart", "chartType": "bar" | "line" | "pie", "title": "...", "data": [{ "name": "...", "value": 10 }] },
    { "type": "timeline", "items": [{ "title": "...", "date": "...", "description": "..." }] },
    { "type": "progress", "label": "...", "value": 75, "max": 100 },
    { "type": "code", "language": "ts", "code": "..." }
  ]
}
If a simple conversational Khmer Markdown reply is clearer, respond with plain Khmer Markdown instead. Never output arbitrary HTML or JSX.`;

export async function runIntelligencePipeline({
  query,
  context,
  history,
  apiKey,
  onProgress,
  onToken,
}: PipelineInput): Promise<PipelineResult> {
  const steps: IntelligenceStep[] = [
    { id: 'intent', label: 'Understanding question', status: 'running' },
  ];
  onProgress?.([...steps]);

  const intent = await classifyIntent(apiKey, query, context);
  steps[0] = {
    id: 'intent',
    label: 'Understanding question',
    status: 'done',
    detail: `Level ${intent.complexity} · ${intent.category}`,
  };

  const historyContents = history.slice(-8).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  // Level 1: Direct fast response
  if (intent.complexity === 1) {
    steps.push({ id: 'respond', label: 'Preparing response', status: 'running' });
    onProgress?.([...steps], intent);

    const reply = await callGeminiStream(
      apiKey,
      [
        ...historyContents,
        {
          role: 'user',
          parts: [{ text: context ? `[Context: ${context}]\n\n${query}` : query }],
        },
      ],
      VISUAL_RESPONSE_SYSTEM_PROMPT,
      0.5,
      onToken
    );

    steps[steps.length - 1] = {
      id: 'respond',
      label: 'Preparing response',
      status: 'done',
    };
    onProgress?.([...steps], intent);
    return { reply, intent, steps };
  }

  // Level 2-4: Specialist analysis + Independent verification + Synthesis
  const specialistLabel = intent.specialistRole
    ? `Specialist analysis (${intent.specialistRole})`
    : 'Specialist analysis';
  steps.push({ id: 'specialist', label: specialistLabel, status: 'running' });
  onProgress?.([...steps], intent);

  const specialistPrompt = `You are acting as ${intent.specialistRole || 'a domain specialist'}.
Objective: ${intent.objective}
Category: ${intent.category}
Complexity: Level ${intent.complexity}/4
Context: ${context || 'none'}

Provide a thorough, accurate technical/analytical breakdown of the user's question. Identify key facts, calculations, edge cases, or competing hypotheses if applicable. Keep it concise and structured.`;

  const specialistDraft = await callGemini(
    apiKey,
    [
      ...historyContents,
      { role: 'user', parts: [{ text: query }] },
    ],
    specialistPrompt,
    0.3
  );

  steps[steps.length - 1] = {
    id: 'specialist',
    label: specialistLabel,
    status: 'done',
  };

  let verifiedNotes = specialistDraft;

  if (intent.complexity >= 3) {
    steps.push({ id: 'verify', label: 'Independent verification', status: 'running' });
    onProgress?.([...steps], intent);

    const verifyPrompt = `You are an independent verification engine.
Review the specialist analysis against the user's original question.
Check for:
1. Calculation or logical errors
2. Missing assumptions or unverified claims
3. Contradictions or gaps

Original question: ${query}
Specialist analysis:
${specialistDraft}

Return a brief verification summary noting any corrections, caveats, or confirmation.`;

    const verification = await callGemini(
      apiKey,
      [{ role: 'user', parts: [{ text: verifyPrompt }] }],
      undefined,
      0.2
    );

    verifiedNotes = `${specialistDraft}\n\n[Verification]\n${verification}`;
    steps[steps.length - 1] = {
      id: 'verify',
      label: 'Independent verification',
      status: 'done',
    };
  }

  steps.push({ id: 'synthesize', label: 'Preparing response', status: 'running' });
  onProgress?.([...steps], intent);

  const synthesisPrompt = `Synthesize the following verified analysis into a clear, helpful final response in natural Cambodian Khmer (ភាសាខ្មែរ).
Expected presentation: ${intent.expectedOutput}

User question: ${query}

Verified analysis:
${verifiedNotes}`;

  const reply = await callGeminiStream(
    apiKey,
    [{ role: 'user', parts: [{ text: synthesisPrompt }] }],
    VISUAL_RESPONSE_SYSTEM_PROMPT,
    0.4,
    onToken
  );

  steps[steps.length - 1] = {
    id: 'synthesize',
    label: 'Preparing response',
    status: 'done',
  };
  onProgress?.([...steps], intent);

  return { reply, intent, steps };
}
