export interface MusicTrack {
  id: string; // YouTube ID or file ID
  title: string;
  artist: string;
  album?: string;
  thumbnail: string;
  duration: string; // e.g. "3:45"
  durationSec: number;
  genre?: string;
  youtubeUrl?: string;
  savedToTelegram?: boolean;
  channelId?: string | number;
  addedAt?: number;
}

export interface MusicPlaylist {
  id: string;
  title: string;
  subtitle: string;
  cover: string;
  tracksCount: number;
  gradient: string;
  tracks: MusicTrack[];
}

export const CURATED_CATEGORIES = [
  { id: 'all', name: 'Explore', khmer: 'ទាំងអស់' },
  { id: 'khmer', name: 'Khmer Hits 🇰🇭', khmer: 'ចម្រៀងខ្មែរ' },
  { id: 'trending', name: 'Global Top 🔥', khmer: 'ពេញនិយម' },
  { id: 'lofi', name: 'Chill & Lofi ☕', khmer: 'លំហែកាយ' },
  { id: 'pop', name: 'Pop & R&B ✨', khmer: 'ប៉ុប & អ័រអិនប៊ី' },
  { id: 'acoustic', name: 'Acoustic 🎸', khmer: 'ហ្គីតា' },
  { id: 'edm', name: 'EDM & Party ⚡', khmer: 'អេឡិចត្រូនិក' },
];

export const FEATURED_PLAYLISTS: MusicPlaylist[] = [
  {
    id: 'khmer-top',
    title: 'Khmer Top Hits 2024-2025',
    subtitle: 'VannDa, G-Devith, Sophia Kao, Suly Pheng',
    cover: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
    tracksCount: 6,
    gradient: 'from-rose-500/20 to-purple-600/30',
    tracks: [
      {
        id: 'gNi_6U5Pm_o',
        title: 'Time To Rise',
        artist: 'VannDa ft. Master Kong Nay',
        thumbnail: 'https://i.ytimg.com/vi/gNi_6U5Pm_o/hqdefault.jpg',
        duration: '4:28',
        durationSec: 268,
        genre: 'khmer',
      },
      {
        id: '2g811Eo7K8U',
        title: 'Catch Me If You Can',
        artist: 'VannDa',
        thumbnail: 'https://i.ytimg.com/vi/2g811Eo7K8U/hqdefault.jpg',
        duration: '3:32',
        durationSec: 212,
        genre: 'khmer',
      },
      {
        id: '8v_4O44sfjM',
        title: 'Solo',
        artist: 'VannDa',
        thumbnail: 'https://i.ytimg.com/vi/8v_4O44sfjM/hqdefault.jpg',
        duration: '3:45',
        durationSec: 225,
        genre: 'khmer',
      },
      {
        id: 'O0qX_7c3z4U',
        title: 'KHMER BLOOD (ឈាមខ្មែរ)',
        artist: 'G-DEVITH',
        thumbnail: 'https://i.ytimg.com/vi/O0qX_7c3z4U/hqdefault.jpg',
        duration: '3:50',
        durationSec: 230,
        genre: 'khmer',
      },
      {
        id: 'xVz_M9p3J4E',
        title: 'Bong Srolanh Oun (បងស្រឡាញ់អូន)',
        artist: 'Suly Pheng',
        thumbnail: 'https://i.ytimg.com/vi/xVz_M9p3J4E/hqdefault.jpg',
        duration: '4:10',
        durationSec: 250,
        genre: 'khmer',
      },
    ],
  },
  {
    id: 'chill-vibes',
    title: 'Midnight Chill & Lofi',
    subtitle: 'Soft beats for relaxing, coding & studying',
    cover: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=600&auto=format&fit=crop&q=80',
    tracksCount: 5,
    gradient: 'from-blue-600/20 to-indigo-700/30',
    tracks: [
      {
        id: '5qap5aO4i9A',
        title: 'Lofi Hip Hop Radio Beats to Relax/Study',
        artist: 'Lofi Girl',
        thumbnail: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
        duration: '3:55',
        durationSec: 235,
        genre: 'lofi',
      },
      {
        id: 'jfKfPfyJRdk',
        title: 'Lofi Sleep Chill Beats',
        artist: 'Lofi Girl',
        thumbnail: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
        duration: '4:20',
        durationSec: 260,
        genre: 'lofi',
      },
      {
        id: 'DWcJFNfaw9c',
        title: 'Late Night Coffee Vibes',
        artist: 'Chillhop Music',
        thumbnail: 'https://i.ytimg.com/vi/DWcJFNfaw9c/hqdefault.jpg',
        duration: '3:40',
        durationSec: 220,
        genre: 'lofi',
      },
    ],
  },
  {
    id: 'global-pop',
    title: 'Billboard Hot 100 Hits',
    subtitle: 'Taylor Swift, Bruno Mars, The Weeknd, Billie Eilish',
    cover: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80',
    tracksCount: 5,
    gradient: 'from-amber-500/20 to-rose-600/30',
    tracks: [
      {
        id: 'fJ9rUzIMcZQ',
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        thumbnail: 'https://i.ytimg.com/vi/fJ9rUzIMcZQ/hqdefault.jpg',
        duration: '5:59',
        durationSec: 359,
        genre: 'pop',
      },
      {
        id: 'JGwWNGJdvx8',
        title: 'Shape of You',
        artist: 'Ed Sheeran',
        thumbnail: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg',
        duration: '3:53',
        durationSec: 233,
        genre: 'pop',
      },
      {
        id: '4NRXx6U8ABQ',
        title: 'Blinding Lights',
        artist: 'The Weeknd',
        thumbnail: 'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg',
        duration: '3:20',
        durationSec: 200,
        genre: 'pop',
      },
    ],
  },
];

export const INITIAL_EXPLORE_TRACKS: MusicTrack[] = [
  ...FEATURED_PLAYLISTS[0].tracks,
  ...FEATURED_PLAYLISTS[1].tracks,
  ...FEATURED_PLAYLISTS[2].tracks,
];

/**
 * Searches music tracks from YouTube via the internal API proxy.
 */
export async function searchMusicTracks(query: string): Promise<MusicTrack[]> {
  if (!query.trim()) return [];
  const cleanQ = query.trim();

  try {
    const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(cleanQ + ' audio song')}`);
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data.videos)) return [];

    return data.videos.map((v: any) => {
      // Clean up title (remove "(Official Music Video)", "[Official Audio]", etc.)
      const cleanedTitle = (v.title || 'Untitled Track')
        .replace(/\((?:Official|Video|Audio|Music Video|Lyric Video|HD|4K|Visualizer|MV).*?\)/gi, '')
        .replace(/\[(?:Official|Video|Audio|Music Video|Lyric Video|HD|4K|Visualizer|MV).*?\]/gi, '')
        .trim();

      // Parse duration string e.g. "3:45" to seconds
      const parts = (v.duration || '3:30').split(':').map((p: string) => parseInt(p, 10));
      let sec = 210;
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        sec = parts[0] * 60 + parts[1];
      } else if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
      }

      return {
        id: v.id,
        title: cleanedTitle || v.title,
        artist: v.channel || 'Music Artist',
        thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        duration: v.duration || '3:30',
        durationSec: sec,
        youtubeUrl: `https://www.youtube.com/watch?v=${v.id}`,
      };
    });
  } catch (err) {
    console.error('Failed to search music tracks:', err);
    return [];
  }
}

/**
 * Parses YouTube URL or ID into a clean track ID.
 */
export function extractYouTubeMusicId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const clean = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
  const match = clean.match(
    /(?:https?:\/\/)?(?:www\.|music\.)?(?:youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : null;
}
