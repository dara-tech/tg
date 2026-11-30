export default async function handler(req: any, res: any) {
  // Support both req.query.text and url search params
  const text =
    req.query?.text ||
    (req.url ? new URL(req.url, 'http://localhost').searchParams.get('text') : '') ||
    '';

  if (!text || !text.trim()) {
    res.statusCode = 400;
    return res.end('Missing text parameter');
  }

  const clean = text.trim();
  const apiKey =
    process.env.GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
    '';

  // 1. Primary: Gemini TTS models with Zephyr (Bright Voice)
  // Gemini auto-detects Khmer and English natively without needing manual lang config.
  // We cascade across available TTS models to gracefully bypass free tier quotas.
  if (apiKey) {
    const modelsToTry = [
      'gemini-3.8-flash-lite-tts',
      'gemini-3.8-flash-tts',
      'gemini-3.1-flash-tts-preview',
    ];

    for (const model of modelsToTry) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const geminiRes = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: clean }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: 'Zephyr',
                  },
                },
              },
            },
          }),
        });

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const inlinePart = geminiData?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (inlinePart?.data) {
            const buffer = Buffer.from(inlinePart.data, 'base64');
            res.setHeader('Content-Type', inlinePart.mimeType || 'audio/wav');
            res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
            res.setHeader('Access-Control-Allow-Origin', '*');
            return res.end(buffer);
          }
        }
      } catch (gErr) {
        console.warn(`[Gemini TTS ${model}] Error:`, gErr);
      }
    }
  }

  // 2. Graceful Fallback: Google Translate TTS
  try {
    const gUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=km&q=${encodeURIComponent(clean)}`;

    const googleRes = await fetch(gUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (googleRes.ok) {
      const arrayBuf = await googleRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.end(buffer);
    }
  } catch (err: any) {
    console.warn('[Google TTS Fallback] Error:', err);
  }

  res.statusCode = 500;
  return res.end('TTS generation failed');
}
