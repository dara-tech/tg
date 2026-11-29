'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Zap,
  ZapOff,
  SlidersHorizontal,
  Sparkles,
  Layers,
  Box,
  Image as ImageIcon,
  Download,
  Upload,
  RefreshCw,
  RotateCcw,
  Camera,
  SwitchCamera,
  Grid3X3,
  Check,
  Eye,
  Sliders,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/ui/Toast';
import type {
  ImageAnalysis,
  CropCandidate,
  DepthResult,
  CameraParameters,
} from './types';
import { analyzeImage } from './engine/analysis';
import { generateCompositionSuggestions } from './engine/composition';
import { estimateDepth, renderDepthMapToCanvas } from './engine/depth';
import { renderVirtualCamera } from './engine/camera';
import { exportComposedPhotograph } from './engine/export';
import { CompositionGrid } from './components/CompositionGrid';
import { BeforeAfterSlider } from './components/BeforeAfterSlider';

// Curated high-res sample photos
const SAMPLE_PHOTOS = [
  {
    id: 'portrait',
    label: 'Portrait',
    src: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'travel',
    label: 'Travel',
    src: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'street',
    label: 'Street',
    src: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200&auto=format&fit=crop&q=80',
  },
];

type CameraMode = 'PHOTO' | 'AI_RECOMPOSE' | '3D_CAMERA' | 'DEPTH';

export default function PhotographyScreen() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // iPhone Camera State
  const [cameraMode, setCameraMode] = useState<CameraMode>('AI_RECOMPOSE');
  const [isLiveCamera, setIsLiveCamera] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [flashOn, setFlashOn] = useState(false);
  const [showProDrawer, setShowProDrawer] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number>(0); // 0 = native, 1 = 1:1, 4/3 = 4:3, 16/9 = 16:9
  const [gridOverlay, setGridOverlay] = useState<'thirds' | 'golden' | 'center' | 'off'>('thirds');
  const [showFaceBoxes, setShowFaceBoxes] = useState(true);

  // Image & CV Engine State
  const [currentImageSrc, setCurrentImageSrc] = useState<string>(SAMPLE_PHOTOS[0].src);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [candidates, setCandidates] = useState<CropCandidate[]>([]);
  const [selectedCropIndex, setSelectedCropIndex] = useState<number>(0);
  const [depthResult, setDepthResult] = useState<DepthResult | null>(null);

  // 3D Virtual Camera Parameters (Apple-style dial/parallax)
  const [virtualPanX, setVirtualPanX] = useState<number>(0);
  const [virtualPanY, setVirtualPanY] = useState<number>(0);
  const [virtualZoom, setVirtualZoom] = useState<number>(1.08);
  const [virtualTilt, setVirtualTilt] = useState<number>(0);
  const [depthIntensity, setDepthIntensity] = useState<number>(0.85);

  // Quick compare split view toggle
  const [showCompare, setShowCompare] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Canvases
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Stream cleanup
  const streamRef = useRef<MediaStream | null>(null);

  const selectedCrop = candidates[selectedCropIndex] || null;

  // 1. Load image and run local AI analysis
  useEffect(() => {
    let isCancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = currentImageSrc;

    setIsAnalyzing(true);
    img.onload = async () => {
      if (isCancelled) return;
      sourceImageRef.current = img;

      const sCanvas = document.createElement('canvas');
      sCanvas.width = img.naturalWidth || img.width;
      sCanvas.height = img.naturalHeight || img.height;
      const ctx = sCanvas.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0);
      sourceCanvasRef.current = sCanvas;

      try {
        const result = await analyzeImage(img);
        if (isCancelled) return;
        setAnalysis(result);

        const crops = generateCompositionSuggestions(result, aspectRatio);
        setCandidates(crops);
        setSelectedCropIndex(0);

        const depth = estimateDepth(sCanvas, result);
        setDepthResult(depth);

        if (depthCanvasRef.current) {
          renderDepthMapToCanvas(depth, depthCanvasRef.current);
        }
        setIsAnalyzing(false);
      } catch (err) {
        console.error('Analysis error:', err);
        setIsAnalyzing(false);
      }
    };

    return () => {
      isCancelled = true;
    };
  }, [currentImageSrc]);

  // Recalculate crops on aspect ratio change
  useEffect(() => {
    if (!analysis) return;
    const crops = generateCompositionSuggestions(analysis, aspectRatio);
    setCandidates(crops);
    setSelectedCropIndex(0);
  }, [aspectRatio, analysis]);

  // Render 3D Virtual camera canvas
  useEffect(() => {
    if (
      cameraMode !== '3D_CAMERA' ||
      !sourceCanvasRef.current ||
      !depthResult ||
      !cameraCanvasRef.current
    ) {
      return;
    }

    renderVirtualCamera(
      sourceCanvasRef.current,
      depthResult,
      {
        x: virtualPanX,
        y: virtualPanY,
        zoom: virtualZoom,
        rotation: virtualTilt,
        depthIntensity,
      },
      cameraCanvasRef.current
    );
  }, [cameraMode, virtualPanX, virtualPanY, virtualZoom, virtualTilt, depthIntensity, depthResult]);

  // Render depth canvas
  useEffect(() => {
    if (cameraMode === 'DEPTH' && depthResult && depthCanvasRef.current) {
      renderDepthMapToCanvas(depthResult, depthCanvasRef.current);
    }
  }, [cameraMode, depthResult]);

  // Handle live device camera
  useEffect(() => {
    if (!isLiveCamera) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    async function initCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        toast('Camera unavailable. Using library mode.', 'error');
        setIsLiveCamera(false);
      }
    }

    initCamera();

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isLiveCamera, facingMode]);

  // Shutter action
  const handleShutter = () => {
    if (isLiveCamera && videoRef.current) {
      const v = videoRef.current;
      const c = document.createElement('canvas');
      c.width = v.videoWidth || 1280;
      c.height = v.videoHeight || 720;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(v, 0, 0);
        const snapUrl = c.toDataURL('image/jpeg', 0.95);
        setCurrentImageSrc(snapUrl);
        setIsLiveCamera(false);
        toast('Captured! AI recomposing photograph...', 'success');
      }
      return;
    }

    // If already on photograph, trigger quick high-res export
    handleExport();
  };

  const handleExport = async () => {
    if (!sourceImageRef.current || !selectedCrop) return;
    setIsExporting(true);
    try {
      await exportComposedPhotograph(sourceImageRef.current, selectedCrop, {
        format: 'image/jpeg',
        quality: 0.98,
      });
      toast('Saved to Camera Roll in Full Resolution! ✨', 'success');
    } catch {
      toast('Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target?.result as string;
      if (url) {
        setIsLiveCamera(false);
        setCurrentImageSrc(url);
        toast('Photo loaded! AI analyzing composition...', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-black text-white select-none overflow-hidden font-sans">
      {/* ── Top Bar (iPhone Pro Camera Style) ── */}
      <header className="px-4 py-2 safe-top z-30 flex items-center justify-between text-white bg-black">
        <button
          onClick={() => router.push('/ai')}
          className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:text-white active:scale-90 transition-transform -ml-2"
          aria-label="Back"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* Center Pro Controls Icon Bar */}
        <div className="flex items-center gap-5">
          {/* Flash */}
          <button
            onClick={() => setFlashOn((p) => !p)}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
              flashOn ? 'text-[#ffd60a]' : 'text-white/70 hover:text-white'
            }`}
            title="Flash"
          >
            {flashOn ? <Zap className="w-5 h-5 fill-current" /> : <ZapOff className="w-5 h-5" />}
          </button>

          {/* Toggle Pro Drawer (Chevron Up/Down) */}
          <button
            onClick={() => setShowProDrawer((p) => !p)}
            className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/90 hover:bg-white/20 active:scale-95 transition-all"
            title="Pro Settings"
          >
            {showProDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {/* Live / Camera Mode Toggle */}
          <button
            onClick={() => setIsLiveCamera((p) => !p)}
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wider transition-colors ${
              isLiveCamera
                ? 'bg-[#ffd60a] text-black shadow-xs'
                : 'bg-white/15 text-white/80 hover:text-white'
            }`}
          >
            LIVE
          </button>

          {/* AI Composition Score Indicator */}
          {selectedCrop && (
            <div className="px-2 py-0.5 rounded-full bg-white/15 border border-white/20 flex items-center gap-1 text-[11px] font-mono font-bold text-[#ffd60a]">
              <Sparkles className="w-3 h-3 text-[#ffd60a]" />
              <span>{selectedCrop.compositionScore}%</span>
            </div>
          )}
        </div>

        {/* Right Action: Upload / Pick */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white/80 hover:text-white active:scale-90 transition-transform -mr-1"
          title="Import Photo"
        >
          <Upload className="w-4 h-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileUpload}
        />
      </header>

      {/* ── Slide-Down Pro Camera Controls Drawer (All Icons, No Clutter) ── */}
      {showProDrawer && (
        <div className="px-4 py-2 bg-[#121214] border-b border-white/10 flex items-center justify-around text-xs animate-in slide-in-from-top-2 duration-150 z-20">
          {/* Aspect Ratio Selector */}
          <div className="flex items-center gap-1.5 bg-black/60 p-1 rounded-xl border border-white/10">
            {[
              { label: 'ORIG', val: 0 },
              { label: '4:3', val: 4 / 3 },
              { label: '1:1', val: 1 },
              { label: '16:9', val: 16 / 9 },
            ].map((r) => (
              <button
                key={r.label}
                onClick={() => setAspectRatio(r.val)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold font-mono transition-all ${
                  aspectRatio === r.val
                    ? 'bg-[#ffd60a] text-black shadow-xs'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Grid Toggle */}
          <div className="flex items-center gap-1 bg-black/60 p-1 rounded-xl border border-white/10">
            {[
              { id: 'thirds', label: '# 3rds' },
              { id: 'golden', label: 'ϕ Gold' },
              { id: 'off', label: 'OFF' },
            ].map((g) => (
              <button
                key={g.id}
                onClick={() => setGridOverlay(g.id as any)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold font-mono transition-all ${
                  gridOverlay === g.id
                    ? 'bg-white text-black'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {/* Sample quick switcher */}
          <div className="flex items-center gap-1 bg-black/60 p-1 rounded-xl border border-white/10">
            {SAMPLE_PHOTOS.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => {
                  setIsLiveCamera(false);
                  setCurrentImageSrc(s.src);
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${
                  currentImageSrc === s.src
                    ? 'bg-white/30 text-white'
                    : 'text-white/50 hover:text-white'
                }`}
              >
                P{idx + 1}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Main Viewfinder Stage (Immersive Full Frame) ── */}
      <main className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden px-2">
        {/* Loading Spinner */}
        {isAnalyzing && (
          <div className="absolute inset-0 bg-black/50 backdrop-blur-xs z-30 flex items-center justify-center">
            <div className="w-9 h-9 rounded-full border-2 border-white/20 border-t-[#ffd60a] animate-spin" />
          </div>
        )}

        {/* Viewport Frame */}
        <div className="relative w-full h-full max-h-[72vh] flex items-center justify-center overflow-hidden rounded-2xl bg-black">
          {/* A: LIVE CAMERA FEED */}
          {isLiveCamera && (
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover rounded-2xl"
              />
              {/* Rule of Thirds camera grid */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-[33.33%] left-0 right-0 h-[0.5px] bg-white/30" />
                <div className="absolute top-[66.66%] left-0 right-0 h-[0.5px] bg-white/30" />
                <div className="absolute left-[33.33%] top-0 bottom-0 w-[0.5px] bg-white/30" />
                <div className="absolute left-[66.66%] top-0 bottom-0 w-[0.5px] bg-white/30" />
                {/* Yellow autofocus target box */}
                <div className="absolute top-1/2 left-1/2 w-14 h-14 border border-[#ffd60a] -translate-x-1/2 -translate-y-1/2 opacity-80" />
              </div>
            </div>
          )}

          {/* B: AI RECOMPOSE (PRO FRAMING OVERLAY) */}
          {!isLiveCamera && cameraMode === 'AI_RECOMPOSE' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center">
              <img
                src={currentImageSrc}
                alt="Framed Scene"
                className="max-h-[68vh] object-contain block mx-auto rounded-xl"
              />

              {/* Composition Grid Guidelines */}
              <CompositionGrid
                crop={selectedCrop}
                analysis={analysis}
                gridType={gridOverlay}
                showFaces={showFaceBoxes}
                showSaliency={false}
              />

              {/* Minimal floating yellow focus indicator on primary face */}
              {analysis && analysis.faces[0] && (
                <div
                  className="absolute border border-[#ffd60a] pointer-events-none transition-all duration-300"
                  style={{
                    left: `${analysis.faces[0].bounds.x * 100}%`,
                    top: `${analysis.faces[0].bounds.y * 100}%`,
                    width: `${analysis.faces[0].bounds.width * 100}%`,
                    height: `${analysis.faces[0].bounds.height * 100}%`,
                  }}
                >
                  <div className="absolute -top-1 -right-1 w-2 h-2 border-t-2 border-r-2 border-[#ffd60a]" />
                  <div className="absolute -bottom-1 -left-1 w-2 h-2 border-b-2 border-l-2 border-[#ffd60a]" />
                </div>
              )}
            </div>
          )}

          {/* C: 3D VIRTUAL CAMERA PARALLAX CANVAS */}
          {!isLiveCamera && cameraMode === '3D_CAMERA' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center">
              <canvas
                ref={cameraCanvasRef}
                className="max-h-[68vh] object-contain block mx-auto rounded-xl shadow-2xl"
              />
            </div>
          )}

          {/* D: DEPTH MAP HEATMAP */}
          {!isLiveCamera && cameraMode === 'DEPTH' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center">
              <canvas
                ref={depthCanvasRef}
                className="max-h-[68vh] object-contain block mx-auto rounded-xl shadow-2xl"
              />
            </div>
          )}

          {/* E: BEFORE / AFTER SPLIT VIEW */}
          {!isLiveCamera && cameraMode === 'PHOTO' && (
            <div className="w-full h-full flex items-center justify-center">
              <img
                src={currentImageSrc}
                alt="Clean View"
                className="max-h-[68vh] object-contain block mx-auto rounded-xl"
              />
            </div>
          )}
        </div>
      </main>

      {/* ── AI Recommendation Minimal Strip (Pro Icon & Score Pills, Not Bulky Cards) ── */}
      {cameraMode === 'AI_RECOMPOSE' && !isLiveCamera && candidates.length > 0 && (
        <div className="px-4 py-1.5 flex items-center justify-center gap-2 overflow-x-auto scrollbar-hide z-20 bg-black">
          {candidates.map((c, idx) => {
            const isSel = selectedCropIndex === idx;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedCropIndex(idx)}
                className={`py-1.5 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap ${
                  isSel
                    ? 'bg-[#ffd60a] text-black font-bold shadow-md'
                    : 'bg-white/10 text-white/70 hover:text-white border border-white/10'
                }`}
              >
                <span>{c.presetName}</span>
                <span className={`text-[10px] font-mono ${isSel ? 'text-black/80' : 'text-[#ffd60a]'}`}>
                  {c.compositionScore}%
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* ── 3D Camera Virtual Dial (When in 3D Mode) ── */}
      {cameraMode === '3D_CAMERA' && !isLiveCamera && (
        <div className="px-6 py-2 flex items-center justify-between gap-4 z-20 bg-black max-w-md mx-auto w-full">
          {/* Pan X/Y */}
          <div className="flex-1 flex flex-col items-center">
            <span className="text-[9px] font-mono text-white/50 uppercase">Pan (X)</span>
            <input
              type="range"
              min="-0.05"
              max="0.05"
              step="0.002"
              value={virtualPanX}
              onChange={(e) => setVirtualPanX(parseFloat(e.target.value))}
              className="w-full accent-[#ffd60a] cursor-pointer"
            />
          </div>

          {/* Zoom */}
          <div className="flex-1 flex flex-col items-center">
            <span className="text-[9px] font-mono text-white/50 uppercase">Zoom</span>
            <input
              type="range"
              min="1.0"
              max="1.4"
              step="0.01"
              value={virtualZoom}
              onChange={(e) => setVirtualZoom(parseFloat(e.target.value))}
              className="w-full accent-[#ffd60a] cursor-pointer"
            />
          </div>

          {/* Depth Displacement Intensity */}
          <div className="flex-1 flex flex-col items-center">
            <span className="text-[9px] font-mono text-white/50 uppercase">Depth 3D</span>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={depthIntensity}
              onChange={(e) => setDepthIntensity(parseFloat(e.target.value))}
              className="w-full accent-[#ffd60a] cursor-pointer"
            />
          </div>

          <button
            onClick={() => {
              setVirtualPanX(0);
              setVirtualPanY(0);
              setVirtualZoom(1.08);
              setVirtualTilt(0);
            }}
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
            title="Reset Virtual Camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── Camera Mode Carousel (iPhone Camera Swipe Bar: RECOMPOSE | PHOTO | 3D | DEPTH) ── */}
      <div className="py-1.5 flex items-center justify-center gap-6 text-[12px] font-bold tracking-wider uppercase z-20 bg-black">
        {[
          { id: 'PHOTO', label: 'PHOTO' },
          { id: 'AI_RECOMPOSE', label: 'RECOMPOSE' },
          { id: '3D_CAMERA', label: '3D CAMERA' },
          { id: 'DEPTH', label: 'DEPTH' },
        ].map((m) => {
          const active = cameraMode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setCameraMode(m.id as CameraMode)}
              className={`transition-all ${
                active ? 'text-[#ffd60a] font-extrabold scale-105' : 'text-white/40 hover:text-white/70'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* ── Bottom Pro Shutter & Controls Row (Exact iPhone Camera Geometry) ── */}
      <footer className="px-6 py-4 safe-bottom flex items-center justify-around z-30 bg-black">
        {/* Left: Thumbnail Preview of active image */}
        <button
          onClick={() => {
            const nextIdx = (SAMPLE_PHOTOS.findIndex((s) => s.src === currentImageSrc) + 1) % SAMPLE_PHOTOS.length;
            setCurrentImageSrc(SAMPLE_PHOTOS[nextIdx].src);
          }}
          className="w-12 h-12 rounded-xl overflow-hidden border-2 border-white/40 active:scale-90 transition-transform shadow-md bg-white/10 flex items-center justify-center"
          title="Switch Sample / Roll"
        >
          <img
            src={currentImageSrc}
            alt="Preview"
            className="w-full h-full object-cover"
          />
        </button>

        {/* Center: Iconic iPhone White Shutter Button */}
        <button
          onClick={handleShutter}
          disabled={isExporting}
          className="relative w-18 h-18 rounded-full border-4 border-white p-1 flex items-center justify-center active:scale-90 transition-transform shadow-2xl"
          aria-label="Capture / Export"
        >
          <div className="w-full h-full rounded-full bg-white active:bg-gray-300 transition-colors shadow-inner" />
          {isExporting && (
            <div className="absolute inset-0 flex items-center justify-center">
              <RefreshCw className="w-6 h-6 text-black animate-spin" />
            </div>
          )}
        </button>

        {/* Right: Camera Flip / Export Download Button */}
        <button
          onClick={() => {
            if (isLiveCamera) {
              setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
            } else {
              handleExport();
            }
          }}
          className="w-12 h-12 rounded-full bg-white/15 text-white flex items-center justify-center active:scale-90 transition-transform shadow-md hover:bg-white/25"
          title={isLiveCamera ? 'Flip Camera' : 'Download High Resolution'}
        >
          {isLiveCamera ? (
            <SwitchCamera className="w-5 h-5 text-white" />
          ) : (
            <Download className="w-5 h-5 text-white" />
          )}
        </button>
      </footer>
    </div>
  );
}
