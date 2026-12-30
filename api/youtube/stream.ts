import { Ytdl, chooseFormat, Quality } from '@distube/ytdl-core';

const AUDIO_FILTER = { hasAudio: true, hasVideo: false } as const;

// iOS/Safari media elements require HTTP byte-range support to play and to keep
// playing while the screen is locked; a plain chunked 200 response stalls there.
function parseRangeHeader(
  header: string | undefined,
  total?: number
): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (rawStart === '' && rawEnd === '') return null;

  if (rawStart === '') {
    const suffix = Number(rawEnd);
    if (!total || !Number.isFinite(suffix) || suffix <= 0) return null;
    return { start: Math.max(0, total - suffix), end: total - 1 };
  }

  const start = Number(rawStart);
  if (!Number.isFinite(start)) return null;
  let end = rawEnd === '' ? undefined : Number(rawEnd);
  if (total !== undefined) {
    end = Math.min(end ?? total - 1, total - 1);
  }
  if (end === undefined || end < start) return null;
  return { start, end };
}

async function tryPipedFallback(id: string, res: any, rangeHeader?: string): Promise<boolean> {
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

      const audioRes = await fetch(best.url, {
        headers: rangeHeader ? { Range: rangeHeader } : undefined,
        signal: AbortSignal.timeout(15000),
      });
      if (!audioRes.ok || !audioRes.body) continue;

      res.statusCode = audioRes.status === 206 ? 206 : 200;
      res.setHeader('Content-Type', audioRes.headers.get('content-type') || best.mimeType || 'audio/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      const contentRange = audioRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = audioRes.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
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
  const rangeHeader: string | undefined = req.headers?.range;

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Valid YouTube ID is required' }));
  }

  try {
    const ytdl = new Ytdl();
    const videoUrl = `https://www.youtube.com/watch?v=${id}`;
    const info = await ytdl.getInfo(videoUrl);
    const format = chooseFormat(info.formats, { quality: Quality.HighestAudio, filter: AUDIO_FILTER });
    const total = typeof format.contentLength === 'number' ? format.contentLength : undefined;
    const mimeType = String(format.mimeType || 'audio/mp4').split(';')[0];
    const range = parseRangeHeader(rangeHeader, total);

    if (range && total) {
      const end = range.end;
      res.statusCode = 206;
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Range', `bytes ${range.start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - range.start + 1));
      res.setHeader('Access-Control-Allow-Origin', '*');

      const stream = ytdl.download(info, { format, range: { start: range.start, end } });
      stream.pipe(res);
      stream.on('error', (err: any) => {
        console.warn('[YouTube Stream] Range pipe error:', err?.message);
        try {
          res.destroy();
        } catch {}
      });
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    if (total) res.setHeader('Content-Length', String(total));
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');

    const stream = ytdl.download(info, { format });
    stream.pipe(res);
    stream.on('error', async (err: any) => {
      console.warn('[YouTube Stream] Pipe error:', err?.message);
      if (!res.headersSent) {
        const ok = await tryPipedFallback(id, res, rangeHeader);
        if (!ok && !res.headersSent) {
          res.statusCode = 500;
          res.end('Stream error');
        }
      } else {
        try {
          res.destroy();
        } catch {}
      }
    });
  } catch (err: any) {
    console.error('[YouTube Stream] Error:', err);
    if (!res.headersSent) {
      const ok = await tryPipedFallback(id, res, rangeHeader);
      if (!ok && !res.headersSent) {
        res.statusCode = 500;
        res.end('Stream failed');
      }
    }
  }
}
