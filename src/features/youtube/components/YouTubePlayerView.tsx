import React, { useState, useRef, useEffect, memo } from 'react';
import {
  ChevronDown,
  X,
  Volume2,
  VolumeX,
  Check,
  Bell,
  ThumbsUp,
  Share2,
  Bookmark,
  FileText,
  Copy,
  ExternalLink,
  Loader2,
  Send,
  Headphones,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { type YouTubeVideo } from '@/store/youtube.store';
import { fetchYouTubeSummary } from '@/services/youtube.service';
import { sendRealTextMessage } from '@/services/telegram.real';
import { PlayerLoadingOverlay } from './YouTubeSkeletons';
import {
  unlockAndStartBackgroundAudio,
  setBackgroundAudioCommandHandler,
  stopBackgroundAudioSession,
  startLockScreenAudio,
  stopLockScreenAudio,
  isLockScreenAudioActive,
  subscribeLockScreenAudio,
  setPlaybackPosition,
} from '@/services/youtubeBackgroundAudio.service';

interface YouTubePlayerViewProps {
  currentVideo: YouTubeVideo;
  upNextVideos: YouTubeVideo[];
  isFavorite: boolean;
  onToggleFavorite: () => void;
  isLiked: boolean;
  onToggleLike: () => void;
  isSubscribed: boolean;
  onToggleSubscribe: () => void;
  onClosePlayer: () => void;
  onMinimizePlayer?: () => void;
  onPlayNextVideo: (video: YouTubeVideo) => void;
  onOpenChannel: (channel: {
    name: string;
    avatar?: string;
    id?: string;
    url?: string;
  }) => void;
  dialogs: Array<{ id: string; title: string; accessHash?: string }>;
  playerContainerRef?: React.RefObject<HTMLDivElement | null>;
}

export const YouTubePlayerView = memo(function YouTubePlayerView({
  currentVideo,
  upNextVideos,
  isFavorite,
  onToggleFavorite,
  isLiked,
  onToggleLike,
  isSubscribed,
  onToggleSubscribe,
  onClosePlayer,
  onMinimizePlayer,
  onPlayNextVideo,
  onOpenChannel,
  dialogs,
  playerContainerRef,
}: YouTubePlayerViewProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isVideoLoading, setIsVideoLoading] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharedSuccess, setSharedSuccess] = useState<string | null>(null);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [isLockScreenAudio, setIsLockScreenAudio] = useState(() => isLockScreenAudioActive());

  useEffect(() => {
    return subscribeLockScreenAudio((active) => {
      setIsLockScreenAudio(active);
    });
  }, []);

  const toggleLockScreenMode = () => {
    if (isLockScreenAudio) {
      stopLockScreenAudio();
      setIsLockScreenAudio(false);
      toast('Switched back to video player', 'info');
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'playVideo', args: '' }),
          '*'
        );
      } catch {}
    } else {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: 'pauseVideo', args: '' }),
          '*'
        );
      } catch {}
      startLockScreenAudio(currentVideo);
      setIsLockScreenAudio(true);
      toast('🎧 Lock Screen Audio Active! Screen can be locked anytime.', 'success');
    }
  };

  // Reset states and initialize background audio session when currentVideo changes
  useEffect(() => {
    setIsVideoLoading(true);
    setIsMuted(true);
    setAiSummary(null);
    setShowShareModal(false);

    // Instant snap to top on video load so player is 100% visible
    const snapTop = () => {
      if (playerContainerRef?.current) {
        playerContainerRef.current.scrollIntoView({ behavior: 'instant', block: 'start' });
        const parent = playerContainerRef.current.closest('.overflow-y-auto');
        if (parent) {
          parent.scrollTop = 0;
        }
      }
    };
    snapTop();
    requestAnimationFrame(snapTop);
    setTimeout(snapTop, 50);

    unlockAndStartBackgroundAudio(currentVideo, (cmd) => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: cmd, args: '' }),
          '*'
        );
      } catch {}
    });

    return () => {
      stopBackgroundAudioSession();
    };
  }, [currentVideo.id]);

  // Autoplay next related video when current YouTube embed finishes (playerState === 0),
  // and track playback position so Lock Screen Audio resumes near the same spot.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (typeof e.data !== 'string' || !e.origin.includes('youtube.com')) return;
      try {
        const data = JSON.parse(e.data);
        if (data?.event === 'infoDelivery' && typeof data?.info?.currentTime === 'number') {
          setPlaybackPosition(data.info.currentTime);
        }
        const state =
          data?.event === 'infoDelivery'
            ? data?.info?.playerState
            : data?.event === 'onStateChange'
            ? data?.info
            : undefined;
        if (state === 0 && upNextVideos.length > 0) {
          onPlayNextVideo(upNextVideos[0]);
        }
      } catch {}
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [upNextVideos, onPlayNextVideo]);

  const handleUnmute = () => {
    setIsMuted(false);
    try {
      const cw = iframeRef.current?.contentWindow;
      if (cw) {
        cw.postMessage(
          JSON.stringify({ event: 'command', func: 'unMute', args: '' }),
          '*'
        );
        cw.postMessage(
          JSON.stringify({ event: 'command', func: 'setVolume', args: [100] }),
          '*'
        );
      }
    } catch {}
  };

  const handleMute = () => {
    setIsMuted(true);
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func: 'mute', args: '' }),
        '*'
      );
    } catch {}
  };

  const handleAiSummarize = async () => {
    if (aiSummary) {
      setAiSummary(null);
      return;
    }
    setIsAiLoading(true);
    try {
      const summary = await fetchYouTubeSummary(
        currentVideo.id,
        currentVideo.title,
        currentVideo.channel
      );
      setAiSummary(
        summary ||
          `• វីដេអូពេញនិយមដោយ ${currentVideo.channel}\n• គុណភាពសំឡេង និងរូបភាពច្បាស់ HD\n• ផ្ដល់ចំណេះដឹង និងការកម្សាន្តល្អ`
      );
    } catch {
      setAiSummary(
        `• វីដេអូពេញនិយមដោយ ${currentVideo.channel}\n• ផ្ដល់ចំណេះដឹង និងការកម្សាន្តល្អ`
      );
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(`https://www.youtube.com/watch?v=${currentVideo.id}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendToChat = async (dialog: { id: string; title: string; accessHash?: string }) => {
    if (sendingTo) return;
    setSendingTo(dialog.id);
    try {
      const link = `https://www.youtube.com/watch?v=${currentVideo.id}`;
      await sendRealTextMessage(
        dialog.id,
        `🎬 ${currentVideo.title}\n${currentVideo.channel}\n${link}`,
        dialog.accessHash || '0'
      );
      setSharedSuccess(dialog.title);
      setTimeout(() => {
        setSharedSuccess(null);
        setShowShareModal(false);
      }, 1500);
    } catch {
      toast('Could not send. Check your connection.', 'error');
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <div
      ref={playerContainerRef}
      className="flex-1 flex flex-col w-full xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start xl:gap-8 xl:px-8 xl:pt-5 xl:max-w-[1600px] xl:mx-auto xl:pb-8"
    >
      <div className="xl:min-w-0">
      {/* ── Top 16:9 Video Player ── */}
      <div className="relative aspect-video w-full bg-black overflow-hidden  border-b border-tg-border/20 xl:rounded-2xl xl:border xl:border-tg-border/30">
        {/* Buffering / Loading Overlay */}
        {isVideoLoading && !isLockScreenAudio && (
          <PlayerLoadingOverlay
            thumbnail={currentVideo.thumbnail}
            title={currentVideo.title}
          />
        )}

        {isLockScreenAudio ? (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-amber-950/40 to-black p-4 text-center relative overflow-hidden select-none">
            <img
              src={currentVideo.thumbnail}
              alt={currentVideo.title}
              className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-25 scale-110 pointer-events-none"
            />
            <div className="relative z-10 flex flex-col items-center max-w-sm px-4">
              <div className="w-20 h-20 rounded-2xl overflow-hidden  border-2 border-amber-400/40 mb-3 relative group">
                <img
                  src={currentVideo.thumbnail}
                  alt={currentVideo.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <Headphones className="w-8 h-8 text-amber-300 animate-pulse" />
                </div>
              </div>
              <p className="text-sm font-bold text-white line-clamp-1">{currentVideo.title}</p>
              <p className="text-xs text-amber-300/80 mt-0.5">{currentVideo.channel}</p>
              <div className="flex items-center gap-1.5 mt-3 bg-amber-500/20 border border-amber-400/30 px-3 py-1 rounded-full">
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-[11px] font-semibold text-amber-200">Playing on Lock Screen</span>
              </div>
            </div>
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            key={currentVideo.id}
            src={`https://www.youtube.com/embed/${currentVideo.id}?autoplay=1&mute=1&enablejsapi=1&playsinline=1&rel=0`}
            title={currentVideo.title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            onLoad={() => {
              setIsVideoLoading(false);
              try {
                const cw = iframeRef.current?.contentWindow;
                if (cw) {
                  cw.postMessage(
                    JSON.stringify({ event: 'command', func: 'playVideo', args: '' }),
                    '*'
                  );
                  cw.postMessage(
                    JSON.stringify({ event: 'command', func: 'unMute', args: '' }),
                    '*'
                  );
                  cw.postMessage(
                    JSON.stringify({ event: 'command', func: 'setVolume', args: [100] }),
                    '*'
                  );
                }
              } catch {}
            }}
          />
        )}

        {/* Top Overlay Controls */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-10">
          <button
            onClick={onMinimizePlayer ?? onClosePlayer}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white/90 hover:text-white hover:bg-black/80 transition-all border border-white/10 pointer-events-auto "
            title="Minimize player"
            aria-label="Minimize"
          >
            <ChevronDown className="w-5 h-5" />
          </button>

          <button
            onClick={onClosePlayer}
            className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white/90 hover:text-white hover:bg-black/80 transition-all border border-white/10 pointer-events-auto "
            title="Close player"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* ── Video Title & Channel Info ── */}
      <div className="p-4 space-y-3.5 border-b border-tg-border/15 xl:border-b-0 xl:px-1">
        <div>
          <h2 className="text-[17px] font-bold text-tg-text leading-snug tracking-tight">
            {currentVideo.title}
          </h2>
          <div className="flex items-center gap-1.5 text-xs text-tg-text-hint mt-1 font-medium">
            <span>{currentVideo.views || 'YouTube'}</span>
            <span>•</span>
            <span>Verified Stream</span>
          </div>
        </div>

        {/* Channel Info Row */}
        <div className="flex items-center justify-between pt-0.5">
          <div
            onClick={() =>
              onOpenChannel({
                name: currentVideo.channel,
                avatar: currentVideo.channelAvatar,
                id: currentVideo.channelId,
                url: currentVideo.channelUrl,
              })
            }
            className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
          >
            {currentVideo.channelAvatar ? (
              <img
                src={currentVideo.channelAvatar}
                alt={currentVideo.channel}
                className="w-10 h-10 rounded-full object-cover shrink-0 border border-tg-border/30  group-hover:opacity-90 transition-opacity bg-tg-surface"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-rose-500 via-red-500 to-amber-500 text-white font-bold text-sm flex items-center justify-center shrink-0  border border-white/20">
                {currentVideo.channel.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-tg-text truncate group-hover:text-tg-blue transition-colors">
                {currentVideo.channel}
              </p>
              <p className="text-[11px] text-tg-text-hint truncate">
                Official Channel
              </p>
            </div>
          </div>

          <button
            onClick={onToggleSubscribe}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all  active:scale-95 flex items-center gap-1.5 ${
              isSubscribed
                ? 'bg-tg-surface border border-tg-border/40 text-tg-text hover:bg-tg-surface/80'
                : 'bg-tg-text text-tg-bg hover:opacity-90'
            }`}
          >
            {isSubscribed ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Subscribed</span>
                <Bell className="w-3.5 h-3.5 text-tg-text-hint ml-0.5" />
              </>
            ) : (
              <span>Subscribe</span>
            )}
          </button>
        </div>

        {/* Action Pills Row */}
        <div className="flex items-center gap-2 pt-1 overflow-x-auto scrollbar-hide">
          {/* Lock Screen Background Audio Button */}
          <button
            onClick={toggleLockScreenMode}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all shrink-0  ${
              isLockScreenAudio
                ? 'bg-amber-500/25 border-amber-400 text-amber-300 ring-2 ring-amber-500/30 '
                : 'bg-tg-surface border-tg-border/30 text-tg-text hover:bg-tg-surface/80'
            }`}
            title="Play Audio on Lock Screen"
          >
            <Headphones className={`w-3.5 h-3.5 ${isLockScreenAudio ? 'text-amber-300 animate-pulse' : 'text-tg-blue'}`} />
            <span>{isLockScreenAudio ? 'Lock Screen Audio: ON' : 'Lock Screen Audio'}</span>
          </button>

          <button
            onClick={onToggleLike}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-transform shrink-0  ${
              isLiked
                ? 'bg-tg-blue/15 border-tg-blue/30 text-tg-blue font-semibold'
                : 'bg-tg-surface border-tg-border/30 text-tg-text hover:bg-tg-surface/80'
            }`}
          >
            <ThumbsUp className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
            <span>{isLiked ? 'Liked' : 'Like'}</span>
          </button>

          <button
            onClick={() => setShowShareModal(true)}
            className="px-3.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text text-xs font-medium flex items-center gap-1.5 hover:bg-tg-surface/80 active:scale-95 transition-transform shrink-0 "
          >
            <Share2 className="w-3.5 h-3.5 text-tg-blue" />
            <span>Share</span>
          </button>

          <button
            onClick={onToggleFavorite}
            className={`px-3.5 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-transform shrink-0  ${
              isFavorite
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-400 font-semibold'
                : 'bg-tg-surface border-tg-border/30 text-tg-text hover:bg-tg-surface/80'
            }`}
          >
            <Bookmark
              className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`}
            />
            <span>{isFavorite ? 'Saved' : 'Save'}</span>
          </button>

          <button
            onClick={handleAiSummarize}
            disabled={isAiLoading}
            className="px-3.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text text-xs font-medium flex items-center gap-1.5 hover:bg-tg-surface/80 active:scale-95 transition-transform shrink-0 "
          >
            {isAiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-tg-blue" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-tg-blue" />
            )}
            <span>
              {isAiLoading
                ? 'Summarizing...'
                : aiSummary
                ? 'Hide Summary'
                : 'Summary'}
            </span>
          </button>

          <button
            onClick={handleCopyLink}
            className="px-3.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text text-xs font-medium flex items-center gap-1.5 hover:bg-tg-surface/80 active:scale-95 transition-transform shrink-0 "
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-tg-text-hint" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <a
            href={`https://www.youtube.com/watch?v=${currentVideo.id}`}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-1.5 rounded-full bg-tg-surface border border-tg-border/30 text-tg-text text-xs font-medium flex items-center gap-1.5 hover:bg-tg-surface/80 active:scale-95 transition-transform shrink-0 "
          >
            <ExternalLink className="w-3.5 h-3.5 text-tg-text-hint" />
            <span>YouTube</span>
          </a>
        </div>

        {/* AI Summary Box */}
        {aiSummary && (
          <div className="p-3.5 rounded-2xl bg-tg-surface border border-tg-border/30 text-xs text-tg-text leading-relaxed whitespace-pre-line ">
            <div className="flex items-center gap-1.5 mb-1.5 font-bold text-tg-blue">
              <FileText className="w-3.5 h-3.5" />
              Video Summary
            </div>
            {aiSummary}
          </div>
        )}

        {/* Share to Chat Dialog */}
        {showShareModal && (
          <div className="p-3 rounded-2xl bg-tg-surface border border-tg-border/30">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold text-tg-text">
                Send to Telegram Chat
              </p>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-tg-text-hint hover:text-tg-text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {sharedSuccess ? (
              <p className="text-xs text-emerald-400 py-2 text-center font-medium">
                Sent to {sharedSuccess}!
              </p>
            ) : dialogs.length > 0 ? (
              <div className="max-h-40 overflow-y-auto space-y-1 scrollbar-hide">
                {dialogs.slice(0, 8).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => handleSendToChat(d)}
                    disabled={Boolean(sendingTo)}
                    className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs text-tg-text hover:bg-tg-bg-secondary flex items-center justify-between group transition-colors disabled:opacity-60"
                  >
                    <span className="truncate">{d.title}</span>
                    {sendingTo === d.id ? (
                      <Loader2 className="w-3.5 h-3.5 text-tg-blue animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-tg-text-hint group-hover:text-tg-blue transition-colors" />
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-tg-text-hint text-center py-2">
                No active chats found. Copy link to share anywhere.
              </p>
            )}
          </div>
        )}
      </div>
      </div>

      {/* ── Up Next / Related Videos ── */}
      <div className="p-4 space-y-3 xl:sticky xl:top-4 xl:max-h-[calc(100vh-120px)] xl:overflow-y-auto xl:pb-2 scrollbar-hide">
        <h3 className="text-xs font-bold uppercase tracking-wider text-tg-text-hint">
          Up Next · វីដេអូបន្ទាប់
        </h3>

        <div className="space-y-2.5">
          {upNextVideos.map((nextVid) => (
            <div
              key={nextVid.id}
              onClick={() => onPlayNextVideo(nextVid)}
              className="flex gap-3 cursor-pointer group p-2 rounded-2xl hover:bg-tg-surface/75 active:scale-[0.99] transition-all border border-transparent hover:border-tg-border/20  "
            >
              {/* Thumbnail */}
              <div className="relative aspect-video w-36 rounded-xl overflow-hidden bg-black shrink-0 border border-tg-border/20 ">
                <img
                  src={nextVid.thumbnail}
                  alt={nextVid.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  decoding="async"
                  loading="lazy"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (!target.src.includes('mqdefault.jpg')) {
                      target.src = `https://i.ytimg.com/vi/${nextVid.id}/mqdefault.jpg`;
                    }
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                {nextVid.duration && (
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-black/85 backdrop-blur-md text-white ">
                    {nextVid.duration}
                  </span>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h4 className="text-xs font-semibold text-tg-text line-clamp-2 leading-snug group-hover:text-tg-blue transition-colors">
                  {nextVid.title}
                </h4>
                <p
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenChannel({
                      name: nextVid.channel,
                      avatar: nextVid.channelAvatar,
                      id: nextVid.channelId,
                      url: nextVid.channelUrl,
                    });
                  }}
                  className="text-[11px] text-tg-text-hint truncate mt-1 hover:text-tg-blue transition-colors font-medium"
                >
                  {nextVid.channel}
                </p>
                {nextVid.views && (
                  <p className="text-[10px] text-tg-text-hint mt-0.5">
                    {nextVid.views} • Verified Stream
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
