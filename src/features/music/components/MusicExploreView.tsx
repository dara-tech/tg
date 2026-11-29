'use client';
import { useState, useMemo } from 'react';
import { Play, Heart, CloudDownload, Check, Music } from 'lucide-react';
import {
  CURATED_CATEGORIES,
  FEATURED_PLAYLISTS,
  INITIAL_EXPLORE_TRACKS,
  type MusicTrack,
} from '@/services/music.service';
import { useMusicStore } from '@/store/music.store';
import { toast } from '@/components/ui/Toast';
import clsx from 'clsx';

export function MusicExploreView() {
  const [selectedCategory, setSelectedCategory] = useState('all');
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

  const filteredTracks = useMemo(() => {
    if (selectedCategory === 'all') return INITIAL_EXPLORE_TRACKS;
    return INITIAL_EXPLORE_TRACKS.filter((t) => t.genre === selectedCategory);
  }, [selectedCategory]);

  const handleSaveToggle = (e: React.MouseEvent, track: MusicTrack) => {
    e.stopPropagation();
    const isSaved = savedTracks.some((t) => t.id === track.id);
    if (isSaved) {
      removeTrackFromTelegram(track.id);
      toast('Removed from Telegram Music Library', 'info');
    } else {
      saveTrackToTelegram(track);
      toast('Saved to Telegram Cloud Channel! ☁️🎵', 'success');
    }
  };

  const handleFavoriteToggle = (e: React.MouseEvent, track: MusicTrack) => {
    e.stopPropagation();
    toggleFavorite(track);
  };

  return (
    <div className="space-y-6 pb-28">
      {/* ── Category Pills ── */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide px-4 pt-1">
        {CURATED_CATEGORIES.map((cat) => {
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

      {/* ── Featured Playlists Horizontal Carousel ── */}
      <div className="space-y-2.5">
        <div className="px-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-tg-text tracking-tight">Featured Playlists</h2>
          <span className="text-xs text-rose-500 font-semibold cursor-pointer">See All</span>
        </div>

        <div className="flex gap-3.5 overflow-x-auto scrollbar-hide px-4 pb-2">
          {FEATURED_PLAYLISTS.map((pl) => (
            <div
              key={pl.id}
              onClick={() => playTrack(pl.tracks[0], pl.tracks)}
              className="relative w-64 sm:w-72 shrink-0 rounded-3xl overflow-hidden bg-tg-surface border border-tg-border/30 hover:border-rose-500/40 active:scale-98 transition-all cursor-pointer shadow-sm group"
            >
              <div className="aspect-[16/9] w-full relative overflow-hidden bg-tg-bg-secondary">
                <img
                  src={pl.cover}
                  alt={pl.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className={`absolute inset-0 bg-gradient-to-t ${pl.gradient} to-transparent`} />
                <button
                  className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg group-hover:scale-110 active:scale-95 transition-all"
                  aria-label="Play Playlist"
                >
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </button>
              </div>

              <div className="p-3.5 space-y-1">
                <h3 className="text-sm font-bold text-tg-text truncate">{pl.title}</h3>
                <p className="text-xs text-tg-text-hint truncate">{pl.subtitle}</p>
                <span className="text-[10px] text-tg-text-hint block pt-0.5 font-medium">
                  {pl.tracksCount} tracks
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Top Songs List ── */}
      <div className="space-y-2.5 px-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-tg-text tracking-tight">Top Hits</h2>
          <span className="text-xs text-tg-text-hint font-medium">
            {filteredTracks.length} tracks
          </span>
        </div>

        <div className="space-y-1.5">
          {filteredTracks.map((track, idx) => {
            const isPlayingThis = currentTrack?.id === track.id && isPlaying;
            const isCurrent = currentTrack?.id === track.id;
            const isFav = favorites.some((t) => t.id === track.id);
            const isSaved = savedTracks.some((t) => t.id === track.id);

            return (
              <div
                key={track.id}
                onClick={() => playTrack(track, filteredTracks)}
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

                {/* Right: Duration & Quick Actions */}
                <div className="flex items-center gap-2 shrink-0 pl-2">
                  <span className="text-[11px] font-mono text-tg-text-hint hidden sm:inline">
                    {track.duration}
                  </span>

                  <button
                    onClick={(e) => handleFavoriteToggle(e, track)}
                    className={clsx(
                      'p-1.5 rounded-full transition-colors cursor-pointer',
                      isFav
                        ? 'text-rose-500'
                        : 'text-tg-text-hint hover:text-tg-text'
                    )}
                    aria-label="Favorite"
                  >
                    <Heart className={clsx('w-4 h-4', isFav && 'fill-current')} />
                  </button>

                  <button
                    onClick={(e) => handleSaveToggle(e, track)}
                    className={clsx(
                      'p-1.5 rounded-full transition-colors cursor-pointer',
                      isSaved
                        ? 'text-sky-500'
                        : 'text-tg-text-hint hover:text-tg-text'
                    )}
                    title={isSaved ? 'Saved to Telegram' : 'Save to Telegram Channel'}
                  >
                    {isSaved ? (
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
    </div>
  );
}
