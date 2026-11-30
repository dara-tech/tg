let geminiCooldownUntil = 0;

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

  // 1. Try Gemini TTS if not currently in rate-limit cooldown
  if (apiKey && Date.now() > geminiCooldownUntil) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000); // 2s strict timeout

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent?key=${apiKey}`;
      const geminiRes = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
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

      clearTimeout(timer);

      if (geminiRes.status === 429) {
        // Quota exhausted (Free Tier limit: 10/day). Cooldown for 30 minutes to prevent slow requests.
        geminiCooldownUntil = Date.now() + 30 * 60 * 1000;
        console.warn('[Gemini TTS] 429 Quota exhausted, entering 30-min cooldown');
      } else if (geminiRes.ok) {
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
      console.warn('[Gemini TTS] Error or timeout, fast-falling back to Google Translate:', gErr);
    }
  }

  // 2. High-speed, Unlimited Google Khmer Voice TTS (~300ms latency)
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
