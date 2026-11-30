let edgeCooldownUntil = 0;

async function synthesizeEdgePiseth(text: string): Promise<Buffer | null> {
  if (Date.now() < edgeCooldownUntil) return null;

  try {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
    const tts = new MsEdgeTTS();
    await tts.setMetadata('km-KH-PisethNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks: Buffer[] = [];

    return await new Promise<Buffer | null>((resolve) => {
      const timer = setTimeout(() => {
        try {
          tts.close();
        } catch {}
        resolve(null);
      }, 2500);

      audioStream.on('data', (c: Buffer) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {}
        const buf = Buffer.concat(chunks);
        resolve(buf.length > 0 ? buf : null);
      });
      audioStream.on('error', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {}
        resolve(null);
      });
    });
  } catch (err) {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  const urlObj = req.url ? new URL(req.url, 'http://localhost') : null;
  const text = req.query?.text || urlObj?.searchParams.get('text') || '';
  const voice = req.query?.voice || urlObj?.searchParams.get('voice') || 'google';

  if (!text || !text.trim()) {
    res.statusCode = 400;
    return res.end('Missing text parameter');
  }

  const clean = text.trim();

  // 1. If voice explicitly requested as 'edge' or 'piseth', use Edge Neural
  if (voice === 'edge' || voice === 'piseth') {
    try {
      const edgeBuffer = await synthesizeEdgePiseth(clean);
      if (edgeBuffer && edgeBuffer.length > 0) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
        res.setHeader('Access-Control-Allow-Origin', '*');
        return res.end(edgeBuffer);
      }
    } catch (e) {
      console.warn('[Edge TTS] Synthesis notice, falling back:', e);
    }
  }

  // 2. High-speed, Instant Google Khmer Voice TTS (~200ms latency)
  // Best for instant notification pop voice!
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
    console.warn('[Google TTS] Error:', err);
  }

  // 3. Fallback: Edge TTS if Google was blocked
  try {
    const edgeBuffer = await synthesizeEdgePiseth(clean);
    if (edgeBuffer && edgeBuffer.length > 0) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.end(edgeBuffer);
    }
  } catch {}

  res.statusCode = 500;
  return res.end('TTS generation failed');
}
