let edgeCooldownUntil = 0;

async function synthesizeEdgePiseth(text: string): Promise<Buffer | null> {
  if (Date.now() < edgeCooldownUntil) return null;

  try {
    const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
    const tts = new MsEdgeTTS();
    await tts.setMetadata('km-KH-PisethNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate: '+6%', pitch: '+3%' });
    const chunks: Buffer[] = [];

    return await new Promise<Buffer | null>((resolve) => {
      const timer = setTimeout(() => {
        try {
          tts.close();
        } catch {}
        resolve(chunks.length > 0 ? Buffer.concat(chunks) : null);
      }, 3500);

      audioStream.on('data', (c: Buffer) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {}
        resolve(Buffer.concat(chunks));
      });
      audioStream.on('error', () => {
        clearTimeout(timer);
        try {
          tts.close();
        } catch {}
        resolve(chunks.length > 0 ? Buffer.concat(chunks) : null);
      });
    });
  } catch (err) {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  const urlObj = req.url ? new URL(req.url, 'http://localhost') : null;
  const text = req.query?.text || urlObj?.searchParams.get('text') || '';

  if (!text || !text.trim()) {
    res.statusCode = 400;
    return res.end('Missing text parameter');
  }

  // Sanitize Khmer text (expand ៗ to avoid Microsoft Edge parser glitch)
  const clean = text.trim().replace(/(\S+)ៗ/g, '$1 $1').replace(/ៗ/g, '');

  // 1. Primary: Microsoft Edge Neural Voice (km-KH-PisethNeural)
  // 100% Human-like, natural Cambodian male voice with warm tone (Not robotic!)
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

  // 2. Fallback: Google Translate Khmer (if network issue)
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

  res.statusCode = 500;
  return res.end('TTS generation failed');
}
