'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Zap,
  ZapOff,
  SlidersHorizontal,
  Layers,
  Box,
  Image as ImageIcon,
  Download,
  Upload,
  RefreshCw,
  RotateCcw,
  Camera,
  SwitchCamera,
  Eye,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Maximize2,
  Scan,
  Sun,
  Moon,
  Sunset,
  Send,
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
import { exportComposedPhotograph, getComposedPhotographBlob } from './engine/export';
import { CompositionGrid } from './components/CompositionGrid';
import { TelegramShareSheet } from './components/TelegramShareSheet';
import { OpticalZoomSelector } from './components/OpticalZoomSelector';
import { applyHardwareZoom, calculateSensorCrop } from './engine/optical';
import { uploadAndSendMedia } from '@/services/telegram.real';
import type { NormalizedDialog } from '@/store/dialogs.store';
import {
  LIGHTING_PRESETS,
  type LightingMode,
  analyzeFrameLuminance,
  setDeviceTorch,
  applyLightingToCanvas,
} from './engine/lighting';

type CameraMode = 'PHOTO' | 'RECOMPOSE' | '3D_CAMERA' | 'DEPTH';

export default function PhotographyScreen() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // iPhone Pro Camera State: Live Camera active by default!
  const [cameraMode, setCameraMode] = useState<CameraMode>('PHOTO');
  const [isLiveCamera, setIsLiveCamera] = useState<boolean>(true);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('environment');
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState<boolean>(false);
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const [showProDrawer, setShowProDrawer] = useState<boolean>(false);
  const [showDeepAnalysisHUD, setShowDeepAnalysisHUD] = useState<boolean>(true);
  const [aspectRatio, setAspectRatio] = useState<number>(4 / 3); // Default iPhone 4:3
  const [gridOverlay, setGridOverlay] = useState<'thirds' | 'golden' | 'center' | 'off'>('thirds');

  // AI Auto Light & Exposure System: Default to 'off' (Raw Natural 100% True Color)
  const [lightingMode, setLightingMode] = useState<LightingMode>('off');
  const [lightingIntensity, setLightingIntensity] = useState<number>(1.0);
  const [ambientLux, setAmbientLux] = useState<number>(0.5);
  const [isLowLight, setIsLowLight] = useState<boolean>(false);
  const [screenFillLight, setScreenFillLight] = useState<boolean>(false);

  // Flash effect animation
  const [shutterFlashing, setShutterFlashing] = useState<boolean>(false);

  // Tap-to-focus coordinates
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);

  // Active Captured / Loaded Image (NO MOCKUPS: null by default)
  const [capturedImageSrc, setCapturedImageSrc] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [candidates, setCandidates] = useState<CropCandidate[]>([]);
  const [selectedCropIndex, setSelectedCropIndex] = useState<number>(0);
  const [depthResult, setDepthResult] = useState<DepthResult | null>(null);

  // 3D Virtual Camera Parameters
  const [virtualPanX, setVirtualPanX] = useState<number>(0);
  const [virtualPanY, setVirtualPanY] = useState<number>(0);
  const [virtualZoom, setVirtualZoom] = useState<number>(1.06);
  const [virtualTilt, setVirtualTilt] = useState<number>(0);
  const [depthIntensity, setDepthIntensity] = useState<number>(0.85);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isTelegramShareOpen, setIsTelegramShareOpen] = useState<boolean>(false);
  const [isSendingToTelegram, setIsSendingToTelegram] = useState<boolean>(false);

  // iPhone Optical Zoom State (.5, 1x, 2, 3)
  const [opticalZoom, setOpticalZoom] = useState<number>(1.0);
  const [isHardwareZoom, setIsHardwareZoom] = useState<boolean>(false);
  const pinchDistanceRef = useRef<number | null>(null);
  const initialPinchZoomRef = useRef<number>(1.0);

  // References
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const selectedCrop = candidates[selectedCropIndex] || null;

  // -------------------------------------------------------------
  // 1. Initialize Real Live Device Camera immediately on load
  // -------------------------------------------------------------
  const startLiveFeed = useCallback(async () => {
    setCameraPermissionDenied(false);
    setIsLiveCamera(true);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: cameraFacing,
          width: { ideal: 4032, min: 1920 },
          height: { ideal: 3024, min: 1080 },
          aspectRatio: { ideal: 4 / 3 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      // Re-apply optical zoom constraint if set
      const track = stream.getVideoTracks()[0];
      if (track && opticalZoom !== 1.0) {
        applyHardwareZoom(track, opticalZoom).then(setIsHardwareZoom).catch(() => {});
      }
    } catch (err: any) {
      console.warn('Real camera offline or denied:', err);
      // Clean fallback: NO mockup image! Mark camera offline.
      setIsLiveCamera(false);
      setCameraPermissionDenied(true);
    }
  }, [cameraFacing]);

  useEffect(() => {
    if (isLiveCamera) {
      startLiveFeed();
    } else {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    }

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isLiveCamera, startLiveFeed]);

  // -------------------------------------------------------------
  // Real-Time Ambient Lux Metering (Detects low-light in ~0.5s)
  // -------------------------------------------------------------
  useEffect(() => {
    if (!isLiveCamera || cameraPermissionDenied) return;

    const interval = setInterval(() => {
      if (videoRef.current && videoRef.current.readyState >= 2) {
        const lum = analyzeFrameLuminance(videoRef.current);
        setAmbientLux(lum.lux);
        setIsLowLight(lum.isLowLight);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isLiveCamera, cameraPermissionDenied]);

  // Active lighting preset & live CSS filter calculation
  const activeLightingPreset =
    LIGHTING_PRESETS.find((p) => p.id === lightingMode) || LIGHTING_PRESETS[1];
  const liveLightingFilter = activeLightingPreset.getCssFilter(lightingIntensity, ambientLux);

  // -------------------------------------------------------------
  // 2. Deep Analysis on Captured / Uploaded Photograph
  // -------------------------------------------------------------
  useEffect(() => {
    if (!capturedImageSrc) return;

    let isCancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = capturedImageSrc;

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
        // Deep Computer Vision Analysis
        const result = await analyzeImage(img);
        if (isCancelled) return;
        setAnalysis(result);

        // Smart Composition Suggestions
        const crops = generateCompositionSuggestions(result, aspectRatio);
        setCandidates(crops);
        setSelectedCropIndex(0);

        // 3D Depth Map Estimation
        const depth = estimateDepth(sCanvas, result);
        setDepthResult(depth);

        if (depthCanvasRef.current) {
          renderDepthMapToCanvas(depth, depthCanvasRef.current);
        }
        setIsAnalyzing(false);
      } catch (err) {
        console.error('Deep Analysis error:', err);
        setIsAnalyzing(false);
      }
    };

    return () => {
      isCancelled = true;
    };
  }, [capturedImageSrc, aspectRatio]);

  // -------------------------------------------------------------
  // 3. Render 3D Virtual Camera Parallax Canvas
  // -------------------------------------------------------------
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

  // -------------------------------------------------------------
  // 4. Render Depth Heatmap Canvas
  // -------------------------------------------------------------
  useEffect(() => {
    if (cameraMode === 'DEPTH' && depthResult && depthCanvasRef.current) {
      renderDepthMapToCanvas(depthResult, depthCanvasRef.current);
    }
  }, [cameraMode, depthResult]);

  // -------------------------------------------------------------
  // Shutter Snap: Capture Real High-Resolution Frame from Device Camera
  // -------------------------------------------------------------
  const handleShutter = async () => {
    // 1. Shutter flash effect
    setShutterFlashing(true);
    setTimeout(() => setShutterFlashing(false), 120);

    // 2. If in Live Camera mode, capture at full sensor resolution
    if (isLiveCamera) {
      // Method A: Hardware ImageCapture API (Full 12MP/24MP/48MP sensor photo with Apple ISP colors)
      if (streamRef.current && (opticalZoom <= 1.0 || isHardwareZoom)) {
        const track = streamRef.current.getVideoTracks()[0];
        if (track && typeof (window as any).ImageCapture === 'function') {
          try {
            const capturer = new (window as any).ImageCapture(track);
            const photoBlob = await capturer.takePhoto();
            const snapUrl = URL.createObjectURL(photoBlob);
            setCapturedImageSrc(snapUrl);
            setIsLiveCamera(false);
            setCameraMode('RECOMPOSE');
            toast('Captured in full native resolution with original Apple colors', 'success');
            return;
          } catch (e) {
            console.warn('ImageCapture.takePhoto fallback to canvas frame:', e);
          }
        }
      }

      // Method B: High-resolution frame grab from video track with Display P3 wide-gamut
      if (videoRef.current) {
        const v = videoRef.current;
        const c = document.createElement('canvas');
        const vw = v.videoWidth || 3840;
        const vh = v.videoHeight || 2880;
        c.width = vw;
        c.height = vh;
        let ctx: CanvasRenderingContext2D | null = null;
        try {
          ctx = c.getContext('2d', { colorSpace: 'display-p3' });
        } catch {}
        if (!ctx) ctx = c.getContext('2d');

        if (ctx) {
          if (isHardwareZoom || opticalZoom <= 1.0) {
            ctx.drawImage(v, 0, 0, vw, vh);
          } else {
            // Precise sensor crop zoom matching the live viewfinder 1:1
            const crop = calculateSensorCrop(vw, vh, opticalZoom);
            ctx.drawImage(v, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, vw, vh);
          }
          // Preserve pure raw frame so liveLightingFilter renders 1:1 without double-filtering
          const snapUrl = c.toDataURL('image/jpeg', 0.98);
          setCapturedImageSrc(snapUrl);
          setIsLiveCamera(false);
          setCameraMode('RECOMPOSE');
          toast(`Captured at ${opticalZoom}x! Running Deep Composition Analysis...`, 'success');
        }
        return;
      }
    }

    // 3. If in photo / recompose mode with captured photo, prompt retake or export
    if (capturedImageSrc) {
      handleRetake();
    } else {
      // Prompt upload if camera offline and no photo
      fileInputRef.current?.click();
    }
  };

  // Retake: Clear captured photo and return to live camera viewfinder
  const handleRetake = () => {
    setCapturedImageSrc(null);
    setAnalysis(null);
    setCandidates([]);
    setDepthResult(null);
    setSelectedCropIndex(0);
    setCameraMode('PHOTO');
    setIsLiveCamera(true);
    if (!streamRef.current) {
      startLiveFeed();
    }
    toast('Live camera ready for new shot', 'info');
  };

  const handleExport = async () => {
    if (!sourceImageRef.current || !selectedCrop) {
      toast('Please capture or choose a photo first', 'info');
      return;
    }
    setIsExporting(true);
    try {
      await exportComposedPhotograph(sourceImageRef.current, selectedCrop, {
        format: 'image/jpeg',
        quality: 0.98,
        cssFilter: liveLightingFilter,
        lightingMode,
        lightingIntensity,
        ambientLux,
      });
      toast('Photo exported in full resolution', 'success');
    } catch {
      toast('Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendToTelegram = async (dialog: NormalizedDialog, asDocument: boolean, captionText: string) => {
    if (!sourceImageRef.current) {
      toast('No image available to send', 'error');
      return;
    }

    setIsSendingToTelegram(true);
    try {
      const blob = await getComposedPhotographBlob(sourceImageRef.current, selectedCrop, {
        format: 'image/jpeg',
        quality: 1.0, // 100% full original quality
        cssFilter: liveLightingFilter,
        lightingMode,
        lightingIntensity,
        ambientLux,
      });

      const filename = `AI_Photo_${Date.now()}.jpg`;
      const file = new File([blob], filename, { type: 'image/jpeg' });

      await uploadAndSendMedia(
        dialog.id,
        file,
        dialog.accessHash || '0',
        captionText,
        asDocument // true sends uncompressed document (100% full original quality)
      );

      toast(`Sent to ${dialog.title} in full quality`, 'success');
      setIsTelegramShareOpen(false);
    } catch (err: unknown) {
      console.error('Failed to send photograph to Telegram:', err);
      toast('Failed to send photograph to Telegram', 'error');
    } finally {
      setIsSendingToTelegram(false);
    }
  };

  const handleToggleFlash = async () => {
    const nextState = !flashOn;
    setFlashOn(nextState);

    if (cameraFacing === 'environment' && isLiveCamera) {
      const ok = await setDeviceTorch(streamRef.current, nextState);
      if (ok) {
        toast(nextState ? 'Hardware Torch ON' : 'Torch OFF', 'info');
      } else {
        toast(nextState ? 'Flash ON' : 'Flash OFF', 'info');
      }
    } else {
      setScreenFillLight(nextState);
      toast(nextState ? 'Selfie Fill-Light ON' : 'Fill-Light OFF', 'info');
    }
  };

  const cycleLightingMode = () => {
    const modes: LightingMode[] = ['auto', 'studio', 'golden', 'night', 'off'];
    const currentIdx = modes.indexOf(lightingMode);
    const nextMode = modes[(currentIdx + 1) % modes.length];
    setLightingMode(nextMode);
    const preset = LIGHTING_PRESETS.find((p) => p.id === nextMode);
    toast(`${preset?.badge || 'LIGHT'}: ${preset?.name} active`, 'info');
  };

  // Tap-to-focus on viewfinder
  const handleViewfinderTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setFocusPoint({ x, y });
    setTimeout(() => setFocusPoint(null), 1800);
  };

  // Upload user's real photo from library
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const url = event.target?.result as string;
      if (url) {
        setIsLiveCamera(false);
        setCapturedImageSrc(url);
        setCameraMode('RECOMPOSE');
        toast('Photograph imported from Gallery', 'info');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = ''; // Reset to allow re-selecting same or new photo
  };

  // iPhone (x) Optical Zoom Handler (.5, 1x, 2, 3)
  const handleSetOpticalZoom = useCallback(async (zoomVal: number) => {
    setOpticalZoom(zoomVal);

    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;

    const applied = await applyHardwareZoom(track, zoomVal);
    setIsHardwareZoom(applied);
  }, []);

  // Multi-touch pinch-to-zoom on viewfinder
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchDistanceRef.current = dist;
      initialPinchZoomRef.current = opticalZoom;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchDistanceRef.current !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = dist / pinchDistanceRef.current;
      const targetZoom = Math.max(
        0.5,
        Math.min(25, Math.round(initialPinchZoomRef.current * factor * 10) / 10)
      );
      handleSetOpticalZoom(targetZoom);
    }
  };

  const handleTouchEnd = () => {
    pinchDistanceRef.current = null;
  };

  const toggleCameraFacing = () => {
    setCameraFacing((p) => (p === 'user' ? 'environment' : 'user'));
    setOpticalZoom(1.0);
    setIsHardwareZoom(false);
  };

  return (
    <div
      data-camera-screen="true"
      className="fixed inset-0 z-[100] w-full h-[100dvh] bg-black text-white select-none overflow-hidden font-sans flex flex-col justify-between"
      style={{
        backgroundColor: '#000000',
        color: '#ffffff',
        margin: 0,
        padding: 0,
      }}
    >
      {/* ── Top Bar (Authentic iPhone Pro Camera, Balanced Geometry, Pure Black #000000) ── */}
      <header
        className="w-full px-4 pb-2 z-30 flex items-center justify-between text-white bg-black shrink-0 relative"
        style={{
          backgroundColor: '#000000',
          paddingTop: 'max(env(safe-area-inset-top, 48px), 48px)',
        }}
      >
        {/* Left: Retake (Icon-Only, when photo captured) OR Back to AI Hub + Flash toggle */}
        <div className="flex items-center gap-1.5 shrink-0 z-10">
          {capturedImageSrc ? (
            <button
              onClick={handleRetake}
              className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-90 transition-all border border-white/15 cursor-pointer shrink-0"
              title="Retake Photograph"
              aria-label="Retake Photograph"
            >
              <RotateCcw className="w-4 h-4 text-[#ffd60a]" />
            </button>
          ) : (
            <button
              onClick={() => router.push('/ai')}
              className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-full bg-white/10 flex items-center justify-center text-white/90 hover:text-white active:scale-90 transition-all border border-white/15 cursor-pointer shrink-0"
              aria-label="Back to AI Hub"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {/* Flash / Torch / Selfie Screen Fill Light */}
          <button
            onClick={handleToggleFlash}
            className={`w-9 h-9 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center transition-all border border-white/15 cursor-pointer shrink-0 ${
              flashOn || screenFillLight
                ? 'bg-[#ffd60a] text-black shadow-xs'
                : 'bg-white/10 text-white/70 hover:text-white'
            }`}
            title={cameraFacing === 'user' ? 'Selfie Screen Fill Light' : 'Hardware Flash / Torch'}
          >
            {flashOn || screenFillLight ? (
              <Zap className="w-4 h-4 fill-current" />
            ) : (
              <ZapOff className="w-4 h-4" />
            )}
          </button>

          {/* Native 48MP Apple Camera (Opens Real iPhone Camera with 100% Native Colors & Resolution) */}
          {isLiveCamera && (
            <button
              onClick={() => nativeCameraInputRef.current?.click()}
              className="h-9 px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white/90 active:scale-90 transition-all border border-white/15 cursor-pointer shrink-0 flex items-center gap-1 font-mono text-[11px] font-bold"
              title="Shoot with Native 48MP iPhone Camera (Original Apple Colors & Resolution)"
            >
              <Camera className="w-3.5 h-3.5 text-[#ffd60a]" />
              <span>48MP</span>
            </button>
          )}
        </div>

        {/* Center: Perfectly Mathematically Centered Status & Pro Drawer Trigger */}
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 pointer-events-auto">
          <button
            onClick={() => setShowProDrawer((p) => !p)}
            className={`w-9 h-9 min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center transition-all border border-white/15 cursor-pointer shrink-0 ${
              showProDrawer
                ? 'bg-[#ffd60a] text-black shadow-xs'
                : 'bg-white/10 text-white/90 hover:bg-white/20'
            }`}
            title="Pro Settings Drawer"
          >
            {showProDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {isLiveCamera ? (
            <div className="h-9 px-3 rounded-full bg-[#ffd60a] text-black text-[11px] font-bold tracking-wider font-mono shadow-xs flex items-center justify-center border border-[#ffd60a]/50 shrink-0">
              LIVE
            </div>
          ) : capturedImageSrc ? (
            <div className="h-9 px-3 rounded-full bg-white/15 text-white/90 text-[11px] font-bold tracking-wider font-mono border border-white/15 flex items-center justify-center shrink-0">
              REVIEW
            </div>
          ) : null}
        </div>

        {/* Right: Auto Light Preset (when Live) OR Save Button (when Review) */}
        <div className="flex items-center justify-end shrink-0 z-10">
          {capturedImageSrc ? (
            <button
              onClick={handleExport}
              disabled={isExporting}
              className="h-9 px-3.5 rounded-full bg-[#ffd60a] hover:bg-[#ffd60a]/90 text-black text-xs font-bold flex items-center justify-center gap-1.5 active:scale-90 transition-all shadow-xs cursor-pointer shrink-0 border border-[#ffd60a]/60"
              title="Export Composed Photograph"
            >
              {isExporting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Save</span>
            </button>
          ) : (
            <button
              onClick={cycleLightingMode}
              className={`h-9 px-3 rounded-full flex items-center gap-1.5 transition-all text-xs font-bold border border-white/15 cursor-pointer shrink-0 ${
                lightingMode !== 'off'
                  ? isLowLight
                    ? 'bg-amber-400 text-black shadow-md ring-2 ring-amber-300/40 animate-pulse'
                    : 'bg-white/15 text-[#ffd60a] border-white/20'
                  : 'bg-white/10 text-white/60 hover:text-white'
              }`}
              title={`Auto Light: ${activeLightingPreset.name}. Tap to cycle`}
            >
              {lightingMode === 'golden' ? (
                <Sunset className="w-4 h-4 text-amber-500 fill-current" />
              ) : lightingMode === 'night' ? (
                <Moon className="w-4 h-4 text-sky-400 fill-current" />
              ) : (
                <Sun className={`w-4 h-4 ${lightingMode !== 'off' ? 'text-amber-500 fill-current' : ''}`} />
              )}
              <span className="text-[11px] uppercase tracking-wider font-mono">
                {lightingMode === 'off' ? 'RAW' : activeLightingPreset.badge}
              </span>
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileUpload}
        />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileUpload}
        />
      </header>

      {/* ── Slide-Down Pro Camera Controls Drawer (Compact & Centered) ── */}
      {showProDrawer && (
        <div
          className="w-full px-3 py-2.5 bg-black border-b border-white/10 flex flex-col items-center justify-center gap-2 text-xs z-30 shrink-0"
          style={{ backgroundColor: '#000000' }}
        >
          {/* Row 1: Aspect Ratio & Grid Guides */}
          <div className="flex items-center justify-center gap-2.5 w-full">
            {/* Aspect Ratio Selector */}
            <div className="flex items-center gap-0.5 bg-white/10 p-0.5 rounded-full border border-white/15">
              {[
                { label: '4:3', val: 4 / 3 },
                { label: '1:1', val: 1 },
                { label: '16:9', val: 16 / 9 },
              ].map((r) => {
                const isSel = Math.abs(aspectRatio - r.val) < 0.01;
                return (
                  <button
                    key={r.label}
                    onClick={() => setAspectRatio(r.val)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold font-mono transition-all active:scale-95 ${
                      isSel
                        ? 'bg-[#ffd60a] text-black font-extrabold shadow-xs'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <div className="w-[1px] h-3.5 bg-white/20 shrink-0" />

            {/* Grid Guides Toggle */}
            <div className="flex items-center gap-0.5 bg-white/10 p-0.5 rounded-full border border-white/15">
              {[
                { id: 'thirds', label: '3x3' },
                { id: 'golden', label: 'Phi' },
                { id: 'center', label: 'Center' },
                { id: 'off', label: 'Off' },
              ].map((g) => {
                const isSel = gridOverlay === g.id;
                return (
                  <button
                    key={g.id}
                    onClick={() => setGridOverlay(g.id as any)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold font-mono transition-all active:scale-95 ${
                      isSel
                        ? 'bg-[#ffd60a] text-black font-extrabold shadow-xs'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Pro Auto Light Styles Selector */}
          <div className="flex items-center justify-center gap-1 bg-white/10 p-0.5 rounded-full border border-white/15 overflow-x-auto max-w-full scrollbar-hide">
            <span className="text-[9px] font-mono text-white/50 pl-2 pr-1 uppercase">Light:</span>
            {LIGHTING_PRESETS.map((preset) => {
              const isSel = lightingMode === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => {
                    setLightingMode(preset.id);
                    toast(`${preset.badge}: ${preset.name} active`, 'info');
                  }}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold font-mono whitespace-nowrap transition-all active:scale-95 ${
                    isSel
                      ? 'bg-[#ffd60a] text-black font-extrabold shadow-xs'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {preset.badge}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Main Viewfinder Stage (Immersive, Edge-to-Edge Pure Black Canvas) ── */}
      <div
        onClick={handleViewfinderTap}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden cursor-crosshair select-none"
        style={{ backgroundColor: '#000000' }}
      >
        {/* Shutter Flash Animation */}
        {shutterFlashing && (
          <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-out fade-out duration-150" />
        )}

        {/* Deep Analysis Progress Spinner */}
        {isAnalyzing && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-xs z-40 flex flex-col items-center justify-center gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-[#ffd60a] animate-spin" />
            <span className="text-xs font-mono tracking-widest text-[#ffd60a] font-bold uppercase">
              Analyzing Saliency & Depth...
            </span>
          </div>
        )}

        {/* Viewfinder Inner Frame (Edge-to-edge black, no borders) */}
        <div
          className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black"
          style={{ backgroundColor: '#000000' }}
        >
          {/* A: REAL LIVE CAMERA STREAM */}
          {isLiveCamera && !cameraPermissionDenied && (
            <div className="relative w-full h-full flex items-center justify-center bg-black">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover transition-[transform,filter] duration-200"
                style={{
                  filter: liveLightingFilter,
                  transform: isHardwareZoom ? 'none' : `scale(${opticalZoom})`,
                  transformOrigin: 'center center',
                }}
              />

              {/* Dynamic Low-Light Auto-Boost HUD Badge */}
              {isLowLight && lightingMode !== 'off' && (
                <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/75 backdrop-blur-md border border-amber-400/50 text-amber-300 text-[11px] font-bold shadow-lg animate-fadeIn">
                  <Moon className="w-3.5 h-3.5 fill-current text-amber-400 animate-pulse" />
                  <span>Low Light Auto-Boost ({activeLightingPreset.badge})</span>
                </div>
              )}

              {/* Selfie Screen Fill Light (Retina Flash Ring Halo) */}
              {screenFillLight && (
                <div className="absolute inset-0 z-30 pointer-events-none border-[14px] sm:border-[22px] border-[#FFFDF5] shadow-[inset_0_0_100px_rgba(255,253,245,0.85)] animate-pulse" />
              )}

              {/* Subtle Rule of Thirds camera grid lines */}
              {gridOverlay === 'thirds' && (
                <div className="absolute inset-0 pointer-events-none">
                  <div className="absolute top-[33.33%] left-0 right-0 h-[0.5px] bg-white/25" />
                  <div className="absolute top-[66.66%] left-0 right-0 h-[0.5px] bg-white/25" />
                  <div className="absolute left-[33.33%] top-0 bottom-0 w-[0.5px] bg-white/25" />
                  <div className="absolute left-[66.66%] top-0 bottom-0 w-[0.5px] bg-white/25" />
                </div>
              )}
            </div>
          )}

          {/* B: CAMERA OFFLINE / PERMISSION REQUIRED (NO MOCKUPS) */}
          {(!isLiveCamera || cameraPermissionDenied) && !capturedImageSrc && (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-black text-white/80 space-y-4">
              <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white/70 border border-white/10 shadow-inner">
                <Camera className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white tracking-wide">Live Camera Ready</h3>
                <p className="text-xs text-white/50 max-w-xs leading-relaxed">
                  Connect live device camera or choose a photograph from your library for AI composition & 3D depth analysis.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 w-full max-w-xs">
                <button
                  onClick={startLiveFeed}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#ffd60a] text-black font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Start Live Camera</span>
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-xs flex items-center justify-center gap-2 border border-white/10 active:scale-95 transition-all"
                >
                  <Upload className="w-4 h-4" />
                  <span>Select from Library</span>
                </button>
              </div>
            </div>
          )}

          {/* C: CAPTURED / LOADED PHOTO WITH RECOMPOSE CROP */}
          {!isLiveCamera && cameraMode === 'RECOMPOSE' && capturedImageSrc && (
            <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
              <img
                src={capturedImageSrc}
                alt="Captured Photograph"
                className="max-h-[72vh] max-w-full object-contain block mx-auto transition-[filter] duration-300"
                style={{ filter: liveLightingFilter }}
              />

              {/* Clean Apple Pro Framing Box */}
              <CompositionGrid
                crop={selectedCrop}
                analysis={analysis}
                gridType={gridOverlay}
              />
            </div>
          )}

          {/* D: CLEAN PHOTO PREVIEW */}
          {!isLiveCamera && cameraMode === 'PHOTO' && capturedImageSrc && (
            <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
              <img
                src={capturedImageSrc}
                alt="Photograph"
                className="max-h-[72vh] max-w-full object-contain block mx-auto transition-[filter] duration-300"
                style={{ filter: liveLightingFilter }}
              />
            </div>
          )}

          {/* E: 3D VIRTUAL CAMERA CANVAS */}
          {!isLiveCamera && cameraMode === '3D_CAMERA' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
              <canvas
                ref={cameraCanvasRef}
                className="max-h-[72vh] max-w-full object-contain block mx-auto shadow-2xl"
              />
            </div>
          )}

          {/* F: DEPTH MAP CANVAS */}
          {!isLiveCamera && cameraMode === 'DEPTH' && (
            <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
              <canvas
                ref={depthCanvasRef}
                className="max-h-[72vh] max-w-full object-contain block mx-auto shadow-2xl"
              />
            </div>
          )}

          {/* iPhone Tap-to-Focus Yellow Box */}
          {focusPoint && (
            <div
              className="absolute w-16 h-16 border-[1.5px] border-[#ffd60a] rounded-sm pointer-events-none -translate-x-1/2 -translate-y-1/2 animate-in zoom-in-75 duration-100"
              style={{ left: focusPoint.x, top: focusPoint.y }}
            >
              <div className="absolute -top-1 -right-1 w-2 h-2 border-t border-r border-[#ffd60a]" />
              <div className="absolute -bottom-1 -left-1 w-2 h-2 border-b border-l border-[#ffd60a]" />
            </div>
          )}

          {/* Floating iPhone 17 Pro Max (x) Optical Zoom Control (.5, 1, 2, 4, 8) */}
          {isLiveCamera && !cameraPermissionDenied && (
            <div className="absolute bottom-3 left-0 right-0 flex justify-center z-30 pointer-events-auto">
              <OpticalZoomSelector
                currentZoom={opticalZoom}
                onSelectZoom={handleSetOpticalZoom}
                minZoom={0.5}
                maxZoom={25}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── Smart AI Framing Recommendations Carousel ── */}
      {!isLiveCamera && cameraMode === 'RECOMPOSE' && candidates.length > 0 && (
        <div
          className="px-4 py-2 flex items-center justify-center gap-2 overflow-x-auto scrollbar-hide z-20 bg-black shrink-0"
          style={{ backgroundColor: '#000000' }}
        >
          {candidates.map((c, idx) => {
            const isSel = selectedCropIndex === idx;
            const displayName = c.presetName
              .replace(' Symmetry', '')
              .replace(' Narrative', '')
              .replace('Intimate ', '');

            return (
              <button
                key={c.id}
                onClick={() => setSelectedCropIndex(idx)}
                className={`py-1.5 px-3.5 rounded-full text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 whitespace-nowrap ${
                  isSel
                    ? 'bg-[#ffd60a] text-black font-extrabold shadow-md scale-105'
                    : 'bg-white/10 text-white/70 hover:text-white border border-white/10'
                }`}
              >
                <span>{displayName}</span>
                <span className={`text-[11px] font-mono ${isSel ? 'text-black/80 font-black' : 'text-[#ffd60a]'}`}>
                  {c.compositionScore}%
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* ── 3D Virtual Camera Sliders (When in 3D Mode) ── */}
      {!isLiveCamera && cameraMode === '3D_CAMERA' && (
        <div
          className="px-6 py-2 flex items-center justify-between gap-4 z-20 bg-black max-w-md mx-auto w-full shrink-0"
          style={{ backgroundColor: '#000000' }}
        >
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
              setVirtualZoom(1.06);
              setVirtualTilt(0);
            }}
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
            title="Reset"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── iPhone Camera Mode Carousel (PHOTO | RECOMPOSE | 3D CAMERA | DEPTH) ── */}
      <div
        className="py-1.5 flex items-center justify-center gap-6 text-[12px] font-bold tracking-widest uppercase z-20 bg-black font-mono shrink-0"
        style={{ backgroundColor: '#000000' }}
      >
        {[
          { id: 'PHOTO', label: 'PHOTO' },
          { id: 'RECOMPOSE', label: 'RECOMPOSE' },
          { id: '3D_CAMERA', label: '3D CAMERA' },
          { id: 'DEPTH', label: 'DEPTH' },
        ].map((m) => {
          const active = cameraMode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => {
                if (m.id === 'PHOTO') {
                  handleRetake();
                } else {
                  setCameraMode(m.id as CameraMode);
                }
              }}
              className={`transition-all py-1 px-2 ${
                active ? 'text-[#ffd60a] font-extrabold scale-105' : 'text-white/40 hover:text-white/70'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* ── Bottom Pro Shutter & Controls Row (Exact iPhone Geometry, Pure Black #000000) ── */}
      <footer
        className="px-8 py-5 flex items-center justify-around z-30 bg-black shrink-0 w-full"
        style={{ backgroundColor: '#000000' }}
      >
        {/* Left: Retake Button (Icon-Only, when photo captured) OR Device Photo Gallery (when in live camera) */}
        {capturedImageSrc ? (
          <button
            onClick={handleRetake}
            className="w-12 h-12 min-w-[48px] min-h-[48px] max-w-[48px] max-h-[48px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-90 transition-transform shadow-md shrink-0 border border-white/15 cursor-pointer"
            title="Retake Photograph"
            aria-label="Retake Photograph"
          >
            <RotateCcw className="w-5 h-5 text-[#ffd60a]" />
          </button>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-12 h-12 min-w-[48px] min-h-[48px] max-w-[48px] max-h-[48px] rounded-xl overflow-hidden border-2 border-white/50 active:scale-90 transition-transform shadow-md bg-white/10 flex items-center justify-center shrink-0 cursor-pointer relative"
            style={{ width: '48px', height: '48px', minWidth: '48px', minHeight: '48px', maxWidth: '48px', maxHeight: '48px' }}
            title="Open Photo Gallery"
          >
            <ImageIcon className="w-5 h-5 text-white/80" />
          </button>
        )}

        {/* Center: Iconic Apple Shutter Button (Takes photo live, or Tap to Retake/New Shot in review) */}
        <button
          onClick={() => {
            if (isLiveCamera) {
              handleShutter();
            } else {
              handleRetake();
            }
          }}
          disabled={isExporting}
          className="w-[72px] h-[72px] min-w-[72px] min-h-[72px] max-w-[72px] max-h-[72px] rounded-full border-[3.5px] border-white p-1 flex items-center justify-center active:scale-90 transition-transform shadow-2xl focus:outline-none shrink-0 relative"
          style={{ width: '72px', height: '72px', minWidth: '72px', minHeight: '72px' }}
          aria-label={isLiveCamera ? 'Take Photograph' : 'Retake Photograph'}
          title={isLiveCamera ? 'Take Photograph' : 'Retake Photograph'}
        >
          <div className="w-full h-full rounded-full bg-white active:bg-gray-200 transition-colors shadow-inner flex items-center justify-center">
            {!isLiveCamera && capturedImageSrc && (
              <Camera className="w-6 h-6 text-black" />
            )}
          </div>
          {isExporting && (
            <div className="absolute inset-0 flex items-center justify-center">
              <RefreshCw className="w-6 h-6 text-black animate-spin" />
            </div>
          )}
        </button>

        {/* Right: Camera Flip (Live) or Send to Telegram in Full Quality (When photo captured) */}
        <button
          onClick={() => {
            if (isLiveCamera) {
              toggleCameraFacing();
            } else if (capturedImageSrc) {
              setIsTelegramShareOpen(true);
            } else {
              fileInputRef.current?.click();
            }
          }}
          className={`w-12 h-12 min-w-[48px] min-h-[48px] max-w-[48px] max-h-[48px] rounded-full flex items-center justify-center active:scale-90 transition-transform shadow-md shrink-0 border cursor-pointer ${
            !isLiveCamera && capturedImageSrc
              ? 'bg-[#0088cc] hover:bg-[#0088cc]/90 border-[#0088cc]/50 text-white'
              : 'bg-white/15 hover:bg-white/25 border-white/15 text-white'
          }`}
          style={{ width: '48px', height: '48px', minWidth: '48px', minHeight: '48px' }}
          title={isLiveCamera ? 'Flip Camera' : 'Send to Telegram in Full Quality'}
          aria-label={isLiveCamera ? 'Flip Camera' : 'Send to Telegram in Full Quality'}
        >
          {isLiveCamera ? (
            <SwitchCamera className="w-5 h-5 text-white" />
          ) : (
            <Send className="w-5 h-5 text-white fill-current -ml-0.5" />
          )}
        </button>
      </footer>

      {/* ── Send to Telegram Full-Quality Sheet ── */}
      <TelegramShareSheet
        isOpen={isTelegramShareOpen}
        onClose={() => setIsTelegramShareOpen(false)}
        onSendToChat={handleSendToTelegram}
        isSending={isSendingToTelegram}
        previewUrl={capturedImageSrc}
      />
    </div>
  );
}
