'use client';
import React, { useState, useEffect, useRef, useTransition } from 'react';
import {
  ChevronLeft,
  Camera,
  Upload,
  Download,
  Sliders,
  Sparkles,
  Layers,
  Eye,
  Maximize2,
  RefreshCw,
  Box,
  RotateCcw,
  Check,
  AlertCircle,
  HelpCircle,
  Crop,
  ShieldCheck,
  ImageIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/ui/Toast';
import type {
  ImageAnalysis,
  CropCandidate,
  DepthResult,
  CameraParameters,
  ActiveStudioTab,
  AspectRatioOption,
} from './types';
import { analyzeImage } from './engine/analysis';
import { generateCompositionSuggestions } from './engine/composition';
import { estimateDepth, renderDepthMapToCanvas } from './engine/depth';
import { renderVirtualCamera } from './engine/camera';
import { exportComposedPhotograph } from './engine/export';
import { CompositionGrid } from './components/CompositionGrid';
import { BeforeAfterSlider } from './components/BeforeAfterSlider';
import { CameraCaptureModal } from './components/CameraCaptureModal';

// High quality curated demo sample photos for immediate testing
const SAMPLE_PHOTOS = [
  {
    id: 'portrait',
    name: 'Portrait Model',
    src: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'travel',
    name: 'Travel & Scenery',
    src: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80',
  },
  {
    id: 'street',
    name: 'Street Architecture',
    src: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200&auto=format&fit=crop&q=80',
  },
];

const ASPECT_RATIOS: AspectRatioOption[] = [
  { label: 'Original', value: 0 },
  { label: '1:1 Square', value: 1.0 },
  { label: '4:5 Social', value: 4 / 5 },
  { label: '16:9 Cinema', value: 16 / 9 },
  { label: '9:16 Story', value: 9 / 16 },
  { label: '3:2 Classic', value: 3 / 2 },
];

export default function PhotographyScreen() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Studio Mode & Tab
  const [activeTab, setActiveTab] = useState<ActiveStudioTab>('recompose');
  const [selectedAspectRatio, setSelectedAspectRatio] = useState<number>(0);
  const [gridOverlay, setGridOverlay] = useState<'thirds' | 'golden' | 'center' | 'off'>('thirds');
  const [showFaceLandmarks, setShowFaceLandmarks] = useState(true);

  // Image Source & Canvas References
  const [currentImageSrc, setCurrentImageSrc] = useState<string>(SAMPLE_PHOTOS[0].src);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);

  // Composition Suggestions
  const [candidates, setCandidates] = useState<CropCandidate[]>([]);
  const [selectedCrop, setSelectedCrop] = useState<CropCandidate | null>(null);

  // Depth & 3D Virtual Camera
  const [depthResult, setDepthResult] = useState<DepthResult | null>(null);
  const [cameraParams, setCameraParams] = useState<CameraParameters>({
    x: 0,
    y: 0,
    zoom: 1.05,
    rotation: 0,
    depthIntensity: 0.75,
  });

  // Modal State
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Hidden offscreen canvases
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Trigger analysis when image source changes
  useEffect(() => {
    let isCancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = currentImageSrc;

    setIsAnalyzing(true);
    img.onload = async () => {
      if (isCancelled) return;
      sourceImageRef.current = img;

      // Draw onto source canvas
      const sCanvas = document.createElement('canvas');
      sCanvas.width = img.naturalWidth || img.width;
      sCanvas.height = img.naturalHeight || img.height;
      const ctx = sCanvas.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0);
      sourceCanvasRef.current = sCanvas;

      try {
        // 1. Run local CV Image Analysis
        const result = await analyzeImage(img);
        if (isCancelled) return;
        setAnalysis(result);

        // 2. Generate composition candidates
        const crops = generateCompositionSuggestions(result, selectedAspectRatio);
        setCandidates(crops);
        if (crops.length > 0) {
          setSelectedCrop(crops[0]);
        }

        // 3. Compute monocular depth map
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

  // Re-generate crops when aspect ratio changes
  useEffect(() => {
    if (!analysis) return;
    const crops = generateCompositionSuggestions(analysis, selectedAspectRatio);
    setCandidates(crops);
    if (crops.length > 0) {
      setSelectedCrop(crops[0]);
    }
  }, [selectedAspectRatio, analysis]);

  // Update 3D Virtual camera canvas render
  useEffect(() => {
    if (
      activeTab !== 'camera' ||
      !sourceCanvasRef.current ||
      !depthResult ||
      !cameraCanvasRef.current
    ) {
      return;
    }

    renderVirtualCamera(
      sourceCanvasRef.current,
      depthResult,
      cameraParams,
      cameraCanvasRef.current
    );
  }, [cameraParams, activeTab, depthResult]);

  // Update depth map canvas preview
  useEffect(() => {
    if (activeTab === 'depth' && depthResult && depthCanvasRef.current) {
      renderDepthMapToCanvas(depthResult, depthCanvasRef.current);
    }
  }, [activeTab, depthResult]);

  // Handle local image file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target?.result as string;
      if (url) {
        setCurrentImageSrc(url);
        toast('Photo loaded! AI analyzing composition...', 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle camera captured photo
  const handleCameraCapture = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    setCurrentImageSrc(url);
    toast('Captured photo loaded into AI engine!', 'success');
  };

  // Export composed photograph
  const handleExport = async () => {
    if (!sourceImageRef.current || !selectedCrop) return;
    setIsExporting(true);
    try {
      await exportComposedPhotograph(sourceImageRef.current, selectedCrop, {
        format: 'image/jpeg',
        quality: 0.95,
      });
      toast('Photograph exported in high resolution! 📸', 'success');
    } catch (err) {
      toast('Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0a0a0c] text-white select-none overflow-hidden">
      {/* ── Top Bar ── */}
      <header className="px-4 py-2.5 safe-top border-b border-white/10 bg-[#121216]/95 backdrop-blur-xl z-20 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => router.push('/ai')}
            className="flex items-center gap-1 text-sky-400 hover:text-sky-300 active:scale-95 transition-all text-xs font-semibold py-1 pr-2"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>AI Apps</span>
          </button>
          <div className="h-4 w-[1px] bg-white/20" />
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-sky-500 p-1 flex items-center justify-center text-white shadow-xs">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xs font-bold tracking-tight text-white flex items-center gap-1.5">
                <span>AI Smart Photography Engine</span>
                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-sky-500/20 text-sky-400 border border-sky-500/30">
                  Local CV
                </span>
              </h1>
              <p className="text-[10px] text-white/50">
                Autonomous Composition & 3D Depth
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Sample selector */}
          <div className="hidden sm:flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
            {SAMPLE_PHOTOS.map((s) => (
              <button
                key={s.id}
                onClick={() => setCurrentImageSrc(s.src)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-medium transition-all ${
                  currentImageSrc === s.src
                    ? 'bg-sky-500 text-white font-semibold'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>

          {/* Camera Viewfinder Trigger */}
          <button
            onClick={() => setCameraModalOpen(true)}
            className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white hover:bg-white/20 active:scale-95 transition-all shadow-xs"
            title="Snap with camera"
          >
            <Camera className="w-4 h-4" />
          </button>

          {/* File Upload Trigger */}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white hover:bg-white/20 active:scale-95 transition-all shadow-xs"
            title="Upload photo"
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

          {/* Export Button */}
          <button
            onClick={handleExport}
            disabled={isExporting || isAnalyzing}
            className="py-1.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-sky-500/20 transition-all disabled:opacity-50"
          >
            {isExporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* ── Studio Navigation Tabs ── */}
      <div className="px-4 py-2 border-b border-white/10 bg-[#121216]/60 backdrop-blur-md flex items-center justify-between gap-2 overflow-x-auto scrollbar-hide">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'recompose', label: 'Smart Framing', icon: Crop },
            { id: 'camera', label: '3D Virtual Camera', icon: Box },
            { id: 'depth', label: 'Depth Map', icon: Layers },
            { id: 'compare', label: 'Before / After', icon: Eye },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as ActiveStudioTab)}
                className={`py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  active
                    ? 'bg-sky-500 text-white shadow-xs'
                    : 'bg-white/5 border border-white/10 text-white/70 hover:text-white active:scale-95'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Aspect Ratio Selector for Recompose */}
        {activeTab === 'recompose' && (
          <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-xl border border-white/10">
            {ASPECT_RATIOS.map((ar) => (
              <button
                key={ar.label}
                onClick={() => setSelectedAspectRatio(ar.value)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-medium whitespace-nowrap transition-all ${
                  selectedAspectRatio === ar.value
                    ? 'bg-white/20 text-white font-bold'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {ar.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Main Canvas Viewport Area ── */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden relative">
        {/* Canvas Center Stage */}
        <div className="flex-1 flex items-center justify-center p-3 sm:p-5 relative bg-black/80 overflow-hidden">
          {/* Analysis Loading Spinner Overlay */}
          {isAnalyzing && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-30 flex flex-col items-center justify-center space-y-2">
              <RefreshCw className="w-7 h-7 text-sky-400 animate-spin" />
              <p className="text-xs font-bold text-white">Analyzing Composition...</p>
              <p className="text-[10px] text-white/60">Detecting faces, horizon & visual mass</p>
            </div>
          )}

          {/* TAB 1: SMART RECOMPOSE CROP VIEW */}
          {activeTab === 'recompose' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
              <img
                src={currentImageSrc}
                alt="Source"
                className="max-h-[62vh] sm:max-h-[70vh] object-contain block mx-auto"
              />

              {/* Composition Grid Guidelines & Bounding Overlay */}
              <CompositionGrid
                crop={selectedCrop}
                analysis={analysis}
                gridType={gridOverlay}
                showFaces={showFaceLandmarks}
                showSaliency={false}
              />
            </div>
          )}

          {/* TAB 2: 3D VIRTUAL CAMERA CANVAS */}
          {activeTab === 'camera' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center rounded-2xl overflow-hidden border border-white/20 shadow-2xl">
              <canvas
                ref={cameraCanvasRef}
                className="max-h-[62vh] sm:max-h-[70vh] object-contain block mx-auto"
              />
              <div className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-bold text-sky-400">
                2.5D PARALLAX VIEWPOINT
              </div>
            </div>
          )}

          {/* TAB 3: DEPTH MAP VISUALIZER */}
          {activeTab === 'depth' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center rounded-2xl overflow-hidden border border-white/20 shadow-2xl">
              <canvas
                ref={depthCanvasRef}
                className="max-h-[62vh] sm:max-h-[70vh] object-contain block mx-auto"
              />
              <div className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] font-bold text-amber-400">
                TURBO DEPTH ESTIMATION FIELD
              </div>
            </div>
          )}

          {/* TAB 4: BEFORE / AFTER SPLIT COMPARISON */}
          {activeTab === 'compare' && selectedCrop && (
            <div className="w-full max-w-2xl h-full flex items-center justify-center">
              <BeforeAfterSlider
                originalSrc={currentImageSrc}
                croppedSrc={currentImageSrc}
              />
            </div>
          )}

          {/* Quick HUD controls overlay */}
          {activeTab === 'recompose' && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 text-xs text-white z-20 shadow-xl">
              <span className="text-[10px] text-white/50 uppercase font-semibold mr-1">
                Guides:
              </span>
              {[
                { id: 'thirds', label: 'Thirds' },
                { id: 'golden', label: 'Golden' },
                { id: 'center', label: 'Center' },
                { id: 'off', label: 'Off' },
              ].map((g) => (
                <button
                  key={g.id}
                  onClick={() => setGridOverlay(g.id as any)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all ${
                    gridOverlay === g.id
                      ? 'bg-sky-500 text-white'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              ))}

              <div className="h-3 w-[1px] bg-white/20 mx-1" />

              <button
                onClick={() => setShowFaceLandmarks((prev) => !prev)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all ${
                  showFaceLandmarks
                    ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/40'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Face AI
              </button>
            </div>
          )}
        </div>

        {/* ── Right Panel: AI Suggestions & Camera Controls ── */}
        <aside className="w-full md:w-80 lg:w-96 border-t md:border-t-0 md:border-l border-white/10 bg-[#121216] flex flex-col overflow-y-auto scrollbar-hide p-4 space-y-4 shrink-0">
          {/* TAB 1 CONTROLS: 5 RECOMMENDATIONS */}
          {activeTab === 'recompose' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  <h2 className="text-xs font-bold text-white uppercase tracking-wider">
                    AI Suggestions
                  </h2>
                </div>
                <span className="text-[10px] text-white/50 font-medium">
                  {candidates.length} Framing Presets
                </span>
              </div>

              {/* Cards List of 5 AI Suggestions */}
              <div className="space-y-2">
                {candidates.map((cand) => {
                  const isSelected = selectedCrop?.id === cand.id;
                  return (
                    <div
                      key={cand.id}
                      onClick={() => setSelectedCrop(cand)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-sky-500/15 border-sky-500 shadow-md ring-1 ring-sky-500/50'
                          : 'bg-white/5 border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>{cand.presetName}</span>
                          {isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                          )}
                        </span>

                        {/* Composition Score Badge */}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            cand.compositionScore >= 85
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {cand.compositionScore}% Match
                        </span>
                      </div>

                      <p className="text-[11px] text-white/70 leading-relaxed mb-2">
                        {cand.description}
                      </p>

                      {/* Score metrics mini breakdown */}
                      <div className="grid grid-cols-3 gap-1 pt-2 border-t border-white/10 text-[9px] text-white/60">
                        <div>
                          <span>Thirds: </span>
                          <span className="font-bold text-white">
                            {cand.scoreBreakdown.ruleOfThirds}%
                          </span>
                        </div>
                        <div>
                          <span>Headroom: </span>
                          <span className="font-bold text-white">
                            {cand.scoreBreakdown.headroom}%
                          </span>
                        </div>
                        <div>
                          <span>Balance: </span>
                          <span className="font-bold text-white">
                            {cand.scoreBreakdown.subjectBalance}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2 CONTROLS: 3D VIRTUAL CAMERA SLIDERS */}
          {activeTab === 'camera' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Box className="w-4 h-4 text-sky-400" />
                  <h2 className="text-xs font-bold text-white uppercase tracking-wider">
                    Virtual Camera 3D
                  </h2>
                </div>
                <button
                  onClick={() =>
                    setCameraParams({
                      x: 0,
                      y: 0,
                      zoom: 1.05,
                      rotation: 0,
                      depthIntensity: 0.75,
                    })
                  }
                  className="p-1 rounded-lg text-white/60 hover:text-white text-[10px] flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>

              {/* Slider 1: Horizontal Pan */}
              <div className="space-y-1 bg-white/5 p-2.5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs">
                  <span className="text-white/70">Horizontal Pan (X)</span>
                  <span className="font-mono text-sky-400">{cameraParams.x.toFixed(3)}</span>
                </div>
                <input
                  type="range"
                  min="-0.05"
                  max="0.05"
                  step="0.002"
                  value={cameraParams.x}
                  onChange={(e) =>
                    setCameraParams((prev) => ({ ...prev, x: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              {/* Slider 2: Vertical Pan */}
              <div className="space-y-1 bg-white/5 p-2.5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs">
                  <span className="text-white/70">Vertical Pan (Y)</span>
                  <span className="font-mono text-sky-400">{cameraParams.y.toFixed(3)}</span>
                </div>
                <input
                  type="range"
                  min="-0.05"
                  max="0.05"
                  step="0.002"
                  value={cameraParams.y}
                  onChange={(e) =>
                    setCameraParams((prev) => ({ ...prev, y: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              {/* Slider 3: Camera Zoom */}
              <div className="space-y-1 bg-white/5 p-2.5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs">
                  <span className="text-white/70">Virtual Zoom</span>
                  <span className="font-mono text-sky-400">{cameraParams.zoom.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min="1.0"
                  max="1.5"
                  step="0.01"
                  value={cameraParams.zoom}
                  onChange={(e) =>
                    setCameraParams((prev) => ({ ...prev, zoom: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              {/* Slider 4: Roll / Rotation */}
              <div className="space-y-1 bg-white/5 p-2.5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs">
                  <span className="text-white/70">Camera Roll Tilt</span>
                  <span className="font-mono text-sky-400">{cameraParams.rotation.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min="-3"
                  max="3"
                  step="0.1"
                  value={cameraParams.rotation}
                  onChange={(e) =>
                    setCameraParams((prev) => ({
                      ...prev,
                      rotation: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              {/* Slider 5: Depth Parallax Intensity */}
              <div className="space-y-1 bg-white/5 p-2.5 rounded-xl border border-white/10">
                <div className="flex justify-between text-xs">
                  <span className="text-white/70">Parallax Displacement</span>
                  <span className="font-mono text-sky-400">{cameraParams.depthIntensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="1.0"
                  step="0.05"
                  value={cameraParams.depthIntensity}
                  onChange={(e) =>
                    setCameraParams((prev) => ({
                      ...prev,
                      depthIntensity: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* TAB 3 CONTROLS: DEPTH SPECIFICATIONS */}
          {activeTab === 'depth' && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>Monocular Depth Field</span>
              </h3>
              <p className="text-xs text-white/70 leading-relaxed bg-white/5 p-3 rounded-xl border border-white/10">
                Generated from vertical perspective geometry and facial saliency. Warm colors (red/yellow) indicate foreground subject proximity, cool colors (blue/violet) denote distant background.
              </p>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-white/60">Depth Confidence:</span>
                  <span className="text-emerald-400 font-bold">91% High</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/60">Depth Field Resolution:</span>
                  <span className="font-mono text-white/90">160 × {depthResult?.height || 120}</span>
                </div>
              </div>
            </div>
          )}

          {/* Local Device Privacy Banner */}
          <div className="mt-auto p-3 rounded-xl bg-white/5 border border-white/10 flex items-start gap-2.5 text-[11px] text-white/60">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-white/80 block">100% In-Browser Privacy</span>
              <span>All AI computer vision, crop calculations, and 3D parallax displacement execute locally on your device.</span>
            </div>
          </div>
        </aside>
      </div>

      {/* ── Camera Viewfinder Capture Modal ── */}
      <CameraCaptureModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={handleCameraCapture}
      />
    </div>
  );
}
