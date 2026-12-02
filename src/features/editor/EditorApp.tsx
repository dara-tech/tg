'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Upload,
  Code2,
  FileText,
  Music,
  SlidersHorizontal,
  Zap,
  Timer,
  Play,
  Pause,
  Undo2,
  Redo2,
  Plus,
  Trash2,
  Check,
  Loader2,
  Maximize2,
  Smartphone,
  Video,
  Mic,
  Search,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { searchYouTubeVideos } from '@/services/youtube.service';
type YouTubeVideo = Awaited<ReturnType<typeof searchYouTubeVideos>>[number];
import { useMusicStore } from '@/store/music.store';

type AspectRatio = '9:16' | '1:1' | '16:9';
type ActiveTool = 'trim' | 'text' | 'audio' | 'filters' | 'effects' | 'speed' | null;
type FilterPreset = 'none' | 'warm' | 'vintage' | 'bw' | 'vivid';
type EffectPreset = 'none' | 'blur' | 'glow' | 'vignette';
type CaptionStyle = 'karaoke' | 'classic' | 'bold' | 'mono';

interface CaptionLine {
  id: string;
  time: number;
  text: string;
}

interface TextLayer {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  bgColor: string;
  align: 'left' | 'center' | 'right';
}

const FILTER_CSS: Record<FilterPreset, string> = {
  none: 'none',
  warm: 'sepia(0.25) saturate(1.3) brightness(1.05)',
  vintage: 'sepia(0.45) contrast(1.1) brightness(0.95)',
  bw: 'grayscale(1) contrast(1.15)',
  vivid: 'saturate(1.5) contrast(1.1)',
};

const TEXT_COLORS = ['#FFFFFF', '#000000', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#A855F7'];
const BG_COLORS = ['transparent', 'rgba(0,0,0,0.65)', 'rgba(16,185,129,0.85)', 'rgba(59,130,246,0.85)', 'rgba(255,255,255,0.9)'];

export function EditorApp({ onClose }: { onClose?: () => void }) {
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>('');
  const [duration, setDuration] = useState<number>(15);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [filter, setFilter] = useState<FilterPreset>('none');
  const [effect, setEffect] = useState<EffectPreset>('none');
  const [speed, setSpeed] = useState<number>(1);
  const [activeTool, setActiveTool] = useState<ActiveTool>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [ytQuery, setYtQuery] = useState<string>('');
  const [ytResults, setYtResults] = useState<YouTubeVideo[]>([]);
  const [isSearchingYt, setIsSearchingYt] = useState<boolean>(false);
  const [selectedYtTrack, setSelectedYtTrack] = useState<YouTubeVideo | null>(null);
  const [textMode, setTextMode] = useState<'title' | 'captions'>('captions');
  const [autoCaptions, setAutoCaptions] = useState<boolean>(true);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>('karaoke');
  const [highlightColor, setHighlightColor] = useState<string>('#10B981');
  const [captions, setCaptions] = useState<CaptionLine[]>([]);


  const [textLayers, setTextLayers] = useState<TextLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  // IndexedDB draft restore & auto-save
  useEffect(() => {
    try {
      if (typeof indexedDB === 'undefined') return;
      const req = indexedDB.open('editor_app_db', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('drafts')) {
          req.result.createObjectStore('drafts');
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains('drafts')) return;
          const tx = db.transaction('drafts', 'readonly');
          const getReq = tx.objectStore('drafts').get('current');
          getReq.onsuccess = () => {
            const d = getReq.result;
            if (d) {
              if (Array.isArray(d.textLayers)) setTextLayers(d.textLayers);
              if (Array.isArray(d.captions)) setCaptions(d.captions);
              if (typeof d.duration === 'number') setDuration(d.duration);
              if (d.aspectRatio) setAspectRatio(d.aspectRatio);
              if (d.filter) setFilter(d.filter);
              if (d.effect) setEffect(d.effect);
              if (typeof d.speed === 'number') setSpeed(d.speed);
            }
          };
        } catch {}
      };
    } catch {}
  }, []);

  useEffect(() => {
    try {
      if (typeof indexedDB === 'undefined') return;
      const req = indexedDB.open('editor_app_db', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('drafts')) {
          req.result.createObjectStore('drafts');
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains('drafts')) return;
          const tx = db.transaction('drafts', 'readwrite');
          tx.objectStore('drafts').put(
            { textLayers, captions, duration, aspectRatio, filter, effect, speed },
            'current'
          );
        } catch {}
      };
    } catch {}
  }, [textLayers, captions, duration, aspectRatio, filter, effect, speed]);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);

  const [history, setHistory] = useState<TextLayer[][]>([]);
  const [redoStack, setRedoStack] = useState<TextLayer[][]>([]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const draggingRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const swipeStartX = useRef<number | null>(null);

  const selectedLayer = textLayers.find((l) => l.id === selectedLayerId) || null;

  const pushHistory = useCallback((prev: TextLayer[]) => {
    setHistory((h) => [...h.slice(-19), prev]);
    setRedoStack([]);
  }, []);

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, textLayers]);
    setTextLayers(prev);
    setHistory((h) => h.slice(0, -1));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, textLayers]);
    setTextLayers(next);
    setRedoStack((r) => r.slice(0, -1));
  };

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentTime((t) => {
        const next = t + 0.1 * speed;
        if (next >= duration) {
          setIsPlaying(false);
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
          }
          return 0;
        }
        return Number(next.toFixed(1));
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, duration, speed]);

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      audioRef.current?.pause();
    } else {
      setIsPlaying(true);
      if (audioRef.current) {
        audioRef.current.currentTime = currentTime;
        audioRef.current.playbackRate = speed;
        audioRef.current.play().catch(() => {});
      }
    }
  };

  const formatTimeDec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const d = Math.floor((sec % 1) * 10);
    return `${m}:${String(s).padStart(2, '0')}.${d}`;
  };

  const toggleVoiceRecord = async () => {
    if (isRecordingVoice) {
      mediaRecorderRef.current?.stop();
      setIsRecordingVoice(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setVoiceUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        toast('Voiceover recorded', 'success');
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingVoice(true);
    } catch {
      toast('Microphone permission denied', 'error');
    }
  };

  const handleYouTubeSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ytQuery.trim()) return;
    setIsSearchingYt(true);
    try {
      const results = await searchYouTubeVideos(ytQuery.trim());
      setYtResults(results.slice(0, 8));
    } catch {
      toast('YouTube search failed', 'error');
    } finally {
      setIsSearchingYt(false);
    }
  };

  const selectYouTubeTrack = (video: YouTubeVideo) => {
    setSelectedYtTrack(video);
    setAudioName(`${video.title} · ${video.channel || 'YouTube'}`);
    setAudioUrl(`/api/youtube/stream?id=${video.id}`);
    setActiveTool(null);
    toast(`Loaded: ${video.title}`, 'success');
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverUrl(URL.createObjectURL(file));
    toast('Media added', 'success');
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioUrl(URL.createObjectURL(file));
    setAudioName(file.name);
    toast('Audio loaded', 'success');
  };

  const addTextLayer = () => {
    pushHistory(textLayers);
    const newLayer: TextLayer = {
      id: `layer-${Date.now()}`,
      text: 'New Text',
      x: 50,
      y: 45 + (textLayers.length % 4) * 8,
      fontSize: 20,
      color: '#FFFFFF',
      bgColor: 'transparent',
      align: 'center',
    };
    setTextLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.id);
    setEditingLayerId(newLayer.id);
  };

  const updateLayer = (id: string, patch: Partial<TextLayer>) => {
    setTextLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const deleteLayer = (id: string) => {
    pushHistory(textLayers);
    setTextLayers((prev) => prev.filter((l) => l.id !== id));
    if (selectedLayerId === id) setSelectedLayerId(null);
    if (editingLayerId === id) setEditingLayerId(null);
  };

  const handlePointerDown = (e: React.PointerEvent, layer: TextLayer) => {
    e.stopPropagation();
    setSelectedLayerId(layer.id);
    if (editingLayerId === layer.id) return;
    pushHistory(textLayers);
    draggingRef.current = {
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = ((e.clientX - draggingRef.current.startX) / rect.width) * 100;
    const dy = ((e.clientY - draggingRef.current.startY) / rect.height) * 100;
    updateLayer(draggingRef.current.id, {
      x: Math.max(8, Math.min(92, draggingRef.current.origX + dx)),
      y: Math.max(8, Math.min(92, draggingRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleExport = async () => {
    if (!coverUrl && textLayers.length === 0) {
      toast('Add media or text before exporting', 'error');
      return;
    }
    setIsExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = aspectRatio === '16:9' ? 1280 : 1080;
      canvas.height = aspectRatio === '9:16' ? 1920 : aspectRatio === '1:1' ? 1080 : 720;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (coverUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Image load failed'));
          img.src = coverUrl;
        });
        ctx.filter = FILTER_CSS[filter];
        const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        ctx.filter = 'none';
      }

      for (const layer of textLayers) {
        const x = (layer.x / 100) * canvas.width;
        const y = (layer.y / 100) * canvas.height;
        const scaledSize = layer.fontSize * (canvas.width / 360);
        ctx.font = `bold ${scaledSize}px sans-serif`;
        ctx.textAlign = layer.align;
        ctx.textBaseline = 'middle';

        if (layer.bgColor !== 'transparent') {
          const metrics = ctx.measureText(layer.text);
          const padX = scaledSize * 0.6;
          const padY = scaledSize * 0.4;
          ctx.fillStyle = layer.bgColor;
          ctx.beginPath();
          ctx.roundRect(x - metrics.width / 2 - padX, y - scaledSize / 2 - padY, metrics.width + padX * 2, scaledSize + padY * 2, 12);
          ctx.fill();
        }
        ctx.fillStyle = layer.color;
        ctx.fillText(layer.text, x, y);
      }

      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `editor-export-${Date.now()}.png`;
        a.click();
        URL.revokeObjectURL(url);
        toast('Exported successfully!', 'success');
      }
    } catch {
      toast('Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const aspectClass =
    aspectRatio === '9:16'
      ? 'aspect-[9/16] h-full'
      : aspectRatio === '1:1'
        ? 'aspect-square h-full max-w-[260px]'
        : 'aspect-video w-full max-w-[300px]';

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#000000] text-white flex flex-col safe-top select-none"
      onTouchStart={(e) => {
        swipeStartX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (swipeStartX.current !== null && e.changedTouches[0].clientX - swipeStartX.current > 90 && swipeStartX.current < 40) {
          onClose?.();
        }
        swipeStartX.current = null;
      }}
    >
      {audioUrl && <audio ref={audioRef} src={audioUrl} playsInline preload="auto" />}
      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
      <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={handleAudioUpload} />

      {/* Top Header: X | Undo/Redo Pill | Green Export */}
      <div className="flex items-center justify-between px-4 py-2.5 shrink-0">
        <button
          onClick={onClose}
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Close Editor"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center bg-[#141414] border border-white/10 rounded-xl p-1 gap-1">
          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={handleExport}
          disabled={isExporting}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#10B981] hover:bg-[#059669] text-black text-xs font-bold shadow-lg shadow-[#10B981]/20 active:scale-95 transition-all disabled:opacity-50"
        >
          {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 stroke-[2.5]" />}
          <span>Export</span>
        </button>
      </div>

      {/* Canvas Container */}
      <div
        className="mx-3 flex-1 min-h-0 bg-[#0A0A0A] border border-white/5 rounded-2xl relative flex items-center justify-center p-3 overflow-hidden"
        onClick={() => {
          setSelectedLayerId(null);
          setEditingLayerId(null);
        }}
      >
        <div
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className={`relative ${isFullscreen ? 'w-full h-full' : aspectClass} rounded-xl overflow-hidden bg-[#121212] border border-white/10 shadow-2xl flex items-center justify-center transition-all`}
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt="Canvas media"
              className="w-full h-full object-cover pointer-events-none transition-all"
              style={{
                filter: `${FILTER_CSS[filter]} ${effect === 'blur' ? 'blur(3px)' : effect === 'glow' ? 'brightness(1.15) contrast(1.08)' : ''}`.trim(),
              }}
            />
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                coverInputRef.current?.click();
              }}
              className="flex flex-col items-center gap-2 text-white/40 hover:text-white/70 transition-colors"
            >
              <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-medium">Tap to add media</span>
            </button>
          )}

          {textLayers.map((layer) => {
            const isSelected = selectedLayerId === layer.id;
            const isEditing = editingLayerId === layer.id;
            return (
              <div
                key={layer.id}
                onPointerDown={(e) => handlePointerDown(e, layer)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingLayerId(layer.id);
                }}
                style={{
                  left: `${layer.x}%`,
                  top: `${layer.y}%`,
                  transform: 'translate(-50%, -50%)',
                  fontSize: `${layer.fontSize}px`,
                  color: layer.color,
                  backgroundColor: layer.bgColor,
                  textAlign: layer.align,
                }}
                className={`absolute px-2.5 py-1 rounded-lg font-bold cursor-move touch-none max-w-[88%] break-words drop-shadow ${
                  isSelected ? 'ring-1.5 ring-[#10B981]' : ''
                }`}
              >
                {isEditing ? (
                  <input
                    autoFocus
                    value={layer.text}
                    onChange={(e) => updateLayer(layer.id, { text: e.target.value })}
                    onBlur={() => setEditingLayerId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') setEditingLayerId(null);
                    }}
                    className="bg-transparent outline-none text-center min-w-[80px] w-full"
                    style={{ color: layer.color }}
                  />
                ) : (
                  <span>{layer.text}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom-left 9:16 pill */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setAspectRatio((r) => (r === '9:16' ? '1:1' : r === '1:1' ? '16:9' : '9:16'));
          }}
          className="absolute bottom-2.5 left-3 flex items-center gap-1 px-2 py-1 rounded-lg bg-[#121212]/90 border border-white/10 text-[11px] font-medium text-white/80 hover:text-white"
        >
          <Smartphone className="w-3 h-3" />
          <span>{aspectRatio}</span>
        </button>

        {/* Bottom-right Fullscreen button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsFullscreen((f) => !f);
          }}
          className="absolute bottom-2.5 right-3 p-1.5 rounded-lg bg-[#121212]/90 border border-white/10 text-white/80 hover:text-white"
          aria-label="Toggle Fullscreen"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Playback Info Row */}
      <div className="flex items-center justify-between px-4 py-2.5 shrink-0">
        <div className="font-mono text-[11px] text-white/50">
          <span className="text-white font-semibold">{formatTimeDec(currentTime)}</span>
          <span className="mx-1">/</span>
          <span>{formatTimeDec(duration)}</span>
        </div>

        <button
          onClick={togglePlay}
          className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <span className="font-mono text-[11px] text-white/45">1080p · 30fps</span>
      </div>

      {/* Multi-Track Timeline */}
      <div className="px-3 pb-2 shrink-0">
        <div className="relative space-y-1.5">
          {/* Time Ruler */}
          <div className="flex items-center pl-11 pr-2 text-[10px] font-mono text-white/40 justify-between">
            <span>0:00</span>
            <span>0:04</span>
            <span>0:08</span>
            <span>0:12</span>
          </div>

          {/* Playhead */}
          <div
            className="absolute top-3 bottom-0 w-0.5 bg-white z-20 pointer-events-none"
            style={{ left: `calc(44px + ${(currentTime / duration) * 82}%)` }}
          >
            <div className="w-2 h-2 bg-white rounded-sm -translate-x-[3px] -translate-y-1" />
          </div>

          {/* Row 1: Video */}
          <div className="flex items-center gap-2">
            <div className="w-9 flex flex-col items-center text-white/50 shrink-0">
              <Video className="w-3.5 h-3.5" />
              <span className="text-[9px] mt-0.5">Video</span>
            </div>
            <div className="flex-1 flex items-center gap-1 h-10">
              {coverUrl ? (
                <div
                  onClick={() => coverInputRef.current?.click()}
                  className="flex-1 h-full rounded-lg bg-[#121212] border border-[#10B981]/60 overflow-hidden flex items-center cursor-pointer"
                >
                  <img src={coverUrl} alt="clip" className="w-full h-full object-cover opacity-80" />
                </div>
              ) : (
                <div
                  onClick={() => coverInputRef.current?.click()}
                  className="flex-1 h-full rounded-lg border border-dashed border-white/15 flex items-center justify-center text-[10px] text-white/30 cursor-pointer hover:border-white/30"
                >
                  Empty
                </div>
              )}
              <button
                onClick={() => coverInputRef.current?.click()}
                className="w-9 h-full rounded-lg border border-dashed border-white/20 flex items-center justify-center text-white/50 hover:text-white hover:border-white/40"
                aria-label="Add clip"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Row 2: Text */}
          <div className="flex items-center gap-2">
            <div className="w-9 flex flex-col items-center text-white/50 shrink-0">
              <FileText className="w-3.5 h-3.5" />
              <span className="text-[9px] mt-0.5">Text</span>
            </div>
            <div
              onClick={() => setActiveTool('text')}
              className={`flex-1 h-7 rounded-lg px-2.5 flex items-center text-[11px] truncate cursor-pointer ${
                textLayers.length > 0
                  ? 'bg-[#1E293B]/80 border border-[#3B82F6]/40 text-white/90'
                  : 'border border-dashed border-white/15 text-white/30 hover:border-white/30'
              }`}
            >
              {selectedLayer ? selectedLayer.text : textLayers.length > 0 ? `${textLayers.length} Text` : 'Empty'}
            </div>
          </div>

          {/* Row 3: Music */}
          <div className="flex items-center gap-2">
            <div className="w-9 flex flex-col items-center text-white/50 shrink-0">
              <Music className="w-3.5 h-3.5" />
              <span className="text-[9px] mt-0.5">Music</span>
            </div>
            <div
              onClick={() => setActiveTool('audio')}
              className={`flex-1 h-7 rounded-lg px-2.5 flex items-center justify-between text-[11px] cursor-pointer overflow-hidden ${
                audioName
                  ? 'bg-[#1E1B4B]/70 border border-[#6366F1]/40 text-[#A5B4FC]'
                  : 'border border-dashed border-white/15 text-white/30 hover:border-white/30'
              }`}
            >
              <span className="truncate">{audioName || 'Empty'}</span>
              {audioName && (
                <div className="flex items-center gap-0.5 opacity-60">
                  {[3, 6, 4, 8, 5, 9, 4, 7, 5, 8, 3, 6].map((h, i) => (
                    <span key={i} className="w-0.5 bg-current rounded-full" style={{ height: `${h * 2}px` }} />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Row 4: Voice */}
          <div className="flex items-center gap-2">
            <div className="w-9 flex flex-col items-center text-white/50 shrink-0">
              <Mic className={`w-3.5 h-3.5 ${isRecordingVoice ? 'text-red-500 animate-pulse' : ''}`} />
              <span className="text-[9px] mt-0.5">Voice</span>
            </div>
            <div
              onClick={toggleVoiceRecord}
              className={`flex-1 h-7 rounded-lg border px-2.5 flex items-center justify-between text-[11px] cursor-pointer transition-colors ${
                isRecordingVoice
                  ? 'border-red-500/60 bg-red-500/10 text-red-400'
                  : voiceUrl
                    ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                    : 'border-dashed border-white/15 text-white/40 hover:border-white/30'
              }`}
            >
              <span>
                {isRecordingVoice
                  ? 'Recording... Tap to stop'
                  : voiceUrl
                    ? 'Voiceover recorded (Tap to re-record)'
                    : 'Tap to record voiceover'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Tool Drawer */}
      {activeTool && (
        <div className="px-3 pb-2 shrink-0">
          <div className="bg-[#141414] border border-white/10 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/60">{activeTool}</span>
              <button onClick={() => setActiveTool(null)} className="p-1 rounded-full bg-white/10 hover:bg-white/20">
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>

            {activeTool === 'trim' && (
              <div className="flex items-center gap-2">
                {[14, 30, 60].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => setDuration(sec)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
                      duration === sec ? 'bg-[#10B981] text-black' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'text' && (
              <div className="space-y-2.5">
                {/* Title | Captions segmented toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex bg-white/5 border border-white/10 rounded-xl p-0.5">
                    {(['title', 'captions'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setTextMode(m)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                          textMode === m ? 'bg-white/15 text-white' : 'text-white/50'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  {textMode === 'captions' && (
                    <button
                      onClick={() =>
                        setCaptions((prev) => [
                          ...prev,
                          { id: `cap-${Date.now()}`, time: currentTime, text: 'Tap to edit caption' },
                        ])
                      }
                      className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#10B981] text-black text-xs font-bold"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Line
                    </button>
                  )}
                </div>

                {textMode === 'captions' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-white">Auto captions</div>
                        <div className="text-[10px] text-white/45">Tap a line to edit transcript</div>
                      </div>
                      <button
                        onClick={() => setAutoCaptions((v) => !v)}
                        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors ${
                          autoCaptions ? 'bg-[#10B981]' : 'bg-white/15'
                        }`}
                      >
                        <div
                          className={`w-4.5 h-4.5 rounded-full bg-white transition-transform ${
                            autoCaptions ? 'translate-x-4.5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {captions.length > 0 && (
                      <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                        {captions.map((cap) => (
                          <div
                            key={cap.id}
                            className="flex items-center gap-2 bg-white/5 rounded-xl px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-mono text-[10px] text-[#10B981] shrink-0">
                              {formatTimeDec(cap.time)}
                            </span>
                            <input
                              value={cap.text}
                              onChange={(e) =>
                                setCaptions((prev) =>
                                  prev.map((c) => (c.id === cap.id ? { ...c, text: e.target.value } : c))
                                )
                              }
                              className="bg-transparent outline-none text-white flex-1 min-w-0"
                            />
                            <button
                              onClick={() => setCaptions((prev) => prev.filter((c) => c.id !== cap.id))}
                              className="text-white/30 hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-4 gap-1.5">
                      {(['karaoke', 'classic', 'bold', 'mono'] as CaptionStyle[]).map((st) => (
                        <button
                          key={st}
                          onClick={() => setCaptionStyle(st)}
                          className={`py-1.5 rounded-xl text-[11px] font-semibold capitalize border ${
                            captionStyle === st
                              ? 'border-[#10B981] bg-[#10B981]/15 text-white'
                              : 'border-white/10 bg-white/5 text-white/60'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <span className="text-[11px] text-white/50">Highlight</span>
                      {['#10B981', '#FFFFFF', '#F59E0B', '#EC4899', '#3B82F6', '#14B8A6'].map((c) => (
                        <button
                          key={c}
                          onClick={() => setHighlightColor(c)}
                          className={`w-5 h-5 rounded-full border-2 ${
                            highlightColor === c ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={addTextLayer}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#10B981] text-black text-xs font-bold"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Text
                      </button>
                      {selectedLayer && (
                        <>
                          <button
                            onClick={() => setEditingLayerId(selectedLayer.id)}
                            className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-medium"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteLayer(selectedLayer.id)}
                            className="p-1.5 rounded-xl bg-red-500/20 text-red-400 ml-auto"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>

                    {selectedLayer && (
                      <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                        {TEXT_COLORS.map((c) => (
                          <button
                            key={c}
                            onClick={() => updateLayer(selectedLayer.id, { color: c })}
                            className={`w-6 h-6 rounded-full border-2 shrink-0 ${
                              selectedLayer.color === c ? 'border-white scale-110' : 'border-white/20'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                        <div className="w-px h-5 bg-white/15 mx-1" />
                        {BG_COLORS.map((bg, i) => (
                          <button
                            key={i}
                            onClick={() => updateLayer(selectedLayer.id, { bgColor: bg })}
                            className={`px-2 py-0.5 rounded-md text-[10px] border shrink-0 ${
                              selectedLayer.bgColor === bg ? 'border-[#10B981]' : 'border-white/20'
                            }`}
                            style={{ backgroundColor: bg === 'transparent' ? '#222' : bg }}
                          >
                            {bg === 'transparent' ? 'None' : 'Pill'}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTool === 'audio' && (
              <div className="space-y-2">
                <button
                  onClick={() => audioInputRef.current?.click()}
                  className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <Music className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Choose Local Audio File (Free / Offline)</span>
                </button>
                <form onSubmit={handleYouTubeSearch} className="flex items-center gap-1.5">
                  <div className="flex-1 flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-2.5 py-1.5">
                    <Search className="w-3.5 h-3.5 text-white/40 shrink-0" />
                    <input
                      value={ytQuery}
                      onChange={(e) => setYtQuery(e.target.value)}
                      placeholder="Search YouTube music..."
                      className="bg-transparent outline-none text-xs text-white placeholder:text-white/35 w-full"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearchingYt}
                    className="px-3 py-1.5 rounded-xl bg-[#10B981] text-black text-xs font-bold shrink-0 disabled:opacity-50"
                  >
                    {isSearchingYt ? '...' : 'Search'}
                  </button>
                </form>

                {ytResults.length > 0 && (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {ytResults.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => selectYouTubeTrack(v)}
                        className="w-full flex items-center gap-2.5 p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-left transition-colors"
                      >
                        {v.thumbnail && (
                          <img src={v.thumbnail} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white truncate">{v.title}</div>
                          <div className="text-[10px] text-white/45 truncate">{v.channel}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTool === 'filters' && (
              <div className="flex items-center gap-2 overflow-x-auto">
                {(['none', 'warm', 'vintage', 'bw', 'vivid'] as FilterPreset[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium capitalize shrink-0 ${
                      filter === f ? 'bg-[#10B981] text-black font-bold' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'effects' && (
              <div className="flex items-center gap-2 overflow-x-auto">
                {(['none', 'blur', 'glow', 'vignette'] as EffectPreset[]).map((ef) => (
                  <button
                    key={ef}
                    onClick={() => setEffect(ef)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium capitalize shrink-0 ${
                      effect === ef ? 'bg-[#10B981] text-black font-bold' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    {ef}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'speed' && (
              <div className="flex items-center gap-2">
                {[0.5, 1, 1.5, 2].map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
                      speed === s ? 'bg-[#10B981] text-black' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom 6-Icon Toolbar matching reference */}
      <div
        className="px-2 pt-1 border-t border-white/10 bg-[#000000] shrink-0"
        style={{ paddingBottom: 'max(8px, calc(env(safe-area-inset-bottom, 0px) - 8px))' }}
      >
        <div className="max-w-md mx-auto w-full grid grid-cols-6 gap-1">
          {[
            { id: 'trim', label: 'Trim', icon: Code2 },
            { id: 'text', label: 'Text', icon: FileText },
            { id: 'audio', label: 'Audio', icon: Music },
            { id: 'filters', label: 'Filters', icon: SlidersHorizontal },
            { id: 'effects', label: 'Effects', icon: Zap },
            { id: 'speed', label: 'Speed', icon: Timer },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTool === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTool(active ? null : (item.id as ActiveTool))}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                  active ? 'text-[#10B981]' : 'text-white/65 hover:text-white'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
