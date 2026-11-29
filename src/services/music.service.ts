import { getConnectedDrives, getActiveDriveId, uploadFileToDrive } from '@/features/drive/drive.service';

export interface MusicTrack {
  id: string; // YouTube Video ID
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
  fileSizeFormatted?: string;
  addedAt?: number;
}

export const MUSIC_CATEGORIES = [
  { id: 'all', name: 'Trending', query: 'top hits music 2025' },
  { id: 'khmer', name: 'Khmer Hits', query: 'khmer top hits 2025 song' },
  { id: 'lofi', name: 'Chill & Lofi', query: 'lofi chill hip hop beats to relax' },
  { id: 'pop', name: 'Pop & R&B', query: 'pop r&b music hits' },
  { id: 'acoustic', name: 'Acoustic', query: 'acoustic guitar chill songs' },
  { id: 'edm', name: 'EDM & Club', query: 'edm electro dance party music' },
];

/**
 * Removes emojis from text strings.
 */
export function stripEmojis(str: string): string {
  if (!str) return '';
  return str
    .replace(
      /[\u{1F300}-\u{1FAFF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F191}-\u{1F251}]/gu,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Searches real music tracks from YouTube via internal API proxy.
 * ZERO STATIC DUMMY DATA.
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
      // Clean up title (remove "(Official Music Video)", "[Official Audio]", emojis, etc.)
      const rawTitle = (v.title || 'Untitled Track')
        .replace(/\((?:Official|Video|Audio|Music Video|Lyric Video|HD|4K|Visualizer|MV).*?\)/gi, '')
        .replace(/\[(?:Official|Video|Audio|Music Video|Lyric Video|HD|4K|Visualizer|MV).*?\]/gi, '');
      const cleanedTitle = stripEmojis(rawTitle).trim() || 'Track';
      const cleanedArtist = stripEmojis(v.channel || 'Music Artist').trim() || 'Artist';

      const parts = (v.duration || '3:30').split(':').map((p: string) => parseInt(p, 10));
      let sec = 210;
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        sec = parts[0] * 60 + parts[1];
      } else if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
      }

      return {
        id: v.id,
        title: cleanedTitle,
        artist: cleanedArtist,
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
 * Fetches real trending music from YouTube dynamically.
 */
export async function fetchCategoryTracks(categoryId: string): Promise<MusicTrack[]> {
  const cat = MUSIC_CATEGORIES.find((c) => c.id === categoryId) || MUSIC_CATEGORIES[0];
  return searchMusicTracks(cat.query);
}

/**
 * Extracts YouTube Video ID from any URL or format.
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

/**
 * Converts YouTube video to real MP3 Audio and uploads to Telegram Storage Drive under the "Audio" category.
 */
export async function convertAndSaveToTelegramStorage(
  track: MusicTrack,
  onProgress?: (status: string) => void
): Promise<{ success: boolean; driveFileName?: string; error?: string }> {
  try {
    onProgress?.('Extracting and converting YouTube audio to MP3...');
    const convertUrl = `/api/music/convert?id=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}`;

    const res = await fetch(convertUrl);
    if (!res.ok) {
      throw new Error(`Audio extraction service error (${res.status})`);
    }

    onProgress?.('Downloading audio stream...');
    const audioBlob = await res.blob();
    if (!audioBlob || audioBlob.size < 1000) {
      throw new Error('Invalid audio stream received');
    }

    const mime = res.headers.get('content-type') || 'audio/mp4';
    const ext = mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : 'm4a';
    const cleanFileName = `${track.title.replace(/[\\/:*?"<>|]/g, '').trim()} - ${track.artist.replace(/[\\/:*?"<>|]/g, '').trim()}.${ext}`;
    const audioFile = new File([audioBlob], cleanFileName, { type: mime });

    onProgress?.('Saving to Telegram Cloud Storage channel...');

    // Find active storage drive or first connected drive
    const drives = getConnectedDrives();
    const activeId = getActiveDriveId();
    const targetDrive = drives.find((d) => d.id === activeId) || drives[0];

    if (!targetDrive) {
      // If no storage channel connected yet, create a local file download
      const a = document.createElement('a');
      a.href = URL.createObjectURL(audioBlob);
      a.download = cleanFileName;
      a.click();
      return { success: true, driveFileName: cleanFileName };
    }

    // Upload directly into Telegram Drive Storage!
    const uploadedDriveFile = await uploadFileToDrive(
      targetDrive,
      audioFile,
      `${track.title} • ${track.artist} (Extracted from YouTube)`
    );

    return {
      success: true,
      driveFileName: uploadedDriveFile.name,
    };
  } catch (err: any) {
    console.error('Failed to convert and save to Telegram storage:', err);
    return {
      success: false,
      error: err?.message || 'Failed to convert audio',
    };
  }
}
