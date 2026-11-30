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

  try {
    const clean = text.trim();
    // Fetch directly from Google Translate TTS with authentic Cambodian Khmer voice
    const gUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=km&q=${encodeURIComponent(clean)}`;

    const googleRes = await fetch(gUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!googleRes.ok) {
      res.statusCode = googleRes.status;
      return res.end('Google TTS returned an error');
    }

    const arrayBuf = await googleRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.end(buffer);
  } catch (err: any) {
    res.statusCode = 500;
    return res.end(err?.message || 'Server error');
  }
}
