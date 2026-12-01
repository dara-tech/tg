'use client';
import { useState, useRef } from 'react';
import { Play, Pause, SkipForward, Music, Loader2 } from 'lucide-react';
import { useMusicStore } from '@/store/music.store';
import clsx from 'clsx';

export function MusicMiniPlayer() {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    togglePlay,
    playNext,
    setFullPlayerOpen,
  } = useMusicStore();

  const [isHolding, setIsHolding] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const holdTriggeredRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);

  if (!currentTrack) return null;

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const isTrackLoading = isLoading || (isPlaying && currentTime === 0);

  const triggerHaptic = () => {
    try {
      (window as any).Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('medium');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(18);
      }
    } catch {}
  };

  const handleHoldStart = () => {
    holdTriggeredRef.current = false;
    setIsHolding(true);
    holdTimerRef.current = setTimeout(() => {
      holdTriggeredRef.current = true;
      triggerHaptic();
      setFullPlayerOpen(true);
      setIsHolding(false);
    }, 300);
  };

  const handleHoldEnd = () => {
    setIsHolding(false);
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleClick = () => {
    if (holdTriggeredRef.current) return;
    setFullPlayerOpen(true);
  };

  return (
    <div
      onClick={handleClick}
      onMouseDown={handleHoldStart}
      onMouseUp={handleHoldEnd}
      onMouseLeave={handleHoldEnd}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
        handleHoldStart();
      }}
      onTouchMove={(e) => {
        if (touchStartXRef.current === null) return;
        const dx = (e.touches[0]?.clientX ?? 0) - touchStartXRef.current;
        if (dx < -10) {
          if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
          setIsHolding(false);
          setSwipeX(Math.max(-220, dx));
        }
      }}
      onTouchEnd={() => {
        if (swipeX < -80) {
          triggerHaptic();
          useMusicStore.setState({ currentTrack: null, isPlaying: false });
          setSwipeX(0);
          touchStartXRef.current = null;
          return;
        }
        setSwipeX(0);
        touchStartXRef.current = null;
        handleHoldEnd();
      }}
      onTouchCancel={() => {
        setSwipeX(0);
        touchStartXRef.current = null;
        handleHoldEnd();
      }}
      className={clsx(
        'fixed left-4 right-4 max-w-md mx-auto z-40 cursor-pointer select-none transition-all duration-200 animate-in fade-in slide-in-from-bottom-2',
        isHolding ? 'scale-[0.97]' : 'active:scale-[0.99]'
      )}
      style={{
        bottom: 'calc(60px + max(0px, calc(env(safe-area-inset-bottom, 0px) - 14px)) + 12px)',
        transform: swipeX !== 0 ? `translateX(${swipeX}px)` : undefined,
        opacity: swipeX < -40 ? Math.max(0.25, 1 + swipeX / 200) : 1,
      }}
    >
      <div className="relative overflow-hidden bg-tg-surface/95 backdrop-blur-2xl rounded-2xl shadow-xl p-2 flex items-center justify-between gap-3">
        {/* Top Progress indicator line & Loading progress shimmer */}
        <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-tg-surface overflow-hidden">
          {isTrackLoading ? (
            <div className="h-full w-full bg-gradient-to-r from-transparent via-rose-500 to-transparent animate-pulse" />
          ) : (
            <div
              className="h-full bg-rose-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          )}
        </div>

        {/* Left: Thumbnail & Info */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative w-11 h-11 rounded-xl overflow-hidden bg-tg-bg-secondary shrink-0">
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
            {isPlaying && !isTrackLoading && (
              <div className="absolute bottom-1 right-1 flex items-end gap-[1.5px] h-2.5 bg-black/60 rounded px-1 py-0.5">
                <span className="w-0.5 h-full bg-rose-400 animate-pulse" />
                <span className="w-0.5 h-1.5 bg-rose-400 animate-pulse delay-75" />
                <span className="w-0.5 h-2 bg-rose-400 animate-pulse delay-150" />
              </div>
            )}
            {isTrackLoading && (
              <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center">
                <Loader2 className="w-4 h-4 text-rose-400 animate-spin" />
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
            {isTrackLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-tg-bg" />
            ) : isPlaying ? (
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
