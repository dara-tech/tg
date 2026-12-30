import { Ytdl } from '@distube/ytdl-core';

export function formatDuration(sec: number | undefined): string | undefined {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return undefined;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

export function formatViews(n: number | undefined): string | undefined {
  if (!n || !Number.isFinite(n)) return undefined;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B views`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M views`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${n} views`;
}

export function pickThumbUrl(thumbs: readonly any[] | undefined): string {
  if (!thumbs || !thumbs.length) return '';
  const sorted = [...thumbs].sort((a, b) => (b?.width || 0) - (a?.width || 0));
  return sorted[0]?.url || '';
}

export function mapVideoSummary(v: any) {
  return {
    id: v?.id,
    title: v?.title || 'YouTube Video',
    channel: v?.author?.name || 'YouTube',
    channelAvatar: pickThumbUrl(v?.author?.thumbnails),
    channelId: v?.author?.id || '',
    channelUrl: v?.author?.url || '',
    duration: v?.isLive ? 'LIVE' : formatDuration(v?.lengthSeconds),
    views: formatViews(v?.viewCount),
    thumbnail: `https://i.ytimg.com/vi/${v?.id}/hqdefault.jpg`,
  };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');

  const id =
    req.query?.id ||
    (req.url ? new URL(req.url, 'http://localhost').searchParams.get('id') : '') ||
    '';

  if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: 'Valid YouTube ID is required', videos: [] }));
  }

  try {
    const ytdl = new Ytdl();
    const related = await ytdl.getRelated(`https://www.youtube.com/watch?v=${id}`, {
      signal: AbortSignal.timeout(9000),
    });
    const videos = related
      .filter((v) => v.id && v.id !== id)
      .slice(0, 16)
      .map(mapVideoSummary);
    res.statusCode = 200;
    return res.end(JSON.stringify({ videos }));
  } catch (err: any) {
    console.warn('[YouTube Related] Error:', err?.message);
    res.statusCode = 200;
    return res.end(JSON.stringify({ videos: [] }));
  }
}
