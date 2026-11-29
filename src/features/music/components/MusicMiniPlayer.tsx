'use client';
import { Play, Pause, SkipForward, Music } from 'lucide-react';
import { useMusicStore } from '@/store/music.store';

export function MusicMiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    playNext,
    setFullPlayerOpen,
  } = useMusicStore();

  if (!currentTrack) return null;

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      onClick={() => setFullPlayerOpen(true)}
      className="fixed bottom-[74px] left-3 right-3 sm:left-6 sm:right-6 max-w-md mx-auto z-40 cursor-pointer active:scale-[0.99] transition-all animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
      <div className="relative overflow-hidden bg-tg-surface/90 backdrop-blur-2xl border border-tg-border/30 rounded-2xl shadow-xl p-2 flex items-center justify-between gap-3">
        {/* Subtle top progress indicator line */}
        <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-tg-border/20">
          <div
            className="h-full bg-rose-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Left: Thumbnail & Info */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-tg-bg-secondary shrink-0 shadow-xs border border-tg-border/20">
            {currentTrack.thumbnail ? (
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-rose-500 bg-rose-500/10">
                <Music className="w-5 h-5" />
              </div>
            )}
            {isPlaying && (
              <div className="absolute bottom-1 right-1 flex items-end gap-[1.5px] h-2.5 bg-black/60 rounded px-1 py-0.5">
                <span className="w-0.5 h-full bg-rose-400 animate-pulse" />
                <span className="w-0.5 h-1.5 bg-rose-400 animate-pulse delay-75" />
                <span className="w-0.5 h-2 bg-rose-400 animate-pulse delay-150" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-bold text-tg-text truncate tracking-tight">
              {currentTrack.title}
            </h4>
            <p className="text-[11px] text-tg-text-hint truncate font-medium">
              {currentTrack.artist}
            </p>
          </div>
        </div>

        {/* Right: Controls */}
        <div
          className="flex items-center gap-1.5 shrink-0 pr-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={togglePlay}
            className="w-9 h-9 rounded-full bg-tg-text text-tg-bg flex items-center justify-center active:scale-90 transition-all shadow-xs cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={playNext}
            className="w-8 h-8 rounded-full text-tg-text hover:bg-tg-surface-hover flex items-center justify-center active:scale-90 transition-all cursor-pointer"
            aria-label="Next Track"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
