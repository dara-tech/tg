import { Ytdl } from '@distube/ytdl-core';

async function tryPipedFallback(id: string, res: any): Promise<boolean> {
  const instances = [
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://api.piped.private.coffee',
  ];
  for (const base of instances) {
    try {
      const r = await fetch(`${base}/streams/${id}`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) continue;
      const data = (await r.json()) as { audioStreams?: Array<{ url?: string; mimeType?: string; bitrate?: number }> };
      const streams = (data.audioStreams || []).filter((s) => s.url);
      if (!streams.length) continue;
      streams.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const best = streams[0];
      if (!best.url) continue;

      const audioRes = await fetch(best.url, { signal: AbortSignal.timeout(15000) });
      if (!audioRes.ok || !audioRes.body) continue;

      res.statusCode = 200;
      res.setHeader('Content-Type', best.mimeType || 'audio/mp4');
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
      res.setHeader('Access-Control-Allow-Origin', '*');

      const reader = audioRes.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
      res.end();
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

export default async function handler(req: any, res: any) {
  const urlObj = req.url ? new URL(req.url, 'http://localhost') : null;
  const id = req.query?.id || urlObj?.searchParams.get('id') || '';

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Valid YouTube ID is required' }));
  }

  try {
    const ytdl = new Ytdl();
    const stream = ytdl.download(`https://www.youtube.com/watch?v=${id}`, {
      filter: (f: any) => f.hasAudio && !f.hasVideo,
      quality: 'highestaudio',
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'audio/mp4');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');

    stream.pipe(res);
    stream.on('error', async (err: any) => {
      console.warn('[YouTube Stream] Pipe error:', err?.message);
      if (!res.headersSent) {
        const ok = await tryPipedFallback(id, res);
        if (!ok && !res.headersSent) {
          res.statusCode = 500;
          res.end('Stream error');
        }
      }
    });
  } catch (err: any) {
    console.error('[YouTube Stream] Error:', err);
    if (!res.headersSent) {
      const ok = await tryPipedFallback(id, res);
      if (!ok && !res.headersSent) {
        res.statusCode = 500;
        res.end('Stream failed');
      }
    }
  }
}
