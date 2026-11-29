export interface DailymotionVideo {
  id: string;
  title: string;
  channel: string;
  channelId?: string;
  channelAvatar?: string;
  channelCover?: string;
  thumbnail: string;
  duration: string;
  views: string;
  category?: string;
}

export interface DailymotionChannelDetails {
  id: string;
  name: string;
  avatar?: string;
  cover?: string;
  subscribers?: string;
  videosCount?: number;
  description?: string;
  verified?: boolean;
}

export type DailymotionCategory =
  | 'all'
  | 'news'
  | 'music'
  | 'tv'
  | 'cinema'
  | 'gaming'
  | 'sport'
  | 'favorites';

export type DailymotionSortOption = 'relevance' | 'visited' | 'recent';
export type DailymotionDurationOption = 'all' | 'short' | 'medium' | 'long';

export const DAILYMOTION_CATEGORIES: { id: DailymotionCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'cinema', label: 'Movies & Drama' },
  { id: 'tv', label: 'TV Shows' },
  { id: 'music', label: 'Music' },
  { id: 'news', label: 'News' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'sport', label: 'Sport' },
  { id: 'favorites', label: 'Saved' },
];

function formatDuration(seconds: number): string {
  if (!seconds || isNaN(seconds)) return 'Video';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}:${remM.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatViews(views: number): string {
  if (!views) return 'Featured';
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M views`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K views`;
  return `${views} views`;
}

/**
 * Extracts Dailymotion Video ID from various URL formats:
 * - https://www.dailymotion.com/video/x87jmdt
 * - https://dai.ly/x87jmdt
 * - https://www.dailymotion.com/embed/video/x87jmdt
 * - https://geo.dailymotion.com/player/x8lr5.html?video=x87jmdt
 * - Raw 7-character ID (starts with x followed by 6 alphanumeric characters)
 */
export function extractDailymotionId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const clean = urlOrId.trim();

  // If already a standard Dailymotion video ID: 'x' followed by 5 to 7 alphanumeric characters
  if (/^x[a-zA-Z0-9]{5,7}$/.test(clean)) {
    return clean;
  }

  // Regex for dai.ly short URLs
  const dailyShortMatch = clean.match(/dai\.ly\/([a-zA-Z0-9]+)/i);
  if (dailyShortMatch) return dailyShortMatch[1];

  // Regex for dailymotion.com/video/ID
  const dmVideoMatch = clean.match(/dailymotion\.com\/(?:video|embed\/video)\/([a-zA-Z0-9]+)/i);
  if (dmVideoMatch) return dmVideoMatch[1];

  // Regex for query param ?video=ID
  const queryParamMatch = clean.match(/[?&]video=([a-zA-Z0-9]+)/i);
  if (queryParamMatch) return queryParamMatch[1];

  return null;
}

const FALLBACK_VIDEOS: DailymotionVideo[] = [
  {
    id: 'xc0tcky',
    title: 'A Rainha Loba da Lua Nunca Perdoa Full Movie English',
    channel: 'Dragonfly Junction Films',
    channelId: 'x6r4cim',
    channelAvatar: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=240&auto=format&fit=crop&q=80',
    thumbnail: 'https://s2.dmcdn.net/v/hL9Jo1h2mbXjMOOY9/x720',
    duration: '1:15:29',
    views: '125K views',
    category: 'cinema',
  },
  {
    id: 'xc0te86',
    title: 'The Groom He Sent Instead - Complete Drama',
    channel: 'Fawn Cloister Tales',
    channelId: 'x6r4cim',
    channelAvatar: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=240&auto=format&fit=crop&q=80',
    thumbnail: 'https://s1.dmcdn.net/v/hL9r61h2maxA9-FPY/x720',
    duration: '36:39',
    views: '84K views',
    category: 'cinema',
  },
  {
    id: 'xc0tdai',
    title: 'Shukk Ep (Full Episodes) - Short Drama',
    channel: 'Kite Arcade Stories',
    channelId: 'x6r4cim',
    channelAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=240&auto=format&fit=crop&q=80',
    thumbnail: 'https://s1.dmcdn.net/v/hL9YA1h2mbigkAY0l/x720',
    duration: '39:55',
    views: '45K views',
    category: 'tv',
  },
  {
    id: 'xc0tcp2',
    title: 'Fated to Find You Again | Short Drama Full HD 720p',
    channel: 'KryssSDReelDramaThorne',
    channelId: 'x6r4cim',
    channelAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=240&auto=format&fit=crop&q=80',
    thumbnail: 'https://s2.dmcdn.net/v/hL9M61h2mbDyMh25C/x720',
    duration: '1:33:02',
    views: '230K views',
    category: 'tv',
  },
];

const VIDEO_FIELDS =
  'id,title,thumbnail_1080_url,thumbnail_720_url,thumbnail_480_url,thumbnail_360_url,thumbnail_url,duration,owner.id,owner.screenname,owner.avatar_720_url,owner.avatar_360_url,owner.cover_url,views_total,channel';

function extractBestThumbnail(item: any): string {
  return (
    item.thumbnail_720_url ||
    item.thumbnail_1080_url ||
    item.thumbnail_url ||
    item.thumbnail_480_url ||
    item.thumbnail_360_url ||
    `https://www.dailymotion.com/thumbnail/video/${item.id}`
  );
}

function extractBestAvatar(item: any): string {
  return (
    item['owner.avatar_720_url'] ||
    item['owner.avatar_360_url'] ||
    (item['owner.id'] ? `https://www.dailymotion.com/thumbnail/user/${item['owner.id']}` : '')
  );
}

export async function fetchDailymotionVideos(
  category: DailymotionCategory = 'all',
  page: number = 1
): Promise<DailymotionVideo[]> {
  try {
    let url = `https://api.dailymotion.com/videos?fields=${VIDEO_FIELDS}&limit=24&page=${page}`;

    if (category === 'cinema') {
      url += '&channel=shortfilms';
    } else if (category === 'tv') {
      url += '&channel=tv';
    } else if (category === 'music') {
      url += '&channel=music';
    } else if (category === 'news') {
      url += '&channel=news';
    } else if (category === 'gaming') {
      url += '&channel=videogames';
    } else if (category === 'sport') {
      url += '&channel=sport';
    }

    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    if (data && Array.isArray(data.list) && data.list.length > 0) {
      return data.list.map((item: any) => ({
        id: item.id,
        title: item.title || 'Dailymotion Video',
        channel: item['owner.screenname'] || 'Dailymotion Creator',
        channelId: item['owner.id'] || '',
        channelAvatar: extractBestAvatar(item),
        channelCover: item['owner.cover_url'] || undefined,
        thumbnail: extractBestThumbnail(item),
        duration: formatDuration(item.duration),
        views: formatViews(item.views_total),
        category: item.channel || category,
      }));
    }
  } catch (e) {
    console.warn('Dailymotion fetch error, returning fallback data:', e);
  }
  return FALLBACK_VIDEOS;
}

export interface SearchOptions {
  page?: number;
  sort?: DailymotionSortOption;
  duration?: DailymotionDurationOption;
}

export async function searchDailymotionVideos(
  query: string,
  optionsOrPage: SearchOptions | number = 1
): Promise<DailymotionVideo[]> {
  try {
    const cleanQuery = query.trim();
    if (!cleanQuery) return [];

    // Check if direct Dailymotion link
    const directId = extractDailymotionId(cleanQuery);
    if (directId) {
      const directVideo = await fetchDailymotionVideoById(directId);
      if (directVideo) return [directVideo];
    }

    const opts: SearchOptions =
      typeof optionsOrPage === 'number'
        ? { page: optionsOrPage }
        : optionsOrPage;

    const page = opts.page || 1;
    let url = `https://api.dailymotion.com/videos?search=${encodeURIComponent(
      cleanQuery
    )}&fields=${VIDEO_FIELDS}&limit=24&page=${page}`;

    // Sorting
    if (opts.sort === 'visited') {
      url += '&sort=visited';
    } else if (opts.sort === 'recent') {
      url += '&sort=recent';
    } else {
      url += '&sort=relevance';
    }

    // Duration filter
    if (opts.duration === 'short') {
      url += '&shorter_than=5';
    } else if (opts.duration === 'long') {
      url += '&longer_than=20';
    } else if (opts.duration === 'medium') {
      url += '&longer_than=5&shorter_than=20';
    }

    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    if (data && Array.isArray(data.list)) {
      return data.list.map((item: any) => ({
        id: item.id,
        title: item.title || 'Dailymotion Video',
        channel: item['owner.screenname'] || 'Dailymotion Creator',
        channelId: item['owner.id'] || '',
        channelAvatar: extractBestAvatar(item),
        channelCover: item['owner.cover_url'] || undefined,
        thumbnail: extractBestThumbnail(item),
        duration: formatDuration(item.duration),
        views: formatViews(item.views_total),
        category: item.channel || 'search',
      }));
    }
  } catch (e) {
    console.warn('Dailymotion search error:', e);
  }
  return [];
}

export async function fetchDailymotionVideoById(
  videoId: string
): Promise<DailymotionVideo | null> {
  if (!videoId) return null;
  try {
    const res = await fetch(
      `https://api.dailymotion.com/video/${encodeURIComponent(videoId)}?fields=${VIDEO_FIELDS}`
    );
    if (!res.ok) return null;
    const item = await res.json();
    if (item && item.id) {
      return {
        id: item.id,
        title: item.title || 'Dailymotion Video',
        channel: item['owner.screenname'] || 'Dailymotion Creator',
        channelId: item['owner.id'] || '',
        channelAvatar: extractBestAvatar(item),
        channelCover: item['owner.cover_url'] || undefined,
        thumbnail: extractBestThumbnail(item),
        duration: formatDuration(item.duration),
        views: formatViews(item.views_total),
        category: item.channel || 'video',
      };
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Fetch real-time live autocomplete suggestions
 */
export async function fetchDailymotionSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (!clean || clean.length < 2) return [];

  // Don't search suggestions if it's already a full URL or ID
  if (extractDailymotionId(clean)) return [];

  try {
    const res = await fetch(`/api/dailymotion/suggest?q=${encodeURIComponent(clean)}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (Array.isArray(data.suggestions)) {
        return data.suggestions;
      }
    }
  } catch {
    // ignore
  }

  return [];
}

export async function fetchDailymotionChannelInfo(
  channelIdOrName: string
): Promise<DailymotionChannelDetails | null> {
  if (!channelIdOrName) return null;
  try {
    const endpoint = `https://api.dailymotion.com/user/${encodeURIComponent(
      channelIdOrName
    )}?fields=id,screenname,avatar_720_url,avatar_360_url,cover_url,videos_total,views_total,followers_total,description,verified`;

    const res = await fetch(endpoint);
    if (res.ok) {
      const data = await res.json();
      if (data && data.id) {
        return {
          id: data.id,
          name: data.screenname || channelIdOrName,
          avatar: data.avatar_720_url || data.avatar_360_url,
          cover: data.cover_url,
          subscribers: data.followers_total ? `${data.followers_total} followers` : undefined,
          videosCount: data.videos_total,
          description: data.description,
          verified: data.verified,
        };
      }
    }
  } catch (e) {
    console.warn('Error fetching channel details:', e);
  }
  return null;
}
