'use client';
import { useState } from 'react';
import { Search, X, Play, Heart, CloudDownload, Check, Music, Loader2 } from 'lucide-react';
import {
  searchMusicTracks,
  extractYouTubeMusicId,
  convertAndSaveToTelegramStorage,
  type MusicTrack,
} from '@/services/music.service';
import { useMusicStore } from '@/store/music.store';
import { toast } from '@/components/ui/Toast';
import clsx from 'clsx';

const QUICK_SEARCH_CHIPS = [
  'VannDa',
  'G-Devith',
  'Taylor Swift',
  'Suly Pheng',
  'Bruno Mars',
  'Lofi Girl',
  'Billie Eilish',
  'Ed Sheeran',
  'Justin Bieber',
  'Coldplay',
];

export function MusicSearchView() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const {
    currentTrack,
    isPlaying,
    favorites,
    savedTracks,
    playTrack,
    toggleFavorite,
    saveTrackToTelegram,
    removeTrackFromTelegram,
  } = useMusicStore();

  const handleSearch = async (term: string) => {
    if (!term.trim()) return;
    setLoading(true);
    setSearched(true);

    // Check if input is a YouTube URL
    const videoId = extractYouTubeMusicId(term);
    if (videoId) {
      const directTrack: MusicTrack = {
        id: videoId,
        title: 'Custom YouTube Music Track',
        artist: 'YouTube Stream',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        duration: '3:30',
        durationSec: 210,
        youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
      setResults([directTrack]);
      playTrack(directTrack);
      setLoading(false);
      return;
    }

    const tracks = await searchMusicTracks(term);
    setResults(tracks);
    setLoading(false);
  };

  const handleChipClick = (chip: string) => {
    setQuery(chip);
    handleSearch(chip);
  };

  const handleDownloadAndSave = async (e: React.MouseEvent, track: MusicTrack) => {
    e.stopPropagation();
    if (downloadingId) return;

    const isSaved = savedTracks.some((t) => t.id === track.id);
    if (isSaved) {
      removeTrackFromTelegram(track.id);
      toast('Removed from Telegram Music Library', 'info');
      return;
    }

    setDownloadingId(track.id);
    toast('Converting YouTube video to Audio MP3... 🎵', 'info');

    const res = await convertAndSaveToTelegramStorage(track, (msg) => {
      toast(msg, 'info');
    });

    setDownloadingId(null);

    if (res.success) {
      saveTrackToTelegram(track);
      toast(`Successfully saved "${track.title}" to Telegram Storage! ☁️🎧`, 'success');
    } else {
      toast(res.error || 'Failed to download audio', 'error');
    }
  };

  return (
    <div className="space-y-4 px-4 pb-28">
      {/* ── Search Input ── */}
      <div className="relative">
        <Search className="w-4 h-4 text-tg-text-hint absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch(query)}
          placeholder="Search songs, artists, or paste YouTube link..."
          className="w-full bg-tg-surface border border-tg-border/30 rounded-2xl pl-10 pr-10 py-2.5 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-rose-500 transition-all shadow-xs"
          autoFocus
        />
        {query && (
          <button
            onClick={() => {
              setQuery('');
              setResults([]);
              setSearched(false);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ── Quick Search Chips ── */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-tg-text-hint block">Trending Searches</span>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_SEARCH_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => handleChipClick(chip)}
              className="px-3 py-1 rounded-full text-xs font-medium bg-tg-surface border border-tg-border/25 text-tg-text hover:border-rose-500/40 active:scale-95 transition-all cursor-pointer"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* ── Results Container ── */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-center space-y-3">
          <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
          <p className="text-xs text-tg-text-hint">Searching YouTube Music...</p>
        </div>
      ) : searched && results.length === 0 ? (
        <div className="py-16 text-center space-y-3 bg-tg-surface/40 rounded-3xl border border-tg-border/20 p-6">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
            <Music className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-tg-text">No Songs Found</h3>
            <p className="text-xs text-tg-text-hint max-w-xs mx-auto">
              We couldn&apos;t find anything matching &quot;{query}&quot;. Try another artist or paste a direct YouTube video URL.
            </p>
          </div>
        </div>
      ) : results.length > 0 ? (
        <div className="space-y-2 pt-2">
          <span className="text-xs font-bold text-tg-text tracking-tight block">
            Search Results ({results.length})
          </span>
          <div className="space-y-1.5">
            {results.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              const isPlayingThis = isCurrent && isPlaying;
              const isFav = favorites.some((t) => t.id === track.id);
              const isSaved = savedTracks.some((t) => t.id === track.id);
              const isDownloading = downloadingId === track.id;

              return (
                <div
                  key={track.id}
                  onClick={() => playTrack(track, results)}
                  className={clsx(
                    'flex items-center justify-between p-2.5 rounded-2xl transition-all cursor-pointer group active:scale-[0.99] border',
                    isCurrent
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-tg-surface/60 hover:bg-tg-surface border-tg-border/20'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-5 text-center text-xs font-mono font-bold text-tg-text-hint shrink-0">
                      {idx + 1}
                    </span>

                    <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-tg-bg-secondary shrink-0 shadow-xs border border-tg-border/20">
                      <img
                        src={track.thumbnail}
                        alt={track.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <div
                        className={clsx(
                          'absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity',
                          isPlayingThis ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        )}
                      >
                        <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <h4
                        className={clsx(
                          'text-xs font-bold truncate',
                          isCurrent ? 'text-rose-500' : 'text-tg-text'
                        )}
                      >
                        {track.title}
                      </h4>
                      <p className="text-[11px] text-tg-text-hint truncate font-medium">
                        {track.artist}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-2">
                    <span className="text-[11px] font-mono text-tg-text-hint hidden sm:inline">
                      {track.duration}
                    </span>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(track);
                      }}
                      className={clsx(
                        'p-1.5 rounded-full transition-colors cursor-pointer',
                        isFav ? 'text-rose-500' : 'text-tg-text-hint hover:text-tg-text'
                      )}
                      aria-label="Favorite"
                    >
                      <Heart className={clsx('w-4 h-4', isFav && 'fill-current')} />
                    </button>

                    <button
                      onClick={(e) => handleDownloadAndSave(e, track)}
                      disabled={isDownloading}
                      className={clsx(
                        'p-1.5 rounded-full transition-colors cursor-pointer',
                        isSaved ? 'text-sky-500' : 'text-tg-text-hint hover:text-tg-text'
                      )}
                      title={
                        isDownloading
                          ? 'Converting to MP3...'
                          : isSaved
                          ? 'Saved in Telegram Storage'
                          : 'Download MP3 to Telegram Storage'
                      }
                    >
                      {isDownloading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                      ) : isSaved ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <CloudDownload className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
