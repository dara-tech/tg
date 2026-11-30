'use client';
import { useState } from 'react';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  CloudDownload,
  Share2,
  Volume2,
  VolumeX,
  Check,
  Loader2,
  Music as MusicIcon,
} from 'lucide-react';
import { useMusicStore } from '@/store/music.store';
import { convertAndSaveToTelegramStorage } from '@/services/music.service';
import { toast } from '@/components/ui/Toast';
import clsx from 'clsx';

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function MusicFullPlayerModal() {
  const {
    currentTrack,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    isShuffle,
    repeatMode,
    isFullPlayerOpen,
    favorites,
    savedTracks,
    togglePlay,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleShuffle,
    toggleRepeat,
    setFullPlayerOpen,
    toggleFavorite,
    saveTrackToTelegram,
    removeTrackFromTelegram,
  } = useMusicStore();

  const [isSeeking, setIsSeeking] = useState(false);
  const [seekValue, setSeekValue] = useState(0);
  const [downloading, setDownloading] = useState(false);

  const isFav = currentTrack ? favorites.some((t) => t.id === currentTrack.id) : false;
  const isSaved = currentTrack ? savedTracks.some((t) => t.id === currentTrack.id) : false;

  const currentDisplayTime = isSeeking ? seekValue : currentTime;
  const totalDuration = duration > 0 ? duration : currentTrack?.durationSec || 200;
  const remainingTime = Math.max(0, totalDuration - currentDisplayTime);

  if (!isFullPlayerOpen || !currentTrack) return null;

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSeeking(true);
    setSeekValue(parseFloat(e.target.value));
  };

  const handleSeekCommit = () => {
    setIsSeeking(false);
    seekTo(seekValue);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('music:seek', { detail: { time: seekValue } }));
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('music:volume', { detail: { volume: newVol } }));
    }
  };

  const handleToggleMute = () => {
    const nextVol = volume > 0 ? 0 : 1;
    handleVolumeChange(nextVol);
  };

  const handleTelegramSave = async () => {
    if (!currentTrack || downloading) return;

    if (isSaved) {
      removeTrackFromTelegram(currentTrack.id);
      toast('Removed from Telegram Cloud Library', 'info');
      return;
    }

    setDownloading(true);
    toast('Converting YouTube video to Audio MP3...', 'info');

    const res = await convertAndSaveToTelegramStorage(currentTrack, (msg) => {
      toast(msg, 'info');
    });

    setDownloading(false);

    if (res.success) {
      saveTrackToTelegram(currentTrack);
      toast(`Saved "${currentTrack.title}" to Telegram Storage!`, 'success');
    } else {
      toast(res.error || 'Failed to convert audio', 'error');
    }
  };

  const handleShare = async () => {
    const shareUrl = currentTrack.youtubeUrl || `https://www.youtube.com/watch?v=${currentTrack.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: currentTrack.title,
          text: `Listen to "${currentTrack.title}" by ${currentTrack.artist} on Music!`,
          url: shareUrl,
        });
      } catch {}
    } else {
      navigator.clipboard.writeText(shareUrl);
      toast('Song link copied to clipboard!', 'success');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-tg-bg/95 backdrop-blur-3xl safe-top select-none animate-in slide-in-from-bottom duration-300">
      {/* Background ambient album glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-30 dark:opacity-20">
        <img
          src={currentTrack.thumbnail}
          alt=""
          className="w-full h-full object-cover blur-3xl scale-125"
        />
        <div className="absolute inset-0 bg-tg-bg/80" />
      </div>

      {/* ── Top Bar (Positioned comfortably below Dynamic Island / Notch) ── */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-1 h-13 shrink-0">
        <button
          onClick={() => setFullPlayerOpen(false)}
          className="w-9 h-9 rounded-full bg-tg-surface/60 hover:bg-tg-surface text-tg-text flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          aria-label="Dismiss Player"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="text-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-tg-text-hint block">
            Playing From
          </span>
          <span className="text-xs font-bold text-tg-text">
            {isSaved ? 'Telegram Cloud' : 'YouTube Music'}
          </span>
        </div>

        <button
          onClick={handleShare}
          className="w-9 h-9 rounded-full bg-tg-surface/60 hover:bg-tg-surface text-tg-text flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          aria-label="Share Song"
        >
          <Share2 className="w-4 h-4" />
        </button>
      </div>

      {/* ── Main Content Container (Consistent px-4 & max-w-md matching all stream views) ── */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-between px-4 pt-2 pb-[max(20px,env(safe-area-inset-bottom))] max-w-md mx-auto w-full">
        {/* Large Album Artwork */}
        <div className="w-full aspect-square max-w-[320px] sm:max-w-[360px] my-auto px-2">
          <div
            className={clsx(
              'w-full h-full rounded-3xl overflow-hidden shadow-2xl transition-transform duration-500 relative',
              isPlaying ? 'scale-100' : 'scale-95 opacity-90'
            )}
          >
            {currentTrack.thumbnail ? (
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-rose-500/20 via-tg-surface to-purple-600/30 flex items-center justify-center text-rose-500">
                <MusicIcon className="w-16 h-16" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-tr from-black/20 via-transparent to-white/10 pointer-events-none" />
          </div>
        </div>

        {/* Track Title, Artist & Favorite */}
        <div className="w-full flex items-center justify-between gap-3 px-1 mt-3 mb-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-tg-text truncate tracking-tight">
              {currentTrack.title}
            </h2>
            <p className="text-sm font-semibold text-tg-text-secondary truncate">
              {currentTrack.artist}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => toggleFavorite(currentTrack)}
              className={clsx(
                'w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-all cursor-pointer',
                isFav
                  ? 'text-rose-500 bg-rose-500/10'
                  : 'text-tg-text-hint hover:text-tg-text bg-tg-surface/60'
              )}
              aria-label="Favorite"
            >
              <Heart className={clsx('w-5 h-5', isFav && 'fill-current')} />
            </button>

            <button
              onClick={handleTelegramSave}
              disabled={downloading}
              className={clsx(
                'w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-all cursor-pointer',
                isSaved
                  ? 'text-sky-500 bg-sky-500/10'
                  : 'text-tg-text-hint hover:text-tg-text bg-tg-surface/60'
              )}
              title={
                downloading
                  ? 'Converting to MP3...'
                  : isSaved
                  ? 'Saved in Telegram Cloud'
                  : 'Download MP3 to Telegram Channel'
              }
            >
              {downloading ? (
                <Loader2 className="w-5 h-5 animate-spin text-rose-500" />
              ) : isSaved ? (
                <Check className="w-5 h-5 stroke-[2.5]" />
              ) : (
                <CloudDownload className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* ── Scrubber Slider ── */}
        <div className="w-full space-y-1.5 px-1 my-2">
          <div className="relative w-full h-5 flex items-center">
            <input
              type="range"
              min={0}
              max={totalDuration}
              step={1}
              value={currentDisplayTime}
              onChange={handleSeekChange}
              onMouseUp={handleSeekCommit}
              onTouchEnd={handleSeekCommit}
              className="w-full h-1.5 bg-tg-border/40 rounded-lg appearance-none cursor-pointer accent-rose-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-tg-text-hint font-medium">
            <span>{formatTime(currentDisplayTime)}</span>
            <span>-{formatTime(remainingTime)}</span>
          </div>
        </div>

        {/* ── Audio Playback Controls ── */}
        <div className="w-full flex items-center justify-between px-1 my-2">
          {/* Shuffle */}
          <button
            onClick={toggleShuffle}
            className={clsx(
              'w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-all cursor-pointer',
              isShuffle ? 'text-rose-500 bg-rose-500/10' : 'text-tg-text-hint hover:text-tg-text'
            )}
            title="Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>

          {/* Previous Track */}
          <button
            onClick={playPrevious}
            className="w-12 h-12 rounded-full text-tg-text hover:bg-tg-surface flex items-center justify-center active:scale-90 transition-all cursor-pointer"
            aria-label="Previous Track"
          >
            <SkipBack className="w-6 h-6 fill-current" />
          </button>

          {/* Large Play/Pause */}
          <button
            onClick={togglePlay}
            className="w-16 h-16 rounded-full bg-tg-text text-tg-bg flex items-center justify-center active:scale-95 shadow-xl transition-all cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isLoading || (isPlaying && currentTime === 0) ? (
              <Loader2 className="w-7 h-7 animate-spin text-tg-bg" />
            ) : isPlaying ? (
              <Pause className="w-7 h-7 fill-current" />
            ) : (
              <Play className="w-7 h-7 fill-current ml-1" />
            )}
          </button>

          {/* Next Track */}
          <button
            onClick={playNext}
            className="w-12 h-12 rounded-full text-tg-text hover:bg-tg-surface flex items-center justify-center active:scale-90 transition-all cursor-pointer"
            aria-label="Next Track"
          >
            <SkipForward className="w-6 h-6 fill-current" />
          </button>

          {/* Repeat */}
          <button
            onClick={toggleRepeat}
            className={clsx(
              'w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-all cursor-pointer',
              repeatMode !== 'off' ? 'text-rose-500 bg-rose-500/10' : 'text-tg-text-hint hover:text-tg-text'
            )}
            title={`Repeat: ${repeatMode}`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
        </div>

        {/* ── Volume Slider ── */}
        <div className="w-full flex items-center gap-3 px-1 my-2 text-tg-text-hint">
          <button
            onClick={handleToggleMute}
            className="hover:text-tg-text cursor-pointer"
            aria-label={volume === 0 ? 'Unmute' : 'Mute'}
          >
            {volume === 0 ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
            className="w-full h-1 bg-tg-border/30 rounded-lg appearance-none cursor-pointer accent-tg-text-secondary focus:outline-none"
          />
          <Volume2 className="w-4 h-4 text-tg-text-secondary" />
        </div>
      </div>
    </div>
  );
}
