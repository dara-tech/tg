'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ChevronLeft,
  Download,
  Scissors,
  Type,
  Image as ImageIcon,
  Music,
  Play,
  Pause,
  Undo2,
  Redo2,
  Sliders,
  Plus,
  Trash2,
  Check,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';

type AspectRatio = '9:16' | '1:1' | '16:9';
type ActiveTool = 'cut' | 'text' | 'media' | 'filters' | 'audio' | null;
type FilterPreset = 'none' | 'warm' | 'vintage' | 'bw' | 'vivid';

interface TextLayer {
  id: string;
  text: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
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

const TEXT_COLORS = ['#FFFFFF', '#000000', '#FF2E63', '#A855F7', '#3B82F6', '#10B981', '#F59E0B'];
const BG_COLORS = ['transparent', 'rgba(0,0,0,0.65)', 'rgba(255,46,99,0.85)', 'rgba(168,85,247,0.85)', 'rgba(255,255,255,0.9)'];

export function EditorApp({ onClose }: { onClose?: () => void }) {
  // Canvas & Project state
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>('');
  const [duration, setDuration] = useState<number>(15);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [filter, setFilter] = useState<FilterPreset>('none');
  const [activeTool, setActiveTool] = useState<ActiveTool>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Text Layers
  const [textLayers, setTextLayers] = useState<TextLayer[]>([
    {
      id: 'layer-1',
      text: 'Tap to edit text',
      x: 50,
      y: 75,
      fontSize: 20,
      color: '#FFFFFF',
      bgColor: 'rgba(0,0,0,0.65)',
      align: 'center',
    },
  ]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>('layer-1');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);

  // Undo / Redo
  const [history, setHistory] = useState<TextLayer[][]>([]);
  const [redoStack, setRedoStack] = useState<TextLayer[][]>([]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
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

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentTime((t) => {
        if (t + 0.1 >= duration) {
          setIsPlaying(false);
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
          }
          return 0;
        }
        return Number((t + 0.1).toFixed(1));
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, duration]);

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      audioRef.current?.pause();
    } else {
      setIsPlaying(true);
      if (audioRef.current) {
        audioRef.current.currentTime = currentTime;
        audioRef.current.play().catch(() => {});
      }
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // File handlers
  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCoverUrl(url);
    toast('Media added to canvas', 'success');
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setAudioName(file.name);
    toast('Audio track loaded', 'success');
  };

  // Text layer actions
  const addTextLayer = () => {
    pushHistory(textLayers);
    const newLayer: TextLayer = {
      id: `layer-${Date.now()}`,
      text: 'New Text',
      x: 50,
      y: 45 + (textLayers.length % 4) * 8,
      fontSize: 22,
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

  // Dragging text on canvas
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
    const nx = Math.max(8, Math.min(92, draggingRef.current.origX + dx));
    const ny = Math.max(8, Math.min(92, draggingRef.current.origY + dy));
    updateLayer(draggingRef.current.id, { x: nx, y: ny });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  // Export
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

      ctx.fillStyle = '#0A0A0C';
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

      // Draw text layers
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
      ? 'aspect-[9/16] h-full max-h-[54vh]'
      : aspectRatio === '1:1'
        ? 'aspect-square w-full max-w-[340px]'
        : 'aspect-video w-full max-w-[360px]';

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#0A0A0C] text-white flex flex-col safe-top select-none"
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
      {audioUrl && <audio ref={audioRef} src={audioUrl} />}
      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
      <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={handleAudioUpload} />

      {/* Top Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/5 shrink-0">
        <button
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors"
          aria-label="Close Editor"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-[15px] tracking-tight">Editor</span>
          <button
            onClick={() =>
              setAspectRatio((r) => (r === '9:16' ? '1:1' : r === '1:1' ? '16:9' : '9:16'))
            }
            className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-medium text-white/80 hover:bg-white/15"
          >
            {aspectRatio}
          </button>
        </div>

        <button
          onClick={handleExport}
          disabled={isExporting}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF2E63] to-[#A855F7] text-xs font-semibold shadow-lg shadow-[#FF2E63]/20 active:scale-95 transition-transform disabled:opacity-50"
        >
          {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>Export</span>
        </button>
      </div>

      {/* Main Canvas Workspace */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center p-3 relative overflow-hidden"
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
          className={`relative ${aspectClass} rounded-2xl overflow-hidden bg-[#141418] border border-white/10 shadow-2xl flex items-center justify-center`}
        >
          {coverUrl ? (
            <img
              src={coverUrl}
              alt="Canvas media"
              className="w-full h-full object-cover pointer-events-none"
              style={{ filter: FILTER_CSS[filter] }}
            />
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                coverInputRef.current?.click();
              }}
              className="flex flex-col items-center gap-2 text-white/40 hover:text-white/70 transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
                <ImageIcon className="w-6 h-6" />
              </div>
              <span className="text-xs font-medium">Tap to add media</span>
            </button>
          )}

          {/* Draggable Text Layers */}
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
                className={`absolute px-3 py-1.5 rounded-xl font-bold cursor-move touch-none max-w-[85%] break-words transition-shadow ${
                  isSelected ? 'ring-2 ring-[#A855F7] shadow-lg' : ''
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
      </div>

      {/* Playback & Undo/Redo Bar */}
      <div className="flex items-center justify-between px-4 py-1.5 text-xs text-white/60 shrink-0">
        <div className="flex items-center gap-1.5 font-mono text-[11px]">
          <span className="text-white font-semibold">{formatTime(currentTime)}</span>
          <span>/</span>
          <span>{formatTime(duration)}</span>
        </div>

        <button
          onClick={togglePlay}
          className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <div className="flex items-center gap-1">
          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrubbable Timeline */}
      <div className="px-4 pb-2 shrink-0">
        <div className="relative bg-[#141418] border border-white/10 rounded-2xl p-2.5 space-y-1.5 overflow-hidden">
          {/* Playhead */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white z-10 pointer-events-none"
            style={{ left: `${Math.min(98, Math.max(2, (currentTime / duration) * 100))}%` }}
          />
          <input
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={currentTime}
            onChange={(e) => setCurrentTime(Number(e.target.value))}
            className="w-full h-1.5 accent-white cursor-pointer opacity-70"
          />

          {/* Track 1: Media */}
          <div
            onClick={() => coverInputRef.current?.click()}
            className="h-7 rounded-lg bg-white/5 border border-white/10 px-2.5 flex items-center justify-between text-[11px] text-white/70 cursor-pointer hover:bg-white/10"
          >
            <span className="flex items-center gap-1.5 truncate">
              <ImageIcon className="w-3.5 h-3.5 text-[#FF2E63]" />
              {coverUrl ? 'Media Clip' : 'Add Media'}
            </span>
            <span className="text-[10px] text-white/40">{duration}s</span>
          </div>

          {/* Track 2: Text */}
          <div
            onClick={() => setActiveTool('text')}
            className="h-7 rounded-lg bg-[#A855F7]/15 border border-[#A855F7]/30 px-2.5 flex items-center justify-between text-[11px] text-[#D8B4FE] cursor-pointer"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Type className="w-3.5 h-3.5" />
              {selectedLayer ? selectedLayer.text : `${textLayers.length} Text Layer(s)`}
            </span>
            <span className="text-[10px] opacity-70">Tap to edit</span>
          </div>

          {/* Track 3: Audio */}
          <div
            onClick={() => audioInputRef.current?.click()}
            className="h-7 rounded-lg bg-[#3B82F6]/15 border border-[#3B82F6]/30 px-2.5 flex items-center justify-between text-[11px] text-[#93C5FD] cursor-pointer"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Music className="w-3.5 h-3.5" />
              {audioName || 'Add Audio Track'}
            </span>
            <span className="text-[10px] opacity-70">Audio</span>
          </div>
        </div>
      </div>

      {/* Contextual Tool Drawer */}
      {activeTool && (
        <div className="px-4 pb-2 shrink-0">
          <div className="bg-[#18181D] border border-white/10 rounded-2xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/60">
                {activeTool}
              </span>
              <button
                onClick={() => setActiveTool(null)}
                className="p-1 rounded-full bg-white/10 hover:bg-white/20"
                aria-label="Done"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>

            {activeTool === 'cut' && (
              <div className="flex items-center gap-2">
                {[15, 30, 60].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => setDuration(sec)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      duration === sec
                        ? 'bg-[#FF2E63] text-white'
                        : 'bg-white/5 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'text' && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <button
                    onClick={addTextLayer}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#A855F7] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Text
                  </button>
                  {selectedLayer && (
                    <>
                      <button
                        onClick={() => setEditingLayerId(selectedLayer.id)}
                        className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-medium"
                      >
                        Edit Text
                      </button>
                      <button
                        onClick={() => deleteLayer(selectedLayer.id)}
                        className="p-1.5 rounded-xl bg-red-500/20 text-red-400 ml-auto"
                        aria-label="Delete text"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>

                {selectedLayer && (
                  <>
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
                            selectedLayer.bgColor === bg ? 'border-[#A855F7]' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: bg === 'transparent' ? '#222' : bg }}
                        >
                          {bg === 'transparent' ? 'No BG' : 'BG'}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-white/60">
                      <span>Size</span>
                      <input
                        type="range"
                        min={12}
                        max={44}
                        value={selectedLayer.fontSize}
                        onChange={(e) => updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })}
                        className="flex-1 accent-[#A855F7]"
                      />
                      <span className="w-7 text-right">{selectedLayer.fontSize}</span>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTool === 'media' && (
              <div className="flex gap-2">
                <button
                  onClick={() => coverInputRef.current?.click()}
                  className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center justify-center gap-1.5"
                >
                  <ImageIcon className="w-4 h-4 text-[#FF2E63]" /> Replace / Add Image
                </button>
              </div>
            )}

            {activeTool === 'filters' && (
              <div className="flex items-center gap-2 overflow-x-auto">
                {(['none', 'warm', 'vintage', 'bw', 'vivid'] as FilterPreset[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium capitalize shrink-0 ${
                      filter === f ? 'bg-[#A855F7] text-white' : 'bg-white/5 text-white/70'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'audio' && (
              <button
                onClick={() => audioInputRef.current?.click()}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Music className="w-4 h-4 text-[#3B82F6]" />
                {audioName ? `Change Audio (${audioName})` : 'Select Audio File'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Toolbar matching BottomNav.tsx pill geometry */}
      <div
        className="px-4 pt-0 -mb-1 shrink-0"
        style={{ paddingBottom: 'max(0px, calc(env(safe-area-inset-bottom, 0px) - 14px))' }}
      >
        <div className="max-w-md mx-auto w-full grid grid-cols-5 gap-1 px-2 py-2 border border-white/10 bg-[#141418]/95 backdrop-blur-xl shadow-lg rounded-t-none rounded-b-[38px] overflow-hidden">
          {[
            { id: 'cut', label: 'Cut', icon: Scissors },
            { id: 'text', label: 'Text', icon: Type },
            { id: 'media', label: 'Media', icon: ImageIcon },
            { id: 'filters', label: 'Filters', icon: Sparkles },
            { id: 'audio', label: 'Audio', icon: Sliders },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTool === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTool(active ? null : (item.id as ActiveTool))}
                className={`flex flex-col items-center justify-center gap-1 py-1 rounded-2xl transition-colors ${
                  active ? 'text-[#A855F7]' : 'text-white/60 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
