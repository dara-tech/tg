'use client';
import { useState, useRef, useCallback, useEffect, useMemo, type CSSProperties } from 'react';
import {
  AlertCircle,
  BookPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  Edit3,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Forward,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Pause,
  Pin,
  Play,
  RefreshCw,
  Reply,
  Trash2,
  Volume2,
} from 'lucide-react';
import { speakText } from '@/services/tts.service';
import { Bubble, BubbleContent, BubbleReactions } from '@/components/ui/bubble';
import { TelegramTicks } from '@/components/ui/TelegramTicks';
import { Avatar } from '@/components/ui/Avatar';
import { toast } from '@/components/ui/Toast';
import { downloadMediaUrl, getMediaUrlSync, type MediaAttachment, type MessageSenderInfo, type ReactionItem, type TextEntity } from '@/services/telegram.real';
import { getCartoTileUrl, latLngToTile } from '@/lib/mapTiles';
import { ingestBookFile, isSupportedBookFile } from '@/features/books/bookIngest';
import { BG_THEMES, useUIStore } from '@/store/ui.store';
import clsx from 'clsx';

interface Msg {
  id: number;
  text: string;
  out: boolean;
  date: number;
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  replyTo?: number;
  reactions?: ReactionItem[];
  media?: MediaAttachment;
  groupedId?: string;
  albumMedia?: Array<{ id: number; media: MediaAttachment }>;
  entities?: TextEntity[];
  edited?: boolean;
  isService?: boolean;
  forwardedFrom?: { name: string; chatId?: string };
  sender?: MessageSenderInfo;
}

interface ContextMenuProps {
  isOut: boolean;
  time: string;
  status?: string;
  previewText: string;
  statusText: string;
  onReact:   (emoji: string) => void;
  onReply:   () => void;
  onEdit?:   () => void;
  onPin:     () => void;
  onCopy:    () => void;
  onForward: () => void;
  onDelete:  () => void;
  onSelect:  () => void;
  onClose:   () => void;
}

function ContextMenu({
  isOut, time, status, previewText, statusText, onReact, onReply, onEdit, onPin, onCopy, onForward, onDelete, onSelect, onClose,
}: ContextMenuProps) {
  const REACTIONS = ['👍', '❤️', '🔥', '🥰', '👏', '😁', '😭', '🙏'];
  const bubbleColor = useUIStore((s) => s.bubbleColor);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md animate-fade-in flex flex-col justify-center px-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className={clsx(
          'w-full max-w-[420px] mx-auto flex flex-col gap-2.5 pointer-events-none',
          isOut ? 'items-end' : 'items-start'
        )}
      >
        {/* Reaction pill bar above the message */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto bg-tg-bg-secondary/95 backdrop-blur-xl border border-tg-border rounded-full px-2.5 py-1.5 flex items-center gap-0.5 max-w-full overflow-x-auto scrollbar-hide"
        >
          {REACTIONS.map(r => (
            <button
              key={r}
              onClick={() => { onReact(r); onClose(); }}
              className="w-8 h-8 flex items-center justify-center text-lg rounded-full active:scale-125 transition-transform shrink-0"
            >
              {r}
            </button>
          ))}
        </div>

        {/* Highlighted sharp message bubble in the middle */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={isOut && bubbleColor ? { background: bubbleColor } : undefined}
          className={clsx(
            'pointer-events-auto max-w-[82%] rounded-2xl px-3.5 py-2 text-sm flex items-end gap-2',
            isOut
              ? `${bubbleColor ? '' : 'chat-go-gradient'} text-white rounded-br-[4px]`
              : 'bg-tg-bg-secondary border border-tg-border text-tg-text rounded-bl-[4px]'
          )}
        >
          <span className="break-words whitespace-pre-wrap line-clamp-4 leading-normal pb-0.5">{previewText}</span>
          <span className={clsx('text-[10px] shrink-0 flex items-center gap-0.5 mb-0.5', isOut ? 'text-white/75' : 'text-tg-text-hint')}>
            <span>{time}</span>
            {isOut && <StatusTick status={status ?? 'sent'} />}
          </span>
        </div>

        {/* Context menu card below the message */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto bg-tg-bg-secondary/95 backdrop-blur-xl border border-tg-border rounded-2xl overflow-hidden w-[220px]"
        >
          <div className="px-4 py-2.5 border-b border-tg-border flex items-center gap-2 text-xs text-tg-text-secondary">
            <TelegramTicks variant="double" className="w-3.5 h-2.5 text-tg-blue shrink-0" />
            <span className="truncate">{statusText}</span>
          </div>
          <div className="divide-y divide-tg-border/50">
            {[
              { label: 'Reply',   icon: <Reply   className="w-4 h-4" />, action: onReply },
              { label: 'Copy',    icon: <Copy    className="w-4 h-4" />, action: onCopy },
              ...(previewText ? [{ label: 'Speak', icon: <Volume2 className="w-4 h-4 text-tg-blue" />, action: () => speakText(previewText) }] : []),
              ...(isOut && onEdit ? [{ label: 'Edit', icon: <Edit3 className="w-4 h-4" />, action: onEdit }] : []),
              { label: 'Pin',     icon: <Pin     className="w-4 h-4" />, action: onPin },
              { label: 'Forward', icon: <Forward className="w-4 h-4" />, action: onForward },
              { label: 'Delete',  icon: <Trash2  className="w-4 h-4 text-rose-500" />, action: onDelete, danger: true },
              { label: 'Select',  icon: <CheckCircle2 className="w-4 h-4" />, action: onSelect },
            ].map(item => (
              <button
                key={item.label}
                onClick={() => { item.action(); onClose(); }}
                className={clsx(
                  'w-full flex items-center gap-3 px-4 py-2.5 text-sm active:bg-tg-surface text-left',
                  item.danger ? 'text-rose-500' : 'text-tg-text'
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function RichText({ text, entities, isOut }: { text: string; entities?: TextEntity[]; isOut: boolean }) {
  if (!text || typeof text !== 'string') return null;
  if (!entities?.length) {
    return <p className={clsx('text-sm leading-relaxed break-words [overflow-wrap:anywhere] whitespace-pre-wrap', isOut ? 'text-white' : 'text-tg-text')}>{text}</p>;
  }

  const sorted = [...entities].sort((a, b) => a.offset - b.offset);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  sorted.forEach((ent, i) => {
    if (ent.offset < cursor) return;
    if (ent.offset > cursor) parts.push(<span key={`t-${i}`}>{text.slice(cursor, ent.offset)}</span>);
    const slice = text.slice(ent.offset, ent.offset + ent.length);
    if (ent.type === 'bold') parts.push(<strong key={`e-${i}`} className="font-bold">{slice}</strong>);
    else if (ent.type === 'italic') parts.push(<em key={`e-${i}`} className="italic">{slice}</em>);
    else if (ent.type === 'code' || ent.type === 'pre') parts.push(<code key={`e-${i}`} className="font-mono text-xs bg-black/20 px-1.5 py-0.5 rounded">{slice}</code>);
    else if (ent.type === 'url' || ent.type === 'textUrl') {
      const href = ent.url || (slice.startsWith('http') ? slice : `https://${slice}`);
      parts.push(<a key={`e-${i}`} href={href} target="_blank" rel="noreferrer" className={clsx('underline', isOut ? 'text-sky-200' : 'text-tg-blue')}>{slice}</a>);
    } else if (ent.type === 'mention') {
      parts.push(<span key={`e-${i}`} className={clsx('font-medium', isOut ? 'text-sky-200' : 'text-tg-blue')}>{slice}</span>);
    } else {
      parts.push(<span key={`e-${i}`}>{slice}</span>);
    }
    cursor = ent.offset + ent.length;
  });

  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>);

  return <p className={clsx('text-sm leading-relaxed break-words [overflow-wrap:anywhere] whitespace-pre-wrap', isOut ? 'text-white' : 'text-tg-text')}>{parts}</p>;
}

function formatMiddleTruncate(name: string, maxLen = 28): string {
  if (name.length <= maxLen) return name;
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx > 0 && name.length - dotIdx <= 8 ? name.slice(dotIdx) : '';
  const tailLen = Math.max(6, ext.length + 5);
  const headLen = Math.max(8, maxLen - tailLen - 3);
  if (headLen + tailLen + 3 >= name.length) return name;
  return `${name.slice(0, headLen)}...${name.slice(-tailLen)}`;
}

function formatShortSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(/\.0$/, '')} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(/\.00$/, '')} GB`;
}

function getFileMeta(fileName?: string, mimeType?: string) {
  const match = fileName?.match(/\.([a-zA-Z0-9]{1,6})$/);
  const ext = (match?.[1] || mimeType?.split('/')[1]?.split('+')[0] || 'FILE').toUpperCase();
  const lower = ext.toLowerCase();

  if (['sql', 'db', 'sqlite', 'sqlite3', 'psql'].includes(lower)) {
    return { ext, Icon: Database, badge: 'bg-indigo-500/20 text-indigo-500' };
  }
  if (['pdf'].includes(lower)) {
    return { ext, Icon: FileText, badge: 'bg-rose-500/20 text-rose-500' };
  }
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(lower)) {
    return { ext, Icon: FileArchive, badge: 'bg-amber-500/20 text-amber-500' };
  }
  if (['xls', 'xlsx', 'csv', 'ods'].includes(lower)) {
    return { ext, Icon: FileSpreadsheet, badge: 'bg-emerald-500/20 text-emerald-500' };
  }
  if (['js', 'ts', 'tsx', 'jsx', 'py', 'json', 'html', 'css', 'sh', 'xml', 'yaml', 'yml', 'go', 'rs', 'java', 'cpp', 'c', 'php'].includes(lower)) {
    return { ext, Icon: FileCode, badge: 'bg-sky-500/20 text-sky-500' };
  }
  if (['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(lower)) {
    return { ext, Icon: FileAudio, badge: 'bg-purple-500/20 text-purple-500' };
  }
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(lower)) {
    return { ext, Icon: FileVideo, badge: 'bg-orange-500/20 text-orange-500' };
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'heic'].includes(lower)) {
    return { ext, Icon: FileImage, badge: 'bg-pink-500/20 text-pink-500' };
  }
  return { ext, Icon: FileText, badge: 'bg-tg-blue/15 text-tg-blue' };
}

function decodeMtprotoWaveform(bytes: Uint8Array, count = 28): number[] {
  const totalBits = bytes.length * 8;
  const valuesCount = Math.floor(totalBits / 5);
  if (valuesCount === 0) return [];
  const rawValues: number[] = [];
  for (let i = 0; i < valuesCount; i++) {
    const bitOffset = i * 5;
    const byteOffset = Math.floor(bitOffset / 8);
    const bitInByte = bitOffset % 8;
    let val = (bytes[byteOffset] >> bitInByte) & 0x1f;
    if (bitInByte > 3 && byteOffset + 1 < bytes.length) {
      val |= (bytes[byteOffset + 1] << (8 - bitInByte)) & 0x1f;
    }
    rawValues.push(val);
  }
  const step = rawValues.length / count;
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.min(rawValues.length - 1, Math.floor(i * step));
    const normalized = (rawValues[idx] / 31) * 18 + 4;
    bars.push(Math.round(normalized));
  }
  return bars;
}

function generateWaveformBars(seedStr: string, count = 28): number[] {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash << 5) - hash + seedStr.charCodeAt(i);
    hash |= 0;
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    const pseudo = Math.abs(Math.sin((i + 1) * 12.9898 + hash) * 43758.5453);
    const frac = pseudo - Math.floor(pseudo);
    const envelope = Math.sin(((i + 1) / (count + 1)) * Math.PI);
    const height = Math.round(4 + envelope * 12 + frac * 6);
    bars.push(Math.max(4, Math.min(22, height)));
  }
  return bars;
}

function VoicePlayer({
  media,
  time,
  isOut,
  status,
  onRetry,
}: {
  media: MediaAttachment;
  time: string;
  isOut: boolean;
  status?: string;
  onRetry?: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(media.localUrl ?? null);
  const [loading, setLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(media.duration || 0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);

  const bars = useMemo(() => {
    if (media.waveform && media.waveform.length > 0) {
      const decoded = decodeMtprotoWaveform(media.waveform, 28);
      if (decoded.length > 0) return decoded;
    }
    return generateWaveformBars(`${media.id}-${media.duration || 0}`, 28);
  }, [media.id, media.duration, media.waveform]);

  useEffect(() => {
    if (media.localUrl) {
      setBlobUrl(media.localUrl);
    }
  }, [media.localUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, [blobUrl]);

  const handleTogglePlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!blobUrl) {
      setLoading(true);
      const url = await downloadMediaUrl(media);
      setLoading(false);
      if (url) {
        setBlobUrl(url);
        setTimeout(() => {
          if (audioRef.current) {
            audioRef.current.play().catch(console.error);
          }
        }, 60);
      } else {
        toast('Could not download voice note', 'error');
      }
      return;
    }

    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play().catch(console.error);
      }
    }
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const activeDur = duration || media.duration || 0;
    if (!waveformRef.current || !activeDur) return;
    const rect = waveformRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = ratio * activeDur;
    setCurrentTime(newTime);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
      if (!isPlaying) {
        audioRef.current.play().catch(console.error);
      }
    }
  };

  const activeDuration = duration || media.duration || 0;
  const currentSecs = isPlaying || currentTime > 0 ? currentTime : activeDuration;
  const formatTimer = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  const isSending = status === 'sending';
  const isFailed = status === 'failed';
  return (
    <div className="flex items-center gap-3 py-0.5 px-0.5 min-w-[212px] max-w-[272px] select-none">
      {blobUrl && <audio ref={audioRef} src={blobUrl} preload="metadata" />}
      {isFailed ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRetry?.();
          }}
          aria-label="Retry sending voice message"
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 focus:outline-none bg-rose-500 text-white"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={loading || isSending}
          className={clsx(
            'w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 focus:outline-none',
            isOut
              ? 'bg-white text-zinc-900'
              : 'bg-gradient-to-br from-[#26C594] to-[#0A7A56] text-white'
          )}
        >
          {loading || isSending ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>
      )}

      <div className="flex-1 flex flex-col justify-center gap-1.5 min-w-0">
        <div
          ref={waveformRef}
          onClick={isFailed || isSending ? undefined : handleWaveformClick}
          className={clsx(
            'flex items-center gap-[2.5px] h-6 cursor-pointer group py-1',
            isSending && 'animate-pulse',
            isFailed && 'opacity-70'
          )}
        >
          {bars.map((h, i) => {
            const progress = activeDuration > 0 ? currentTime / activeDuration : 0;
            const isPlayed = i / bars.length <= progress;
            return (
              <div
                key={i}
                style={{ height: `${h}px` }}
                className={clsx(
                  'w-[2.5px] rounded-full transition-colors duration-100 shrink-0',
                  isOut
                    ? isPlayed
                      ? 'bg-white'
                      : 'bg-white/40 group-hover:bg-white/55'
                    : isPlayed
                    ? 'bg-tg-blue'
                    : 'bg-tg-blue/25 group-hover:bg-tg-blue/40'
                )}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] leading-none select-none">
          <span className={clsx('font-bold tabular-nums tracking-[0.01em]', isOut ? 'text-white/90' : 'text-tg-text')}>
            {formatTimer(currentSecs)}
          </span>
          <div className="flex items-center gap-1">
            {isSending ? (
              <span className={clsx('text-[10px] font-medium tabular-nums flex items-center gap-1', isOut ? 'text-white/80' : 'text-tg-text-secondary')}>
                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                {uploadStatusLabel(media)}
              </span>
            ) : isFailed ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetry?.();
                }}
                className={clsx('text-[10px] font-semibold flex items-center gap-1 active:opacity-75', isOut ? 'text-rose-100' : 'text-rose-500')}
              >
                <AlertCircle className="w-3 h-3" />
                Not sent · Retry
              </button>
            ) : (
              <span suppressHydrationWarning className={clsx('text-[10px]', isOut ? 'text-white/75' : 'text-tg-text-hint')}>
                {time}
              </span>
            )}
            {isOut && !isFailed && <StatusTick status={status ?? 'sent'} />}
          </div>
        </div>
      </div>
    </div>
  );
}

function AlbumTile({
  media,
  onOpenMedia,
  onDimensions,
}: {
  media: MediaAttachment;
  onOpenMedia?: (src: string, type: 'image' | 'video') => void;
  onDimensions?: (w: number, h: number) => void;
}) {
  // Grid tiles only need the small variant — the original is fetched on tap, so a 9-photo album
  // does not queue nine full-resolution downloads before anything paints.
  const [fullUrl, setFullUrl] = useState<string | null>(() => media.localUrl ?? getMediaUrlSync(media, false));
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => getMediaUrlSync(media, true));
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const previewUrl = fullUrl ?? thumbUrl;

  useEffect(() => {
    if (media.localUrl) {
      setFullUrl(media.localUrl);
      return;
    }
    if (media.kind !== 'photo' && media.kind !== 'video') return;
    // Without a real thumbnail variant, a "thumb" request for a video pulls the whole file.
    if (media.kind === 'video' && !media.thumbSize) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    downloadMediaUrl(media, true)
      .then(async (u) => {
        if (cancelled) return;
        if (u) {
          setThumbUrl(u);
          return;
        }
        const full = await downloadMediaUrl(media);
        if (cancelled) return;
        if (full) setFullUrl(full);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [media]);

  const handleClick = async () => {
    const type = media.kind === 'video' ? 'video' : 'image';
    if (fullUrl) {
      onOpenMedia?.(fullUrl, type);
      return;
    }
    setLoading(true);
    const url = await downloadMediaUrl(media);
    setLoading(false);
    if (url) {
      setFullUrl(url);
      onOpenMedia?.(url, type);
      return;
    }
    if (type === 'image' && thumbUrl) {
      onOpenMedia?.(thumbUrl, 'image');
      return;
    }
    setFailed(true);
    toast(type === 'video' ? 'Could not download video' : 'Could not download photo', 'error');
  };

  const reportDimensions = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) {
      onDimensions?.(img.naturalWidth, img.naturalHeight);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="relative w-full h-full overflow-hidden bg-tg-surface focus:outline-none group block"
    >
      {previewUrl ? (
        <>
          <img
            src={previewUrl}
            alt={media.kind === 'video' ? 'Album video' : 'Album photo'}
            draggable={false}
            onLoad={reportDimensions}
            className="w-full h-full object-cover transition-transform group-active:scale-[0.98]"
          />
          {media.kind === 'video' && (
            <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
              </span>
            </span>
          )}
        </>
      ) : failed ? (
        <span className="w-full h-full flex flex-col items-center justify-center gap-1 bg-tg-surface text-tg-text-hint">
          <ImageIcon className="w-5 h-5 opacity-60" />
          <span className="text-[9px] font-medium">Tap to retry</span>
        </span>
      ) : (
        <span className="absolute inset-0 shimmer-effect" />
      )}
    </button>
  );
}

function splitAlbumRows<T>(items: T[]): T[][] {
  const n = items.length;
  if (n <= 2) return [items];
  if (n === 3) return [items.slice(0, 1), items.slice(1, 3)];
  if (n === 4) return [items.slice(0, 2), items.slice(2, 4)];
  if (n === 5) return [items.slice(0, 2), items.slice(2, 5)];
  if (n === 6) return [items.slice(0, 3), items.slice(3, 6)];
  if (n === 7) return [items.slice(0, 2), items.slice(2, 4), items.slice(4, 7)];
  if (n === 8) return [items.slice(0, 2), items.slice(2, 5), items.slice(5, 8)];
  if (n === 9) return [items.slice(0, 3), items.slice(3, 6), items.slice(6, 9)];
  if (n === 10) return [items.slice(0, 2), items.slice(2, 4), items.slice(4, 7), items.slice(7, 10)];

  const rows: T[][] = [];
  let i = 0;
  while (i < n) {
    const rem = n - i;
    if (rem === 4 || rem === 2) {
      rows.push(items.slice(i, i + 2));
      i += 2;
    } else if (rem >= 3) {
      rows.push(items.slice(i, i + 3));
      i += 3;
    } else {
      rows.push(items.slice(i));
      break;
    }
  }
  return rows;
}

function AlbumGrid({
  items,
  time,
  isOut,
  status,
  hasCaption,
  hasBottomContent = false,
  hasHeader = false,
  onOpenMedia,
}: {
  items: Array<{ id: number; media: MediaAttachment }>;
  time: string;
  isOut: boolean;
  status?: string;
  hasCaption?: boolean;
  hasBottomContent?: boolean;
  hasHeader?: boolean;
  onOpenMedia?: (src: string, type: 'image' | 'video') => void;
}) {
  const [dimsMap, setDimsMap] = useState<Record<number, { w: number; h: number }>>({});
  const rows = useMemo(() => splitAlbumRows(items), [items]);

  const getAspect = (item: { id: number; media: MediaAttachment }) => {
    const d = dimsMap[item.id];
    const w = d?.w ?? item.media.width;
    const h = d?.h ?? item.media.height;
    if (w && h && h > 0) return Math.max(0.55, Math.min(2.0, w / h));
    return 1;
  };

  return (
    <div
      className={clsx(
        'relative flex flex-col gap-[2px] overflow-hidden bg-tg-bg-secondary',
        // A bare w-full carries no intrinsic width, so a fit-content bubble holding only
        // reactions would collapse the grid to the width of the reaction pill.
        hasCaption
          ? 'w-full min-w-[220px] sm:min-w-[280px]'
          : 'w-[320px] sm:w-[380px] md:w-[420px] max-w-full',
        hasCaption || hasBottomContent
          ? hasHeader
            ? 'rounded-none'
            : 'rounded-t-[18px]'
          : hasHeader
          ? 'rounded-b-[18px]'
          : 'rounded-[18px]'
      )}
    >
      {rows.map((row, rIdx) => {
        const totalAspect = row.reduce((sum, it) => sum + getAspect(it), 0);
        // Compute natural row height (~290px target width / sum of aspect ratios), clamped cleanly
        const rowHeight =
          row.length === 1
            ? Math.round(Math.max(150, Math.min(240, 290 / totalAspect)))
            : row.length === 2
            ? Math.round(Math.max(110, Math.min(180, 290 / totalAspect)))
            : Math.round(Math.max(92, Math.min(140, 290 / totalAspect)));

        return (
          <div
            key={rIdx}
            className="flex gap-[2px] w-full"
            style={{ height: `${rowHeight}px` }}
          >
            {row.map((item) => {
              const aspect = getAspect(item);
              return (
                <div
                  key={item.id}
                  style={{ flexGrow: aspect, flexBasis: 0 }}
                  className="h-full min-w-0"
                >
                  <AlbumTile
                    media={item.media}
                    onOpenMedia={onOpenMedia}
                    onDimensions={(w, h) => {
                      setDimsMap((prev) =>
                        prev[item.id]?.w === w && prev[item.id]?.h === h
                          ? prev
                          : { ...prev, [item.id]: { w, h } }
                      );
                    }}
                  />
                </div>
              );
            })}
          </div>
        );
      })}
      {!hasCaption && (
        <span
          suppressHydrationWarning
          className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white/95 text-[10px] flex items-center gap-1  select-none pointer-events-none"
        >
          <span>{time}</span>
          {isOut && <StatusTick status={status ?? 'sent'} />}
        </span>
      )}
    </div>
  );
}

function uploadStatusLabel(media: MediaAttachment): string {
  const pct = media.uploadProgress;
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return 'Sending…';
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (clamped >= 100) return 'Sending…';
  if (clamped <= 0) return 'Preparing…';
  return `Uploading ${clamped}%`;
}

function uploadProgressWidth(media: MediaAttachment): number {
  const pct = media.uploadProgress;
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return 8;
  return Math.max(6, Math.min(100, pct));
}

function UploadStatusLine({
  status,
  media,
  isOut,
  onRetry,
  className,
}: {
  status?: string;
  media: MediaAttachment;
  isOut: boolean;
  onRetry?: () => void;
  className?: string;
}) {
  if (status === 'sending') {
    return (
      <div
        className={clsx(
          'flex items-center gap-1.5 text-[10.5px] font-medium',
          isOut ? 'text-white/80' : 'text-tg-text-secondary',
          className
        )}
      >
        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
        <span className="tabular-nums">{uploadStatusLabel(media)}</span>
      </div>
    );
  }
  if (status === 'failed') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRetry?.();
        }}
        className={clsx(
          'flex items-center gap-1.5 text-[11px] font-semibold text-left active:opacity-75',
          isOut ? 'text-rose-100' : 'text-rose-500',
          className
        )}
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Failed to send — tap to retry</span>
      </button>
    );
  }
  return null;
}

function MediaUploadOverlay({
  media,
  status,
  onRetry,
}: {
  media: MediaAttachment;
  status?: string;
  onRetry?: () => void;
}) {
  if (status === 'sending') {
    const pct = media.uploadProgress;
    const indeterminate = typeof pct !== 'number' || !Number.isFinite(pct) || pct <= 0;
    return (
      <>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/65 via-black/20 to-transparent z-[1]" />
        <div className="pointer-events-none absolute bottom-2 left-2 z-[2] px-2 py-1 rounded-full bg-black/55 backdrop-blur-md text-white text-[10px] font-medium flex items-center gap-1.5 select-none">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span className="tabular-nums">{uploadStatusLabel(media)}</span>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-white/20 z-[3] overflow-hidden">
          <div
            className={clsx(
              'h-full bg-white/90 transition-[width] duration-300',
              indeterminate && 'w-1/4 animate-pulse'
            )}
            style={indeterminate ? undefined : { width: `${uploadProgressWidth(media)}%` }}
          />
        </div>
      </>
    );
  }
  if (status === 'failed') {
    return (
      <>
        <div className="pointer-events-none absolute inset-0 z-[1] bg-black/50 backdrop-blur-[1px]" />
        <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-rose-500/90 text-white flex items-center justify-center">
            <RefreshCw className="w-5 h-5" />
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-2 left-2 z-[3] px-2 py-1 rounded-full bg-rose-500/90 backdrop-blur-md text-white text-[10px] font-semibold flex items-center gap-1 select-none">
          <AlertCircle className="w-3 h-3" />
          <span>Failed · Tap to retry</span>
        </div>
      </>
    );
  }
  return null;
}

// A captioned bubble is only as wide as its media, so a small or tall source must still leave
// room for the caption text to read as a column instead of a stack of two-word lines.
const CAPTION_MIN_W = 240;
const CAPTION_MAX_H = 520;

function getBoundedMediaBox(
  width?: number,
  height?: number,
  maxW = 300,
  maxH = 420,
  minW = 56
): { width: number; aspectRatio: string } | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const ratio = width / height;
  let w = Math.max(minW, Math.min(width, maxW));
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  w = Math.max(minW, Math.round(w));
  return { width: w, aspectRatio: `${width} / ${height}` };
}

function MediaTimePill({
  time,
  status,
  isOut,
  className,
}: {
  time: string;
  status?: string;
  isOut: boolean;
  className?: string;
}) {
  return (
    <span
      suppressHydrationWarning
      className={clsx(
        'absolute bottom-2 right-2 z-[2] px-1.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-white/95 text-[10px] font-medium flex items-center gap-1 select-none pointer-events-none',
        className
      )}
    >
      <span>{time}</span>
      {isOut && <StatusTick status={status ?? 'sent'} />}
    </span>
  );
}

function MediaContent({
  media, time, isOut, status, hasCaption, hasBottomContent = false, hasHeader = false, onOpenMedia, onOpenLocation, onRetry,
}: {
  media: MediaAttachment;
  time: string;
  isOut: boolean;
  status?: string;
  hasCaption?: boolean;
  hasBottomContent?: boolean;
  hasHeader?: boolean;
  onOpenMedia?: (src: string, type: 'image' | 'video') => void;
  onOpenLocation?: (loc: { lat: number; long: number; title?: string }) => void;
  onRetry?: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(() => media.localUrl ?? getMediaUrlSync(media, false));
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => getMediaUrlSync(media, true));
  const [loading, setLoading] = useState(false);
  const [bookImporting, setBookImporting] = useState(false);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const theme = useUIStore((s) => s.theme);
  const isDarkMap = BG_THEMES[theme]?.isDark ?? true;

  useEffect(() => {
    let active = true;
    if (media.localUrl) {
      setBlobUrl(media.localUrl);
      return;
    }
    if (
      media.kind === 'photo' ||
      (media.kind === 'sticker' &&
        (media.mimeType?.startsWith('image/') ||
          media.mimeType?.startsWith('video/') ||
          media.mimeType === 'application/x-tgsticker'))
    ) {
      if (media.kind === 'photo' && !thumbUrl) {
        downloadMediaUrl(media, true).then((url) => {
          if (active && url) setThumbUrl(url);
        });
      }
      setLoading(true);
      downloadMediaUrl(media)
        .then((url) => {
          if (active && url) setBlobUrl(url);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else if (media.kind === 'video') {
      // Eagerly fetch thumbnail poster for video messages
      downloadMediaUrl(media, true).then((url) => {
        if (active && url) setThumbUrl(url);
      });
    }
    return () => {
      active = false;
    };
  }, [media]);

  const handleLoadAndOpen = async (type: 'image' | 'video') => {
    if (blobUrl) { onOpenMedia?.(blobUrl, type); return; }
    setLoading(true);
    const url = await downloadMediaUrl(media, false);
    setLoading(false);
    if (url) { setBlobUrl(url); onOpenMedia?.(url, type); }
    else toast('Could not download media', 'error');
  };

  if (media.kind === 'photo') {
    const hasBottom = Boolean(hasCaption || hasBottomContent);
    const sending = status === 'sending';
    const failed = status === 'failed';
    const busy = sending || failed;
    const radiusClass = hasHeader
      ? hasBottom
        ? 'rounded-none'
        : isOut
        ? 'rounded-b-[18px] rounded-br-[5px]'
        : 'rounded-b-[18px] rounded-bl-[5px]'
      : hasBottom
      ? 'rounded-t-[18px]'
      : isOut
      ? 'rounded-[18px] rounded-br-[5px]'
      : 'rounded-[18px] rounded-bl-[5px]';
    const dims = naturalDims ?? (media.width && media.height ? { w: media.width, h: media.height } : null);
    const box = getBoundedMediaBox(
      dims?.w,
      dims?.h,
      300,
      hasCaption ? CAPTION_MAX_H : 420,
      hasCaption ? CAPTION_MIN_W : 56
    ) ?? { width: 240, aspectRatio: '4 / 3' };
    const boxStyle: CSSProperties = { width: box.width, maxWidth: '100%', aspectRatio: box.aspectRatio };
    const previewUrl = blobUrl ?? thumbUrl;

    return (
      <button
        type="button"
        onClick={() => {
          if (failed) {
            onRetry?.();
            return;
          }
          if (sending) return;
          handleLoadAndOpen('image');
        }}
        style={boxStyle}
        className={clsx(
          'relative block overflow-hidden bg-tg-surface/50 focus:outline-none transition-transform active:scale-[0.99] text-left shrink-0',
          hasBottom && (isOut ? 'ml-auto' : 'mx-auto'),
          radiusClass
        )}
      >
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="Photo"
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setNaturalDims((prev) =>
                  prev && prev.w === img.naturalWidth && prev.h === img.naturalHeight
                    ? prev
                    : { w: img.naturalWidth, h: img.naturalHeight }
                );
              }
            }}
            className="w-full h-full object-contain block"
          />
        ) : (
          <div className="absolute inset-0 bg-tg-surface/70">
            <div className="absolute inset-0 shimmer-effect" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-tg-text-secondary select-none">
              {loading ? (
                <div className="w-8 h-8 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white/80">
                  <ImageIcon className="w-5 h-5 opacity-80" />
                </div>
              )}
              <span className="text-[11px] font-medium">
                {loading ? 'Loading photo…' : 'Tap to load photo'}
              </span>
            </div>
          </div>
        )}
        {loading && thumbUrl && !blobUrl && (
          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center pointer-events-none">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-white/90" />
          </span>
        )}
        <MediaUploadOverlay media={media} status={status} onRetry={onRetry} />
        {!hasCaption && !busy && <MediaTimePill time={time} status={status} isOut={isOut} />}
      </button>
    );
  }

  if (media.kind === 'sticker') {
    const isVideoSticker = Boolean(media.mimeType?.startsWith('video/'));
    const sending = status === 'sending';
    const failed = status === 'failed';
    const busy = sending || failed;
    return (
      <div className={clsx('relative inline-block select-none', hasBottomContent && 'p-2 pb-0.5')}>
        <div className="relative">
          {blobUrl ? (
            isVideoSticker ? (
              <video
                src={blobUrl}
                autoPlay
                loop
                muted
                playsInline
                className="w-40 h-40 object-contain "
              />
            ) : (
              <img
                src={blobUrl}
                alt={media.fileName || 'Sticker'}
                className={clsx('w-40 h-40 object-contain', busy && 'opacity-80')}
              />
            )
          ) : loading ? (
            <div className="w-40 h-40 rounded-2xl bg-tg-surface/50 animate-pulse flex items-center justify-center">
              <div className="w-8 h-8 rounded-full bg-tg-border/50" />
            </div>
          ) : (
            <div className="w-40 h-40 rounded-2xl bg-tg-surface/30 border border-tg-border/40 flex flex-col items-center justify-center gap-1.5 text-tg-text-hint">
              <svg className="w-8 h-8 text-tg-text-hint/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.182 15.182a4.5 4.5 0 01-6.364 0M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75zm6 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75z" />
              </svg>
              <span className="text-[11px] font-medium text-tg-text-hint/60">Sticker</span>
            </div>
          )}
          {sending && (
            <div className="pointer-events-none absolute inset-0 z-[2] rounded-2xl bg-black/35 flex items-center justify-center">
              <span className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin" />
              </span>
            </div>
          )}
          {failed && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRetry?.();
              }}
              className="absolute inset-0 z-[2] rounded-2xl bg-black/50 flex items-center justify-center"
            >
              <span className="w-10 h-10 rounded-full bg-rose-500/90 text-white flex items-center justify-center">
                <RefreshCw className="w-5 h-5" />
              </span>
            </button>
          )}
        </div>
        <span
          suppressHydrationWarning
          className={clsx(
            'mt-1 ml-auto w-fit px-2 py-0.5 rounded-full backdrop-blur-sm text-white text-[10px] flex items-center gap-1',
            failed ? 'bg-rose-500/85 font-semibold' : 'bg-black/45'
          )}
        >
          {sending ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{uploadStatusLabel(media)}</span>
            </>
          ) : failed ? (
            <>
              <AlertCircle className="w-3 h-3" />
              <span>Failed · Tap to retry</span>
            </>
          ) : (
            <>
              <span>{time}</span>
              {isOut && <StatusTick status={status ?? 'sent'} />}
            </>
          )}
        </span>
      </div>
    );
  }

  if (media.kind === 'voice') {
    return (
      <VoicePlayer
        media={media}
        time={time}
        isOut={isOut}
        status={status}
        onRetry={onRetry}
      />
    );
  }

  if (media.kind === 'video') {
    const hasBottom = Boolean(hasCaption || hasBottomContent);
    const sending = status === 'sending';
    const failed = status === 'failed';
    const busy = sending || failed;
    const radiusClass = hasHeader
      ? hasBottom
        ? 'rounded-none'
        : isOut
        ? 'rounded-b-[18px] rounded-br-[5px]'
        : 'rounded-b-[18px] rounded-bl-[5px]'
      : hasBottom
      ? 'rounded-t-[18px]'
      : isOut
      ? 'rounded-[18px] rounded-br-[5px]'
      : 'rounded-[18px] rounded-bl-[5px]';
    const dims = naturalDims ?? (media.width && media.height ? { w: media.width, h: media.height } : null);
    const box = getBoundedMediaBox(
      dims?.w,
      dims?.h,
      300,
      hasCaption ? CAPTION_MAX_H : 420,
      hasCaption ? CAPTION_MIN_W : 56
    ) ?? { width: 260, aspectRatio: '16 / 9' };
    return (
      <button
        type="button"
        onClick={() => {
          if (failed) {
            onRetry?.();
            return;
          }
          if (sending) return;
          handleLoadAndOpen('video');
        }}
        style={{ width: box.width, maxWidth: '100%', aspectRatio: box.aspectRatio }}
        className={clsx(
          'relative block overflow-hidden bg-black/40 text-left focus:outline-none transition-transform active:scale-[0.99] shrink-0 group/video',
          hasBottom && (isOut ? 'ml-auto' : 'mx-auto'),
          radiusClass
        )}
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt="Video thumbnail"
            className="w-full h-full object-cover block"
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setNaturalDims((prev) =>
                  prev && prev.w === img.naturalWidth && prev.h === img.naturalHeight
                    ? prev
                    : { w: img.naturalWidth, h: img.naturalHeight }
                );
              }
            }}
          />
        ) : blobUrl ? (
          <video src={blobUrl} muted playsInline preload="metadata" className="w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-tg-surface/70">
            <div className="absolute inset-0 shimmer-effect" />
          </div>
        )}

        {!busy && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white transition-transform group-hover/video:scale-105">
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5 text-white/95" />
              )}
            </div>
          </div>
        )}

        {media.duration && (
          <span className="absolute top-2 left-2 z-[2] px-1.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-white text-[10px] font-medium select-none pointer-events-none">
            {Math.floor(media.duration / 60)}:{String(Math.floor(media.duration % 60)).padStart(2, '0')}
          </span>
        )}
        <MediaUploadOverlay media={media} status={status} onRetry={onRetry} />
        {!hasCaption && !busy && <MediaTimePill time={time} status={status} isOut={isOut} />}
      </button>
    );
  }

  if (media.kind === 'poll') {
    return (
      <div className="py-1 space-y-2 min-w-[200px]">
        <p className="text-[13.5px] font-semibold leading-snug">{media.pollQuestion}</p>
        <div className="space-y-1.5">
          {(media.pollOptions ?? []).map((opt, idx) => (
            <div
              key={idx}
              className={clsx(
                'flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs',
                isOut ? 'bg-black/15' : 'bg-tg-surface/70'
              )}
            >
              <span
                className={clsx(
                  'w-3.5 h-3.5 rounded-full border-[1.5px] shrink-0',
                  isOut ? 'border-white/60' : 'border-tg-blue/60'
                )}
              />
              <span className="min-w-0 truncate">{opt}</span>
            </div>
          ))}
        </div>
        <UploadStatusLine status={status} media={media} isOut={isOut} onRetry={onRetry} />
      </div>
    );
  }

  if (media.kind === 'webpage' && media.webPage) {
    return (
      <a
        href={media.webPage.url}
        target="_blank"
        rel="noreferrer"
        className={clsx(
          'block rounded-2xl px-3 py-2 my-1 text-left transition-opacity hover:opacity-90 max-w-[320px]',
          isOut ? 'bg-black/15' : 'bg-tg-surface/70'
        )}
      >
        {media.webPage.siteName && (
          <p className={clsx('text-[11px] font-semibold tracking-tight', isOut ? 'text-white/90' : 'text-tg-blue')}>
            {media.webPage.siteName}
          </p>
        )}
        {media.webPage.title && (
          <p className={clsx('text-[13px] font-semibold line-clamp-2 mt-0.5 leading-snug', isOut ? 'text-white' : 'text-tg-text')}>
            {media.webPage.title}
          </p>
        )}
        {media.webPage.description && (
          <p className={clsx('text-[11.5px] line-clamp-2 mt-1 leading-snug', isOut ? 'text-white/80' : 'text-tg-text-secondary')}>
            {media.webPage.description}
          </p>
        )}
      </a>
    );
  }

  if (media.kind === 'geo') {
    const lat = media.lat ?? 11.5564;
    const long = media.long ?? 104.9282;
    const locationLabel = (media as { title?: string }).title || `${lat.toFixed(4)}, ${long.toFixed(4)}`;
    const zoom = 15;
    const centerTile = latLngToTile(lat, long, zoom);
    const hasBottom = Boolean(hasCaption || hasBottomContent);
    const sending = status === 'sending';
    const failed = status === 'failed';
    return (
      <button
        type="button"
        onClick={() => {
          if (failed) {
            onRetry?.();
            return;
          }
          if (sending) return;
          onOpenLocation?.({ lat, long, title: (media as { title?: string }).title });
        }}
        className={clsx(
          'block relative w-[260px] max-w-full h-[155px] overflow-hidden text-left focus:outline-none active:scale-[0.99] transition-transform',
          isDarkMap ? 'bg-[#0f2936]' : 'bg-[#e8eef2]',
          hasBottom
            ? 'w-full rounded-t-[18px]'
            : isOut
            ? 'rounded-[18px] rounded-br-[5px]'
            : 'rounded-[18px] rounded-bl-[5px]'
        )}
      >
        <div
          className="absolute left-1/2 top-1/2 w-[768px] h-[768px] grid grid-cols-3 grid-rows-3 pointer-events-none select-none"
          style={{
            transform: `translate(${-256 - centerTile.fracX * 256}px, ${-256 - centerTile.fracY * 256}px)`,
          }}
        >
          {[-1, 0, 1].map((dy) =>
            [-1, 0, 1].map((dx) => (
              <img
                key={`${dx}_${dy}`}
                src={getCartoTileUrl(centerTile.x + dx, centerTile.y + dy, zoom, isDarkMap ? 'dark_all' : 'voyager')}
                alt=""
                referrerPolicy="no-referrer"
                className="w-[256px] h-[256px] block"
              />
            ))
          )}
        </div>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-10 h-10 rounded-full bg-tg-blue border-2 border-white  flex items-center justify-center text-white">
            <MapPin className="w-5 h-5" />
          </div>
        </div>
        {sending && <div className="pointer-events-none absolute inset-0 z-[2] bg-black/35" />}
        {failed && (
          <div className="pointer-events-none absolute inset-0 z-[2] bg-black/50 backdrop-blur-[1px] flex items-center justify-center">
            <div className="w-11 h-11 rounded-full bg-rose-500/90 text-white flex items-center justify-center">
              <RefreshCw className="w-5 h-5" />
            </div>
          </div>
        )}
        <div className="absolute bottom-2 left-2 right-2 z-[3] px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-white text-[10px] font-medium flex items-center gap-1 justify-between">
          <div className="flex items-center gap-1 min-w-0">
            <MapPin className="w-3 h-3 text-sky-300 shrink-0" />
            <span className="truncate">{locationLabel}</span>
          </div>
          {!hasCaption && (
            <div className="flex items-center gap-1 shrink-0 ml-1">
              {sending ? (
                <span className="flex items-center gap-1 tabular-nums">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {uploadStatusLabel(media)}
                </span>
              ) : failed ? (
                <span className="flex items-center gap-1 font-semibold text-rose-200">
                  <AlertCircle className="w-3 h-3" />
                  Tap to retry
                </span>
              ) : (
                <>
                  <span>{time}</span>
                  {isOut && <StatusTick status={status ?? 'sent'} />}
                </>
              )}
            </div>
          )}
        </div>
      </button>
    );
  }

  if (media.kind === 'contact') {
    const initials = (media.contactName || 'Contact')
      .split(/\s+/)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase();
    return (
      <div
        className={clsx(
          'flex flex-col gap-1.5 rounded-2xl px-2.5 py-2 min-w-[200px] max-w-full',
          isOut ? 'bg-black/15' : 'bg-tg-surface/70'
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={clsx(
              'w-10 h-10 rounded-full flex items-center justify-center text-[13px] font-bold shrink-0',
              isOut ? 'bg-white/20 text-white' : 'bg-tg-blue/15 text-tg-blue'
            )}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold truncate">{media.contactName}</p>
            <p className={clsx('text-[11.5px] tabular-nums truncate', isOut ? 'text-white/75' : 'text-tg-text-secondary')}>
              {media.contactPhone}
            </p>
          </div>
        </div>
        <UploadStatusLine status={status} media={media} isOut={isOut} onRetry={onRetry} className="pl-[52px]" />
      </div>
    );
  }

  const sizeStr = formatShortSize(media.size);
  const { ext, Icon: FileExtIcon, badge } = getFileMeta(media.fileName, media.mimeType);
  const displayFileName = formatMiddleTruncate(media.fileName || 'File', 28);
  const isBackupJson = Boolean(
    media.fileName && /^tg-backup-.*\.json$/i.test(media.fileName)
  );

  const importBackupFromUrl = async (url: string) => {
    try {
      const resp = await fetch(url);
      const parsed = (await resp.json()) as Record<string, unknown>;
      const entries =
        parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data && typeof parsed.data === 'object'
          ? Object.entries(parsed.data as Record<string, unknown>)
          : Object.entries(parsed || {});
      let count = 0;
      for (const [k, v] of entries) {
        if (typeof v === 'string') {
          localStorage.setItem(k, v);
          count++;
        } else if (v !== null && v !== undefined) {
          localStorage.setItem(k, JSON.stringify(v));
          count++;
        }
      }
      if (entries.some(([k]) => k === 'tg_bank_transactions_v1')) {
        // Restored bank data has to outrank the bank vault mirror on the next load.
        try { localStorage.setItem('tg_bank_data_at', String(Date.now())); } catch {}
      }
      toast(`Restored ${count} backup items! Reloading...`, 'success');
      setTimeout(() => window.location.reload(), 800);
    } catch {
      toast('Failed to import backup file', 'error');
    }
  };

  const isBankStatement = Boolean(
    media.fileName &&
      /\.(xlsx|xls)$/i.test(media.fileName) &&
      /statement|account|bank|acleda|aba|bakong/i.test(media.fileName)
  );

  const isQuotaError = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') return false;
    const e = err as { name?: string; code?: number };
    return e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
  };

  const importStatementToBank = async (url: string, fileName: string) => {
    try {
      const resp = await fetch(url);
      const buffer = await resp.arrayBuffer();
      const [{ parseBankStatementExcel }, { loadBankState, saveBankData }] = await Promise.all([
        import('@/features/erp/BankTransactionsModal'),
        import('@/features/erp/bankVault'),
      ]);
      const parsed = parseBankStatementExcel(buffer, fileName);
      if (parsed.transactions.length > 0) {
        const current = await loadBankState();
        const existing = current?.transactions ?? [];
        const existingIds = new Set(existing.map((t) => t.id));
        const newTxs = parsed.transactions.filter((t) => !existingIds.has(t.id));
        const merged = [...newTxs, ...existing].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        const saved = await saveBankData(merged, parsed.metadata);
        if (!saved.local && !saved.durable) {
          throw new Error('device storage is full');
        }
        // Preview hand-off for the ERP import sheet; skipping it when localStorage is full is fine
        // because the transactions themselves are already in the vault.
        try {
          localStorage.setItem('tg_bank_pending_import_v1', JSON.stringify(parsed));
        } catch {}
        window.dispatchEvent(new CustomEvent('tg-bank-transactions-updated'));
        toast(`Imported ${newTxs.length} new (${parsed.transactions.length} total) transactions to Bank`, 'success');
      } else {
        console.warn('[bank-import] No transactions parsed', { fileName, metadata: parsed.metadata });
        toast('No transactions found in statement', 'error');
      }
    } catch (err) {
      console.warn('[bank-import] Statement import failed', err);
      const message = isQuotaError(err)
        ? 'device storage is full'
        : err instanceof Error && err.message
          ? err.message
          : '';
      const detail = message ? `: ${message}` : '';
      toast(`Failed to import statement to Bank${detail}`, 'error');
    }
  };

  const isBookFile =
    media.kind === 'document' && isSupportedBookFile(media.fileName, media.mimeType);
  const sending = status === 'sending';
  const failed = status === 'failed';
  const busy = sending || failed;
  const pct = uploadProgressWidth(media);

  const importBookFromUrl = async (url: string) => {
    try {
      const blob = await (await fetch(url)).blob();
      const fallbackName = media.mimeType === 'application/pdf' ? 'telegram-book.pdf' : 'telegram-book.md';
      const file = new File([blob], media.fileName || fallbackName, {
        type: media.mimeType || blob.type || 'application/octet-stream',
      });
      const result = await ingestBookFile(file);
      toast(`Added "${result.title}" to My Book`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to import to Book', 'error');
    }
  };

  return (
    <div className="w-full min-w-0 max-w-full">
      <button
        onClick={async () => {
          if (failed) {
            onRetry?.();
            return;
          }
          if (sending) return;
          setLoading(true);
          const url = await downloadMediaUrl(media);
          setLoading(false);
          if (url) {
            if (isBackupJson) {
              void importBackupFromUrl(url);
              return;
            }
            const a = document.createElement('a');
            a.href = url;
            a.download = media.fileName || 'file';
            a.click();
            if (isBankStatement && media.fileName) {
              void importStatementToBank(url, media.fileName);
            }
          } else toast('Download failed', 'error');
        }}
        className={clsx(
          'relative overflow-hidden flex items-center gap-3 text-left w-full min-w-0 max-w-full rounded-2xl px-2.5 py-2 transition-colors',
          isOut ? 'bg-black/15 hover:bg-black/20' : 'bg-tg-surface/70 hover:bg-tg-surface'
        )}
      >
      <div
        className={clsx(
          'w-11 h-11 rounded-xl flex items-center justify-center shrink-0',
          isOut ? 'bg-white/15 text-white' : badge
        )}
      >
        {loading || sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileExtIcon className="w-5 h-5" />}
      </div>
      <div className="min-w-0 flex-1">
        <p
          title={media.fileName || 'File'}
          className={clsx('text-[13.5px] font-semibold truncate', isOut ? 'text-white' : 'text-tg-text')}
        >
          {displayFileName}
        </p>
        {failed ? (
          <p className={clsx('text-[11px] mt-0.5 font-medium flex items-center gap-1', isOut ? 'text-rose-100' : 'text-rose-500')}>
            <AlertCircle className="w-3 h-3 shrink-0" />
            Failed — tap to retry
          </p>
        ) : (
          <p className={clsx('text-[11px] mt-0.5', isOut ? 'text-white/75' : 'text-tg-text-secondary')}>
            {[sizeStr, ext].filter(Boolean).join(' · ') || 'Tap to download'}
          </p>
        )}
      </div>
      {sending ? (
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={clsx('text-[10px] font-semibold tabular-nums', isOut ? 'text-white/90' : 'text-tg-text-secondary')}>
            {typeof media.uploadProgress === 'number' && media.uploadProgress > 0 && media.uploadProgress < 100
              ? `${Math.round(media.uploadProgress)}%`
              : ''}
          </span>
          <Loader2 className={clsx('w-4 h-4 animate-spin shrink-0', isOut ? 'text-white/80' : 'text-tg-blue')} />
        </div>
      ) : failed ? (
        <RefreshCw className={clsx('w-4 h-4 shrink-0', isOut ? 'text-rose-100' : 'text-rose-500')} />
      ) : (
        <Download className={clsx('w-4 h-4 shrink-0', isOut ? 'text-white/70' : 'text-tg-text-hint')} />
      )}
      {sending && (
        <>
          <span className={clsx('pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px]', isOut ? 'bg-white/15' : 'bg-tg-blue/15')} />
          <span
            className={clsx('pointer-events-none absolute left-0 bottom-0 h-[2.5px] transition-[width] duration-300', isOut ? 'bg-white/85' : 'bg-tg-blue')}
            style={{ width: `${pct}%` }}
          />
        </>
      )}
    </button>
    {isBankStatement && (
      <button
        type="button"
        disabled={busy}
        onClick={async (e) => {
          e.stopPropagation();
          setLoading(true);
          const url = await downloadMediaUrl(media);
          setLoading(false);
          if (url && media.fileName) {
            await importStatementToBank(url, media.fileName);
          } else {
            toast('Download failed', 'error');
          }
        }}
        className={clsx(
          'mt-2 w-full py-1.5 px-3 rounded-xl text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50',
          isOut ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-tg-blue/10 hover:bg-tg-blue/20 text-tg-blue'
        )}
      >
        Import to Bank
      </button>
    )}
    {isBookFile && (
      <button
        type="button"
        disabled={bookImporting || busy}
        onClick={async (e) => {
          e.stopPropagation();
          setBookImporting(true);
          const url = await downloadMediaUrl(media);
          if (url) await importBookFromUrl(url);
          else toast('Download failed', 'error');
          setBookImporting(false);
        }}
        className={clsx(
          'mt-2 w-full py-1.5 px-3 rounded-xl text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60',
          isOut ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-tg-blue/10 hover:bg-tg-blue/20 text-tg-blue'
        )}
      >
        {bookImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookPlus className="w-3.5 h-3.5" />}
        Import to Book
      </button>
    )}
    </div>
  );
}

export function MessageBubble({
  message,
  replyPreviewText,
  senderMeta,
  showAvatar = true,
  showSenderName = false,
  isChannel = false,
  selectMode = false,
  selected = false,
  hasTail = true,
  onToggleSelect,
  onReply,
  onEdit,
  onPin,
  onDelete,
  onForward,
  onReact,
  onEnterSelect,
  onOpenMedia,
  onOpenLocation,
  onOpenForwarded,
  onRetry,
}: {
  message: Msg;
  replyPreviewText?: string;
  senderMeta?: {
    name?: string;
    letters: string;
    color: string;
    peerType: 'user' | 'chat' | 'channel';
    peerId: number;
    accessHash?: string;
    hasPhoto?: boolean;
    photoId?: string;
  };
  showAvatar?: boolean;
  showSenderName?: boolean;
  isChannel?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  hasTail?: boolean;
  onToggleSelect?: (id: number) => void;
  onReply: (id: number) => void;
  onEdit?: (id: number) => void;
  onPin: (id: number) => void;
  onDelete: (id: number) => void;
  onForward: (id: number) => void;
  onReact: (id: number, emoji: string, remove?: boolean) => void;
  onEnterSelect?: (id: number) => void;
  onOpenMedia?: (src: string, type: 'image' | 'video') => void;
  onOpenLocation?: (loc: { lat: number; long: number; title?: string }) => void;
  onOpenForwarded?: (chatId: string) => void;
  onRetry?: (id: number) => void;
}) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [localReactions, setLocalReactions] = useState<ReactionItem[]>(message.reactions ?? []);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalReactions(message.reactions ?? []);
  }, [message.reactions]);

  const safeDate = (typeof message.date === 'number' && !isNaN(message.date) && message.date > 0)
    ? message.date * 1000
    : Date.now();
  const time = new Date(safeDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const statusText = message.status === 'failed' ? `not sent at ${time}` : `${message.status === 'read' ? 'read' : 'sent'} today at ${time}`;

  const openMenu = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (selectMode) return;
    e.preventDefault();
    const x = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const y = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    setMenu({ x, y });
  }, [selectMode]);

  useEffect(() => {
    setLocalReactions(message.reactions ?? []);
  }, [message.reactions]);

  const handleReact = (emoji: string) => {
    const normalized = emoji.replace(/\uFE0F/g, '');
    const existing = localReactions.find((r) => r.emoji.replace(/\uFE0F/g, '') === normalized);
    const removing = Boolean(existing?.chosen);
    setLocalReactions((prev) => {
      if (removing) {
        return prev
          .map((r) => (r.emoji.replace(/\uFE0F/g, '') === normalized ? { ...r, count: r.count - 1, chosen: false } : r))
          .filter((r) => r.count > 0);
      }
      if (existing) {
        return prev.map((r) => (r.emoji.replace(/\uFE0F/g, '') === normalized ? { ...r, count: r.count + 1, chosen: true } : r));
      }
      return [...prev, { emoji: normalized, count: 1, chosen: true }];
    });
    onReact(message.id, normalized, removing);
  };

  const hasFwd = Boolean(message.forwardedFrom);
  const hasSenderName = Boolean(showSenderName && !message.out && senderMeta?.name);
  const isAlbum = Boolean(message.albumMedia && message.albumMedia.length > 1);
  const hasReactions = localReactions.length > 0;
  const isEdgeMedia = Boolean(
    !message.text &&
    !hasFwd &&
    !hasSenderName &&
    !hasReactions &&
    (isAlbum || (message.media && ['photo', 'video', 'geo', 'sticker'].includes(message.media.kind)))
  );
  const isVoice = message.media?.kind === 'voice';
  const hasEdgeCaption = Boolean(
    (message.text || hasFwd || hasSenderName || hasReactions) &&
    (isAlbum || (message.media && ['photo', 'video', 'geo'].includes(message.media.kind)))
  );
  const hasCaption = Boolean((message.media || isAlbum) && message.text);
  const captionMeta = (
    <>
      {message.edited && (
        <span className={clsx('text-[10px]', message.out ? 'text-white/70' : 'text-tg-text-hint')}>edited</span>
      )}
      <span suppressHydrationWarning className={clsx('text-[10px]', message.out ? 'text-white/75' : 'text-tg-text-hint')}>{time}</span>
      {message.out && <StatusTick status={message.status ?? 'sent'} />}
    </>
  );

  return (
    <div
      id={`msg-${message.id}`}
      onClick={() => { if (selectMode) onToggleSelect?.(message.id); }}
      className={clsx('flex items-center gap-2.5 w-full', selectMode && 'cursor-pointer')}
    >
      {selectMode && (
        <div
          className={clsx(
            'w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors',
            selected ? 'bg-tg-blue border-tg-blue text-white' : 'border-tg-text-hint'
          )}
        >
          {selected && <Check className="w-3 h-3" />}
        </div>
      )}

      <div className={clsx('flex flex-1 min-w-0 items-end gap-2', message.out ? 'justify-end' : 'justify-start')}>
        {!message.out && senderMeta && (
          showAvatar ? (
            <Avatar
              letters={senderMeta.letters}
              color={senderMeta.color}
              size="xs"
              peerType={senderMeta.peerType}
              peerId={senderMeta.peerId}
              accessHash={senderMeta.accessHash}
              hasPhoto={senderMeta.hasPhoto}
              photoId={senderMeta.photoId}
            />
          ) : (
            <div className="w-7 shrink-0" />
          )
        )}

        <div
          className={clsx(
            'flex flex-col gap-0.5 min-w-0',
            isChannel
              ? 'w-full max-w-[94%] sm:max-w-[88%] md:max-w-[560px]'
              : 'max-w-[86%] sm:max-w-[80%] md:max-w-[480px]'
          )}
        >
          <Bubble
            align={message.out ? 'end' : 'start'}
            variant={isEdgeMedia ? 'ghost' : message.out ? 'default' : 'secondary'}
            hasTail={hasTail}
            className={clsx(
              hasCaption || hasReactions
                ? isChannel
                  ? 'w-full max-w-full'
                  : hasEdgeCaption && !isAlbum
                    // A min-width would park empty bubble beside a narrow portrait photo.
                    ? 'w-fit max-w-full'
                    : 'w-fit min-w-[180px] sm:min-w-[220px] max-w-full'
                : 'w-fit max-w-full'
            )}
            onContextMenu={openMenu}
            onTouchStart={e => { longPressTimer.current = setTimeout(() => openMenu(e), 450); }}
            onTouchEnd={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
            onTouchMove={() => { if (longPressTimer.current) clearTimeout(longPressTimer.current); }}
          >
            <BubbleContent className={clsx(
              (isEdgeMedia || hasEdgeCaption || ((isAlbum || (message.media && ['photo', 'video', 'geo', 'sticker'].includes(message.media.kind))) && hasReactions)) && '!p-0 overflow-hidden'
            )}>
              {hasSenderName && senderMeta?.name && (
                <p
                  className={clsx(
                    'text-xs font-semibold truncate mb-0.5 py-0.5 leading-normal',
                    hasEdgeCaption && 'px-3 pt-2 w-0 min-w-full',
                    'text-tg-blue'
                  )}
                >
                  {senderMeta.name}
                </p>
              )}

              {message.forwardedFrom && (
                <button
                  type="button"
                  disabled={!message.forwardedFrom.chatId}
                  onClick={(e) => {
                    if (message.forwardedFrom?.chatId) {
                      e.stopPropagation();
                      onOpenForwarded?.(message.forwardedFrom.chatId);
                    }
                  }}
                  className={clsx(
                    'flex items-center gap-1 text-[11.5px] leading-tight text-left mb-1 max-w-full',
                    hasEdgeCaption && (hasSenderName ? 'px-3 pb-0.5' : 'px-3 pt-2 pb-0.5'),
                    hasEdgeCaption && 'w-0 min-w-full',
                    message.out ? 'text-white/90' : 'text-tg-blue',
                    message.forwardedFrom.chatId ? 'hover:underline cursor-pointer' : 'cursor-default'
                  )}
                >
                  <Forward className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    Forwarded from <span className="font-semibold">{message.forwardedFrom.name}</span>
                  </span>
                </button>
              )}

              {message.replyTo && (
                <div className={clsx('border-l-2 pl-2 mb-1 opacity-85', hasEdgeCaption && 'mx-3 mt-2 w-0 min-w-full', message.out ? 'border-white/70' : 'border-tg-blue')}>
                  <p className={clsx('text-xs font-medium', message.out ? 'text-white/90' : 'text-tg-blue')}>Reply</p>
                  <p className={clsx('text-xs truncate max-w-[200px] min-w-0', message.out ? 'text-white/75' : 'text-tg-text-secondary')}>
                    {replyPreviewText || `Message #${message.replyTo}`}
                  </p>
                </div>
              )}

              {isAlbum && message.albumMedia ? (
                <AlbumGrid
                  items={message.albumMedia}
                  time={time}
                  isOut={message.out}
                  status={message.status}
                  hasCaption={Boolean(message.text)}
                  hasBottomContent={hasReactions}
                  hasHeader={hasFwd || hasSenderName}
                  onOpenMedia={onOpenMedia}
                />
              ) : message.media ? (
                <MediaContent
                  media={message.media}
                  time={time}
                  isOut={message.out}
                  status={message.status}
                  hasCaption={Boolean(message.text)}
                  hasBottomContent={hasReactions}
                  hasHeader={hasFwd || hasSenderName}
                  onOpenMedia={onOpenMedia}
                  onOpenLocation={onOpenLocation}
                  onRetry={onRetry ? () => onRetry(message.id) : undefined}
                />
              ) : null}

              {message.text && (
                <div className={clsx(
                  // w-0 keeps the caption out of the bubble's shrink-to-fit width, so a portrait
                  // photo never leaves a strip of empty bubble beside it; min-w-full restores it.
                  hasEdgeCaption && 'w-0 min-w-full',
                  hasEdgeCaption
                    ? 'px-3.5 pt-2.5 pb-2'
                    : hasCaption
                    ? 'pt-2 flex flex-wrap items-end gap-x-2 gap-y-0.5'
                    : 'flex flex-wrap items-end gap-x-2 gap-y-0.5'
                )}>
                  <div className={clsx('min-w-0', hasEdgeCaption ? '[&>p]:inline' : 'flex-1')}>
                    <RichText text={message.text} entities={message.entities} isOut={message.out} />
                    {hasEdgeCaption && (
                      // Floated after the text, the meta only takes room from the last line;
                      // a side column would narrow every caption line and leave a dead strip.
                      <span className="float-right ml-2 mt-[5px] flex items-center gap-1 pb-[1px]">{captionMeta}</span>
                    )}
                  </div>
                  {!hasEdgeCaption && (
                    <div className="flex items-center gap-1 ml-auto shrink-0 pb-[1px]">{captionMeta}</div>
                  )}
                </div>
              )}

              {!message.text && !isEdgeMedia && !isVoice && !(isAlbum || (message.media && ['photo', 'video', 'geo', 'sticker'].includes(message.media.kind))) && (
                <div className="flex items-center gap-1 mt-0.5 justify-end">
                  <span suppressHydrationWarning className={clsx('text-[10px]', message.out ? 'text-white/75' : 'text-tg-text-hint')}>{time}</span>
                  {message.out && <StatusTick status={message.status ?? 'sent'} />}
                </div>
              )}
            </BubbleContent>

            {hasReactions && (
              <BubbleReactions
                align={message.out ? 'end' : 'start'}
                className={clsx(
                  'px-3.5 pb-2 pt-1 gap-1.5',
                  (hasCaption || message.text) ? 'pt-0.5' : 'pt-1.5'
                )}
              >
                {localReactions.map((r) => {
                  const displayEmoji = r.emoji === '❤' ? '❤️' : r.emoji;
                  return (
                    <button
                      key={r.emoji}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleReact(r.emoji);
                      }}
                      className={clsx(
                        'h-6 px-2.5 rounded-full text-xs flex items-center gap-1.5 transition-all active:scale-95 ',
                        message.out
                          ? r.chosen
                            ? 'bg-white text-zinc-900 font-bold '
                            : 'bg-black/15 hover:bg-black/25 text-white/95 border border-white/20'
                          : r.chosen
                          ? 'bg-tg-blue/15 text-tg-blue border border-tg-blue/35 font-bold '
                          : 'bg-tg-surface/90 border border-tg-border/30 text-tg-text hover:bg-tg-surface'
                      )}
                    >
                      <span
                        className="text-[13px] leading-none"
                        style={{ fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' }}
                      >
                        {displayEmoji}
                      </span>
                      <span className="text-[11px] font-semibold leading-none tabular-nums">
                        {r.count}
                      </span>
                    </button>
                  );
                })}
              </BubbleReactions>
            )}
          </Bubble>
        </div>
      </div>

      {menu && (
        <ContextMenu
          isOut={message.out}
          time={time}
          status={message.status}
          previewText={
            message.text ||
            (message.media?.kind === 'voice'
              ? '🎤 Voice message'
              : message.media?.kind === 'photo'
              ? '📷 Photo'
              : message.media?.kind === 'video'
              ? '🎬 Video'
              : message.media?.fileName || (message.media ? `[${message.media.kind}]` : ''))
          }
          statusText={statusText}
          onReact={handleReact}
          onReply={() => onReply(message.id)}
          onEdit={onEdit && message.text ? () => onEdit(message.id) : undefined}
          onPin={() => onPin(message.id)}
          onCopy={() => {
            navigator.clipboard.writeText(message.text || message.media?.fileName || '');
            toast('Copied to clipboard', 'success');
          }}
          onForward={() => onForward(message.id)}
          onDelete={() => onDelete(message.id)}
          onSelect={() => onEnterSelect?.(message.id)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}

export function StatusTick({ status }: { status: string }) {
  if (status === 'sending')   return <Clock className="w-3 h-3 text-white/75 shrink-0" />;
  if (status === 'failed')    return <AlertCircle className="w-3 h-3 text-rose-300 shrink-0" />;
  if (status === 'sent')      return <TelegramTicks variant="single" className="w-3.5 h-3 text-white/80 shrink-0" />;
  if (status === 'delivered') return <TelegramTicks variant="double" className="w-4 h-3 text-white/80 shrink-0" />;
  if (status === 'read')      return <TelegramTicks variant="double" className="w-4 h-3 text-sky-300 shrink-0" />;
  return null;
}
