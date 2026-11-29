import React, { useState, useEffect, useRef, memo, useCallback } from 'react';
import {
  ChevronDown,
  X,
  ThumbsUp,
  Share2,
  Heart,
  Check,
  ExternalLink,
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
} from 'lucide-react';
import { type DailymotionVideo } from '@/services/dailymotion.service';
import { DailymotionPlayerLoadingOverlay } from './DailymotionSkeletons';

interface DailymotionPlayerViewProps {
  currentVideo: DailymotionVideo;
  upNextVideos: DailymotionVideo[];
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClosePlayer: () => void;
  onPlayNextVideo: (video: DailymotionVideo) => void;
  onOpenChannel?: (channel: {
    name: string;
    avatar?: string;
    id?: string;
    cover?: string;
  }) => void;
  playerContainerRef?: React.RefObject<HTMLDivElement | null>;
}

export const DailymotionPlayerView = memo(function DailymotionPlayerView({
  currentVideo,
  upNextVideos,
  isFavorite,
  onToggleFavorite,
  onClosePlayer,
  onPlayNextVideo,
  onOpenChannel,
  playerContainerRef,
}: DailymotionPlayerViewProps) {
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isVideoLoading, setIsVideoLoading] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [avatarError, setAvatarError] = useState(false);
  const [embedMode, setEmbedMode] = useState<'geo' | 'legacy'>('geo');
  const [showPlayOverlay, setShowPlayOverlay] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Send command to iframe window
  const postToPlayer = useCallback((command: string) => {
    try {
      const cw = iframeRef.current?.contentWindow;
      if (cw) {
        cw.postMessage(JSON.stringify({ command }), '*');
        // Legacy fallback format
        cw.postMessage(JSON.stringify({ event: 'command', func: command, args: '' }), '*');
      }
    } catch {}
  }, []);

  useEffect(() => {
    setLiked(false);
    setCopied(false);
    setIsVideoLoading(true);
    setIsMuted(true);
    setAvatarError(false);
    setEmbedMode('geo');
    setShowPlayOverlay(false);

    if (playerContainerRef?.current) {
      playerContainerRef.current.scrollIntoView({ behavior: 'instant', block: 'start' });
      const parent = playerContainerRef.current.closest('.overflow-y-auto');
      if (parent) parent.scrollTop = 0;
    }

    // If video hasn't started playing within 3 seconds, show tap to play overlay
    const timer = setTimeout(() => {
      setShowPlayOverlay(true);
    }, 3000);

    return () => clearTimeout(timer);
  }, [currentVideo.id, playerContainerRef]);

  const handleShare = () => {
    const url = `https://www.dailymotion.com/video/${currentVideo.id}`;
    if (navigator.share) {
      navigator.share({ title: currentVideo.title, url }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleToggleSound = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    postToPlayer(nextMuted ? 'mute' : 'unmute');
  };

  const handleManualPlay = () => {
    setShowPlayOverlay(false);
    postToPlayer('play');
    postToPlayer('unmute');
    setIsMuted(false);
  };

  const handleSwitchEmbed = () => {
    setEmbedMode((prev) => (prev === 'geo' ? 'legacy' : 'geo'));
    setIsVideoLoading(true);
    setShowPlayOverlay(false);
  };

  const iframeSrc =
    embedMode === 'geo'
      ? `https://geo.dailymotion.com/player/x8lr5.html?video=${currentVideo.id}&autoplay=true&mute=true`
      : `https://www.dailymotion.com/embed/video/${currentVideo.id}?autoplay=1&mute=1`;

  return (
    <div ref={playerContainerRef} className="flex-1 flex flex-col max-w-2xl mx-auto w-full">
      {/* ── Top 16:9 Video Player (Consistent with YouTube Player) ── */}
      <div className="relative aspect-video w-full bg-black overflow-hidden shadow-lg border-b border-tg-border/20">
        {/* Buffering / Loading Overlay */}
        {isVideoLoading && (
          <DailymotionPlayerLoadingOverlay
            thumbnail={currentVideo.thumbnail}
            title={currentVideo.title}
          />
        )}

        <iframe
          ref={iframeRef}
          key={`${currentVideo.id}-${embedMode}`}
          src={iframeSrc}
          title={currentVideo.title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen
          onLoad={() => {
            setIsVideoLoading(false);
            // Send play command immediately on load and staggered retries
            postToPlayer('play');
            postToPlayer('mute');
            setTimeout(() => postToPlayer('play'), 600);
            setTimeout(() => postToPlayer('play'), 1500);
          }}
        />

        {/* Top Overlay Controls (Identical to YouTube UI) */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-10">
          <button
            onClick={onClosePlayer}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white/90 hover:text-white hover:bg-black/80 transition-all border border-white/10 pointer-events-auto shadow-md active:scale-95"
            title="Minimize player"
            aria-label="Minimize"
          >
            <ChevronDown className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            {/* Fallback player switcher button if embed stalls */}
            <button
              onClick={handleSwitchEmbed}
              className="px-2 py-1 rounded-full bg-black/60 backdrop-blur-md text-[10px] font-medium text-white/80 hover:text-white border border-white/10 shadow-md flex items-center gap-1"
              title="Switch Player Server (ប្តូរ Server)"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{embedMode === 'geo' ? 'Server 1' : 'Server 2'}</span>
            </button>

            <button
              onClick={onClosePlayer}
              className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white/90 hover:text-white hover:bg-black/80 transition-all border border-white/10 shadow-md active:scale-95"
              title="Close player"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Manual Tap to Play Overlay (Appears if mobile blocks autoplay) */}
        {showPlayOverlay && !isVideoLoading && (
          <div
            onClick={handleManualPlay}
            className="absolute inset-0 z-15 bg-black/40 backdrop-blur-[2px] flex flex-col items-center justify-center cursor-pointer group"
          >
            <div className="w-14 h-14 rounded-full bg-[#0066dc] text-white flex items-center justify-center shadow-2xl group-hover:scale-110 active:scale-95 transition-transform">
              <Play className="w-7 h-7 fill-current ml-0.5" />
            </div>
            <span className="mt-2 text-xs font-semibold text-white drop-shadow bg-black/60 px-3 py-1 rounded-full">
              ចុចដើម្បីចាក់វីដេអូ (Tap to Play)
            </span>
          </div>
        )}

        {/* Sound Toggle Button (Matching YouTube style) */}
        <button
          onClick={handleToggleSound}
          className={`absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white text-xs font-semibold backdrop-blur-md border shadow-2xl active:scale-95 transition-all ${
            isMuted
              ? 'bg-[#0066dc]/90 border-blue-400/30 animate-pulse'
              : 'bg-black/80 border-white/20'
          }`}
          title={isMuted ? 'បើកសំឡេង (Tap for Sound)' : 'បិទសំឡេង (Mute)'}
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-white" />
              <span>បើកសំឡេង (Sound)</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-sky-400" />
              <span>Sound On</span>
            </>
          )}
        </button>
      </div>

      {/* ── Video Info & Metadata Row (Matching YouTube Clean Structure) ── */}
      <div className="p-4 border-b border-tg-border/15 bg-tg-bg space-y-3.5">
        <div>
          <h1 className="text-[17px] font-bold text-tg-text leading-snug tracking-tight">
            {currentVideo.title}
          </h1>
          <div className="flex items-center gap-1.5 text-xs text-tg-text-hint mt-1 font-medium">
            <span>{currentVideo.views}</span>
            <span>•</span>
            <span>{currentVideo.duration}</span>
            <span>•</span>
            <span>Dailymotion Stream</span>
          </div>
        </div>

        {/* Channel Details */}
        <div className="flex items-center justify-between pt-0.5">
          <div
            onClick={() =>
              onOpenChannel &&
              onOpenChannel({
                name: currentVideo.channel,
                avatar: currentVideo.channelAvatar,
                id: currentVideo.channelId,
                cover: currentVideo.channelCover,
              })
            }
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          >
            {currentVideo.channelAvatar && !avatarError ? (
              <img
                src={currentVideo.channelAvatar}
                alt={currentVideo.channel}
                className="w-10 h-10 rounded-full object-cover shrink-0 border border-tg-border/30 shadow-xs group-hover:opacity-90 transition-opacity bg-tg-surface"
                onError={() => setAvatarError(true)}
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0066dc] to-sky-500 flex items-center justify-center text-white text-sm font-bold uppercase shadow-xs shrink-0 group-hover:ring-2 group-hover:ring-[#0066dc]/40 transition-all">
                {currentVideo.channel.charAt(0) || 'D'}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-tg-text truncate group-hover:text-[#0066dc] transition-colors">
                {currentVideo.channel}
              </p>
              <p className="text-[11px] text-tg-text-hint truncate">Dailymotion Creator</p>
            </div>
          </div>

          <button
            onClick={() => onToggleFavorite()}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all shadow-xs active:scale-95 flex items-center gap-1.5 ${
              isFavorite
                ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                : 'bg-tg-text text-tg-bg hover:opacity-90'
            }`}
          >
            {isFavorite ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save</span>
            )}
          </button>
        </div>

        {/* Action Button Pills */}
        <div className="flex items-center gap-2 pt-1 overflow-x-auto scrollbar-hide">
          <button
            onClick={() => setLiked((prev) => !prev)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-all active:scale-95 shrink-0 ${
              liked
                ? 'bg-[#0066dc]/15 border-[#0066dc] text-[#0066dc]'
                : 'bg-tg-surface border-tg-border/30 text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
            <span>{liked ? 'Liked' : 'Like'}</span>
          </button>

          <button
            onClick={handleShare}
            className="px-3.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text-secondary hover:text-tg-text text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all shrink-0"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Share2 className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Link Copied' : 'Share'}</span>
          </button>

          <button
            onClick={onToggleFavorite}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all shrink-0 ${
              isFavorite
                ? 'bg-rose-500/15 border-rose-500 text-rose-500'
                : 'bg-tg-surface border-tg-border/30 text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            <span>{isFavorite ? 'Favorited' : 'Favorite'}</span>
          </button>

          <a
            href={`https://www.dailymotion.com/video/${currentVideo.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 rounded-full bg-[#0066dc]/10 border border-[#0066dc]/30 text-[#0066dc] hover:bg-[#0066dc]/20 text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-all shrink-0 font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Watch on Dailymotion</span>
          </a>
        </div>
      </div>

      {/* ── UP NEXT RECOMMENDATIONS LIST ── */}
      <div className="p-4 space-y-3 bg-tg-bg">
        <h3 className="text-xs font-bold uppercase tracking-wider text-tg-text-hint">
          Up Next · វីដេអូបន្ទាប់
        </h3>
        <div className="space-y-2.5">
          {upNextVideos.map((video) => (
            <div
              key={video.id}
              onClick={() => onPlayNextVideo(video)}
              className="flex gap-3 group cursor-pointer active:scale-[0.99] transition-transform rounded-2xl p-2 hover:bg-tg-surface/75 border border-transparent hover:border-tg-border/20 shadow-none hover:shadow-xs"
            >
              <div className="relative aspect-video w-36 rounded-xl overflow-hidden bg-black shrink-0 border border-tg-border/20 shadow-xs">
                <img
                  src={video.thumbnail}
                  alt={video.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    if (e.currentTarget.dataset.fallbackTried) return;
                    e.currentTarget.dataset.fallbackTried = 'true';
                    e.currentTarget.src = `https://www.dailymotion.com/thumbnail/video/${video.id}`;
                  }}
                />
                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-white text-[10px] font-bold shadow-xs">
                  {video.duration}
                </span>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h4 className="text-xs font-semibold text-tg-text line-clamp-2 leading-snug group-hover:text-[#0066dc] transition-colors">
                  {video.title}
                </h4>
                <p className="text-[11px] text-tg-text-hint truncate mt-1">
                  {video.channel}
                </p>
                <p className="text-[10px] text-tg-text-hint mt-0.5">
                  {video.views} • Dailymotion
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
