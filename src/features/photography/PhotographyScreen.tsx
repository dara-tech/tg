'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  Zap,
  ZapOff,
  RotateCcw,
  Camera,
  SwitchCamera,
  Download,
  Upload,
  RefreshCw,
  Image as ImageIcon,
  Send,
  Timer,
  Grip,
  Layers,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/ui/Toast';
import type { CropCandidate, DepthResult } from './types';
import { analyzeImage } from './engine/analysis';
import { generateCompositionSuggestions } from './engine/composition';
import { estimateDepth, renderDepthMapToCanvas } from './engine/depth';
import { renderVirtualCamera } from './engine/camera';
import { exportComposedPhotograph, getComposedPhotographBlob } from './engine/export';
import { CompositionGrid } from './components/CompositionGrid';
import { TelegramShareSheet } from './components/TelegramShareSheet';
import { applyHardwareZoom, calculateSensorCrop } from './engine/optical';
import { setDeviceTorch } from './engine/lighting';
import {
  FILM_ASPECTS,
  FILM_SIMS,
  applyFilmToCanvas,
  applyFilmToImageData,
  applyRecipeToLook,
  compileFilm,
  getFilmSim,
  loadFilmLook,
  loadRecipes,
  recipeFromLook,
  saveFilmLook,
  saveRecipes,
  signedValue,
  type FilmLook,
  type FilmRecipe,
  type FilmSimId,
} from './engine/films';
import { FilmCarousel } from './components/FilmCarousel';
import { EvRuler } from './components/EvRuler';
import { LiveHistogram } from './components/LiveHistogram';
import { HorizonLevel } from './components/HorizonLevel';
import { QMenuSheet } from './components/QMenuSheet';
import { addPhoto, getLatestPhoto, subscribePhotos, type PhotoMeta } from './photoLibrary.service';
import { uploadAndSendMedia } from '@/services/telegram.real';
import type { NormalizedDialog } from '@/store/dialogs.store';

type CameraMode = 'PHOTO' | 'RECOMPOSE' | '3D_CAMERA' | 'DEPTH';

interface BracketVariant {
  simId: FilmSimId;
  simName: string;
  url: string;
}

const ROLL_KEY = 'tg_film_roll_v1';
const ROLL_SIZE = 36;

function loadRoll(): { id: string; count: number } {
  try {
    const raw = localStorage.getItem(ROLL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.id === 'string' && typeof parsed.count === 'number') {
        return parsed;
      }
    }
  } catch {
    // fall through to a fresh roll
  }
  return { id: `roll_${Date.now().toString(36)}`, count: 0 };
}

function formatZoomLabel(zoom: number): string {
  if (zoom < 1) return '.5';
  return `${Number(zoom.toFixed(1))}x`;
}

export default function PhotographyScreen() {
  const router = useRouter();
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const histBinsRef = useRef<Float32Array>(new Float32Array(32));

  // Camera state
  const [cameraMode, setCameraMode] = useState<CameraMode>('PHOTO');
  const [isLiveCamera, setIsLiveCamera] = useState<boolean>(true);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('environment');
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState<boolean>(false);
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const [screenFillLight, setScreenFillLight] = useState<boolean>(false);
  const [gridOverlay] = useState<'thirds' | 'golden' | 'center' | 'off'>('thirds');

  // Film / Fuji-style look
  const [look, setLook] = useState<FilmLook>(() => loadFilmLook());
  const lookRef = useRef(look);
  lookRef.current = look;
  const updateLook = useCallback((patch: Partial<FilmLook>) => {
    setLook((prev) => ({ ...prev, ...patch }));
  }, []);
  useEffect(() => {
    saveFilmLook(look);
  }, [look]);

  // Recipes
  const [recipes, setRecipes] = useState<FilmRecipe[]>(() => loadRecipes());
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null);
  const [qOpen, setQOpen] = useState(false);

  // Horizon level
  const [tilt, setTilt] = useState<number | null>(null);
  useEffect(() => {
    if (!look.level) {
      setTilt(null);
      return;
    }
    let last = 0;
    const handler = (e: DeviceOrientationEvent) => {
      const now = performance.now();
      if (now - last < 33) return;
      last = now;
      const g = typeof e.gamma === 'number' ? e.gamma : 0;
      setTilt(Math.max(-30, Math.min(30, g)));
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [look.level]);

  const toggleLevel = useCallback(async () => {
    if (look.level) {
      updateLook({ level: false });
      return;
    }
    const DOE = (window as any).DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          toast('Motion access is needed for the horizon level', 'info');
          return;
        }
      } catch {
        toast('Horizon level is unavailable on this device', 'info');
        return;
      }
    }
    updateLook({ level: true });
  }, [look.level, updateLook]);

  // Photo library (our photos)
  const [latestPhoto, setLatestPhoto] = useState<PhotoMeta | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      getLatestPhoto()
        .then((p) => {
          if (alive) setLatestPhoto(p);
        })
        .catch(() => {});
    };
    load();
    const unsub = subscribePhotos(load);
    return () => {
      alive = false;
      unsub();
    };
  }, []);

  // Capture flow state
  const [shutterFlashing, setShutterFlashing] = useState<boolean>(false);
  const [isDeveloping, setIsDeveloping] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [bracketVariants, setBracketVariants] = useState<BracketVariant[]>([]);
  const [activeVariantIdx, setActiveVariantIdx] = useState<number>(0);
  const [roll, setRoll] = useState<{ id: string; count: number }>(() => loadRoll());
  const rollRef = useRef(roll);
  rollRef.current = roll;

  // Tap-to-focus coordinates
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);

  // Active captured / loaded image
  const [capturedImageSrc, setCapturedImageSrc] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<Awaited<ReturnType<typeof analyzeImage>> | null>(null);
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

  // Optical zoom state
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
  const sim = getFilmSim(look.sim);
  const showLive = isLiveCamera && !capturedImageSrc;

  // -------------------------------------------------------------
  // 1. Initialize real live device camera
  // -------------------------------------------------------------
  const startLiveFeed = useCallback(async () => {
    setCameraPermissionDenied(false);
    setIsLiveCamera(true);

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      const attempts: MediaTrackConstraints[] = [
        {
          facingMode: { ideal: cameraFacing },
          width: { ideal: 4032, min: 1920 },
          height: { ideal: 3024, min: 1080 },
          aspectRatio: { ideal: 4 / 3 },
        },
        {
          facingMode: { ideal: cameraFacing },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        { facingMode: { ideal: cameraFacing } },
        {},
      ];

      let stream: MediaStream | null = null;
      let lastErr: unknown = null;
      for (const video of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
          break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (!stream) throw lastErr ?? new Error('Camera unavailable');

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      const track = stream.getVideoTracks()[0];
      if (track && opticalZoom !== 1.0) {
        applyHardwareZoom(track, opticalZoom).then(setIsHardwareZoom).catch(() => {});
      }
    } catch (err: any) {
      console.warn('Real camera offline or denied:', err);
      setIsLiveCamera(false);
      setCameraPermissionDenied(true);
    }
  }, [cameraFacing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLiveCamera) {
      void startLiveFeed();
    } else if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isLiveCamera, startLiveFeed]);

  // -------------------------------------------------------------
  // 2. Live film preview loop (WYSIWYG film processing + histogram)
  // -------------------------------------------------------------
  const previewActive = showLive && !cameraPermissionDenied;

  useEffect(() => {
    if (!previewActive) return;

    let raf = 0;
    let frame = 0;

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      const c = previewCanvasRef.current;
      if (!v || !c || v.readyState < 2 || !v.videoWidth) return;

      const maxW = 560;
      const vw = v.videoWidth;
      const vh = v.videoHeight;
      const scale = Math.min(1, maxW / vw);
      const cw = Math.max(2, Math.round(vw * scale));
      const ch = Math.max(2, Math.round(vh * scale));
      if (c.width !== cw || c.height !== ch) {
        c.width = cw;
        c.height = ch;
      }
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(v, 0, 0, cw, ch);
      const img = ctx.getImageData(0, 0, cw, ch);
      const film = compileFilm(lookRef.current);
      frame++;
      applyFilmToImageData(img.data, cw, ch, film, (frame % 200) + 1);
      ctx.putImageData(img, 0, 0);

      if (frame % 3 === 0) {
        const bins = histBinsRef.current;
        bins.fill(0);
        const d = img.data;
        const total = cw * ch;
        const step = Math.max(1, Math.floor(total / 12000));
        let counted = 0;
        for (let px = 0; px < total; px += step) {
          const i = px * 4;
          const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          bins[Math.min(31, (l * 32) | 0)]++;
          counted++;
        }
        if (counted > 0) {
          for (let b = 0; b < 32; b++) bins[b] /= counted;
        }
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [previewActive]);

  // -------------------------------------------------------------
  // 3. Deep analysis on captured / imported photograph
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
        const result = await analyzeImage(img);
        if (isCancelled) return;
        setAnalysis(result);

        const crops = generateCompositionSuggestions(result, look.aspect);
        setCandidates(crops);
        setSelectedCropIndex(0);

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
  }, [capturedImageSrc, look.aspect]);

  // -------------------------------------------------------------
  // 4. Render 3D virtual camera parallax canvas
  // -------------------------------------------------------------
  useEffect(() => {
    if (
      cameraMode !== '3D_CAMERA' ||
      !sourceCanvasRef.current ||
      !depthResult ||
      !cameraCanvasRef.current ||
      showLive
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
  }, [cameraMode, virtualPanX, virtualPanY, virtualZoom, virtualTilt, depthIntensity, depthResult, showLive]);

  // -------------------------------------------------------------
  // 5. Render depth heatmap canvas
  // -------------------------------------------------------------
  useEffect(() => {
    if (cameraMode === 'DEPTH' && depthResult && depthCanvasRef.current && !showLive) {
      renderDepthMapToCanvas(depthResult, depthCanvasRef.current);
    }
  }, [cameraMode, depthResult, showLive]);

  // -------------------------------------------------------------
  // Capture: raw frame → aspect crop → film look → Photos library
  // -------------------------------------------------------------
  const captureRawFrame = async (): Promise<HTMLCanvasElement | ImageBitmap | null> => {
    if (streamRef.current && (opticalZoom <= 1.0 || isHardwareZoom)) {
      const track = streamRef.current.getVideoTracks()[0];
      if (track && typeof (window as any).ImageCapture === 'function') {
        try {
          const capturer = new (window as any).ImageCapture(track);
          const photoBlob = await capturer.takePhoto();
          return await createImageBitmap(photoBlob);
        } catch (e) {
          console.warn('ImageCapture.takePhoto unavailable, falling back to frame grab:', e);
        }
      }
    }

    if (videoRef.current) {
      const v = videoRef.current;
      const c = document.createElement('canvas');
      const vw = v.videoWidth || 3840;
      const vh = v.videoHeight || 2880;
      c.width = vw;
      c.height = vh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      if (isHardwareZoom || opticalZoom <= 1.0) {
        ctx.drawImage(v, 0, 0, vw, vh);
      } else {
        const crop = calculateSensorCrop(vw, vh, opticalZoom);
        ctx.drawImage(v, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, vw, vh);
      }
      return c;
    }
    return null;
  };

  const doCapture = async () => {
    setShutterFlashing(true);
    setTimeout(() => setShutterFlashing(false), 120);

    const currentLook = lookRef.current;
    if (!videoRef.current && !streamRef.current) {
      toast('Camera is not ready', 'error');
      return;
    }

    setIsDeveloping(true);
    try {
      const raw = await captureRawFrame();
      if (!raw) {
        toast('Camera is not ready', 'error');
        return;
      }

      const sw = raw.width;
      const sh = raw.height;
      const aspect = currentLook.aspect;
      let cw = sw;
      let ch = sh;
      if (sw / sh > aspect) {
        ch = sh;
        cw = Math.round(sh * aspect);
      } else {
        cw = sw;
        ch = Math.round(sw / aspect);
      }
      const sx = Math.round((sw - cw) / 2);
      const sy = Math.round((sh - ch) / 2);

      const base = document.createElement('canvas');
      base.width = cw;
      base.height = ch;
      const baseCtx = base.getContext('2d', { willReadFrequently: true });
      if (!baseCtx) {
        toast('Capture failed', 'error');
        return;
      }
      baseCtx.drawImage(raw, sx, sy, cw, ch, 0, 0, cw, ch);
      if ('close' in raw && typeof (raw as ImageBitmap).close === 'function') {
        (raw as ImageBitmap).close();
      }

      // Film-roll bookkeeping
      let rollId: string | undefined;
      let rollFrame: number | undefined;
      if (currentLook.roll) {
        const prev = rollRef.current;
        if (prev.count >= ROLL_SIZE) {
          const fresh = { id: `roll_${Date.now().toString(36)}`, count: 1 };
          rollId = fresh.id;
          rollFrame = 1;
          rollRef.current = fresh;
          setRoll(fresh);
          try {
            localStorage.setItem(ROLL_KEY, JSON.stringify(fresh));
          } catch {}
        } else {
          const next = { id: prev.id, count: prev.count + 1 };
          rollId = next.id;
          rollFrame = next.count;
          rollRef.current = next;
          setRoll(next);
          try {
            localStorage.setItem(ROLL_KEY, JSON.stringify(next));
          } catch {}
          if (next.count === ROLL_SIZE) {
            toast(`Roll complete · ${ROLL_SIZE} frames`, 'success');
          }
        }
      }

      const simIdx = FILM_SIMS.findIndex((s) => s.id === currentLook.sim);
      const simsToRender: FilmSimId[] = currentLook.bracket
        ? ([
            currentLook.sim,
            FILM_SIMS[(simIdx + 1) % FILM_SIMS.length].id,
            FILM_SIMS[(simIdx + 2) % FILM_SIMS.length].id,
          ] as FilmSimId[])
        : [currentLook.sim];
      const groupId = currentLook.bracket ? `bg_${Date.now().toString(36)}` : undefined;

      const variants: BracketVariant[] = [];
      for (const simId of simsToRender) {
        const simDef = getFilmSim(simId);
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) continue;
        ctx.drawImage(base, 0, 0);
        const variantLook: FilmLook =
          simId === currentLook.sim ? currentLook : { ...currentLook, sim: simId };
        applyFilmToCanvas(canvas, variantLook);

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.94)
        );
        if (!blob) continue;

        try {
          await addPhoto({
            blob,
            width: cw,
            height: ch,
            filmSim: simDef.id,
            filmName: simDef.name,
            aspect,
            source: 'camera',
            rollId,
            rollFrame,
            bracketGroupId: groupId,
          });
        } catch (e) {
          console.warn('Failed to save photo to library:', e);
        }

        variants.push({
          simId: simDef.id,
          simName: simDef.name,
          url: URL.createObjectURL(blob),
        });
      }

      if (!variants.length) {
        toast('Capture failed', 'error');
        return;
      }

      bracketVariants.forEach((v) => URL.revokeObjectURL(v.url));
      setBracketVariants(variants);
      setActiveVariantIdx(0);
      setCapturedImageSrc(variants[0].url);
      setIsLiveCamera(false);
      setCameraMode('RECOMPOSE');
      toast(
        variants.length > 1
          ? `Bracketed ${variants.length} film looks · saved to Photos`
          : `${sim.name} · saved to Photos`,
        'success'
      );
    } catch (err) {
      console.error('Capture failed:', err);
      toast('Capture failed', 'error');
    } finally {
      setIsDeveloping(false);
    }
  };

  const doCaptureRef = useRef(doCapture);
  doCaptureRef.current = doCapture;

  // Self-timer countdown
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      void doCaptureRef.current();
      return;
    }
    const t = setTimeout(() => {
      setCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const handleShutterPress = () => {
    if (!showLive) {
      handleRetake();
      return;
    }
    if (look.timer > 0) {
      setCountdown(look.timer);
      return;
    }
    void doCapture();
  };

  const handleRetake = () => {
    bracketVariants.forEach((v) => URL.revokeObjectURL(v.url));
    setBracketVariants([]);
    setActiveVariantIdx(0);
    setCapturedImageSrc(null);
    setAnalysis(null);
    setCandidates([]);
    setDepthResult(null);
    setSelectedCropIndex(0);
    setCameraMode('PHOTO');
    setCountdown(null);
    setIsLiveCamera(true);
    toast('Live camera ready for new shot', 'info');
  };

  // -------------------------------------------------------------
  // Review actions (save / send)
  // -------------------------------------------------------------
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
      });
      toast('Photo exported in full resolution', 'success');
    } catch {
      toast('Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendToTelegram = async (
    dialog: NormalizedDialog,
    asDocument: boolean,
    captionText: string
  ) => {
    if (!sourceImageRef.current) {
      toast('No image available to send', 'error');
      return;
    }

    setIsSendingToTelegram(true);
    try {
      const blob = await getComposedPhotographBlob(sourceImageRef.current, selectedCrop, {
        format: 'image/jpeg',
        quality: 1.0,
      });

      const filename = `Film_Photo_${sim.name.replace(/\s+/g, '_')}_${Date.now()}.jpg`;
      const file = new File([blob], filename, { type: 'image/jpeg' });

      await uploadAndSendMedia(
        dialog.id,
        file,
        dialog.accessHash || '0',
        captionText,
        asDocument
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

  // -------------------------------------------------------------
  // Flash / torch / selfie fill
  // -------------------------------------------------------------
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

  // Tap-to-focus on viewfinder
  const handleViewfinderTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!showLive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setFocusPoint({ x, y });
    setTimeout(() => setFocusPoint(null), 1800);
  };

  // Import from native 48MP camera or gallery (saved into Photos library)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    bracketVariants.forEach((v) => URL.revokeObjectURL(v.url));
    setBracketVariants([]);
    setActiveVariantIdx(0);
    setIsLiveCamera(false);
    setCapturedImageSrc(url);
    setCameraMode('RECOMPOSE');
    toast('Photograph imported · saved to Photos', 'info');

    const probe = new Image();
    probe.onload = () => {
      addPhoto({
        blob: file,
        width: probe.naturalWidth || 1200,
        height: probe.naturalHeight || 1200,
        filmSim: 'none',
        filmName: 'Original',
        source: 'import',
      }).catch(() => {});
    };
    probe.src = url;
  };

  // -------------------------------------------------------------
  // Optical zoom
  // -------------------------------------------------------------
  const handleSetOpticalZoom = useCallback(async (zoomVal: number) => {
    setOpticalZoom(zoomVal);
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;
    const applied = await applyHardwareZoom(track, zoomVal);
    setIsHardwareZoom(applied);
  }, []);

  const cycleZoom = () => {
    const levels = [0.5, 1, 2, 4, 8];
    const next = levels.find((l) => l > opticalZoom + 0.05) ?? levels[0];
    void handleSetOpticalZoom(next);
  };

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
      void handleSetOpticalZoom(targetZoom);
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

  // -------------------------------------------------------------
  // Recipes
  // -------------------------------------------------------------
  const applyRecipeById = (id: string | null) => {
    if (!id) {
      setActiveRecipeId(null);
      return;
    }
    const recipe = recipes.find((r) => r.id === id);
    if (!recipe) return;
    setLook((prev) => applyRecipeToLook(prev, recipe));
    setActiveRecipeId(recipe.id);
    toast(`Recipe: ${recipe.name}`, 'info');
  };

  const cycleRecipe = () => {
    if (!recipes.length) {
      toast('No saved recipes yet', 'info');
      return;
    }
    const idx = activeRecipeId ? recipes.findIndex((r) => r.id === activeRecipeId) : -1;
    const next = idx + 1 >= recipes.length ? null : recipes[idx + 1];
    applyRecipeById(next ? next.id : null);
  };

  const saveRecipe = (name: string) => {
    const recipe = recipeFromLook(name, lookRef.current);
    const next = [recipe, ...recipes.filter((r) => r.name !== recipe.name)];
    saveRecipes(next);
    setRecipes(next);
    setActiveRecipeId(recipe.id);
    toast(`Saved recipe: ${recipe.name}`, 'success');
  };

  // Thumb-row quick toggles
  const cycleTimer = () => {
    const next: FilmLook['timer'] = look.timer === 0 ? 3 : look.timer === 3 ? 10 : 0;
    updateLook({ timer: next });
  };

  const cycleAspect = () => {
    const idx = FILM_ASPECTS.findIndex((a) => Math.abs(a.value - look.aspect) < 0.01);
    updateLook({ aspect: FILM_ASPECTS[(idx + 1) % FILM_ASPECTS.length].value });
  };

  const cycleGrain = () => {
    const next = look.grain === 0 ? 25 : look.grain >= 75 ? 0 : look.grain + 25;
    updateLook({ grain: next });
  };

  const aspectLabel =
    FILM_ASPECTS.find((a) => Math.abs(a.value - look.aspect) < 0.01)?.label ?? '4:3';
  const focalMm = Math.round(24 * opticalZoom);
  const thumbRowButton =
    'w-10 h-10 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all cursor-pointer';

  return (
    <div
      data-camera-screen="true"
      className="fixed inset-0 z-[100] w-full h-[100dvh] bg-black text-white select-none overflow-hidden font-sans flex flex-col"
    >
      {showLive ? (
        // ============================================================
        // LIVE FUJI-STYLE VIEWFINDER
        // ============================================================
        <>
          <header
            className="w-full px-3 pb-1.5 z-30 flex flex-col shrink-0 relative"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 12px), 12px)' }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => router.push('/ai')}
                aria-label="Back to AI Hub"
                className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setQOpen(true)}
                className="h-9 px-3.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white text-xs font-bold tracking-wide truncate max-w-[150px] active:scale-95 transition-all cursor-pointer"
                title="Open Q Menu"
              >
                {sim.name}
              </button>

              <div className="flex-1" />

              <button
                type="button"
                onClick={() => nativeCameraInputRef.current?.click()}
                className="h-9 px-2.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white text-[11px] font-mono font-bold flex items-center gap-1 active:scale-90 transition-all cursor-pointer shrink-0"
                title="Shoot with native iPhone camera"
              >
                <Camera className="w-3.5 h-3.5 text-[#FF453A]" />
                <span>48MP</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleFlash()}
                aria-label="Toggle flash"
                className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-90 transition-all cursor-pointer shrink-0 ${
                  flashOn || screenFillLight
                    ? 'bg-[#FF453A] border-[#FF453A] text-white'
                    : 'bg-black/50 border-white/15 text-white/80'
                }`}
              >
                {flashOn || screenFillLight ? (
                  <Zap className="w-4 h-4 fill-current" />
                ) : (
                  <ZapOff className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setQOpen((p) => !p)}
                aria-label="Open Q Menu"
                className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-white text-[13px] font-bold active:scale-90 transition-all cursor-pointer shrink-0"
              >
                Q
              </button>
            </div>

            <div className="flex justify-center mt-1.5 pointer-events-none">
              <span className="h-6 px-3 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-[10px] font-mono text-white/80 flex items-center">
                {focalMm}mm · EV {signedValue(look.ev, 1)}
              </span>
            </div>
          </header>

          {/* Viewfinder */}
          <div
            onClick={handleViewfinderTap}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="flex-1 min-h-0 relative overflow-hidden bg-black select-none"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="absolute inset-0 w-full h-full object-cover opacity-0 pointer-events-none"
            />
            <canvas
              ref={previewCanvasRef}
              className="absolute inset-0 w-full h-full object-cover"
              aria-label="Film viewfinder preview"
            />

            {/* Rule-of-thirds grid */}
            {gridOverlay === 'thirds' && (
              <div className="absolute inset-0 pointer-events-none z-[5]">
                <div className="absolute top-[33.33%] left-0 right-0 h-px bg-white/15" />
                <div className="absolute top-[66.66%] left-0 right-0 h-px bg-white/15" />
                <div className="absolute left-[33.33%] top-0 bottom-0 w-px bg-white/15" />
                <div className="absolute left-[66.66%] top-0 bottom-0 w-px bg-white/15" />
              </div>
            )}

            {/* Horizon level */}
            {look.level && <HorizonLevel tilt={tilt} />}

            {/* Selfie screen fill light */}
            {screenFillLight && (
              <div className="absolute inset-0 z-30 pointer-events-none border-[14px] sm:border-[22px] border-[#FFFDF5] shadow-[inset_0_0_100px_rgba(255,253,245,0.85)] animate-pulse" />
            )}

            {/* Exposure compensation ruler */}
            {!cameraPermissionDenied && (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20">
                <EvRuler ev={look.ev} onChange={(ev) => updateLook({ ev })} />
              </div>
            )}

            {/* Live histogram */}
            {!cameraPermissionDenied && (
              <div className="absolute left-3 bottom-[66px] z-20">
                <LiveHistogram binsRef={histBinsRef} active={previewActive} />
              </div>
            )}

            {/* Tap-to-focus box */}
            {focusPoint && (
              <div
                className="absolute w-16 h-16 border-[1.5px] border-[#FF453A] rounded-sm pointer-events-none -translate-x-1/2 -translate-y-1/2 animate-in zoom-in-75 duration-100 z-20"
                style={{ left: focusPoint.x, top: focusPoint.y }}
              />
            )}

            {/* Film simulation carousel */}
            {!cameraPermissionDenied && (
              <div className="absolute inset-x-0 bottom-0 z-20 pb-1">
                <FilmCarousel value={look.sim} onChange={(id) => updateLook({ sim: id })} />
              </div>
            )}

            {/* Camera offline fallback */}
            {cameraPermissionDenied && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center bg-black text-white/80 space-y-4">
                <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white/70 border border-white/10 shadow-inner">
                  <Camera className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white tracking-wide">Live Camera Ready</h3>
                  <p className="text-xs text-white/50 max-w-xs leading-relaxed">
                    Start the live camera to shoot with film simulations, or import a photo from Photos.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 w-full max-w-xs">
                  <button
                    type="button"
                    onClick={() => void startLiveFeed()}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#FF453A] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Start Live Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push('/photos')}
                    className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-xs flex items-center justify-center gap-2 border border-white/10 active:scale-95 transition-all cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Open Photos</span>
                  </button>
                </div>
              </div>
            )}

            {/* Film roll counter */}
            {look.roll && !cameraPermissionDenied && (
              <div className="absolute top-3 left-3 z-20 pointer-events-none">
                <span className="px-2.5 h-6 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[10px] font-mono font-bold text-white/85 flex items-center">
                  ROLL {String(roll.count).padStart(2, '0')}/{ROLL_SIZE}
                </span>
              </div>
            )}

            {/* Self-timer countdown */}
            {countdown !== null && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCountdown(null);
                }}
                className="absolute inset-0 z-40 bg-black/45 backdrop-blur-[2px] flex flex-col items-center justify-center cursor-pointer"
              >
                <span className="text-7xl font-bold text-white tabular-nums animate-in zoom-in-75 duration-150">
                  {countdown}
                </span>
                <span className="mt-2 text-xs text-white/70">Tap to cancel</span>
              </button>
            )}

            {/* Developing film overlay */}
            {isDeveloping && (
              <div className="absolute inset-0 z-40 bg-black/70 flex flex-col items-center justify-center gap-3">
                <div className="w-9 h-9 rounded-full border-2 border-white/20 border-t-[#FF453A] animate-spin" />
                <span className="text-[11px] font-mono tracking-widest text-white/80 font-bold uppercase">
                  Developing film...
                </span>
              </div>
            )}
          </div>

          {/* Quick control row */}
          <div className="shrink-0 px-4 pt-2 pb-1 flex items-center justify-center gap-3 z-20">
            <button
              type="button"
              onClick={cycleTimer}
              aria-label="Self timer"
              className={`${thumbRowButton} relative ${
                look.timer !== 0
                  ? 'bg-[#FF453A]/20 border-[#FF453A]/60 text-[#FF453A]'
                  : 'bg-white/10 border-white/10 text-white/85'
              }`}
            >
              <Timer className="w-4.5 h-4.5" />
              {look.timer !== 0 && (
                <span className="absolute -bottom-1 px-1 rounded bg-black/80 text-[8px] font-mono font-bold text-[#FF453A]">
                  {look.timer}s
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={cycleZoom}
              aria-label="Zoom"
              className={`${thumbRowButton} bg-white/10 border-white/10 text-white`}
            >
              <span className="text-[11px] font-bold">{formatZoomLabel(opticalZoom)}</span>
            </button>

            <button
              type="button"
              onClick={cycleAspect}
              aria-label="Aspect ratio"
              className={`${thumbRowButton} bg-white/10 border-white/10 text-white`}
            >
              <span className="text-[11px] font-bold">{aspectLabel}</span>
            </button>

            <button
              type="button"
              onClick={cycleGrain}
              aria-label="Film grain"
              className={`${thumbRowButton} relative ${
                look.grain > 0
                  ? 'bg-[#FF453A]/20 border-[#FF453A]/60 text-[#FF453A]'
                  : 'bg-white/10 border-white/10 text-white/85'
              }`}
            >
              <Grip className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => updateLook({ bracket: !look.bracket })}
              aria-label="Film bracketing"
              className={`${thumbRowButton} relative ${
                look.bracket
                  ? 'bg-[#FF453A]/20 border-[#FF453A]/60 text-[#FF453A]'
                  : 'bg-white/10 border-white/10 text-white/85'
              }`}
            >
              <Layers className="w-4.5 h-4.5" />
              {look.bracket && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF453A] text-white text-[8px] font-bold flex items-center justify-center">
                  3
                </span>
              )}
            </button>
          </div>

          {/* Shutter row */}
          <footer className="px-8 py-4 flex items-center justify-around z-30 shrink-0 w-full">
            <button
              type="button"
              onClick={() => router.push('/photos')}
              className="w-12 h-12 rounded-xl overflow-hidden border-2 border-white/50 active:scale-90 transition-transform shadow-md bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
              title="Open Photos"
              aria-label="Open Photos"
            >
              {latestPhoto?.thumb ? (
                <img src={latestPhoto.thumb} alt="Latest photo" className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="w-5 h-5 text-white/80" />
              )}
            </button>

            <button
              type="button"
              onClick={handleShutterPress}
              disabled={isDeveloping}
              className="w-[72px] h-[72px] rounded-full border-[3.5px] border-white p-1 flex items-center justify-center active:scale-90 transition-transform shadow-2xl focus:outline-none shrink-0 relative disabled:opacity-60 cursor-pointer"
              aria-label="Take photograph"
            >
              <div className="w-full h-full rounded-full bg-white active:bg-gray-200 transition-colors shadow-inner" />
            </button>

            <button
              type="button"
              onClick={toggleCameraFacing}
              aria-label="Flip camera"
              className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 text-white flex items-center justify-center active:scale-90 transition-all shadow-md shrink-0 cursor-pointer"
            >
              <SwitchCamera className="w-5 h-5" />
            </button>
          </footer>
        </>
      ) : (
        // ============================================================
        // REVIEW: recompose / 3D / depth (existing pipeline, film baked in)
        // ============================================================
        <>
          <header
            className="w-full px-4 pb-2 z-30 flex items-center justify-between text-white bg-black shrink-0 relative"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 48px), 48px)' }}
          >
            <div className="flex items-center gap-1.5 shrink-0 z-10">
              <button
                type="button"
                onClick={handleRetake}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-90 transition-all border border-white/15 cursor-pointer"
                title="Retake photograph"
                aria-label="Retake photograph"
              >
                <RotateCcw className="w-4 h-4 text-[#FF453A]" />
              </button>
            </div>

            <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10">
              <div className="h-9 px-3 rounded-full bg-white/15 text-white/90 text-[11px] font-bold tracking-wider font-mono border border-white/15 flex items-center justify-center shrink-0">
                {capturedImageSrc ? 'REVIEW' : 'CAMERA'}
              </div>
            </div>

            <div className="flex items-center justify-end shrink-0 z-10">
              {capturedImageSrc && (
                <button
                  type="button"
                  onClick={() => void handleExport()}
                  disabled={isExporting}
                  className="h-9 px-3.5 rounded-full bg-[#FF453A] hover:bg-[#FF453A]/90 text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-90 transition-all shadow-xs cursor-pointer shrink-0 border border-[#FF453A]/60"
                  title="Export composed photograph"
                >
                  {isExporting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>Save</span>
                </button>
              )}
            </div>

            <input
              ref={nativeCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleFileUpload}
            />
          </header>

          {/* Main stage */}
          <div className="flex-1 min-h-0 relative flex items-center justify-center bg-black overflow-hidden select-none">
            {shutterFlashing && (
              <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-out fade-out duration-150" />
            )}

            {isAnalyzing && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-xs z-40 flex flex-col items-center justify-center gap-3">
                <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-[#FF453A] animate-spin" />
                <span className="text-xs font-mono tracking-widest text-[#FF453A] font-bold uppercase">
                  Analyzing Saliency &amp; Depth...
                </span>
              </div>
            )}

            <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black">
              {!isLiveCamera && cameraMode === 'RECOMPOSE' && capturedImageSrc && (
                <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
                  <img
                    src={capturedImageSrc}
                    alt="Captured Photograph"
                    className="max-h-[72vh] max-w-full object-contain block mx-auto"
                  />
                  <CompositionGrid crop={selectedCrop} analysis={analysis} gridType={gridOverlay} />
                </div>
              )}

              {!isLiveCamera && cameraMode === 'PHOTO' && capturedImageSrc && (
                <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
                  <img
                    src={capturedImageSrc}
                    alt="Photograph"
                    className="max-h-[72vh] max-w-full object-contain block mx-auto"
                  />
                </div>
              )}

              {!isLiveCamera && cameraMode === '3D_CAMERA' && (
                <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
                  <canvas
                    ref={cameraCanvasRef}
                    className="max-h-[72vh] max-w-full object-contain block mx-auto shadow-2xl"
                  />
                </div>
              )}

              {!isLiveCamera && cameraMode === 'DEPTH' && (
                <div className="relative max-h-full max-w-full flex items-center justify-center bg-black">
                  <canvas
                    ref={depthCanvasRef}
                    className="max-h-[72vh] max-w-full object-contain block mx-auto shadow-2xl"
                  />
                </div>
              )}

              {!isLiveCamera && !capturedImageSrc && (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-black text-white/80 space-y-4">
                  <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white/70 border border-white/10 shadow-inner">
                    <Camera className="w-8 h-8" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white tracking-wide">Live Camera Ready</h3>
                    <p className="text-xs text-white/50 max-w-xs leading-relaxed">
                      Start the live camera or open Photos to pick a shot for recompose and 3D depth analysis.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 w-full max-w-xs">
                    <button
                      type="button"
                      onClick={() => void startLiveFeed()}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#FF453A] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Start Live Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/photos')}
                      className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-xs flex items-center justify-center gap-2 border border-white/10 active:scale-95 transition-all cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Open Photos</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Film bracket variants */}
          {!isLiveCamera && bracketVariants.length > 1 && (
            <div className="px-4 py-2 flex items-center justify-center gap-2 overflow-x-auto scrollbar-hide z-20 bg-black shrink-0">
              {bracketVariants.map((variant, idx) => {
                const isSel = activeVariantIdx === idx;
                return (
                  <button
                    key={variant.simId}
                    type="button"
                    onClick={() => {
                      setActiveVariantIdx(idx);
                      setCapturedImageSrc(variant.url);
                    }}
                    className={`h-14 w-14 rounded-xl overflow-hidden border-2 shrink-0 active:scale-95 transition-all cursor-pointer ${
                      isSel ? 'border-[#FF453A]' : 'border-white/15 opacity-70'
                    }`}
                    title={variant.simName}
                    aria-label={`Film variant ${variant.simName}`}
                  >
                    <img src={variant.url} alt={variant.simName} className="w-full h-full object-cover block" />
                  </button>
                );
              })}
              <div className="ml-1 flex flex-col justify-center">
                <span className="text-[10px] font-mono uppercase tracking-wider text-white/45">Film bracket</span>
                <span className="text-xs font-bold text-white">{bracketVariants[activeVariantIdx]?.simName}</span>
              </div>
            </div>
          )}

          {/* AI framing recommendations */}
          {!isLiveCamera && cameraMode === 'RECOMPOSE' && candidates.length > 0 && (
            <div className="px-4 py-2 flex items-center justify-center gap-2 overflow-x-auto scrollbar-hide z-20 bg-black shrink-0">
              {candidates.map((c, idx) => {
                const isSel = selectedCropIndex === idx;
                const displayName = c.presetName
                  .replace(' Symmetry', '')
                  .replace(' Narrative', '')
                  .replace('Intimate ', '');

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCropIndex(idx)}
                    className={`py-1.5 px-3.5 rounded-full text-xs font-semibold flex items-center gap-2 transition-all active:scale-95 whitespace-nowrap cursor-pointer ${
                      isSel
                        ? 'bg-[#FF453A] text-white font-extrabold shadow-md scale-105'
                        : 'bg-white/10 text-white/70 hover:text-white border border-white/10'
                    }`}
                  >
                    <span>{displayName}</span>
                    <span className={`text-[11px] font-mono ${isSel ? 'text-white/85 font-black' : 'text-[#FF453A]'}`}>
                      {c.compositionScore}%
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 3D virtual camera sliders */}
          {!isLiveCamera && cameraMode === '3D_CAMERA' && (
            <div className="px-6 py-2 flex items-center justify-between gap-4 z-20 bg-black max-w-md mx-auto w-full shrink-0">
              <div className="flex-1 flex flex-col items-center">
                <span className="text-[9px] font-mono text-white/50 uppercase">Pan (X)</span>
                <input
                  type="range"
                  min="-0.05"
                  max="0.05"
                  step="0.002"
                  value={virtualPanX}
                  onChange={(e) => setVirtualPanX(parseFloat(e.target.value))}
                  className="w-full accent-[#FF453A] cursor-pointer"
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
                  className="w-full accent-[#FF453A] cursor-pointer"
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
                  className="w-full accent-[#FF453A] cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setVirtualPanX(0);
                  setVirtualPanY(0);
                  setVirtualZoom(1.06);
                  setVirtualTilt(0);
                }}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                title="Reset"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Mode carousel */}
          <div className="py-1.5 flex items-center justify-center gap-6 text-[12px] font-bold tracking-widest uppercase z-20 bg-black font-mono shrink-0">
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
                  type="button"
                  onClick={() => {
                    if (m.id === 'PHOTO') {
                      handleRetake();
                    } else {
                      setCameraMode(m.id as CameraMode);
                    }
                  }}
                  className={`transition-all py-1 px-2 cursor-pointer ${
                    active ? 'text-[#FF453A] font-extrabold scale-105' : 'text-white/40 hover:text-white/70'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Bottom controls */}
          <footer className="px-8 py-5 flex items-center justify-around z-30 bg-black shrink-0 w-full">
            <button
              type="button"
              onClick={handleRetake}
              className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center active:scale-90 transition-transform shadow-md shrink-0 border border-white/15 cursor-pointer"
              title="Retake photograph"
              aria-label="Retake photograph"
            >
              <RotateCcw className="w-5 h-5 text-[#FF453A]" />
            </button>

            <button
              type="button"
              onClick={handleRetake}
              disabled={isExporting}
              className="w-[72px] h-[72px] rounded-full border-[3.5px] border-white p-1 flex items-center justify-center active:scale-90 transition-transform shadow-2xl focus:outline-none shrink-0 relative cursor-pointer"
              aria-label="Retake photograph"
              title="Retake photograph"
            >
              <div className="w-full h-full rounded-full bg-white active:bg-gray-200 transition-colors shadow-inner flex items-center justify-center">
                <Camera className="w-6 h-6 text-black" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (capturedImageSrc) {
                  setIsTelegramShareOpen(true);
                } else {
                  router.push('/photos');
                }
              }}
              className="w-12 h-12 rounded-full flex items-center justify-center active:scale-90 transition-transform shadow-md shrink-0 border bg-[#0088cc] hover:bg-[#0088cc]/90 border-[#0088cc]/50 text-white cursor-pointer"
              title="Send to Telegram in full quality"
              aria-label="Send to Telegram in full quality"
            >
              <Send className="w-5 h-5 fill-current -ml-0.5" />
            </button>
          </footer>
        </>
      )}

      {/* Global shutter flash */}
      {showLive && shutterFlashing && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-out fade-out duration-150" />
      )}

      {/* Q Menu */}
      <QMenuSheet
        isOpen={qOpen && showLive && !cameraPermissionDenied}
        onClose={() => setQOpen(false)}
        look={look}
        onUpdate={updateLook}
        recipes={recipes}
        activeRecipeId={activeRecipeId}
        onCycleRecipe={cycleRecipe}
        onApplyRecipe={applyRecipeById}
        onSaveRecipe={saveRecipe}
        onToggleLevel={() => void toggleLevel()}
      />

      {/* Send to Telegram sheet */}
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
