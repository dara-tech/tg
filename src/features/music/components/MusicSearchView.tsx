'use client';
import { useState, useEffect, useRef } from 'react';
import { Search, X, Play, Heart, CloudDownload, Check, Music, Loader2, Clipboard, Sparkles } from 'lucide-react';
import {
  searchMusicTracks,
  extractYouTubeMusicId,
  convertAndSaveToTelegramStorage,
  type MusicTrack,
} from '@/services/music.service';
import { fetchSearchSuggestions } from '@/services/youtube.service';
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

  // Smart Search autocomplete states
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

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

  // Close suggestions dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Live Smart Search suggestions debounced
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || extractYouTubeMusicId(q)) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const timer = setTimeout(async () => {
      const list = await fetchSearchSuggestions(q);
      setSuggestions(list);
      if (list.length > 0) {
        setShowSuggestions(true);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSearch = async (term: string) => {
    const cleanTerm = term.trim();
    if (!cleanTerm) return;
    setShowSuggestions(false);
    setLoading(true);
    setSearched(true);

    // Check if input is a YouTube URL
    const videoId = extractYouTubeMusicId(cleanTerm);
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

    const tracks = await searchMusicTracks(cleanTerm);
    setResults(tracks);
    setLoading(false);
  };

  const handleChipClick = (chip: string) => {
    setQuery(chip);
    setShowSuggestions(false);
    handleSearch(chip);
  };

  const handleSelectSuggestion = (sugg: string) => {
    setQuery(sugg);
    setShowSuggestions(false);
    handleSearch(sugg);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setQuery(text);
        handleSearch(text);
      }
    } catch {}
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
    toast('Converting YouTube video to Audio MP3...', 'info');

    const res = await convertAndSaveToTelegramStorage(track, (msg) => {
      toast(msg, 'info');
    });

    setDownloadingId(null);

    if (res.success) {
      saveTrackToTelegram(track);
      toast(`Successfully saved "${track.title}" to Telegram Storage!`, 'success');
    } else {
      toast(res.error || 'Failed to download audio', 'error');
    }
  };

  return (
    <div className="space-y-4 px-4 pb-28">
      {/* ── Smart Search Input & Autocomplete Dropdown ── */}
      <div ref={searchBoxRef} className="relative z-30">
        <Search className="w-4 h-4 text-tg-text-hint absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (suggestions.length > 0) setShowSuggestions(true);
          }}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch(query)}
          placeholder="Search songs, artists, or paste YouTube link..."
          className="w-full bg-tg-surface rounded-2xl pl-10 pr-16 py-2.5 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:ring-1 focus:ring-rose-500 transition-all"
          autoFocus
        />

        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {query ? (
            <button
              onClick={() => {
                setQuery('');
                setResults([]);
                setSuggestions([]);
                setShowSuggestions(false);
                setSearched(false);
              }}
              className="text-tg-text-hint hover:text-tg-text p-1 cursor-pointer"
              title="Clear"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handlePasteClipboard}
              className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-tg-bg-secondary hover:bg-tg-surface text-tg-text-hint hover:text-tg-text flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
              title="Paste from Clipboard"
            >
              <Clipboard className="w-3 h-3" />
              <span>Paste</span>
            </button>
          )}
        </div>

        {/* ── Smart Search Autocomplete Dropdown ── */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-tg-surface/95 backdrop-blur-2xl rounded-2xl shadow-2xl overflow-hidden divide-y divide-tg-border/10 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-3 py-1.5 bg-tg-bg-secondary/40 flex items-center justify-between text-[10px] font-bold text-tg-text-hint uppercase tracking-wider">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-rose-500" />
                <span>Smart Suggestions</span>
              </span>
              <span>{suggestions.length} results</span>
            </div>
            {suggestions.map((sugg, i) => (
              <div
                key={i}
                onClick={() => handleSelectSuggestion(sugg)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 hover:bg-rose-500/10 active:bg-rose-500/15 cursor-pointer transition-colors group"
              >
                <Search className="w-3.5 h-3.5 text-tg-text-hint group-hover:text-rose-500 transition-colors shrink-0" />
                <span className="text-xs text-tg-text font-medium truncate flex-1 group-hover:text-rose-500 transition-colors">
                  {sugg}
                </span>
              </div>
            ))}
          </div>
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
              className="px-3 py-1 rounded-full text-xs font-medium bg-tg-surface text-tg-text hover:bg-tg-surface/80 active:scale-95 transition-all cursor-pointer"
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
        <div className="py-16 text-center space-y-3 bg-tg-surface/40 rounded-3xl p-6">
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
                    'flex items-center justify-between p-2.5 rounded-2xl transition-all cursor-pointer group active:scale-[0.99]',
                    isCurrent
                      ? 'bg-rose-500/15'
                      : 'bg-tg-surface/60 hover:bg-tg-surface'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-5 text-center text-xs font-mono font-bold text-tg-text-hint shrink-0">
                      {idx + 1}
                    </span>

                    <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-tg-bg-secondary shrink-0">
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
