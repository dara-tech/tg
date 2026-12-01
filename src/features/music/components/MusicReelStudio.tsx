'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Download, Image as ImageIcon, Music, Scissors, Type, Upload } from 'lucide-react';
import { toast } from '@/components/ui/Toast';

export function MusicReelStudio({ onClose }: { onClose?: () => void }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [clipDuration, setClipDuration] = useState<15 | 30 | 60>(15);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [textPos, setTextPos] = useState<{ x: number; y: number }>({ x: 8, y: 82 });
  const [dragging, setDragging] = useState(false);
  const [activeTool, setActiveTool] = useState<'text' | 'cut' | null>('text');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAudioPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(file);
    setAudioFile(file);
    setAudioUrl(url);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      setAudioDuration(Math.floor(probe.duration || 0));
      setStartSec(0);
    };
    e.target.value = '';
  };

  const handleExport = async () => {
    if (!imageUrl) {
      toast('Please add a cover image first', 'info');
      return;
    }
    if (!audioUrl || !audioFile) {
      toast('Please select a music file first', 'info');
      return;
    }

    setExporting(true);
    setExportPct(5);

    try {
      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');

      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = imageUrl;
      });

      const audio = new Audio(audioUrl);
      audio.crossOrigin = 'anonymous';
      audio.currentTime = startSec;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      const source = audioCtx.createMediaElementSource(audio);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      source.connect(audioCtx.destination);

      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const targetSecs = Math.min(
        clipDuration,
        Math.max(3, (audioDuration || clipDuration) - startSec)
      );

      const drawFrame = (elapsed: number) => {
        // Cover-fit image
        const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);

        // Bottom gradient overlay
        const grad = ctx.createLinearGradient(0, canvas.height * 0.45, 0, canvas.height);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.82)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Title & Subtitle at dragged position
        const tx = Math.round((textPos.x / 100) * canvas.width);
        const ty = Math.round((textPos.y / 100) * canvas.height);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 38px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText((title || 'Untitled Track').slice(0, 32), tx, ty);

        if (subtitle.trim()) {
          ctx.fillStyle = 'rgba(255,255,255,0.78)';
          ctx.font = '500 24px sans-serif';
          ctx.fillText(subtitle.trim().slice(0, 40), tx, ty + 38);
        }

        // Progress bar
        const pct = Math.min(1, elapsed / targetSecs);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(40, canvas.height - 42, canvas.width - 80, 6);
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(40, canvas.height - 42, (canvas.width - 80) * pct, 6);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(250);
      await audio.play();

      const startedAt = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          const elapsed = (performance.now() - startedAt) / 1000;
          drawFrame(elapsed);
          setExportPct(Math.min(98, Math.round((elapsed / targetSecs) * 95) + 5));
          if (elapsed >= targetSecs || audio.ended) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        tick();
      });

      audio.pause();
      recorder.stop();
      await stopped;
      await audioCtx.close();

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'music-reel').replace(/\s+/g, '_')}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);

      setExportPct(100);
      toast('Music Reel exported!', 'success');
    } catch (err: any) {
      toast(err?.message || 'Export failed on this browser', 'error');
    } finally {
      setExporting(false);
      setExportPct(0);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#0A0A0C] text-white flex flex-col safe-top select-none">
      {/* Top Workspace Bar */}
      <div className="shrink-0 flex items-center justify-between px-4 h-12 border-b border-white/5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center active:scale-95 transition-all"
            aria-label="Close Workspace"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold tracking-tight">Workspace</span>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{exporting ? `${exportPct}%` : 'Export'}</span>
        </button>
      </div>

      {/* Center 9:16 Preview */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden">
        <div
          ref={previewRef}
          onPointerMove={(e) => {
            if (!dragging || !previewRef.current) return;
            const rect = previewRef.current.getBoundingClientRect();
            const x = Math.max(4, Math.min(75, ((e.clientX - rect.left) / rect.width) * 100));
            const y = Math.max(10, Math.min(88, ((e.clientY - rect.top) / rect.height) * 100));
            setTextPos({ x, y });
          }}
          onPointerUp={() => setDragging(false)}
          onPointerLeave={() => setDragging(false)}
          className="relative w-full h-full max-w-md rounded-2xl bg-[#16161B] border border-white/10 overflow-hidden touch-none shadow-2xl"
        >
          <label className="block w-full h-full cursor-pointer">
            {imageUrl ? (
              <img src={imageUrl} alt="Cover" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/40">
                <ImageIcon className="w-8 h-8" />
                <span className="text-[11px] font-medium">Tap to add cover</span>
              </div>
            )}
            <input type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
          </label>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              setDragging(true);
            }}
            style={{ left: `${textPos.x}%`, top: `${textPos.y}%` }}
            className="absolute -translate-y-1/2 cursor-grab active:cursor-grabbing px-2 py-1 rounded-lg border border-dashed border-white/40 bg-black/30 backdrop-blur-xs"
          >
            <p className="text-xs font-bold text-white truncate max-w-[150px]">{title || 'Track Title'}</p>
            {subtitle && <p className="text-[10px] text-white/75 truncate max-w-[150px]">{subtitle}</p>}
          </div>
        </div>
      </div>

      {/* Timeline & Active Tool Drawer */}
      <div className="shrink-0 px-3 pb-2 space-y-2">
        <div className="p-2.5 rounded-2xl bg-[#141418] border border-white/8 space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-white/50 px-1">
            <span>00:{String(startSec).padStart(2, '0')}</span>
            <span>00:{String(clipDuration).padStart(2, '0')}</span>
          </div>

          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10">
            <Type className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span className="text-[11px] text-white/85 truncate">
              Text: {title || 'Tap Text below to edit'}
            </span>
          </div>

          <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-purple-500/12 border border-purple-500/25 cursor-pointer">
            <div className="flex items-center gap-2 min-w-0">
              <Music className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <span className="text-[11px] text-white/85 truncate">
                {audioFile ? audioFile.name : 'Tap to select audio track...'}
              </span>
            </div>
            <span className="text-[10px] font-semibold text-purple-300 shrink-0">Audio</span>
            <input type="file" accept="audio/*" className="hidden" onChange={handleAudioPick} />
          </label>
        </div>

        {activeTool === 'text' && (
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title..."
              className="w-full px-3 py-2 rounded-xl bg-[#18181D] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-purple-400"
            />
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Subtitle..."
              className="w-full px-3 py-2 rounded-xl bg-[#18181D] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-purple-400"
            />
          </div>
        )}

        {activeTool === 'cut' && (
          <div className="p-2.5 rounded-xl bg-[#18181D] border border-white/10 space-y-2">
            {audioDuration > 0 && (
              <input
                type="range"
                min={0}
                max={Math.max(0, audioDuration - 3)}
                value={startSec}
                onChange={(e) => setStartSec(Number(e.target.value))}
                className="w-full accent-purple-500"
              />
            )}
            <div className="grid grid-cols-3 gap-1.5">
              {([15, 30, 60] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setClipDuration(sec)}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    clipDuration === sec
                      ? 'bg-purple-500 text-white'
                      : 'bg-white/5 text-white/60'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Editor Toolbar (matches BottomNav) */}
      <div
        className="shrink-0 w-full px-4 pt-0 -mb-1"
        style={{ paddingBottom: 'max(0px, calc(env(safe-area-inset-bottom, 0px) - 14px))' }}
      >
        <div className="max-w-md mx-auto w-full grid grid-cols-4 gap-1 px-3 py-2 border border-white/10 bg-[#141418]/95 backdrop-blur-xl shadow-lg rounded-t-none rounded-b-[38px] overflow-hidden">
        <button
          type="button"
          onClick={() => setActiveTool((t) => (t === 'cut' ? null : 'cut'))}
          className={`py-1.5 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium transition-colors ${
            activeTool === 'cut' ? 'text-purple-400 bg-white/8' : 'text-white/65 hover:text-white'
          }`}
        >
          <Scissors className="w-4 h-4" />
          <span>Cut</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTool((t) => (t === 'text' ? null : 'text'))}
          className={`py-1.5 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium transition-colors ${
            activeTool === 'text' ? 'text-purple-400 bg-white/8' : 'text-white/65 hover:text-white'
          }`}
        >
          <Type className="w-4 h-4" />
          <span>Text</span>
        </button>

        <label className="py-1.5 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium text-white/65 hover:text-white cursor-pointer">
          <ImageIcon className="w-4 h-4" />
          <span>Media</span>
          <input type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
        </label>

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="py-1.5 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium text-purple-400 hover:text-purple-300"
        >
          <Download className="w-4 h-4" />
          <span>Export</span>
        </button>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
