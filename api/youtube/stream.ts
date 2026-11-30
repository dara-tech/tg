import { Ytdl } from '@distube/ytdl-core';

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
    stream.on('error', (err: any) => {
      console.warn('[YouTube Stream] Pipe error:', err?.message);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Stream error');
      }
    });
  } catch (err: any) {
    console.error('[YouTube Stream] Error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Stream failed');
    }
  }
}
