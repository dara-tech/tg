'use client';
import { useState, useEffect } from 'react';
import { Play, Heart, CloudDownload, Check, Music, Loader2, Sparkles } from 'lucide-react';
import {
  MUSIC_CATEGORIES,
  fetchCategoryTracks,
  convertAndSaveToTelegramStorage,
  type MusicTrack,
} from '@/services/music.service';
import { useMusicStore } from '@/store/music.store';
import { toast } from '@/components/ui/Toast';
import clsx from 'clsx';

export function MusicExploreView() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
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

  // Load real dynamic music on category change
  useEffect(() => {
    let isCancelled = false;
    setLoading(true);

    fetchCategoryTracks(selectedCategory)
      .then((data) => {
        if (!isCancelled) {
          setTracks(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedCategory]);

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

  const handleFavoriteToggle = (e: React.MouseEvent, track: MusicTrack) => {
    e.stopPropagation();
    toggleFavorite(track);
  };

  return (
    <div className="space-y-5 pb-28">
      {/* ── Category Pills (Real Dynamic Queries) ── */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide px-4 pt-1">
        {MUSIC_CATEGORIES.map((cat) => {
          const isSel = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={clsx(
                'px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all active:scale-95 cursor-pointer shrink-0',
                isSel
                  ? 'bg-rose-500 text-white font-bold shadow-xs'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border border-tg-border/25'
              )}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {/* ── Hero Featured Header Banner ── */}
      <div className="px-4">
        <div className="relative rounded-3xl overflow-hidden p-4 bg-gradient-to-br from-rose-500/20 via-tg-surface to-purple-600/20 border border-rose-500/20 shadow-xs flex items-center justify-between">
          <div className="space-y-1 max-w-[240px]">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>Real YouTube Audio</span>
            </span>
            <h2 className="text-sm font-bold text-tg-text">
              Unlimited Music & Telegram Cloud
            </h2>
            <p className="text-[11px] text-tg-text-hint leading-relaxed">
              Convert any video to MP3 and store permanently on Telegram.
            </p>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center text-rose-500 shrink-0">
            <Music className="w-7 h-7" />
          </div>
        </div>
      </div>

      {/* ── Real Dynamic Songs List ── */}
      <div className="space-y-2.5 px-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-tg-text tracking-tight">
            {MUSIC_CATEGORIES.find((c) => c.id === selectedCategory)?.name || 'Trending Hits'}
          </h2>
          <span className="text-xs text-tg-text-hint font-medium">
            {loading ? 'Loading...' : `${tracks.length} songs`}
          </span>
        </div>

        {loading ? (
          /* Sleek Skeleton Loading Cards */
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3 p-2.5 rounded-2xl bg-tg-surface/40 border border-tg-border/15 animate-pulse"
              >
                <div className="w-5 h-4 bg-tg-border/30 rounded" />
                <div className="w-12 h-12 rounded-xl bg-tg-border/30 shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="w-3/4 h-3.5 bg-tg-border/30 rounded" />
                  <div className="w-1/2 h-2.5 bg-tg-border/20 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : tracks.length === 0 ? (
          <div className="py-16 text-center space-y-3 bg-tg-surface/40 rounded-3xl border border-tg-border/20 p-6">
            <Music className="w-8 h-8 text-rose-500 mx-auto opacity-70" />
            <p className="text-xs text-tg-text-hint">No tracks found. Try switching category.</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {tracks.map((track, idx) => {
              const isPlayingThis = currentTrack?.id === track.id && isPlaying;
              const isCurrent = currentTrack?.id === track.id;
              const isFav = favorites.some((t) => t.id === track.id);
              const isSaved = savedTracks.some((t) => t.id === track.id);
              const isDownloading = downloadingId === track.id;

              return (
                <div
                  key={track.id}
                  onClick={() => playTrack(track, tracks)}
                  className={clsx(
                    'flex items-center justify-between p-2.5 rounded-2xl transition-all cursor-pointer group active:scale-[0.99] border',
                    isCurrent
                      ? 'bg-rose-500/10 border-rose-500/30'
                      : 'bg-tg-surface/60 hover:bg-tg-surface border-tg-border/20'
                  )}
                >
                  {/* Left: Rank, Thumbnail, Info */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={clsx(
                        'w-5 text-center text-xs font-mono font-bold shrink-0',
                        isCurrent ? 'text-rose-500' : 'text-tg-text-hint'
                      )}
                    >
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

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0 pl-2">
                    <span className="text-[11px] font-mono text-tg-text-hint hidden sm:inline">
                      {track.duration}
                    </span>

                    <button
                      onClick={(e) => handleFavoriteToggle(e, track)}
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
                        isSaved
                          ? 'text-sky-500'
                          : 'text-tg-text-hint hover:text-tg-text'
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
        )}
      </div>
    </div>
  );
}
