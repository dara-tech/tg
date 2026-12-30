import { Ytdl } from '@distube/ytdl-core';

function formatDuration(sec: number | undefined): string | undefined {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return undefined;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

function formatViews(n: number | undefined): string | undefined {
  if (!n || !Number.isFinite(n)) return undefined;
  if (n >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, '')}B views`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M views`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${n} views`;
}

function pickThumbUrl(thumbs: readonly any[] | undefined): string {
  if (!thumbs || !thumbs.length) return '';
  const sorted = [...thumbs].sort((a, b) => (b?.width || 0) - (a?.width || 0));
  return sorted[0]?.url || '';
}

function mapVideoSummary(v: any) {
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

function normalizeChannelUrl(rawUrl: string): string {
  const clean = rawUrl.trim();
  if (!clean) return '';
  if (clean.startsWith('http')) return clean;
  return `https://www.youtube.com${clean.startsWith('/') ? '' : '/'}${clean}`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');

  const urlObj = req.url ? new URL(req.url, 'http://localhost') : null;
  const id = req.query?.id || urlObj?.searchParams.get('id') || '';
  const rawUrl = req.query?.url || urlObj?.searchParams.get('url') || '';

  let target = '';
  if (id && /^UC[\w-]{22}$/.test(id)) {
    target = `https://www.youtube.com/channel/${id}`;
  } else if (rawUrl) {
    const normalized = normalizeChannelUrl(String(rawUrl));
    if (/youtube\.com\/(channel|@)/.test(normalized)) target = normalized;
  }

  if (!target) {
    res.statusCode = 200;
    return res.end(JSON.stringify({ videos: [] }));
  }

  try {
    const ytdl = new Ytdl();
    const playlist = await ytdl.getPlaylist(target, {
      limit: 24,
      signal: AbortSignal.timeout(15000),
    });
    const videos = playlist.videos.map(mapVideoSummary);
    res.statusCode = 200;
    return res.end(JSON.stringify({ videos }));
  } catch (err: any) {
    console.warn('[YouTube Channel Videos] Error:', err?.message);
    res.statusCode = 200;
    return res.end(JSON.stringify({ videos: [] }));
  }
}
