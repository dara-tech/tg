'use client';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronDown,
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
  SlidersHorizontal,
  RectangleHorizontal,
  Sun,
  Film,
  Mic,
  MicOff,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Lock,
  LayoutGrid,
  Waves,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/ui/Toast';
import type { CropCandidate, DepthResult } from './types';
import { analyzeImage } from './engine/analysis';
import { generateCompositionSuggestions } from './engine/composition';
import { estimateDepth, renderDepthBlurToCanvas, renderDepthMapToCanvas } from './engine/depth';
import { renderVirtualCamera } from './engine/camera';
import { getComposedPhotographBlob } from './engine/export';
import {
  autoSavePhotoToPhotos,
  canAutoSaveToPhotos,
  extensionForBlob,
  savePhotoToDevice,
  savePhotoToastMessage,
} from './saveToPhotos';
import { CompositionGrid } from './components/CompositionGrid';
import { TelegramShareSheet } from './components/TelegramShareSheet';
import { calculateSensorCrop } from './engine/optical';
import { setDeviceTorch } from './engine/lighting';
import {
  FILM_ASPECTS,
  FILM_SIMS,
  applyFilmToImageData,
  applyRecipeToLook,
  compileFilm,
  getCineProfile,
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
import {
  applyExposureCompensation,
  applyFocusDistance,
  applyTapFocus,
  applyZoomConstraint,
  clampToRange,
  listVideoInputs,
  readHwCapabilities,
  type HwCapabilities,
  type HwRange,
  type VideoInputInfo,
} from './engine/hardware';
import { drawOverlays } from './engine/computational';
import { formatShutterLabel, scoreSharpness } from './engine/cameraOs';
import {
  applyFilmLocally,
  computeDepthBlur,
  computeFilmAndSuperRes,
  computeFilmInWorker,
  computeFocusStack,
  computeHdrFuse,
  computeHdrVirtual,
  computeLongExposure,
  computeNightStack,
  computePortrait,
  computeReflectionRemoval,
  computeRelight,
  computeSteadyStack,
  computeSuperRes,
} from './engine/captureCompute';
import { STAB_CROP_MARGIN, SoftStabilizer } from './engine/softStabilizer';
import {
  analyzeCompositionLive,
  analyzeScene,
  analyzeSceneInsight,
  motionScore,
  recommendedShutter,
  sampleLumaGrid,
  type CoachInfo,
  type SceneInsight,
  type SceneMode,
} from './engine/scene';
import { EvRuler } from './components/EvRuler';
import { LiveHistogram } from './components/LiveHistogram';
import { HorizonLevel } from './components/HorizonLevel';
import {
  ControlsSheet,
  FilmPickerSheet,
  type ControlsTab,
} from './components/ControlsSheet';
import { ReviewStudioSheet } from './components/ReviewStudioSheet';
import {
  VideoControlsSheet,
  type VideoQuality,
  type VideoFps,
  type VideoGrid,
} from './components/VideoControlsSheet';
import { ClipAdjustSheet } from './components/ClipAdjustSheet';
import {
  DEFAULT_CLIP_GRADE,
  createClipGrader,
  isDefaultClipGrade,
  renderGradedClip,
  type ClipGrade,
  type ClipGrader,
} from './engine/clipGrade';
import { addPhoto, getLatestPhoto, subscribePhotos, type PhotoMeta } from './photoLibrary.service';
import { uploadAndSendMedia } from '@/services/telegram.real';
import type { NormalizedDialog } from '@/store/dialogs.store';

type CameraMode = 'PHOTO' | 'RECOMPOSE' | '3D_CAMERA' | 'DEPTH';
type DevelopStage =
  | 'film'
  | 'hdr'
  | 'night'
  | 'burst'
  | 'long'
  | 'stack'
  | 'motion'
  | 'steady'
  | 'ai';
type ShootMode = 'photo' | 'video';

interface RecordedClip {
  url: string;
  blob: Blob;
  mimeType: string;
  duration: number;
  width: number;
  height: number;
  aspect: number;
  frameLabel: string;
  bitrate: number;
  quality: VideoQuality;
  fps: VideoFps;
  muted: boolean;
}

interface BracketVariant {
  simId: FilmSimId;
  simName: string;
  url: string;
}

const VIDEO_QUALITY_DIMS: Record<VideoQuality, { width: number; height: number }> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '4K': { width: 3840, height: 2160 },
};
const VIDEO_BITRATES: Record<VideoQuality, number> = {
  '720p': 4_000_000,
  '1080p': 8_000_000,
  '4K': 24_000_000,
};
const VIDEO_GRID_ORDER: VideoGrid[] = ['off', 'thirds', 'golden', 'center'];

type VideoFrameRatio = 'native' | '9:16' | '3:4' | '1:1' | '4:3' | '16:9';
const VIDEO_FRAME_RATIO_ORDER: VideoFrameRatio[] = ['native', '9:16', '3:4', '1:1', '4:3', '16:9'];
const VIDEO_FRAME_RATIO_VALUES: Record<Exclude<VideoFrameRatio, 'native'>, number> = {
  '9:16': 9 / 16,
  '3:4': 3 / 4,
  '1:1': 1,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
};

function formatClipTime(sec: number) {
  const total = Math.max(0, Math.floor(sec));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function frameLabelForAspect(aspect: number): string {
  if (!Number.isFinite(aspect) || aspect <= 0) return '9:16';
  if (aspect > 1.6) return '16:9';
  if (aspect < 0.65) return '9:16';
  if (aspect > 1.25) return '4:3';
  if (aspect < 0.8) return '3:4';
  return '1:1';
}

// Output size for a recording: quality long edge with the on-screen frame aspect.
function videoOutputDims(quality: VideoQuality, aspect: number) {
  const dims = VIDEO_QUALITY_DIMS[quality];
  const long = Math.max(dims.width, dims.height);
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  let w: number;
  let h: number;
  if (safeAspect >= 1) {
    w = long;
    h = Math.round(long / safeAspect);
  } else {
    h = long;
    w = Math.round(long * safeAspect);
  }
  w = Math.max(2, w - (w % 2));
  h = Math.max(2, h - (h % 2));
  return { w, h };
}

// Paints exactly what the viewfinder shows: cover-crop to the frame aspect, then digital zoom.
// When a stabilization correction is supplied the crop window shrinks by the safety margin and
// slides inside it (offset = correction × margin), so the window never leaves the source frame.
function drawVideoCoverFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  outW: number,
  outH: number,
  zoom: number,
  stab?: { x: number; y: number } | null
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || outW < 2 || outH < 2) return;
  const targetAspect = outW / outH;
  let baseSw: number;
  let baseSh: number;
  if (vw / vh > targetAspect) {
    baseSh = vh;
    baseSw = vh * targetAspect;
  } else {
    baseSw = vw;
    baseSh = vw / targetAspect;
  }
  const z = Math.max(1, zoom || 1);
  const sw = baseSw / z;
  const sh = baseSh / z;
  const sx = (vw - sw) / 2;
  const sy = (vh - sh) / 2;
  if (!stab) {
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
    return;
  }
  const marginX = sw * STAB_CROP_MARGIN;
  const marginY = sh * STAB_CROP_MARGIN;
  const cx = Math.max(-1, Math.min(1, stab.x));
  const cy = Math.max(-1, Math.min(1, stab.y));
  ctx.drawImage(
    video,
    sx + marginX + cx * marginX,
    sy + marginY + cy * marginY,
    sw - marginX * 2,
    sh - marginY * 2,
    0,
    0,
    outW,
    outH
  );
}

function applyVideoStabilization(track: MediaStreamTrack | null, on: boolean) {
  if (!track) return;
  try {
    const p = track.applyConstraints({
      advanced: [{ videoStabilizationMode: on ? 1 : 0 }],
    } as unknown as MediaTrackConstraints);
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // stabilization constraint unsupported on this device
  }
}

const ROLL_KEY = 'tg_film_roll_v1';
const ROLL_SIZE = 36;
const NIGHT_FRAMES = 4;
const LONG_FRAMES = 10;
const FOCUS_FRAMES = 5;
const BURST_FRAMES = 6;
const MOTION_FRAMES = 3;
const STEADY_FRAMES = 4;
const STEADY_MAX_DIM = 1920;
// Keep the working frame bounded so film rendering / multi-frame merging stay snappy even when
// the camera stream or an ImageCapture still is far larger than the screen.
const CAPTURE_MAX_DIM = 2560;
const MULTI_FRAME_MAX_DIM = 1600;
// Give real phone cameras time to return a full-quality still; only fall back to the
// preview frame when takePhoto genuinely stalls.
const RAW_PHOTO_TIMEOUT_MS = 1200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function lensFocalBase(lens: VideoInputInfo | undefined): number {
  if (!lens) return 1;
  if (lens.kind === 'ultrawide') return 0.5;
  if (lens.kind === 'tele') {
    const n = parseFloat(lens.lensLabel);
    return Number.isFinite(n) ? n : 2;
  }
  return 1;
}

const HTP_CLIP_LEVEL = 250;
const HTP_CLIP_TARGET = 0.025;
const HTP_MAX_PULL = 1.2;
const HTP_PULL_STEP = 0.1;

/** Normalised histogram of each sampled pixel's brightest channel. */
function measureMaxChannelHistogram(data: Uint8ClampedArray): Float32Array {
  const hist = new Float32Array(256);
  const total = Math.floor(data.length / 4);
  if (total <= 0) return hist;
  const step = Math.max(1, Math.floor(total / 40000));
  let count = 0;
  for (let px = 0; px < total; px += step) {
    const i = px * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const m = r > g ? (r > b ? r : b) : g > b ? g : b;
    hist[m]++;
    count++;
  }
  if (count > 0) {
    for (let b = 0; b < 256; b++) hist[b] /= count;
  }
  return hist;
}

/** Smallest exposure pull (stops, positive) that pulls clipping under the guard target. */
function highlightGuardPull(hist: Float32Array): number {
  // Pixels at 255 hide a range of real radiance; model it as uniform up to 2× sensor scale
  // so heavy clipping demands a stronger pull instead of a trivial 0.1 stop.
  const HIDDEN_TAIL = 2;
  const steps = Math.round(HTP_MAX_PULL / HTP_PULL_STEP);
  for (let k = 0; k <= steps; k++) {
    const p = k * HTP_PULL_STEP;
    const gain = Math.pow(2, p);
    const start = Math.ceil(HTP_CLIP_LEVEL * gain);
    let clipped = 0;
    for (let b = Math.max(250, start); b < 255; b++) clipped += hist[b];
    if (gain < HIDDEN_TAIL) {
      clipped += hist[255] * ((HIDDEN_TAIL - gain) / (HIDDEN_TAIL - 1));
    }
    if (clipped <= HTP_CLIP_TARGET) return Math.round(p * 10) / 10;
  }
  return HTP_MAX_PULL;
}

/** Center-crops + scales a raw frame to the target aspect, capped at maxDim (Infinity = native). */
function fitCanvas(
  src: CanvasImageSource,
  sw: number,
  sh: number,
  aspect: number,
  maxDim: number
): HTMLCanvasElement | null {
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
  const k = Math.min(1, maxDim / Math.max(1, cw, ch));
  const outW = Math.max(1, Math.round(cw * k));
  const outH = Math.max(1, Math.round(ch * k));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(src, sx, sy, cw, ch, 0, 0, outW, outH);
  return canvas;
}

function canvasToImageData(canvas: HTMLCanvasElement): ImageData | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function bufferToImageData(data: Uint8ClampedArray, width: number, height: number): ImageData {
  return new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height);
}

/** Raw RGBA capture buffer shared across pipeline stages (avoids canvas round-trips). */
interface PixelFrame {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

function imageDataToCanvas(data: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = data.width;
  canvas.height = data.height;
  canvas.getContext('2d')?.putImageData(data, 0, 0);
  return canvas;
}

export default function PhotographyScreen() {
  const router = useRouter();
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const viewfinderRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const histBinsRef = useRef<Float32Array>(new Float32Array(96));
  const [viewfinderBox, setViewfinderBox] = useState<{ w: number; h: number } | null>(null);

  // Camera state
  const [cameraMode, setCameraMode] = useState<CameraMode>('PHOTO');
  const [isLiveCamera, setIsLiveCamera] = useState<boolean>(true);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('environment');
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState<boolean>(false);
  const [cameraErrorKind, setCameraErrorKind] = useState<'denied' | 'offline' | null>(null);
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const flashOnRef = useRef(flashOn);
  flashOnRef.current = flashOn;
  const [screenFillLight, setScreenFillLight] = useState<boolean>(false);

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
  const [controlsOpen, setControlsOpen] = useState(false);
  const [controlsTab, setControlsTab] = useState<ControlsTab>('look');
  const [filmSheetOpen, setFilmSheetOpen] = useState(false);
  const [proHud, setProHud] = useState(false);
  const [showHistogram, setShowHistogram] = useState(false);
  const [showEvRuler, setShowEvRuler] = useState(false);
  const [autoSceneMode, setAutoSceneMode] = useState<SceneMode>(null);

  // CAMERA OS state
  const [sceneInsight, setSceneInsight] = useState<SceneInsight | null>(null);
  const sceneInsightRef = useRef<SceneInsight | null>(null);
  const [coachInfo, setCoachInfo] = useState<CoachInfo | null>(null);
  const coachRef = useRef<CoachInfo | null>(null);
  coachRef.current = coachInfo;
  const [motionInfo, setMotionInfo] = useState<{ score: number; shutterLabel: string } | null>(null);
  const prevGridRef = useRef<Uint8Array | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioBusy, setStudioBusy] = useState(false);
  const [relightActive, setRelightActive] = useState(false);
  const relightBaseRef = useRef<string | null>(null);
  const relightUrlRef = useRef<string | null>(null);
  const preserveSourceSwapRef = useRef(false);

  // Review compare (original vs current) and photo frame
  const [compareOriginalSrc, setCompareOriginalSrc] = useState<string | null>(null);
  const compareOriginalUrlRef = useRef<string | null>(null);
  const compareBuildTokenRef = useRef(0);
  const [comparing, setComparing] = useState(false);
  const comparingRef = useRef(false);
  const [compareSplit, setCompareSplit] = useState(42);
  const comparePressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comparePressRef = useRef<{ pointerId: number; startX: number; startY: number; rectLeft: number; rectWidth: number } | null>(null);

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
  const [developStage, setDevelopStage] = useState<DevelopStage>('film');
  const [developDetail, setDevelopDetail] = useState<string>('');
  const [captureStats, setCaptureStats] = useState<{
    totalMs: number;
    frames: number;
    mode: string;
  } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [bracketVariants, setBracketVariants] = useState<BracketVariant[]>([]);
  const [activeVariantIdx, setActiveVariantIdx] = useState<number>(0);
  const [roll, setRoll] = useState<{ id: string; count: number }>(() => loadRoll());
  const rollRef = useRef(roll);
  rollRef.current = roll;

  // Tap-to-focus coordinates
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bracketRenderTokenRef = useRef(0);

  // Video capture state
  const [shootMode, setShootMode] = useState<ShootMode>('photo');
  const shootModeRef = useRef<ShootMode>(shootMode);
  shootModeRef.current = shootMode;
  const [micOn, setMicOn] = useState<boolean>(true);
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('1080p');
  const [videoFps, setVideoFps] = useState<VideoFps>(30);
  const [videoStab, setVideoStab] = useState<boolean>(true);
  const videoStabRef = useRef<boolean>(videoStab);
  videoStabRef.current = videoStab;
  const [videoFrameRatio, setVideoFrameRatio] = useState<VideoFrameRatio>('native');
  const videoFrameRatioRef = useRef<VideoFrameRatio>(videoFrameRatio);
  videoFrameRatioRef.current = videoFrameRatio;
  const [videoControlsOpen, setVideoControlsOpen] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const isRecordingRef = useRef<boolean>(isRecording);
  isRecordingRef.current = isRecording;
  const [isRecordingPaused, setIsRecordingPaused] = useState<boolean>(false);
  const [recordedClip, setRecordedClip] = useState<RecordedClip | null>(null);
  const [isClipPreviewOpen, setIsClipPreviewOpen] = useState<boolean>(false);
  const [clipPlaying, setClipPlaying] = useState<boolean>(false);
  const [clipTime, setClipTime] = useState<number>(0);
  const [clipMuted, setClipMuted] = useState<boolean>(false);
  const clipUrlRef = useRef<string | null>(null);
  const clipVideoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStartedAtRef = useRef<number>(0);
  const recPausedMsRef = useRef<number>(0);
  const recPauseStartedAtRef = useRef<number>(0);
  const recTimerTextRef = useRef<HTMLSpanElement>(null);
  const recStripMetaRef = useRef<HTMLSpanElement>(null);
  const [recordingAspect, setRecordingAspect] = useState<number | null>(null);
  const recordingAspectRef = useRef<number | null>(null);
  const recDrawCancelRef = useRef<(() => void) | null>(null);
  const recRawFallbackRef = useRef<boolean>(false);
  const recDimsRef = useRef<{ w: number; h: number } | null>(null);
  const recCanvasTrackRef = useRef<MediaStreamTrack | null>(null);
  const recAudioCtxRef = useRef<AudioContext | null>(null);
  const recAudioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recAudioSrcRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const recSwapAudioRef = useRef<((stream: MediaStream | null) => void) | null>(null);

  // Clip color adjust (post-capture, like Pro grading)
  const [clipGrade, setClipGrade] = useState<ClipGrade>(DEFAULT_CLIP_GRADE);
  const clipGradeRef = useRef<ClipGrade>(clipGrade);
  clipGradeRef.current = clipGrade;
  const [clipAdjustOpen, setClipAdjustOpen] = useState<boolean>(false);
  const [clipGradeProgress, setClipGradeProgress] = useState<number | null>(null);
  const gradingClipRef = useRef<boolean>(false);
  const clipPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const clipGraderRef = useRef<ClipGrader | null>(null);
  const clipTimeTextRef = useRef<HTMLSpanElement>(null);
  const clipScrubRef = useRef<HTMLInputElement>(null);

  // Active captured / loaded image
  const [capturedImageSrc, setCapturedImageSrc] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<Awaited<ReturnType<typeof analyzeImage>> | null>(null);
  const [candidates, setCandidates] = useState<CropCandidate[]>([]);
  const [selectedCropIndex, setSelectedCropIndex] = useState<number>(0);
  const [customCrop, setCustomCrop] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [depthResult, setDepthResult] = useState<DepthResult | null>(null);
  const [sourceVersion, setSourceVersion] = useState<number>(0);

  // 3D Virtual Camera Parameters
  const [virtualPanX, setVirtualPanX] = useState<number>(0);
  const [virtualPanY, setVirtualPanY] = useState<number>(0);
  const [virtualZoom, setVirtualZoom] = useState<number>(1.06);
  const [virtualTilt, setVirtualTilt] = useState<number>(0);
  const [depthIntensity, setDepthIntensity] = useState<number>(0.85);

  // Review depth-of-field controls
  const [depthView, setDepthView] = useState<'map' | 'blur'>('map');
  const [dofStrength, setDofStrength] = useState<number>(55);
  const [dofFocus, setDofFocus] = useState<number>(0.72);
  const [dofBusy, setDofBusy] = useState<boolean>(false);
  const [dofApplied, setDofApplied] = useState<boolean>(false);
  const depthBlurCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dofBaseUrlRef = useRef<string | null>(null);
  const dofUrlRef = useRef<string | null>(null);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isTelegramShareOpen, setIsTelegramShareOpen] = useState<boolean>(false);
  const [isSendingToTelegram, setIsSendingToTelegram] = useState<boolean>(false);

  // Optical + hardware state
  const [opticalZoom, setOpticalZoom] = useState<number>(1.0);
  const [hwZoomApplied, setHwZoomApplied] = useState<number>(1.0);
  const [lenses, setLenses] = useState<VideoInputInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [hwCaps, setHwCaps] = useState<HwCapabilities | null>(null);
  const [streamInfo, setStreamInfo] = useState<{
    width: number;
    height: number;
    frameRate: number;
  } | null>(null);
  const [hwEv, setHwEv] = useState<number>(0);

  const opticalZoomRef = useRef(opticalZoom);
  opticalZoomRef.current = opticalZoom;
  const digitalZoom = Math.max(1, opticalZoom / Math.max(1, hwZoomApplied));
  const digitalZoomRef = useRef(digitalZoom);
  digitalZoomRef.current = digitalZoom;
  const hwZoomAppliedRef = useRef(hwZoomApplied);
  hwZoomAppliedRef.current = hwZoomApplied;
  const activeDeviceIdRef = useRef<string | null>(activeDeviceId);
  activeDeviceIdRef.current = activeDeviceId;
  const hwEvRef = useRef(hwEv);
  hwEvRef.current = hwEv;
  const hwEvRangeRef = useRef<HwRange | null>(null);
  hwEvRangeRef.current = hwCaps?.exposureCompensation ?? null;
  const hwCapsRef = useRef<HwCapabilities | null>(null);
  hwCapsRef.current = hwCaps;

  const pinchDistanceRef = useRef<number | null>(null);
  const initialPinchZoomRef = useRef<number>(1.0);

  // References
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const feedSeqRef = useRef(0);
  const captureInFlightRef = useRef(false);
  const sendingRef = useRef(false);
  const importedUrlRef = useRef<string | null>(null);
  const bracketVariantsRef = useRef(bracketVariants);
  const lastZoomSubmitRef = useRef(0);
  const lastHwZoomReqRef = useRef<number | null>(null);
  const filmCacheRef = useRef<{
    sig: string;
    film: ReturnType<typeof compileFilm>;
  } | null>(null);
  const sceneRef = useRef<SceneMode>(null);

  const selectedCrop: CropCandidate | null = (() => {
    const base = candidates[selectedCropIndex] || candidates[0] || null;
    if (!base) return null;
    if (!customCrop) return base;
    return {
      ...base,
      ...customCrop,
      id: 'crop_custom',
      presetName: 'Custom Crop',
      description: 'Manual crop',
    };
  })();
  const sim = getFilmSim(look.sim);
  const showLive = isLiveCamera && !capturedImageSrc;
  const nativeVideoAspect =
    streamInfo && streamInfo.width > 0 && streamInfo.height > 0
      ? streamInfo.width / streamInfo.height
      : 9 / 16;
  const selectedVideoAspect =
    videoFrameRatio === 'native' ? nativeVideoAspect : VIDEO_FRAME_RATIO_VALUES[videoFrameRatio];
  const frozenVideoAspect = shootMode === 'video' && isRecording && recordingAspect ? recordingAspect : null;
  const videoFrameAspect = frozenVideoAspect ?? selectedVideoAspect;
  const videoFrameRatioLabel =
    videoFrameRatio === 'native' ? frameLabelForAspect(nativeVideoAspect) : videoFrameRatio;
  const frameSize = (() => {
    if (!viewfinderBox || viewfinderBox.w <= 0 || viewfinderBox.h <= 0) return null;
    const aspect =
      shootMode === 'video'
        ? videoFrameAspect
        : look.aspect > 0
          ? look.aspect
          : 4 / 3;
    let fw = viewfinderBox.w;
    let fh = fw / aspect;
    if (fh > viewfinderBox.h) {
      fh = viewfinderBox.h;
      fw = fh * aspect;
    }
    return { w: Math.max(1, Math.round(fw)), h: Math.max(1, Math.round(fh)) };
  })();
  const videoFrameLabel = frameLabelForAspect(videoFrameAspect);
  const videoGridLabel =
    look.grid === 'thirds'
      ? 'Thirds'
      : look.grid === 'golden'
        ? 'Golden'
        : look.grid === 'center'
          ? 'Center'
          : look.grid === 'diagonal'
            ? 'Grid'
            : 'Off';
  const activeLens = lenses.find((l) => l.deviceId === activeDeviceId);
  const focalMm = Math.round(24 * lensFocalBase(activeLens) * opticalZoom);
  const zoomRangeMin = hwCaps?.zoom ? Math.min(1, hwCaps.zoom.min) : 1;
  const zoomRangeMax = hwCaps?.zoom ? Math.max(hwCaps.zoom.max, 8) : 8;
  const zoomModeLabel =
    digitalZoom > 1.01
      ? hwZoomApplied > 1.001
        ? 'Hybrid zoom'
        : `Digital crop ${Number(digitalZoom.toFixed(1))}×`
      : hwCaps?.zoom
        ? 'Sensor zoom'
        : 'Full frame';

  // -------------------------------------------------------------
  // 1. Initialize real live device camera + probe hardware
  // -------------------------------------------------------------
  const startLiveFeed = useCallback(async () => {
    setCameraPermissionDenied(false);
    setCameraErrorKind(null);
    setIsLiveCamera(true);
    const seq = ++feedSeqRef.current;

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      lastHwZoomReqRef.current = null;

      const isVideoMode = shootMode === 'video';
      const deviceId = activeDeviceIdRef.current;
      const videoDims = VIDEO_QUALITY_DIMS[videoQuality];
      const attempts: MediaTrackConstraints[] = isVideoMode
        ? deviceId
          ? [
              {
                deviceId: { exact: deviceId },
                width: { ideal: videoDims.width },
                height: { ideal: videoDims.height },
                frameRate: { ideal: videoFps },
              },
              {
                deviceId: { exact: deviceId },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                frameRate: { ideal: videoFps },
              },
              { deviceId: { exact: deviceId } },
            ]
          : [
              {
                facingMode: { ideal: cameraFacing },
                width: { ideal: videoDims.width },
                height: { ideal: videoDims.height },
                aspectRatio: { ideal: 16 / 9 },
                frameRate: { ideal: videoFps },
              },
              {
                facingMode: { ideal: cameraFacing },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
                frameRate: { ideal: videoFps },
              },
              {
                facingMode: { ideal: cameraFacing },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              { facingMode: { ideal: cameraFacing } },
              {},
            ]
        : deviceId
          ? [
              { deviceId: { exact: deviceId }, width: { ideal: 4032 }, height: { ideal: 3024 } },
              { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } },
              { deviceId: { exact: deviceId } },
            ]
          : [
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
              {
                facingMode: { ideal: cameraFacing },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
              {
                facingMode: { ideal: cameraFacing },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              { facingMode: { ideal: cameraFacing } },
              {},
            ];

      const wantAudio = isVideoMode && micOn;
      let stream: MediaStream | null = null;
      let lastErr: unknown = null;
      for (const video of attempts) {
        if (seq !== feedSeqRef.current) return;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video, audio: wantAudio });
          break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (!stream && wantAudio) {
        // Some devices reject video+audio together — retry with video only and flag the mic off.
        for (const video of attempts) {
          if (seq !== feedSeqRef.current) return;
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
            break;
          } catch (e) {
            lastErr = e;
          }
        }
        if (stream && seq === feedSeqRef.current) {
          setMicOn(false);
          toast('Microphone unavailable — recording silent video', 'info');
        }
      }
      if (!stream) throw lastErr ?? new Error('Camera unavailable');
      // A newer start (lens/facing switch) won while we were opening the camera
      if (seq !== feedSeqRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      // Mid-recording camera flips keep the recorder's audio destination fed from the new stream.
      recSwapAudioRef.current?.(stream);

      const track = stream.getVideoTracks()[0] ?? null;
      if (track) {
        const caps = readHwCapabilities(track);
        setHwCaps(caps);

        if (isVideoMode && videoStabRef.current) {
          applyVideoStabilization(track, true);
        }

        const settings = (track.getSettings?.() ?? {}) as MediaTrackSettings & {
          deviceId?: string;
        };
        setStreamInfo({
          width: settings.width ?? 0,
          height: settings.height ?? 0,
          frameRate: settings.frameRate ?? 0,
        });
        if (typeof settings.deviceId === 'string' && settings.deviceId) {
          activeDeviceIdRef.current = settings.deviceId;
          setActiveDeviceId(settings.deviceId);
        }

        // Apply zoom: sensor zoom when supported, otherwise digital crop handles the rest.
        // During video recording zoom stays a pure digital crop on the compositor so flipping
        // cameras mid-clip keeps the same framing pipeline.
        let applied = 1;
        if (caps.zoom && !isRecordingRef.current) {
          const z = await applyZoomConstraint(track, opticalZoomRef.current);
          if (z !== null) applied = Math.max(1, z);
        }
        if (seq !== feedSeqRef.current) return;
        lastHwZoomReqRef.current = opticalZoomRef.current;
        hwZoomAppliedRef.current = applied;
        setHwZoomApplied(applied);

        // Re-apply user sensor exposure compensation on the fresh track
        if (caps.exposureCompensation && hwEvRef.current !== 0) {
          await applyExposureCompensation(track, hwEvRef.current);
        } else if (!caps.exposureCompensation && hwEvRef.current !== 0) {
          hwEvRef.current = 0;
          setHwEv(0);
        }

        if (flashOnRef.current && caps.torch) {
          await setDeviceTorch(stream, true);
        }
        if (seq !== feedSeqRef.current) return;

        try {
          const inputs = await listVideoInputs();
          if (seq === feedSeqRef.current) setLenses(inputs);
        } catch {
          // enumeration unavailable — keep current lens list
        }
      }
    } catch (err: any) {
      if (seq !== feedSeqRef.current) return;
      console.warn('Real camera offline or denied:', err);
      const name = err && typeof err.name === 'string' ? err.name : '';
      setCameraErrorKind(
        name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError'
          ? 'denied'
          : 'offline'
      );
      setIsLiveCamera(true);
      setCameraPermissionDenied(true);
    }
  }, [cameraFacing, shootMode, micOn, videoQuality, videoFps]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLiveCamera) {
      void startLiveFeed();
    } else {
      feedSeqRef.current++;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    }

    return () => {
      feedSeqRef.current++;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isLiveCamera, startLiveFeed]);

  // -------------------------------------------------------------
  // 2. Live film preview loop (WYSIWYG processing, zebra/peaking, RGB histogram)
  // -------------------------------------------------------------
  const previewActive =
    showLive && shootMode === 'photo' && !isDeveloping && !cameraPermissionDenied;

  useEffect(() => {
    if (!previewActive) return;

    let raf = 0;
    let frame = 0;
    let lastProcess = 0;
    let lastSceneCheck = 0;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // Throttle film rendering to ~30 fps so the viewfinder stays responsive and cool
      if (now - lastProcess < 31) return;
      const v = videoRef.current;
      const c = previewCanvasRef.current;
      if (!v || !c || v.readyState < 2 || !v.videoWidth) return;
      lastProcess = now;

      const vw = v.videoWidth;
      const vh = v.videoHeight;
      const dz = digitalZoomRef.current;
      const crop = dz > 1.01 ? calculateSensorCrop(vw, vh, dz) : { sx: 0, sy: 0, sw: vw, sh: vh };
      const lk = lookRef.current;
      const scale = Math.min(1, 560 / crop.sw);
      const cw = Math.max(2, Math.round(crop.sw * scale));
      const ch = Math.max(2, Math.round(crop.sh * scale));
      if (c.width !== cw || c.height !== ch) {
        c.width = cw;
        c.height = ch;
      }
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (dz > 1.01) {
        ctx.drawImage(v, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cw, ch);
      } else {
        ctx.drawImage(v, 0, 0, cw, ch);
      }

      const img = ctx.getImageData(0, 0, cw, ch);
      frame++;

      // AI Scene Intelligence on the raw frame (~2 Hz): scene class + Night/HDR detection
      if (now - lastSceneCheck > 450) {
        lastSceneCheck = now;
        const insight = analyzeSceneInsight(img.data, cw, ch);
        sceneInsightRef.current = insight;
        setSceneInsight((prev) =>
          prev &&
          prev.kind === insight.kind &&
          prev.mode === insight.mode &&
          Math.abs(prev.confidence - insight.confidence) < 0.05 &&
          Math.abs(prev.meanLuma - insight.meanLuma) < 4
            ? prev
            : insight
        );
        if (insight.mode !== sceneRef.current) {
          sceneRef.current = insight.mode;
          setAutoSceneMode(insight.mode);
        }

        // Real-time Composition Coach
        const lkScene = lookRef.current;
        if (lkScene.coach) {
          const nextCoach = analyzeCompositionLive(img.data, cw, ch);
          setCoachInfo((prev) =>
            prev &&
            prev.tip === nextCoach.tip &&
            prev.exposureHint === nextCoach.exposureHint &&
            Math.abs(prev.subjectX - nextCoach.subjectX) < 0.025 &&
            Math.abs(prev.subjectY - nextCoach.subjectY) < 0.025
              ? prev
              : nextCoach
          );
        } else if (coachRef.current) {
          setCoachInfo(null);
        }

        // Motion Intelligence: frame-to-frame luma energy → shutter recommendation
        const grid = sampleLumaGrid(img.data, cw, ch);
        const prevGrid = prevGridRef.current;
        prevGridRef.current = grid;
        if (prevGrid) {
          const score = motionScore(prevGrid, grid);
          const shutterSec = recommendedShutter(score);
          const shutterLabel = formatShutterLabel(shutterSec);
          setMotionInfo((prev) =>
            prev && Math.abs(prev.score - score) < 3 && prev.shutterLabel === shutterLabel
              ? prev
              : { score, shutterLabel }
          );
        }
      }

      // Cache the compiled film LUTs between look changes
      let cached = filmCacheRef.current;
      const sig = `${lk.sim}|${lk.ev}|${lk.grain}|${lk.shadow}|${lk.highlight}|${lk.wbShift}|${lk.color}|${lk.clarity}|${lk.cine}|${lk.iso}|${lk.shutter}|${lk.kelvin}|${lk.log}|${lk.raw}|${lk.htpRolloff}|${lk.htpChroma}`;
      if (!cached || cached.sig !== sig) {
        cached = { sig, film: compileFilm(lk) };
        filmCacheRef.current = cached;
      }
      applyFilmToImageData(img.data, cw, ch, cached.film, (frame % 200) + 1);

      // RGB histogram computed before pro overlays so it reflects the real image
      if (frame % 3 === 0) {
        const bins = histBinsRef.current;
        bins.fill(0);
        const d = img.data;
        const total = cw * ch;
        const step = Math.max(1, Math.floor(total / 12000));
        let counted = 0;
        for (let px = 0; px < total; px += step) {
          const i = px * 4;
          bins[d[i] >> 3]++;
          bins[32 + (d[i + 1] >> 3)]++;
          bins[64 + (d[i + 2] >> 3)]++;
          counted++;
        }
        if (counted > 0) {
          for (let b = 0; b < 96; b++) bins[b] /= counted;
        }
      }

      if (lk.zebra || lk.peaking || lk.falseColor) {
        drawOverlays(img.data, cw, ch, {
          zebra: lk.zebra,
          peaking: lk.peaking,
          falseColor: lk.falseColor,
          zebraThreshold: lk.htpRolloff > 0 || lk.htpChroma ? 253 : 242,
        });
      }

      ctx.putImageData(img, 0, 0);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [previewActive]);

  // Track live viewfinder geometry so the capture frame can be letterboxed to the active aspect
  useLayoutEffect(() => {
    if (!showLive) return;
    const el = viewfinderRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setViewfinderBox((prev) => {
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        if (prev && prev.w === w && prev.h === h) return prev;
        return { w, h };
      });
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [showLive]);

  useEffect(() => {
    return () => {
      compareBuildTokenRef.current++;
      if (importedUrlRef.current) {
        URL.revokeObjectURL(importedUrlRef.current);
        importedUrlRef.current = null;
      }
      if (relightUrlRef.current) {
        URL.revokeObjectURL(relightUrlRef.current);
        relightUrlRef.current = null;
      }
      if (dofUrlRef.current) {
        URL.revokeObjectURL(dofUrlRef.current);
        dofUrlRef.current = null;
      }
      if (compareOriginalUrlRef.current) {
        URL.revokeObjectURL(compareOriginalUrlRef.current);
        compareOriginalUrlRef.current = null;
      }
      if (comparePressTimerRef.current) {
        clearTimeout(comparePressTimerRef.current);
        comparePressTimerRef.current = null;
      }
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      bracketRenderTokenRef.current++;
      bracketVariantsRef.current.forEach((v) => URL.revokeObjectURL(v.url));
      recSwapAudioRef.current = null;
      recDrawCancelRef.current?.();
      recDrawCancelRef.current = null;
      if (recAudioSrcRef.current) {
        try {
          recAudioSrcRef.current.disconnect();
        } catch {
          // already detached
        }
        recAudioSrcRef.current = null;
      }
      if (recAudioCtxRef.current) {
        void recAudioCtxRef.current.close().catch(() => {});
        recAudioCtxRef.current = null;
        recAudioDestRef.current = null;
      }
      clipGraderRef.current?.dispose();
      clipGraderRef.current = null;
      const activeRec = recorderRef.current;
      if (activeRec && activeRec.state !== 'inactive') {
        activeRec.onstop = null;
        activeRec.onerror = null;
        try {
          activeRec.stop();
        } catch {
          // already stopped
        }
      }
      recorderRef.current = null;
      if (clipUrlRef.current) {
        URL.revokeObjectURL(clipUrlRef.current);
        clipUrlRef.current = null;
      }
    };
  }, []);

  // -------------------------------------------------------------
  // 3. Deep analysis on captured / imported photograph
  // -------------------------------------------------------------
  useEffect(() => {
    if (!capturedImageSrc) return;

    // Relight swaps only refresh the source pixels; keep crop choice, candidates and depth.
    const preserveAnalysis = preserveSourceSwapRef.current;
    preserveSourceSwapRef.current = false;

    let isCancelled = false;
    sourceImageRef.current = null;
    sourceCanvasRef.current = null;
    if (!preserveAnalysis) {
      setCustomCrop(null);
      setIsAnalyzing(true);
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => {
      if (isCancelled) return;
      setIsAnalyzing(false);
      toast('Could not read that photo', 'error');
    };
    img.src = capturedImageSrc;

    img.onload = async () => {
      if (isCancelled) return;
      sourceImageRef.current = img;
      setSourceVersion((v) => v + 1);

      if (preserveAnalysis) {
        setIsAnalyzing(false);
        return;
      }

      try {
        const result = await analyzeImage(img);
        if (isCancelled) return;
        setAnalysis(result);

        const crops = generateCompositionSuggestions(result, look.aspect);
        setCandidates(crops);
        setSelectedCropIndex(0);
        setCustomCrop(null);

        const depth = estimateDepth(img, result);
        setDepthResult(depth);

        if (depthCanvasRef.current) {
          renderDepthMapToCanvas(depth, depthCanvasRef.current);
        }
        setIsAnalyzing(false);
      } catch (err) {
        console.error('Deep Analysis error:', err);
        if (!isCancelled) setIsAnalyzing(false);
      }
    };

    return () => {
      isCancelled = true;
    };
  }, [capturedImageSrc, look.aspect]); // eslint-disable-line react-hooks/exhaustive-deps

  // -------------------------------------------------------------
  // 4. Render 3D virtual camera parallax canvas
  // -------------------------------------------------------------
  useEffect(() => {
    if (cameraMode !== '3D_CAMERA' || !depthResult || !cameraCanvasRef.current || showLive) {
      return;
    }
    let srcCanvas = sourceCanvasRef.current;
    if (!srcCanvas) {
      const img = sourceImageRef.current;
      if (!img) return;
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return;
      srcCanvas = document.createElement('canvas');
      srcCanvas.width = w;
      srcCanvas.height = h;
      const sctx = srcCanvas.getContext('2d');
      if (!sctx) return;
      sctx.drawImage(img, 0, 0, w, h);
      sourceCanvasRef.current = srcCanvas;
    }

    renderVirtualCamera(
      srcCanvas,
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
  }, [cameraMode, virtualPanX, virtualPanY, virtualZoom, virtualTilt, depthIntensity, depthResult, showLive, capturedImageSrc, sourceVersion]);

  // -------------------------------------------------------------
  // S. Render depth heatmap canvas + live depth-of-field preview
  // -------------------------------------------------------------
  useEffect(() => {
    if (
      cameraMode === 'DEPTH' &&
      depthView === 'map' &&
      depthResult &&
      depthCanvasRef.current &&
      !showLive
    ) {
      renderDepthMapToCanvas(depthResult, depthCanvasRef.current);
    }
  }, [cameraMode, depthView, depthResult, showLive, capturedImageSrc, sourceVersion]);

  useEffect(() => {
    if (
      cameraMode !== 'DEPTH' ||
      depthView !== 'blur' ||
      !depthResult ||
      !depthBlurCanvasRef.current ||
      showLive ||
      !sourceImageRef.current
    ) {
      return;
    }
    renderDepthBlurToCanvas(
      sourceImageRef.current,
      depthResult,
      depthBlurCanvasRef.current,
      dofStrength,
      dofFocus
    );
  }, [cameraMode, depthView, depthResult, dofStrength, dofFocus, showLive, capturedImageSrc, sourceVersion]);

  // -------------------------------------------------------------
  // Capture helpers: raw frames → computational merge → film look → Photos
  // -------------------------------------------------------------
  const videoFrameReady = () => {
    const v = videoRef.current;
    return Boolean(v && v.readyState >= 2 && v.videoWidth > 0);
  };

  const waitForVideo = async (timeoutMs = 1600): Promise<boolean> => {
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      if (videoFrameReady()) return true;
      await sleep(30);
    }
    return false;
  };

  const waitForNextFrame = async (timeoutMs = 180): Promise<boolean> => {
    const v = videoRef.current;
    if (!v) return false;
    if (typeof (v as any).requestVideoFrameCallback === 'function') {
      return new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve(ok);
        };
        const timer = window.setTimeout(() => finish(videoFrameReady()), timeoutMs);
        try {
          (v as any).requestVideoFrameCallback(() => finish(videoFrameReady()));
        } catch {
          finish(videoFrameReady());
        }
      });
    }
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    return videoFrameReady();
  };

  /** Let hardware exposure/focus changes actually reach the sensor before grabbing a frame. */
  const settleAfterExposure = async () => {
    await sleep(160);
    await waitForNextFrame(320);
  };

  const grabWorkingFrame = (
    aspect: number,
    maxDim = MULTI_FRAME_MAX_DIM
  ): ImageData | null => {
    const v = videoRef.current;
    if (!v || v.readyState < 2 || !v.videoWidth) return null;
    const dz = digitalZoomRef.current;
    const sensor =
      dz > 1.01
        ? calculateSensorCrop(v.videoWidth, v.videoHeight, dz)
        : { sx: 0, sy: 0, sw: v.videoWidth, sh: v.videoHeight };
    const sw = sensor.sw;
    const sh = sensor.sh;
    let cw = sw;
    let ch = sh;
    if (sw / sh > aspect) {
      ch = sh;
      cw = Math.round(sh * aspect);
    } else {
      cw = sw;
      ch = Math.round(sw / aspect);
    }
    const sx = sensor.sx + Math.round((sw - cw) / 2);
    const sy = sensor.sy + Math.round((sh - ch) / 2);
    const k = Math.min(1, maxDim / Math.max(1, cw, ch));
    const outW = Math.max(1, Math.round(cw * k));
    const outH = Math.max(1, Math.round(ch * k));
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(v, sx, sy, cw, ch, 0, 0, outW, outH);
    return ctx.getImageData(0, 0, outW, outH);
  };

  /** Fresh low-res frame at shutter time (scene probe + highlight guard metering). */
  const grabProbeFrame = (
    sw = 160
  ): { data: Uint8ClampedArray; w: number; h: number } | null => {
    const v = videoRef.current;
    if (!v || v.readyState < 2 || !v.videoWidth) return null;
    const sh = Math.max(1, Math.round((v.videoHeight / v.videoWidth) * sw));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const dz = digitalZoomRef.current;
    if (dz > 1.01) {
      const crop = calculateSensorCrop(v.videoWidth, v.videoHeight, dz);
      ctx.drawImage(v, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, sw, sh);
    } else {
      ctx.drawImage(v, 0, 0, sw, sh);
    }
    return { data: ctx.getImageData(0, 0, sw, sh).data, w: sw, h: sh };
  };

  /** Fresh low-res scene probe at shutter time (drives Smart auto HDR/Night). */
  const probeSceneNow = (): SceneMode => {
    const probe = grabProbeFrame(160);
    if (!probe) return sceneRef.current;
    return analyzeScene(probe.data, probe.w, probe.h).mode;
  };

  /**
   * Single bounded still grab: digital zoom, aspect center-crop and maxDim
   * downscale land in one drawImage straight into the target buffer. Uses
   * ImageCapture when it answers quickly, else the live video frame.
   */
  const captureBoundedStill = async (
    aspect: number,
    maxDim: number
  ): Promise<PixelFrame | null> => {
    const dz = digitalZoomRef.current;
    const drawSource = (
      source: CanvasImageSource,
      sourceW: number,
      sourceH: number
    ): PixelFrame | null => {
      const sensor =
        dz > 1.01
          ? calculateSensorCrop(sourceW, sourceH, dz)
          : { sx: 0, sy: 0, sw: sourceW, sh: sourceH };
      const sw = sensor.sw;
      const sh = sensor.sh;
      let cw = sw;
      let ch = sh;
      if (sw / sh > aspect) {
        ch = sh;
        cw = Math.round(sh * aspect);
      } else {
        cw = sw;
        ch = Math.round(sw / aspect);
      }
      const sx = sensor.sx + Math.round((sw - cw) / 2);
      const sy = sensor.sy + Math.round((sh - ch) / 2);
      const k = Math.min(1, maxDim / Math.max(1, cw, ch));
      const outW = Math.max(1, Math.round(cw * k));
      const outH = Math.max(1, Math.round(ch * k));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(source, sx, sy, cw, ch, 0, 0, outW, outH);
      const image = ctx.getImageData(0, 0, outW, outH);
      return { data: image.data, width: outW, height: outH };
    };

    const track = streamRef.current?.getVideoTracks()[0];
    if (track && typeof (window as any).ImageCapture === 'function') {
      try {
        const capturer = new (window as any).ImageCapture(track);
        let photoTimer = 0;
        const photoBlob = await Promise.race([
          capturer.takePhoto(),
          new Promise<null>((resolve) => {
            photoTimer = window.setTimeout(() => resolve(null), RAW_PHOTO_TIMEOUT_MS);
          }),
        ]);
        window.clearTimeout(photoTimer);
        if (photoBlob) {
          const bitmap = await createImageBitmap(photoBlob);
          try {
            const framed = drawSource(bitmap, bitmap.width, bitmap.height);
            if (framed) return framed;
          } finally {
            try {
              bitmap.close();
            } catch {
              // ignore
            }
          }
        }
      } catch (e) {
        console.warn('ImageCapture.takePhoto unavailable, falling back to frame grab:', e);
      }
    }
    return grabWorkingFrame(aspect, maxDim);
  };

  const captureNightBase = async (aspect: number): Promise<PixelFrame | null> => {
    setDevelopStage('night');
    const frames: ImageData[] = [];
    for (let i = 0; i < NIGHT_FRAMES; i++) {
      if (i > 0) await waitForNextFrame(140);
      setDevelopDetail(`${frames.length} / ${NIGHT_FRAMES} frames`);
      const frame = grabWorkingFrame(aspect);
      if (!frame) {
        if (frames.length === 0) return null;
        break;
      }
      frames.push(frame);
    }
    if (!frames.length) return null;
    const { width, height } = frames[0];
    setDevelopDetail(`Aligning ${frames.length} frames...`);
    const merged =
      frames.length === 1
        ? frames[0].data.slice()
        : await computeNightStack(frames, width, height);
    return { data: merged, width, height };
  };

  const captureHdrBase = async (aspect: number, wide = true): Promise<PixelFrame | null> => {
    setDevelopStage('hdr');
    const stream = streamRef.current;
    const track = stream?.getVideoTracks()[0] ?? null;
    const range = hwEvRangeRef.current;

    // Real sensor exposure bracket when the camera exposes exposureCompensation
    if (track && range) {
      const span = wide ? 2 : 1;
      const stops = [
        clampToRange(range, -span),
        clampToRange(range, 0),
        clampToRange(range, span),
      ].filter((v, i, arr) => arr.indexOf(v) === i);
      const exposures: ImageData[] = [];
      const previousEv = hwEvRef.current;
      try {
        for (let i = 0; i < stops.length; i++) {
          const ev = stops[i];
          setDevelopDetail(`Exposure ${i + 1} / ${stops.length} · ${ev >= 0 ? '+' : ''}${ev} EV`);
          await applyExposureCompensation(track, ev);
          await settleAfterExposure();
          const frame = grabWorkingFrame(aspect);
          if (!frame) break;
          exposures.push(frame);
        }
      } finally {
        await applyExposureCompensation(track, previousEv);
      }
      if (exposures.length >= 2) {
        const { width, height } = exposures[0];
        setDevelopDetail('Tone-mapping exposures...');
        const fused = await computeHdrFuse(exposures, width, height);
        return { data: fused, width, height };
      }
    }

    // Software fallback: gamma-shifted virtual exposures fused in the worker
    setDevelopDetail('Capturing frame...');
    const src = await captureBoundedStill(aspect, MULTI_FRAME_MAX_DIM);
    if (!src) return null;
    setDevelopDetail('Tone-mapping exposures...');
    const fused = await computeHdrVirtual(src.data, src.width, src.height);
    return { data: fused, width: src.width, height: src.height };
  };

  /** Computational long exposure: accumulate a frame burst over the manual shutter duration. */
  const captureLongBase = async (aspect: number, lookNow: FilmLook): Promise<PixelFrame | null> => {
    setDevelopStage('long');
    const duration = lookNow.shutter > 0 ? Math.max(0.6, Math.min(4, lookNow.shutter)) : 2.4;
    const frames: ImageData[] = [];
    const start = performance.now();
    const interval = (duration * 1000) / LONG_FRAMES;
    for (let i = 0; i < LONG_FRAMES; i++) {
      if (i > 0) {
        const wait = start + i * interval - performance.now();
        if (wait > 0) await sleep(wait);
        await waitForNextFrame(160);
      }
      setDevelopDetail(`${frames.length} / ${LONG_FRAMES} frames · ${duration.toFixed(1)}s`);
      const frame = grabWorkingFrame(aspect);
      if (!frame) {
        if (frames.length === 0) return null;
        break;
      }
      frames.push(frame);
    }
    if (!frames.length) return null;
    const { width, height } = frames[0];
    setDevelopDetail(lookNow.leMode === 'trails' ? 'Painting light trails...' : 'Smoothing motion...');
    const merged =
      frames.length === 1
        ? frames[0].data.slice()
        : await computeLongExposure(frames, width, height, lookNow.leMode);
    return { data: merged, width, height };
  };

  /** Focus stacking: bracket focus planes (hardware focusDistance when exposed) and fuse the sharpest regions. */
  const captureFocusStackBase = async (aspect: number): Promise<PixelFrame | null> => {
    setDevelopStage('stack');
    const frames: ImageData[] = [];
    const track = streamRef.current?.getVideoTracks()[0] ?? null;
    const fdRange = hwCapsRef.current?.focusDistance ?? null;
    if (fdRange && track) {
      try {
        const span = fdRange.max - fdRange.min;
        for (let i = 0; i < FOCUS_FRAMES; i++) {
          const t = FOCUS_FRAMES > 1 ? i / (FOCUS_FRAMES - 1) : 0.5;
          await applyFocusDistance(track, fdRange.min + span * t);
          await sleep(110);
          await waitForNextFrame(280);
          setDevelopDetail(`${frames.length} / ${FOCUS_FRAMES} focus planes`);
          const frame = grabWorkingFrame(aspect);
          if (!frame) {
            if (frames.length === 0) return null;
            break;
          }
          frames.push(frame);
        }
      } finally {
        await applyFocusDistance(track, fdRange.min + (fdRange.max - fdRange.min) * 0.5);
      }
    } else {
      // No manual focus constraint: capture a short stack and fuse by local sharpness
      for (let i = 0; i < FOCUS_FRAMES; i++) {
        if (i > 0) await waitForNextFrame(140);
        setDevelopDetail(`${frames.length} / ${FOCUS_FRAMES} focus planes`);
        const frame = grabWorkingFrame(aspect);
        if (!frame) {
          if (frames.length === 0) return null;
          break;
        }
        frames.push(frame);
      }
    }
    if (!frames.length) return null;
    const { width, height } = frames[0];
    setDevelopDetail('Merging focus planes...');
    const merged =
      frames.length === 1
        ? frames[0].data.slice()
        : await computeFocusStack(frames, width, height);
    return { data: merged, width, height };
  };

  /** Perfect Moment Detection / Motion Intelligence: quick burst, keep the sharpest frame. */
  const captureBestOfBase = async (
    aspect: number,
    frameCount: number,
    stage: 'burst' | 'motion'
  ): Promise<{ frame: PixelFrame; count: number; score: number } | null> => {
    setDevelopStage(stage);
    let bestData: ImageData | null = null;
    let bestScore = -1;
    let count = 0;
    for (let i = 0; i < frameCount; i++) {
      if (i > 0) await waitForNextFrame(140);
      setDevelopDetail(`${count} / ${frameCount} ${stage === 'burst' ? 'burst' : 'motion'} frames`);
      const frame = grabWorkingFrame(aspect);
      if (!frame) {
        if (!bestData) return null;
        break;
      }
      count++;
      const score = scoreSharpness(frame.data, frame.width, frame.height);
      if (score > bestScore) {
        bestScore = score;
        bestData = frame;
      }
    }
    if (!bestData) return null;
    return {
      frame: { data: bestData.data, width: bestData.width, height: bestData.height },
      count,
      score: bestScore,
    };
  };

  /**
   * Hand-held photo stabilization: grab a quick burst from the live feed, align
   * every frame to the sharpest one and fuse the motion-consistent pixels.
   */
  const captureSteadyBase = async (aspect: number): Promise<PixelFrame | null> => {
    setDevelopStage('steady');
    const frames: ImageData[] = [];
    for (let i = 0; i < STEADY_FRAMES; i++) {
      if (i > 0) await waitForNextFrame(120);
      setDevelopDetail(`${frames.length} / ${STEADY_FRAMES} steady frames`);
      const frame = grabWorkingFrame(aspect, STEADY_MAX_DIM);
      if (!frame) {
        if (frames.length === 0) return null;
        break;
      }
      frames.push(frame);
    }
    if (!frames.length) return null;
    const { width, height } = frames[0];
    if (frames.length === 1) return { data: frames[0].data, width, height };
    setDevelopDetail(`Aligning ${frames.length} frames...`);
    const merged = await computeSteadyStack(frames, width, height);
    return { data: merged, width, height };
  };

  const renderFilmVariant = async (
    base: PixelFrame,
    cw: number,
    ch: number,
    currentLook: FilmLook,
    simId: FilmSimId,
    seed: number
  ): Promise<{
    variant: BracketVariant;
    blob: Blob;
    width: number;
    height: number;
    simName: string;
  } | null> => {
    const simDef = getFilmSim(simId);
    const variantLook: FilmLook =
      simId === currentLook.sim ? currentLook : { ...currentLook, sim: simId };
    let outCanvas: HTMLCanvasElement | null = null;
    let outW = cw;
    let outH = ch;

    if (currentLook.raw) {
      outCanvas = imageDataToCanvas(bufferToImageData(base.data, cw, ch));
    } else {
      if (currentLook.log) setDevelopDetail('Rendering LOG profile...');
      let pixels: Uint8ClampedArray | null = null;
      if (currentLook.superRes) {
        setDevelopDetail('Reconstructing detail ×2...');
        // Worker transfer detaches its buffer, so hand it a copy and keep base reusable.
        try {
          const hi = await computeFilmAndSuperRes(
            new Uint8ClampedArray(base.data),
            cw,
            ch,
            variantLook,
            seed
          );
          outCanvas = imageDataToCanvas(bufferToImageData(hi.data, hi.width, hi.height));
          outW = hi.width;
          outH = hi.height;
        } catch {
          const fallback = new Uint8ClampedArray(base.data);
          applyFilmLocally(fallback, cw, ch, variantLook, seed);
          const hi = await computeSuperRes(fallback, cw, ch);
          outCanvas = imageDataToCanvas(bufferToImageData(hi.data, hi.width, hi.height));
          outW = hi.width;
          outH = hi.height;
        }
      } else {
        // Worker transfer detaches its buffer, so hand it a copy and keep base reusable.
        const input = new Uint8ClampedArray(base.data);
        try {
          pixels = await computeFilmInWorker(input, cw, ch, variantLook, seed);
        } catch {
          const fallback = new Uint8ClampedArray(base.data);
          applyFilmLocally(fallback, cw, ch, variantLook, seed);
          pixels = fallback;
        }
        if (pixels) {
          outCanvas = imageDataToCanvas(bufferToImageData(pixels, cw, ch));
        }
      }
    }
    if (!outCanvas) return null;

    const blob = await new Promise<Blob | null>((resolve) =>
      currentLook.raw
        ? outCanvas!.toBlob(resolve, 'image/png')
        : outCanvas!.toBlob(resolve, 'image/jpeg', 0.97)
    );
    if (!blob) return null;

    const filmName = currentLook.raw
      ? 'ProRAW'
      : currentLook.log
        ? `${simDef.name} LOG`
        : simDef.name;

    return {
      variant: {
        simId: simDef.id,
        simName: filmName,
        url: URL.createObjectURL(blob),
      },
      blob,
      width: outW,
      height: outH,
      simName: filmName,
    };
  };

  const doCapture = async () => {
    if (captureInFlightRef.current) return;
    captureInFlightRef.current = true;
    const renderToken = ++bracketRenderTokenRef.current;

    setShutterFlashing(true);
    setTimeout(() => setShutterFlashing(false), 120);

    const currentLook = lookRef.current;
    if (!videoRef.current && !streamRef.current) {
      captureInFlightRef.current = false;
      toast('Camera is not ready', 'error');
      return;
    }

    setIsDeveloping(true);
    setDevelopStage('film');
    setDevelopDetail('');
    try {
      const ready = videoFrameReady() || (await waitForVideo(1500));
      if (!ready) {
        toast('Camera is warming up — try again', 'info');
        return;
      }
      const startedAt = performance.now();

      let captureMode: DevelopStage = currentLook.night
        ? 'night'
        : currentLook.hdr
          ? 'hdr'
          : currentLook.longExposure
            ? 'long'
            : currentLook.focusStack
              ? 'stack'
              : currentLook.burst
                ? 'burst'
                : 'film';
      let autoChosen = false;
      if (captureMode === 'film' && currentLook.smart) {
        const detected = probeSceneNow();
        if (detected) {
          captureMode = detected;
          autoChosen = true;
        }
      }

      let base: PixelFrame | null = null;
      let motionPicked = false;
      let steadyPicked = false;
      let burstInfo: { count: number; score: number } | null = null;

      // Auto highlight guard (ETTR): pull sensor exposure when bright lights are clipping
      let guardPullEv = 0;
      let guardBaseEv: number | null = null;
      const guardTrack = streamRef.current?.getVideoTracks()[0] ?? null;
      const guardRange = hwEvRangeRef.current;
      if (
        currentLook.htpGuard &&
        !currentLook.raw &&
        captureMode === 'film' &&
        guardTrack &&
        guardRange
      ) {
        const probe = grabProbeFrame(200);
        const pull = probe ? highlightGuardPull(measureMaxChannelHistogram(probe.data)) : 0;
        if (pull > 0.05) {
          const baseEv = hwEvRef.current;
          const targetEv = clampToRange(guardRange, baseEv - pull);
          if (targetEv < baseEv - 0.05) {
            guardBaseEv = baseEv;
            guardPullEv = Math.round((baseEv - targetEv) * 10) / 10;
          }
        }
        if (guardBaseEv !== null) {
          setDevelopDetail(`Highlight guard · ${signedValue(-guardPullEv, 1)} EV`);
          await applyExposureCompensation(guardTrack, guardBaseEv - guardPullEv);
          await settleAfterExposure();
        }
      }

      try {
        if (captureMode === 'night') {
          base = await captureNightBase(currentLook.aspect);
        } else if (captureMode === 'hdr') {
          base = await captureHdrBase(currentLook.aspect, currentLook.htpBracket);
        } else if (captureMode === 'long') {
          base = await captureLongBase(currentLook.aspect, currentLook);
        } else if (captureMode === 'stack') {
          base = await captureFocusStackBase(currentLook.aspect);
        } else if (captureMode === 'burst') {
          const bestMoment = await captureBestOfBase(currentLook.aspect, BURST_FRAMES, 'burst');
          if (bestMoment) {
            base = bestMoment.frame;
            burstInfo = { count: bestMoment.count, score: bestMoment.score };
          }
        } else if (currentLook.motion) {
          if (videoStabRef.current) {
            const steady = await captureSteadyBase(currentLook.aspect);
            if (steady) {
              base = steady;
              steadyPicked = true;
            }
          } else {
            const stabilized = await captureBestOfBase(currentLook.aspect, MOTION_FRAMES, 'motion');
            if (stabilized) {
              base = stabilized.frame;
              motionPicked = true;
            }
          }
        } else if (videoStabRef.current && !currentLook.raw) {
          const steady = await captureSteadyBase(currentLook.aspect);
          if (steady) {
            base = steady;
            steadyPicked = true;
          } else {
            setDevelopDetail('Capturing...');
            base = await captureBoundedStill(currentLook.aspect, CAPTURE_MAX_DIM);
            if (!base) {
              toast('Camera is not ready', 'error');
              return;
            }
          }
        } else {
          setDevelopDetail('Capturing...');
          base = await captureBoundedStill(currentLook.aspect, CAPTURE_MAX_DIM);
          if (!base) {
            toast('Camera is not ready', 'error');
            return;
          }
        }
      } finally {
        if (guardBaseEv !== null && guardTrack) {
          await applyExposureCompensation(guardTrack, guardBaseEv);
        }
      }
      if (!base) {
        toast('Capture failed', 'error');
        return;
      }
      const baseMs = performance.now() - startedAt;

      // CAMERA OS AI compute stages (reflection removal → portrait bokeh) on the working pixels
      const aiNotes: string[] = [];
      if (currentLook.reflection || currentLook.portrait) {
        setDevelopStage('ai');
        const w0 = base.width;
        const h0 = base.height;
        let pixels = base.data;
        if (currentLook.reflection) {
          setDevelopDetail('Removing glass reflections...');
          pixels = await computeReflectionRemoval(
            pixels,
            w0,
            h0,
            currentLook.reflectionStrength
          );
          aiNotes.push('De-reflect');
        }
        if (currentLook.portrait) {
          setDevelopDetail('Rendering portrait depth...');
          pixels = await computePortrait(pixels, w0, h0, currentLook.bokehStrength);
          aiNotes.push('Portrait');
        }
        base = { data: pixels, width: w0, height: h0 };
      }
      const aiMs = performance.now() - startedAt - baseMs;

      const cw = base.width;
      const ch = base.height;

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
      const bracketActive = currentLook.bracket && !currentLook.raw;
      const simsToRender: FilmSimId[] = bracketActive
        ? ([
            currentLook.sim,
            FILM_SIMS[(simIdx + 1) % FILM_SIMS.length].id,
            FILM_SIMS[(simIdx + 2) % FILM_SIMS.length].id,
          ] as FilmSimId[])
        : [currentLook.sim];
      const groupId = bracketActive ? `bg_${Date.now().toString(36)}` : undefined;

      const buildLibrarySave = (rendered: {
        variant: BracketVariant;
        blob: Blob;
        width: number;
        height: number;
      }) => () =>
        addPhoto({
          blob: rendered.blob,
          width: rendered.width,
          height: rendered.height,
          filmSim: rendered.variant.simId,
          filmName: rendered.variant.simName,
          aspect: currentLook.aspect,
          source: 'camera',
          rollId,
          rollFrame,
          bracketGroupId: groupId,
        });

      setDevelopDetail(currentLook.raw ? 'Saving ProRAW...' : 'Rendering film look...');
      const firstSeed = (Date.now() & 0xffff) || 1;
      const first = await renderFilmVariant(base, cw, ch, currentLook, simsToRender[0], firstSeed);
      if (!first) {
        toast('Capture failed', 'error');
        return;
      }
      const variants: BracketVariant[] = [first.variant];
      const librarySaves: Array<() => Promise<PhotoMeta>> = [buildLibrarySave(first)];

      const totalMs = performance.now() - startedAt;
      const frames =
        captureMode === 'night'
          ? NIGHT_FRAMES
          : captureMode === 'hdr'
            ? 3
            : captureMode === 'long'
              ? LONG_FRAMES
              : captureMode === 'stack'
                ? FOCUS_FRAMES
                : captureMode === 'burst'
                  ? burstInfo?.count ?? BURST_FRAMES
                  : motionPicked
                    ? MOTION_FRAMES
                    : steadyPicked
                      ? STEADY_FRAMES
                      : 1;
      setCaptureStats({ totalMs, frames, mode: captureMode });
      console.debug('[capture] timing', {
        mode: captureMode,
        autoChosen,
        guardPullEv,
        frames,
        baseMs: Math.round(baseMs),
        aiMs: Math.round(aiMs),
        renderMs: Math.round(totalMs - baseMs - aiMs),
        totalMs: Math.round(totalMs),
      });

      bracketVariants.forEach((v) => URL.revokeObjectURL(v.url));
      if (relightUrlRef.current) {
        URL.revokeObjectURL(relightUrlRef.current);
        relightUrlRef.current = null;
      }
      if (dofUrlRef.current) {
        URL.revokeObjectURL(dofUrlRef.current);
        dofUrlRef.current = null;
      }
      relightBaseRef.current = null;
      dofBaseUrlRef.current = null;
      preserveSourceSwapRef.current = false;
      setRelightActive(false);
      setDofApplied(false);
      setDofBusy(false);
      setDepthView('map');
      bracketVariantsRef.current = variants;
      setBracketVariants(variants);
      setActiveVariantIdx(0);
      setCapturedImageSrc(variants[0].url);
      setIsLiveCamera(false);
      setCameraMode('RECOMPOSE');

      // Library persistence, extra bracket renders and compare preview run after the review UI is shown.
      if (librarySaves.length) {
        void Promise.all(
          librarySaves.map((save) =>
            save().catch((e) => {
              console.warn('Failed to save photo to library:', e);
              return null;
            })
          )
        );
      }
      if (simsToRender.length > 1) {
        void (async () => {
          for (let i = 1; i < simsToRender.length; i++) {
            if (bracketRenderTokenRef.current !== renderToken) return;
            const simId = simsToRender[i];
            const seed = ((Date.now() + i * 7919) & 0xffff) || 1;
            let rendered: Awaited<ReturnType<typeof renderFilmVariant>> = null;
            try {
              rendered = await renderFilmVariant(base, cw, ch, currentLook, simId, seed);
            } catch (e) {
              console.warn('Bracket variant failed:', e);
              continue;
            }
            if (!rendered) continue;
            if (bracketRenderTokenRef.current !== renderToken) {
              URL.revokeObjectURL(rendered.variant.url);
              return;
            }
            const nextVariants = [...bracketVariantsRef.current, rendered.variant];
            bracketVariantsRef.current = nextVariants;
            setBracketVariants(nextVariants);
            void addPhoto({
              blob: rendered.blob,
              width: rendered.width,
              height: rendered.height,
              filmSim: rendered.variant.simId,
              filmName: rendered.variant.simName,
              aspect: currentLook.aspect,
              source: 'camera',
              rollId,
              rollFrame,
              bracketGroupId: groupId,
            }).catch((e) => {
              console.warn('Failed to save bracket variant:', e);
            });
            if (canAutoSaveToPhotos()) {
              void autoSavePhotoToPhotos(
                rendered.blob,
                `Film_${rendered.variant.simName.replace(/\s+/g, '_')}_${Date.now()}.${extensionForBlob(rendered.blob)}`
              );
            }
          }
        })();
      }
      const compareToken = ++compareBuildTokenRef.current;
      comparingRef.current = false;
      setComparing(false);
      const baseForCompare = base;
      if (!currentLook.raw && baseForCompare) {
        void (async () => {
          try {
            const baseCanvas = imageDataToCanvas(
              bufferToImageData(
                baseForCompare.data,
                baseForCompare.width,
                baseForCompare.height
              )
            );
            const preview = fitCanvas(
              baseCanvas,
              baseForCompare.width,
              baseForCompare.height,
              baseForCompare.width / Math.max(1, baseForCompare.height),
              1400
            );
            const previewBlob = preview
              ? await new Promise<Blob | null>((resolve) => preview.toBlob(resolve, 'image/jpeg', 0.82))
              : null;
            if (compareBuildTokenRef.current !== compareToken) return;
            const compareSrc = previewBlob ? URL.createObjectURL(previewBlob) : null;
            if (compareOriginalUrlRef.current) {
              URL.revokeObjectURL(compareOriginalUrlRef.current);
              compareOriginalUrlRef.current = null;
            }
            compareOriginalUrlRef.current = compareSrc;
            setCompareOriginalSrc(compareSrc);
          } catch (e) {
            console.warn('Failed to build compare original preview:', e);
          }
        })();
      } else {
        if (compareOriginalUrlRef.current) {
          URL.revokeObjectURL(compareOriginalUrlRef.current);
          compareOriginalUrlRef.current = null;
        }
        setCompareOriginalSrc(null);
      }

      const prefixParts: string[] = [];
      if (captureMode === 'night') prefixParts.push(autoChosen ? 'Night auto' : 'Night');
      else if (captureMode === 'hdr') prefixParts.push(autoChosen ? 'HDR auto' : 'HDR');
      else if (captureMode === 'long')
        prefixParts.push(currentLook.leMode === 'trails' ? 'Light trails' : 'Long exposure');
      else if (captureMode === 'stack') prefixParts.push('Focus stack');
      else if (captureMode === 'burst' && burstInfo) prefixParts.push(`Best moment ${burstInfo.count}f`);
      else if (motionPicked) prefixParts.push('Motion stabilized');
      else if (steadyPicked) prefixParts.push(`Steady ${STEADY_FRAMES}f`);
      if (guardPullEv > 0.05) prefixParts.push(`HTP ${signedValue(-guardPullEv, 1)} EV`);
      if (currentLook.raw) prefixParts.push('ProRAW');
      if (currentLook.log) prefixParts.push('LOG');
      aiNotes.forEach((n) => prefixParts.push(n));
      if (currentLook.superRes && !currentLook.raw) prefixParts.push('Super Res ×2');
      const prefix = prefixParts.length ? `${prefixParts.join(' · ')} · ` : '';
      const captureTitle =
        simsToRender.length > 1
          ? `${prefix}Bracketed ${simsToRender.length} film looks`
          : `${prefix}${currentLook.raw ? 'ProRAW' : sim.name}`;
      if (canAutoSaveToPhotos()) {
        const nativeFileName = `Film_${first.variant.simName.replace(/\s+/g, '_')}_${Date.now()}.${extensionForBlob(first.blob)}`;
        void autoSavePhotoToPhotos(first.blob, nativeFileName).then((savedToPhotos) => {
          toast(
            `${captureTitle} · ${savedToPhotos ? 'saved to Photos' : 'saved in app library'}`,
            savedToPhotos ? 'success' : 'info'
          );
        });
      } else {
        toast(`${captureTitle} · saved in app library`, 'success');
      }
    } catch (err) {
      console.error('Capture failed:', err);
      toast('Capture failed', 'error');
    } finally {
      setIsDeveloping(false);
      setDevelopStage('film');
      setDevelopDetail('');
      captureInFlightRef.current = false;
    }
  };

  const doCaptureRef = useRef(doCapture);
  doCaptureRef.current = doCapture;

  // -------------------------------------------------------------
  // Video recording: a canvas compositor fed by the live feed so the saved clip matches the
  // viewfinder frame (crop + zoom) and keeps rolling across mid-recording camera flips.
  // -------------------------------------------------------------
  const getRecordingElapsed = useCallback(() => {
    if (!recStartedAtRef.current) return 0;
    const now = performance.now();
    let elapsed = now - recStartedAtRef.current - recPausedMsRef.current;
    if (recPauseStartedAtRef.current) elapsed -= now - recPauseStartedAtRef.current;
    return Math.max(0, elapsed / 1000);
  }, []);

  const startRecording = async () => {
    if (isRecordingRef.current) return;
    if (typeof MediaRecorder === 'undefined') {
      toast('Video recording is not supported in this browser', 'error');
      return;
    }
    const stream = streamRef.current;
    const video = videoRef.current;
    if (!stream || !video) {
      toast('Camera is not ready yet', 'info');
      return;
    }

    const trackSettings = (stream.getVideoTracks()[0]?.getSettings?.() ?? {}) as MediaTrackSettings;
    const srcW = video.videoWidth || trackSettings.width || 0;
    const srcH = video.videoHeight || trackSettings.height || 0;
    const nativeAspect = srcW > 0 && srcH > 0 ? srcW / srcH : 9 / 16;
    const ratio = videoFrameRatioRef.current;
    const aspect = ratio === 'native' ? nativeAspect : VIDEO_FRAME_RATIO_VALUES[ratio];
    const dims = videoOutputDims(videoQuality, aspect);
    const videoBitsPerSecond = Math.round(
      VIDEO_BITRATES[videoQuality] * (videoFps >= 60 ? 1.5 : 1)
    );

    // Canvas compositor path (matching screen crop/zoom + hot camera swap)
    let canvas: HTMLCanvasElement | null = null;
    let canvasCtx: CanvasRenderingContext2D | null = null;
    let canvasStream: MediaStream | null = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = dims.w;
      c.height = dims.h;
      const ctx2d = c.getContext('2d', { alpha: false });
      if (ctx2d && typeof c.captureStream === 'function') {
        canvas = c;
        canvasCtx = ctx2d;
        canvasStream = c.captureStream(videoFps);
      }
    }
    const rawFallback = !canvas || !canvasStream || !canvasCtx;

    // Swappable audio bridge: recorder captures from a destination node, so flipping the
    // camera mid-recording can reconnect the new stream's mic without restarting the recorder.
    const detachRecordingAudio = () => {
      recSwapAudioRef.current = null;
      if (recAudioSrcRef.current) {
        try {
          recAudioSrcRef.current.disconnect();
        } catch {
          // already detached
        }
        recAudioSrcRef.current = null;
      }
    };
    const attachRecordingAudio = (nextStream: MediaStream | null) => {
      const ctx = recAudioCtxRef.current;
      const dest = recAudioDestRef.current;
      if (!ctx || !dest) return;
      if (recAudioSrcRef.current) {
        try {
          recAudioSrcRef.current.disconnect();
        } catch {
          // already detached
        }
        recAudioSrcRef.current = null;
      }
      const audioTracks = nextStream ? nextStream.getAudioTracks() : [];
      if (!audioTracks.length) return;
      try {
        const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
        src.connect(dest);
        recAudioSrcRef.current = src;
      } catch {
        // audio bridge unavailable for this stream
      }
    };

    let recordingStream: MediaStream = stream;
    let hasAudio = stream.getAudioTracks().length > 0;
    if (!rawFallback && canvasStream) {
      let audioTrack: MediaStreamTrack | null = null;
      if (hasAudio) {
        try {
          const AC =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) {
            if (!recAudioCtxRef.current) recAudioCtxRef.current = new AC();
            const actx = recAudioCtxRef.current;
            if (actx.state === 'suspended') void actx.resume().catch(() => {});
            if (!recAudioDestRef.current) {
              recAudioDestRef.current = actx.createMediaStreamDestination();
            }
            recSwapAudioRef.current = attachRecordingAudio;
            attachRecordingAudio(stream);
            audioTrack = recAudioDestRef.current.stream.getAudioTracks()[0] ?? null;
          }
        } catch {
          audioTrack = null;
        }
        if (!audioTrack) {
          // Last resort: record the live audio track directly (audio stops if the camera flips).
          detachRecordingAudio();
          audioTrack = stream.getAudioTracks()[0] ?? null;
        }
      }
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      if (audioTrack) tracks.push(audioTrack);
      recordingStream = new MediaStream(tracks);
      hasAudio = Boolean(audioTrack);
    }

    // Draw loop for the compositor (requestVideoFrameCallback with an rAF watchdog)
    let startDrawLoop: () => void = () => {};
    let stopDrawLoop: () => void = () => {};
    if (!rawFallback && canvas && canvasCtx) {
      let stopped = false;
      let frameCb = 0;
      let rafCb = 0;
      let watchCb = 0;
      let lastPaint = 0;
      const targetCanvas = canvas;
      const targetCtx = canvasCtx;
      // Real software stabilization for the recorded clip (locked while recording).
      const stabilizer = videoStabRef.current ? new SoftStabilizer() : null;
      const vAny = video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
        cancelVideoFrameCallback?: (handle: number) => void;
      };
      const paintFrame = () => {
        const v = videoRef.current;
        if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;
        const stab = stabilizer ? stabilizer.update(v) : null;
        drawVideoCoverFrame(
          targetCtx,
          v,
          targetCanvas.width,
          targetCanvas.height,
          digitalZoomRef.current,
          stab
        );
        lastPaint = performance.now();
      };
      const onFrame = () => {
        if (stopped) return;
        paintFrame();
        scheduleFrame();
      };
      const scheduleFrame = () => {
        if (stopped) return;
        if (typeof vAny.requestVideoFrameCallback === 'function') {
          frameCb = vAny.requestVideoFrameCallback(onFrame);
        } else {
          rafCb = requestAnimationFrame(onFrame);
        }
      };
      const watch = () => {
        if (stopped) return;
        if (performance.now() - lastPaint > 45) paintFrame();
        watchCb = requestAnimationFrame(watch);
      };
      // First frame ready before the recorder starts capturing
      paintFrame();
      startDrawLoop = () => {
        stopped = false;
        paintFrame();
        scheduleFrame();
        watchCb = requestAnimationFrame(watch);
      };
      stopDrawLoop = () => {
        if (stopped) return;
        stopped = true;
        if (frameCb && typeof vAny.cancelVideoFrameCallback === 'function') {
          try {
            vAny.cancelVideoFrameCallback(frameCb);
          } catch {
            // already fired
          }
        }
        cancelAnimationFrame(rafCb);
        cancelAnimationFrame(watchCb);
        frameCb = 0;
      };
    }

    const cleanupPipeline = () => {
      stopDrawLoop();
      detachRecordingAudio();
      if (canvasStream) {
        canvasStream.getTracks().forEach((t) => t.stop());
      }
      recCanvasTrackRef.current = null;
      recDimsRef.current = null;
      recRawFallbackRef.current = false;
      recordingAspectRef.current = null;
      setRecordingAspect(null);
    };

    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4;codecs=h264,aac',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(recordingStream, {
            mimeType,
            videoBitsPerSecond,
            audioBitsPerSecond: 128_000,
          })
        : new MediaRecorder(recordingStream, { videoBitsPerSecond });
    } catch {
      try {
        recorder = new MediaRecorder(recordingStream);
      } catch {
        cleanupPipeline();
        toast('Could not start video recording', 'error');
        return;
      }
    }

    recChunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
    };
    recorder.onerror = () => {
      recorderRef.current = null;
      recStartedAtRef.current = 0;
      recPausedMsRef.current = 0;
      recPauseStartedAtRef.current = 0;
      recChunksRef.current = [];
      cleanupPipeline();
      setIsRecording(false);
      setIsRecordingPaused(false);
      toast('Recording stopped unexpectedly', 'error');
    };
    recorder.onstop = () => {
      const chunks = recChunksRef.current;
      recChunksRef.current = [];
      const duration = Math.max(0.5, getRecordingElapsed());
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const recordedAspect = recordingAspectRef.current ?? aspect;
      const outDims = recDimsRef.current ?? {
        w: rawFallback ? srcW : dims.w,
        h: rawFallback ? srcH : dims.h,
      };
      cleanupPipeline();
      recorderRef.current = null;
      recStartedAtRef.current = 0;
      recPausedMsRef.current = 0;
      recPauseStartedAtRef.current = 0;
      setIsRecording(false);
      setIsRecordingPaused(false);
      if (!chunks.length) {
        toast('Recording was empty', 'error');
        return;
      }
      const blob = new Blob(chunks, { type: finalMime });
      if (clipUrlRef.current) URL.revokeObjectURL(clipUrlRef.current);
      const url = URL.createObjectURL(blob);
      clipUrlRef.current = url;
      setRecordedClip({
        url,
        blob,
        mimeType: finalMime,
        duration,
        width: outDims.w,
        height: outDims.h,
        aspect: recordedAspect,
        frameLabel: frameLabelForAspect(recordedAspect),
        bitrate: videoBitsPerSecond,
        quality: videoQuality,
        fps: videoFps,
        muted: !hasAudio,
      });
      setClipGrade(DEFAULT_CLIP_GRADE);
      setClipAdjustOpen(false);
      setClipPlaying(false);
      setClipTime(0);
      setClipMuted(false);
      setIsClipPreviewOpen(true);
      setIsLiveCamera(false);
    };

    recorderRef.current = recorder;
    recRawFallbackRef.current = rawFallback;
    recDimsRef.current = rawFallback ? { w: srcW, h: srcH } : { w: dims.w, h: dims.h };
    recCanvasTrackRef.current = canvasStream?.getVideoTracks()[0] ?? null;
    recordingAspectRef.current = aspect;
    setRecordingAspect(aspect);
    recDrawCancelRef.current = cleanupPipeline;
    recStartedAtRef.current = performance.now();
    recPausedMsRef.current = 0;
    recPauseStartedAtRef.current = 0;
    try {
      recorder.start(1000);
    } catch {
      recorderRef.current = null;
      recStartedAtRef.current = 0;
      cleanupPipeline();
      toast('Could not start video recording', 'error');
      return;
    }
    if (!rawFallback) {
      startDrawLoop();
    }
    setIsRecording(true);
    setIsRecordingPaused(false);
    if (!hasAudio) {
      toast('Recording silent video', 'info');
    }
  };
  const startRecordingRef = useRef(startRecording);
  startRecordingRef.current = startRecording;

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    try {
      rec.stop();
    } catch {
      recorderRef.current = null;
      recDrawCancelRef.current?.();
      recDrawCancelRef.current = null;
      setIsRecording(false);
      setIsRecordingPaused(false);
      toast('Could not finish recording', 'error');
    }
  };

  const toggleRecordingPause = () => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    try {
      if (rec.state === 'recording') {
        rec.pause();
        recPauseStartedAtRef.current = performance.now();
        setIsRecordingPaused(true);
      } else if (rec.state === 'paused') {
        if (recPauseStartedAtRef.current) {
          recPausedMsRef.current += performance.now() - recPauseStartedAtRef.current;
          recPauseStartedAtRef.current = 0;
        }
        rec.resume();
        setIsRecordingPaused(false);
      }
    } catch {
      // pause/resume unsupported — keep recording
    }
  };

  useEffect(() => {
    if (!isRecording) return;
    const paint = () => {
      const t = formatClipTime(getRecordingElapsed());
      if (recTimerTextRef.current) recTimerTextRef.current.textContent = t;
      if (recStripMetaRef.current) {
        recStripMetaRef.current.textContent = `${t} · ${videoQuality} · ${videoFps}`;
      }
    };
    paint();
    const id = setInterval(paint, 100);
    return () => clearInterval(id);
  }, [isRecording, isRecordingPaused, videoQuality, videoFps, getRecordingElapsed]);

  const handleRetakeClip = () => {
    const v = clipVideoRef.current;
    if (v) {
      v.pause();
      v.currentTime = 0;
    }
    setIsClipPreviewOpen(false);
    setClipAdjustOpen(false);
    setClipGrade(DEFAULT_CLIP_GRADE);
    setClipPlaying(false);
    setClipTime(0);
    setClipMuted(false);
    setShootMode('video');
    setIsLiveCamera(true);
    toast('Video camera ready for new shot', 'info');
  };

  const syncClipTimeDom = (t: number) => {
    const dur = Math.max(0.1, recordedClip?.duration ?? 0.1);
    const clamped = Math.max(0, Math.min(t, dur));
    if (clipTimeTextRef.current) clipTimeTextRef.current.textContent = formatClipTime(clamped);
    const scrub = clipScrubRef.current;
    if (scrub) {
      scrub.value = String(clamped);
      scrub.style.setProperty('--p', `${(clamped / dur) * 100}%`);
    }
  };

  // Re-encodes the recorded clip with the pending color grade; returns the baked clip or null.
  const bakeClipGrade = async (clip: RecordedClip): Promise<RecordedClip | null> => {
    if (isDefaultClipGrade(clipGradeRef.current)) return clip;
    if (gradingClipRef.current) return null;
    gradingClipRef.current = true;
    setClipGradeProgress(0);
    try {
      const result = await renderGradedClip(
        {
          url: clip.url,
          duration: clip.duration,
          width: clip.width,
          height: clip.height,
          fps: clip.fps,
          muted: clip.muted,
          bitrate: clip.bitrate,
        },
        clipGradeRef.current,
        (p) => setClipGradeProgress(Math.max(0, Math.min(1, p)))
      );
      if (!result) {
        toast('Could not apply color adjustments', 'error');
        return null;
      }
      const oldUrl = clipUrlRef.current;
      const url = URL.createObjectURL(result.blob);
      clipUrlRef.current = url;
      const next: RecordedClip = {
        ...clip,
        url,
        blob: result.blob,
        mimeType: result.mimeType,
        width: result.width,
        height: result.height,
        muted: result.muted,
      };
      setRecordedClip(next);
      setClipGrade(DEFAULT_CLIP_GRADE);
      setClipPlaying(false);
      setClipTime(0);
      if (oldUrl) {
        // Give the preview element a beat to switch sources before releasing the old blob.
        window.setTimeout(() => URL.revokeObjectURL(oldUrl), 1500);
      }
      return next;
    } catch (err) {
      console.error('Failed to apply clip color grade:', err);
      toast('Could not apply color adjustments', 'error');
      return null;
    } finally {
      gradingClipRef.current = false;
      setClipGradeProgress(null);
    }
  };

  const handleSaveClip = async () => {
    if (!recordedClip || isExporting || gradingClipRef.current) return;
    setIsExporting(true);
    try {
      const finalClip = isDefaultClipGrade(clipGrade)
        ? recordedClip
        : await bakeClipGrade(recordedClip);
      if (!finalClip) return;
      const ext = finalClip.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const fileName = `Film_Clip_${Date.now()}.${ext}`;
      const file = new File([finalClip.blob], fileName, { type: finalClip.mimeType });
      const result = await savePhotoToDevice(file, fileName, 'Save video');
      if (result === 'saved') toast('Video saved to Photos', 'success');
      else if (result === 'shared') toast('Video saved via share sheet', 'success');
      else if (result === 'downloaded') toast('Video downloaded', 'success');
      else if (result === 'failed') toast('Could not save video', 'error');
    } catch {
      toast('Could not save video', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const toggleClipPlayback = () => {
    const v = clipVideoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.ended || (Number.isFinite(v.duration) && v.duration - v.currentTime < 0.05)) {
        v.currentTime = 0;
      }
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  useEffect(() => {
    const v = clipVideoRef.current;
    if (!v) return;
    v.muted = clipMuted || Boolean(recordedClip?.muted);
  }, [clipMuted, recordedClip, isClipPreviewOpen]);

  // Smooth clip playback: drive the scrubber + time label from rAF without re-rendering React.
  useEffect(() => {
    if (!clipPlaying || !isClipPreviewOpen) return;
    let raf = 0;
    const tick = () => {
      const v = clipVideoRef.current;
      if (v) {
        const dur = Math.max(0.1, recordedClip?.duration ?? 0.1);
        const t = Math.min(Number.isFinite(v.currentTime) ? v.currentTime : 0, dur);
        if (clipTimeTextRef.current) clipTimeTextRef.current.textContent = formatClipTime(t);
        const scrub = clipScrubRef.current;
        if (scrub) {
          scrub.value = String(t);
          scrub.style.setProperty('--p', `${(t / dur) * 100}%`);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [clipPlaying, isClipPreviewOpen, recordedClip]);

  const clipGradeActive = !isDefaultClipGrade(clipGrade);

  // Live graded preview overlay: renders the clip through the WebGL grader on every frame
  // while color adjustments are active, and on seeks/grade changes while paused.
  useEffect(() => {
    const visible = Boolean(recordedClip && isClipPreviewOpen && !showLive && !capturedImageSrc);
    const v = clipVideoRef.current;
    const canvas = clipPreviewCanvasRef.current;
    const disposeGrader = () => {
      clipGraderRef.current?.dispose();
      clipGraderRef.current = null;
    };
    if (!visible || !v || !canvas || !clipGradeActive) {
      disposeGrader();
      return;
    }
    const syncSize = () => {
      if (!v.videoWidth || !v.videoHeight) return;
      const long = Math.max(v.videoWidth, v.videoHeight);
      const scale = Math.min(1, 1920 / long);
      const w = Math.max(2, Math.round((v.videoWidth * scale) / 2) * 2);
      const h = Math.max(2, Math.round((v.videoHeight * scale) / 2) * 2);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    let grader = clipGraderRef.current;
    if (!grader || grader.canvas !== canvas) {
      disposeGrader();
      grader = createClipGrader(canvas);
      clipGraderRef.current = grader;
    }
    if (!grader) return;
    let alive = true;
    let raf = 0;
    let seed = 0;
    const drawOnce = () => {
      if (!alive || !grader) return;
      const el = clipVideoRef.current;
      if (!el || el.readyState < 2 || !el.videoWidth) return;
      syncSize();
      grader.draw(el, clipGradeRef.current, seed++);
    };
    const tick = () => {
      if (!alive) return;
      drawOnce();
      raf = requestAnimationFrame(tick);
    };
    drawOnce();
    if (clipPlaying) raf = requestAnimationFrame(tick);
    const onSeeked = () => drawOnce();
    v.addEventListener('loadeddata', onSeeked);
    v.addEventListener('seeked', onSeeked);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      v.removeEventListener('loadeddata', onSeeked);
      v.removeEventListener('seeked', onSeeked);
    };
  }, [recordedClip, isClipPreviewOpen, showLive, capturedImageSrc, clipGrade, clipPlaying, clipGradeActive]);

  const handleVideoQualityChange = (q: VideoQuality) => {
    if (q === videoQuality || isRecordingRef.current) return;
    setVideoQuality(q);
    if (q === '4K' && videoFps === 60) {
      setVideoFps(30);
      toast('60 fps unavailable at 4K — switched to 30 fps', 'info');
    }
  };

  const handleVideoFpsChange = (fps: VideoFps) => {
    if (fps === videoFps || isRecordingRef.current) return;
    if (fps === 60 && videoQuality === '4K') {
      toast('60 fps unavailable at 4K', 'info');
      return;
    }
    setVideoFps(fps);
  };

  const handleToggleMic = () => {
    if (isRecordingRef.current) {
      toast('Mic locked while recording', 'info');
      return;
    }
    setMicOn((p) => !p);
  };

  const handleToggleStab = () => {
    if (isRecordingRef.current) {
      toast('Stabilization locked while recording', 'info');
      return;
    }
    const next = !videoStab;
    setVideoStab(next);
    applyVideoStabilization(streamRef.current?.getVideoTracks()[0] ?? null, next);
  };

  const handleVideoGridChange = (g: VideoGrid) => {
    if (isRecordingRef.current) {
      toast('Grid locked while recording', 'info');
      return;
    }
    updateLook({ grid: g });
  };

  const cycleVideoGrid = () => {
    if (isRecordingRef.current) {
      toast('Grid locked while recording', 'info');
      return;
    }
    const idx = VIDEO_GRID_ORDER.indexOf(lookRef.current.grid as VideoGrid);
    updateLook({ grid: VIDEO_GRID_ORDER[(idx + 1) % VIDEO_GRID_ORDER.length] });
  };

  const cycleVideoFrameRatio = () => {
    if (isRecordingRef.current) {
      toast('Frame locked while recording', 'info');
      return;
    }
    const idx = VIDEO_FRAME_RATIO_ORDER.indexOf(videoFrameRatioRef.current);
    setVideoFrameRatio(VIDEO_FRAME_RATIO_ORDER[(idx + 1) % VIDEO_FRAME_RATIO_ORDER.length]);
  };

  const handleShootModeChange = (mode: ShootMode) => {
    if (mode === shootMode) return;
    if (isRecordingRef.current) {
      toast('Stop recording to switch modes', 'info');
      return;
    }
    setShootMode(mode);
    setFilmSheetOpen(false);
    setControlsOpen(false);
    setVideoControlsOpen(false);
    setCountdown(null);
    setFocusPoint(null);
  };

  // Self-timer countdown
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      if (shootModeRef.current === 'video') void startRecordingRef.current();
      else void doCaptureRef.current();
      return;
    }
    const t = setTimeout(() => {
      setCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const handleShutterPress = () => {
    if (countdown !== null) return;
    if (!showLive) {
      handleRetake();
      return;
    }
    if (shootMode === 'video') {
      if (isRecordingRef.current) {
        stopRecording();
        return;
      }
      if (look.timer > 0) {
        setCountdown(look.timer);
        return;
      }
      void startRecording();
      return;
    }
    if (look.timer > 0) {
      setCountdown(look.timer);
      return;
    }
    void doCapture();
  };

  const handleRetake = () => {
    compareBuildTokenRef.current++;
    bracketRenderTokenRef.current++;
    bracketVariantsRef.current.forEach((v) => URL.revokeObjectURL(v.url));
    if (compareOriginalUrlRef.current) {
      URL.revokeObjectURL(compareOriginalUrlRef.current);
      compareOriginalUrlRef.current = null;
    }
    if (comparePressTimerRef.current) {
      clearTimeout(comparePressTimerRef.current);
      comparePressTimerRef.current = null;
    }
    comparePressRef.current = null;
    comparingRef.current = false;
    setComparing(false);
    setCompareOriginalSrc(null);
    if (importedUrlRef.current) {
      URL.revokeObjectURL(importedUrlRef.current);
      importedUrlRef.current = null;
    }
    if (relightUrlRef.current) {
      URL.revokeObjectURL(relightUrlRef.current);
      relightUrlRef.current = null;
    }
    if (dofUrlRef.current) {
      URL.revokeObjectURL(dofUrlRef.current);
      dofUrlRef.current = null;
    }
    dofBaseUrlRef.current = null;
    preserveSourceSwapRef.current = false;
    setRelightActive(false);
    setDofApplied(false);
    setDofBusy(false);
    setDepthView('map');
    setStudioOpen(false);
    setStudioBusy(false);
    setCaptureStats(null);
    sourceImageRef.current = null;
    sourceCanvasRef.current = null;
    bracketVariantsRef.current = [];
    setBracketVariants([]);
    setActiveVariantIdx(0);
    setCapturedImageSrc(null);
    setAnalysis(null);
    setCandidates([]);
    setDepthResult(null);
    setSelectedCropIndex(0);
    setCustomCrop(null);
    setCameraMode('PHOTO');
    setCountdown(null);
    setIsAnalyzing(false);
    setIsLiveCamera(true);
    toast('Live camera ready for new shot', 'info');
  };

  // -------------------------------------------------------------
  // CAMERA OS: assistant apply + AI relighting review studio
  // -------------------------------------------------------------
  const handleApplyAssistant = (settings: Partial<FilmLook>) => {
    updateLook(settings);
    toast('Camera settings applied', 'success');
  };

  const handleApplyRelight = async (opts: { dx: number; dy: number; intensity: number }) => {
    if (studioBusy) return;
    const baseSrc = relightBaseRef.current ?? capturedImageSrc;
    if (!baseSrc) return;
    if (!relightBaseRef.current) relightBaseRef.current = baseSrc;
    setStudioBusy(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = baseSrc;
      });
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      // Full-resolution relight with a pixel budget so large sensors stay within memory.
      const RELIGHT_MAX_PIXELS = 12_000_000;
      const scale = Math.min(1, Math.sqrt(RELIGHT_MAX_PIXELS / Math.max(1, srcW * srcH)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(srcW * scale));
      canvas.height = Math.max(1, Math.round(srcH * scale));
      const rctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!rctx) throw new Error('Canvas unavailable');
      rctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pixels = canvasToImageData(canvas);
      if (!pixels) throw new Error('Canvas unavailable');
      const relit = await computeRelight(
        pixels.data,
        canvas.width,
        canvas.height,
        opts.dx,
        opts.dy,
        opts.intensity
      );
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const octx = out.getContext('2d');
      if (!octx) throw new Error('Canvas unavailable');
      octx.putImageData(bufferToImageData(relit, out.width, out.height), 0, 0);
      const blob = await new Promise<Blob | null>((resolve) =>
        out.toBlob(resolve, 'image/jpeg', 0.98)
      );
      if (!blob) throw new Error('Encode failed');
      const url = URL.createObjectURL(blob);
      if (relightUrlRef.current) URL.revokeObjectURL(relightUrlRef.current);
      relightUrlRef.current = url;
      preserveSourceSwapRef.current = true;
      setCapturedImageSrc(url);
      setRelightActive(true);
      toast('Lighting rebalanced', 'success');
    } catch (err) {
      console.error('Relight failed:', err);
      toast('Relight failed — try again', 'error');
    } finally {
      setStudioBusy(false);
    }
  };

  const handleResetRelight = () => {
    const baseSrc = relightBaseRef.current;
    if (relightUrlRef.current) {
      URL.revokeObjectURL(relightUrlRef.current);
      relightUrlRef.current = null;
    }
    relightBaseRef.current = null;
    setRelightActive(false);
    if (baseSrc && baseSrc !== capturedImageSrc) {
      preserveSourceSwapRef.current = true;
      setCapturedImageSrc(baseSrc);
    }
    toast('Original lighting restored', 'info');
  };

  const handleApplyDepthBlur = async () => {
    if (dofBusy || !depthResult) return;
    const baseSrc = dofBaseUrlRef.current ?? capturedImageSrc;
    if (!baseSrc) return;
    if (!dofBaseUrlRef.current) dofBaseUrlRef.current = baseSrc;
    setDofBusy(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = baseSrc;
      });
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      const DOF_MAX_PIXELS = 12_000_000;
      const scale = Math.min(1, Math.sqrt(DOF_MAX_PIXELS / Math.max(1, srcW * srcH)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(srcW * scale));
      canvas.height = Math.max(1, Math.round(srcH * scale));
      const rctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!rctx) throw new Error('Canvas unavailable');
      rctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pixels = canvasToImageData(canvas);
      if (!pixels) throw new Error('Canvas unavailable');
      const blurred = await computeDepthBlur(
        pixels.data,
        canvas.width,
        canvas.height,
        { width: depthResult.width, height: depthResult.height, values: depthResult.values },
        dofStrength,
        dofFocus
      );
      const out = document.createElement('canvas');
      out.width = canvas.width;
      out.height = canvas.height;
      const octx = out.getContext('2d');
      if (!octx) throw new Error('Canvas unavailable');
      octx.putImageData(bufferToImageData(blurred, out.width, out.height), 0, 0);
      const blob = await new Promise<Blob | null>((resolve) =>
        out.toBlob(resolve, 'image/jpeg', 0.98)
      );
      if (!blob) throw new Error('Encode failed');
      const url = URL.createObjectURL(blob);
      if (dofUrlRef.current) URL.revokeObjectURL(dofUrlRef.current);
      dofUrlRef.current = url;
      preserveSourceSwapRef.current = true;
      setCapturedImageSrc(url);
      setDofApplied(true);
      toast('Depth of field applied', 'success');
    } catch (err) {
      console.error('Depth blur failed:', err);
      toast('Depth blur failed — try again', 'error');
    } finally {
      setDofBusy(false);
    }
  };

  const handleResetDepthBlur = () => {
    const baseSrc = dofBaseUrlRef.current;
    if (dofUrlRef.current) {
      URL.revokeObjectURL(dofUrlRef.current);
      dofUrlRef.current = null;
    }
    dofBaseUrlRef.current = null;
    setDofApplied(false);
    if (baseSrc && baseSrc !== capturedImageSrc) {
      preserveSourceSwapRef.current = true;
      setCapturedImageSrc(baseSrc);
    }
    toast('Depth of field removed', 'info');
  };

  // -------------------------------------------------------------
  // Review actions (save / send)
  // -------------------------------------------------------------
  const handleExport = async () => {
    if (isAnalyzing || !sourceImageRef.current || !selectedCrop) {
      toast(
        isAnalyzing
          ? 'Photo is still preparing — try again in a moment'
          : 'Please capture or choose a photo first',
        'info'
      );
      return;
    }
    setIsExporting(true);
    try {
      const blob = await getComposedPhotographBlob(sourceImageRef.current, selectedCrop, {
        format: 'image/jpeg',
        quality: 0.98,
      });
      const fileName = `Film_Photo_${sim.name.replace(/\s+/g, '_')}_${Date.now()}.${extensionForBlob(blob)}`;
      const result = await savePhotoToDevice(blob, fileName, 'Save photo');
      const feedback = savePhotoToastMessage(result);
      if (feedback) toast(feedback.message, feedback.type);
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
    if (sendingRef.current) return;
    const activeClip = recordedClip && isClipPreviewOpen && !capturedImageSrc ? recordedClip : null;
    if (activeClip) {
      sendingRef.current = true;
      setIsSendingToTelegram(true);
      const needsGrade = !isDefaultClipGrade(clipGrade);
      if (needsGrade) setIsExporting(true);
      try {
        const finalClip = needsGrade ? await bakeClipGrade(activeClip) : activeClip;
        if (!finalClip) return;
        const ext = finalClip.mimeType.includes('mp4') ? 'mp4' : 'webm';
        const filename = `Film_Clip_${Date.now()}.${ext}`;
        const file = new File([finalClip.blob], filename, { type: finalClip.mimeType });
        await uploadAndSendMedia(
          dialog.id,
          file,
          dialog.accessHash || '0',
          captionText,
          true,
          undefined,
          undefined,
          {
            duration: finalClip.duration,
            width: finalClip.width,
            height: finalClip.height,
          }
        );
        toast(`Sent to ${dialog.title}`, 'success');
        setIsTelegramShareOpen(false);
      } catch (err: unknown) {
        console.error('Failed to send clip to Telegram:', err);
        toast('Failed to send video to Telegram', 'error');
      } finally {
        sendingRef.current = false;
        setIsSendingToTelegram(false);
        setIsExporting(false);
      }
      return;
    }
    if (isAnalyzing || !sourceImageRef.current || !selectedCrop) {
      toast(
        isAnalyzing
          ? 'Photo is still preparing — try again in a moment'
          : 'No image available to send',
        isAnalyzing ? 'info' : 'error'
      );
      return;
    }

    sendingRef.current = true;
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
      sendingRef.current = false;
      setIsSendingToTelegram(false);
    }
  };

  // -------------------------------------------------------------
  // Flash / torch / selfie fill
  // -------------------------------------------------------------
  const handleToggleFlash = async () => {
    if (isRecordingRef.current) {
      toast('Torch locked while recording', 'info');
      return;
    }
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
    const target = frameRef.current;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
    setFocusPoint({ x, y });
    const track = streamRef.current?.getVideoTracks()[0] ?? null;
    if (track) {
      void applyTapFocus(track, x / Math.max(1, rect.width), y / Math.max(1, rect.height));
    }
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => {
      setFocusPoint(null);
      focusTimerRef.current = null;
    }, 1800);
  };

  // Import from native 48MP camera or gallery (saved into Photos library)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    bracketRenderTokenRef.current++;
    const url = URL.createObjectURL(file);
    if (importedUrlRef.current) URL.revokeObjectURL(importedUrlRef.current);
    importedUrlRef.current = url;
    bracketVariantsRef.current.forEach((v) => URL.revokeObjectURL(v.url));
    if (relightUrlRef.current) {
      URL.revokeObjectURL(relightUrlRef.current);
      relightUrlRef.current = null;
    }
    if (dofUrlRef.current) {
      URL.revokeObjectURL(dofUrlRef.current);
      dofUrlRef.current = null;
    }
    if (compareOriginalUrlRef.current) {
      URL.revokeObjectURL(compareOriginalUrlRef.current);
      compareOriginalUrlRef.current = null;
    }
    compareBuildTokenRef.current++;
    setCompareOriginalSrc(null);
    comparingRef.current = false;
    setComparing(false);
    relightBaseRef.current = null;
    dofBaseUrlRef.current = null;
    preserveSourceSwapRef.current = false;
    setRelightActive(false);
    setDofApplied(false);
    setDofBusy(false);
    setDepthView('map');
    setStudioOpen(false);
    bracketVariantsRef.current = [];
    setBracketVariants([]);
    setActiveVariantIdx(0);
    setIsClipPreviewOpen(false);
    setClipAdjustOpen(false);
    setClipGrade(DEFAULT_CLIP_GRADE);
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
  // Hardware: lens switching, zoom, sensor exposure
  // -------------------------------------------------------------
  const handleSelectLens = (deviceId: string) => {
    if (isRecordingRef.current) {
      toast('Lens locked while recording', 'info');
      return;
    }
    if (deviceId === activeDeviceIdRef.current) return;
    const info = lenses.find((l) => l.deviceId === deviceId);
    const targetFacing: 'user' | 'environment' =
      info?.facing === 'user' ? 'user' : 'environment';

    activeDeviceIdRef.current = deviceId;
    setActiveDeviceId(deviceId);
    opticalZoomRef.current = 1;
    hwZoomAppliedRef.current = 1;
    setOpticalZoom(1);
    setHwZoomApplied(1);
    hwEvRef.current = 0;
    setHwEv(0);
    setScreenFillLight(targetFacing === 'user' && flashOnRef.current);

    if (targetFacing !== cameraFacing) {
      setCameraFacing(targetFacing);
    } else {
      lastHwZoomReqRef.current = null;
      void startLiveFeed();
    }
  };

  const handleSetOpticalZoom = useCallback(async (zoomVal: number) => {
    if (isRecordingRef.current) {
      toast('Zoom locked while recording', 'info');
      return;
    }
    opticalZoomRef.current = zoomVal;
    setOpticalZoom(zoomVal);
    if (!streamRef.current) return;
    if (lastHwZoomReqRef.current === zoomVal) return;
    lastHwZoomReqRef.current = zoomVal;
    const track = streamRef.current.getVideoTracks()[0] ?? null;
    let applied = 1;
    if (track) {
      const z = await applyZoomConstraint(track, zoomVal);
      if (z !== null) applied = Math.max(1, z);
    }
    if (opticalZoomRef.current !== zoomVal) return;
    hwZoomAppliedRef.current = applied;
    setHwZoomApplied(applied);
  }, []);

  const handleHwEvChange = useCallback(async (value: number) => {
    hwEvRef.current = value;
    setHwEv(value);
    const track = streamRef.current?.getVideoTracks()[0] ?? null;
    if (track) await applyExposureCompensation(track, value);
  }, []);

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
        zoomRangeMin,
        Math.min(zoomRangeMax, Math.round(initialPinchZoomRef.current * factor * 10) / 10)
      );
      const now = performance.now();
      if (now - lastZoomSubmitRef.current < 70) return;
      lastZoomSubmitRef.current = now;
      void handleSetOpticalZoom(targetZoom);
    }
  };

  const handleTouchEnd = () => {
    pinchDistanceRef.current = null;
  };

  const toggleCameraFacing = () => {
    if (isRecordingRef.current && recRawFallbackRef.current) {
      toast('Flip locked while recording', 'info');
      return;
    }
    if (isRecordingRef.current) {
      // The canvas compositor keeps recording across the swap; keep zoom so framing carries over
      // as a digital crop on the incoming camera.
      activeDeviceIdRef.current = null;
      setActiveDeviceId(null);
      lastHwZoomReqRef.current = null;
      const next = cameraFacing === 'user' ? 'environment' : 'user';
      setCameraFacing(next);
      setHwCaps(null);
      hwEvRef.current = 0;
      setHwEv(0);
      return;
    }
    activeDeviceIdRef.current = null;
    setActiveDeviceId(null);
    lastHwZoomReqRef.current = null;
    const next = cameraFacing === 'user' ? 'environment' : 'user';
    setCameraFacing(next);
    setScreenFillLight(next === 'user' && flashOnRef.current);
    opticalZoomRef.current = 1;
    hwZoomAppliedRef.current = 1;
    setOpticalZoom(1);
    setHwZoomApplied(1);
    setHwCaps(null);
    hwEvRef.current = 0;
    setHwEv(0);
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
  const zoomPresets =
    hwCaps?.zoom && hwCaps.zoom.min <= 0.5 ? [0.5, 1, 2, 4, 8] : [1, 2, 4, 8];
  const quickChip =
    'flex-1 h-10 rounded-[14px] flex items-center justify-center gap-1 text-[10px] font-semibold min-w-0 px-1 active:scale-95 transition-all cursor-pointer';
  const statusChip =
    'px-2 py-[3px] rounded-full backdrop-blur-md bg-[#0A0A0C]/55 text-[8.5px] font-bold tracking-[0.06em] uppercase flex items-center max-w-full whitespace-nowrap overflow-hidden text-ellipsis';
  const manualCompute =
    look.hdr || look.night || look.longExposure || look.focusStack || look.burst;
  const autoCompute: SceneMode = !manualCompute && look.smart ? autoSceneMode : null;
  const cineProfile = getCineProfile(look.cine);
  const rollChip = look.roll ? `ROLL ${String(roll.count).padStart(2, '0')}/${ROLL_SIZE}` : null;
  const captureChip = look.night
    ? `NIGHT ${NIGHT_FRAMES}`
    : look.hdr
      ? 'HDR'
      : look.longExposure
        ? `LONG ${look.leMode === 'trails' ? 'TRAILS' : 'SMOOTH'} ${formatShutterLabel(
            look.shutter > 0 ? Math.max(0.6, Math.min(4, look.shutter)) : 2.4
          )}`
        : look.focusStack
          ? 'FOCUS STACK'
          : look.burst
            ? `BURST ${BURST_FRAMES}`
            : autoCompute === 'hdr'
              ? 'HDR AUTO'
              : autoCompute === 'night'
                ? 'NIGHT AUTO'
                : null;
  const autoCaptureChip = captureChip === 'HDR AUTO' || captureChip === 'NIGHT AUTO';
  const stackTags: string[] = [];
  if (look.raw) stackTags.push('RAW');
  if (look.log) stackTags.push('LOG');
  if (look.portrait) stackTags.push('PORTRAIT');
  if (look.reflection) stackTags.push('DE-REFLECT');
  if (look.superRes) stackTags.push('SUPER RES ×2');
  if (look.motion) stackTags.push(`MOTION${motionInfo ? ` ${motionInfo.shutterLabel}` : ''}`);
  if (look.cine !== 'none') stackTags.push(cineProfile.name.toUpperCase());
  const stackChip =
    stackTags.length === 0
      ? null
      : stackTags.length === 1
        ? stackTags[0]
        : `${stackTags[0]} +${stackTags.length - 1}`;
  const aidTags: string[] = [];
  if (look.zebra) aidTags.push('ZEBRA');
  if (look.peaking) aidTags.push('PEAK');
  if (look.falseColor) aidTags.push('FALSE COLOR');
  const aidChip = aidTags.length ? aidTags.join(' · ') : null;
  const sceneChip = sceneInsight
    ? `${sceneInsight.label.toUpperCase()} ${Math.round(sceneInsight.confidence * 100)}%`
    : null;
  const hasStatusChips = Boolean(rollChip || captureChip || stackChip || aidChip || sceneChip);
  const clearComparePress = () => {
    if (comparePressTimerRef.current) {
      clearTimeout(comparePressTimerRef.current);
      comparePressTimerRef.current = null;
    }
  };

  const beginComparePress = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!compareOriginalSrc) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const pointerId = e.pointerId;
    clearComparePress();
    comparePressRef.current = {
      pointerId,
      startX,
      startY,
      rectLeft: rect.left,
      rectWidth: rect.width,
    };
    comparePressTimerRef.current = setTimeout(() => {
      comparePressTimerRef.current = null;
      const g = comparePressRef.current;
      if (!g || g.pointerId !== pointerId) return;
      const rel = g.rectWidth > 0 ? ((g.startX - g.rectLeft) / g.rectWidth) * 100 : 50;
      setCompareSplit(Math.max(8, Math.min(92, rel)));
      comparingRef.current = true;
      setComparing(true);
      try {
        el.setPointerCapture(pointerId);
      } catch {
        /* capture unavailable */
      }
    }, 280);
  };

  const moveCompare = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = comparePressRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (!comparingRef.current) {
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 10) {
        clearComparePress();
        comparePressRef.current = null;
      }
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * 100 : 50;
    setCompareSplit(Math.max(6, Math.min(94, pct)));
  };

  const endCompare = (e: React.PointerEvent<HTMLDivElement>) => {
    clearComparePress();
    const g = comparePressRef.current;
    if (g && g.pointerId === e.pointerId) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* capture unavailable */
      }
      comparePressRef.current = null;
    }
    comparingRef.current = false;
    setComparing(false);
  };

  const compareGestureProps = compareOriginalSrc
    ? {
        onPointerDown: beginComparePress,
        onPointerMove: moveCompare,
        onPointerUp: endCompare,
        onPointerCancel: endCompare,
      }
    : {};

  const compareOverlay =
    comparing && compareOriginalSrc ? (
      <div className="absolute inset-0 z-30 pointer-events-none overflow-hidden rounded-[26px]">
        <img
          src={compareOriginalSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="absolute inset-0 w-full h-full object-contain select-none"
          style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
        />
        <div
          className="absolute top-0 bottom-0 w-[2px] bg-white/90"
          style={{ left: `${compareSplit}%` }}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#101012]/85 border border-white/30 flex items-center justify-center text-white">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 7-5 5 5 5" />
              <path d="m15 7 5 5-5 5" />
            </svg>
          </div>
        </div>
        <span className="absolute bottom-3 left-3 h-[22px] px-2 rounded-full bg-black/55 text-white/85 text-[9px] font-bold tracking-[0.08em] uppercase flex items-center">
          Original
        </span>
        <span className="absolute bottom-3 right-3 h-[22px] px-2 rounded-full bg-black/55 text-white/85 text-[9px] font-bold tracking-[0.08em] uppercase flex items-center">
          Current
        </span>
      </div>
    ) : null;

  const showReviewDragHint =
    !isLiveCamera && cameraMode === 'RECOMPOSE' && candidates.length > 0 && !isAnalyzing;
  const showReviewCompareHint =
    Boolean(compareOriginalSrc) &&
    !comparing &&
    (cameraMode === 'RECOMPOSE' || cameraMode === 'PHOTO');

  const retryLiveFeed = () => {
    if (isLiveCamera) void startLiveFeed();
    else setIsLiveCamera(true);
  };

  return (
    <div
      data-camera-screen="true"
      className="fixed inset-0 z-[100] w-full h-[100dvh] bg-black text-white select-none overflow-hidden font-sans flex flex-col"
    >
      {showLive ? (
        // ============================================================
        // LIVE VIEWFINDER
        // ============================================================
        <>
          <header
            className="w-full px-3.5 pb-2.5 z-30 flex items-center gap-2 shrink-0 relative"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 12px), 12px)' }}
          >
            <button
              type="button"
              onClick={() => {
                if (isRecordingRef.current) {
                  toast('Stop recording before leaving', 'info');
                  return;
                }
                router.push('/ai');
              }}
              aria-label="Back to AI Hub"
              className="w-[38px] h-[38px] rounded-full bg-[#17171A] flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-[18px] h-[18px]" />
            </button>

            {shootMode === 'video' ? (
              <button
                type="button"
                onClick={() => setVideoControlsOpen(true)}
                disabled={isRecording}
                aria-label="Video controls"
                title="Video controls"
                className="flex-1 min-w-0 h-[38px] rounded-full bg-[#17171A] flex items-center justify-center gap-[7px] px-3.5 text-xs font-bold tracking-wide text-white active:bg-[#202024] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Film className="w-3.5 h-3.5 text-white/80 shrink-0" />
                <span className="truncate tabular-nums">
                  {videoQuality} · {videoFps}
                </span>
                <ChevronDown className="w-3 h-3 text-white/55 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setFilmSheetOpen(true)}
                aria-label="Film simulation"
                title="Film simulation"
                className="flex-1 min-w-0 h-[38px] rounded-full bg-[#17171A] flex items-center justify-center gap-[7px] px-3.5 text-xs font-bold tracking-wide text-white active:bg-[#202024] transition-colors cursor-pointer"
              >
                <span
                  className="w-[7px] h-[7px] rounded-full shrink-0"
                  style={{ background: sim.dot }}
                />
                <span className="truncate">{sim.name}</span>
                <ChevronDown className="w-3 h-3 text-white/55 shrink-0" />
              </button>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              {shootMode === 'photo' && (
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  title="48MP native camera"
                  aria-label="48 megapixel native camera"
                  className="w-[38px] h-[38px] rounded-full bg-[#17171A] text-white text-[11px] font-extrabold tracking-wide flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                >
                  48
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleToggleFlash()}
                aria-label="Toggle flash"
                className={`w-[38px] h-[38px] rounded-full flex items-center justify-center active:scale-90 transition-colors cursor-pointer ${
                  flashOn || screenFillLight
                    ? 'bg-[#F5F5F7] text-black'
                    : 'bg-[#17171A] text-white/85'
                }`}
              >
                {flashOn || screenFillLight ? (
                  <Zap className="w-[18px] h-[18px] fill-current" />
                ) : (
                  <ZapOff className="w-[18px] h-[18px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (shootMode === 'video') setVideoControlsOpen(true);
                  else setControlsOpen(true);
                }}
                disabled={isRecording}
                aria-label={shootMode === 'video' ? 'Video controls' : 'All controls'}
                title={shootMode === 'video' ? 'Video controls' : 'All controls'}
                className="w-[38px] h-[38px] rounded-full bg-[#17171A] flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer disabled:opacity-40"
              >
                <SlidersHorizontal className="w-[18px] h-[18px]" />
              </button>
            </div>
          </header>

          {/* Viewfinder */}
          <div
            ref={viewfinderRef}
            onClick={handleViewfinderTap}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="flex-1 min-h-0 relative overflow-hidden bg-black select-none flex items-center justify-center"
          >
            {/* Capture frame: letterboxed to the active aspect ratio, matching the saved crop */}
            <div
              ref={frameRef}
              data-capture-frame="true"
              className="relative shrink-0 overflow-hidden rounded-[26px] bg-[#0C0C0E]"
              style={
                frameSize
                  ? { width: frameSize.w, height: frameSize.h }
                  : { width: '100%', height: '100%' }
              }
            >
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={
                  shootMode === 'video'
                    ? 'absolute inset-0 w-full h-full object-cover'
                    : 'absolute inset-0 w-full h-full object-cover opacity-0 pointer-events-none'
                }
                style={
                  shootMode === 'video' && digitalZoom > 1.01
                    ? { transform: `scale(${Math.min(digitalZoom, 12)})` }
                    : undefined
                }
              />
              {shootMode === 'photo' && (
                <canvas
                  ref={previewCanvasRef}
                  className="absolute inset-0 w-full h-full object-cover"
                  aria-label="Film viewfinder preview"
                />
              )}

              {/* Composition grid */}
              {look.grid !== 'off' && (
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <g stroke="rgba(255,255,255,0.22)" strokeWidth={0.25}>
                  {look.grid === 'thirds' && (
                    <>
                      <line x1="33.333" y1="0" x2="33.333" y2="100" />
                      <line x1="66.666" y1="0" x2="66.666" y2="100" />
                      <line x1="0" y1="33.333" x2="100" y2="33.333" />
                      <line x1="0" y1="66.666" x2="100" y2="66.666" />
                    </>
                  )}
                  {look.grid === 'golden' && (
                    <>
                      <line x1="38.2" y1="0" x2="38.2" y2="100" />
                      <line x1="61.8" y1="0" x2="61.8" y2="100" />
                      <line x1="0" y1="38.2" x2="100" y2="38.2" />
                      <line x1="0" y1="61.8" x2="100" y2="61.8" />
                    </>
                  )}
                  {look.grid === 'center' && (
                    <>
                      <line x1="50" y1="0" x2="50" y2="100" />
                      <line x1="0" y1="50" x2="100" y2="50" />
                    </>
                  )}
                  {look.grid === 'diagonal' && (
                    <>
                      <line x1="0" y1="0" x2="100" y2="100" />
                      <line x1="100" y1="0" x2="0" y2="100" />
                    </>
                  )}
                </g>
              </svg>
            )}

            {/* Horizon level */}
            {shootMode === 'photo' && look.level && <HorizonLevel tilt={tilt} />}

            {/* Composition coach markers (subject vs target third) */}
            {shootMode === 'photo' && look.coach && coachInfo && !cameraPermissionDenied && (
              <div className="absolute inset-0 z-[8] pointer-events-none">
                <div
                  className="absolute w-10 h-10 rounded-full border border-dashed border-white/75 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                  style={{
                    left: `${coachInfo.targetX * 100}%`,
                    top: `${coachInfo.targetY * 100}%`,
                  }}
                />
                <div
                  className="absolute w-2.5 h-2.5 rounded-full bg-[#FF453A] ring-2 ring-white/90 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                  style={{
                    left: `${coachInfo.subjectX * 100}%`,
                    top: `${coachInfo.subjectY * 100}%`,
                  }}
                />
              </div>
            )}

            {/* Recording frame + timer */}
            {isRecording && (
              <>
                <div
                  className="absolute inset-0 pointer-events-none z-[12] rounded-[26px]"
                  style={{
                    border: `2px solid ${
                      isRecordingPaused ? 'rgba(255,214,10,0.55)' : 'rgba(255,69,58,0.6)'
                    }`,
                  }}
                />
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#0A0A0C]/70 backdrop-blur-md">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isRecordingPaused ? 'bg-[#FFD60A]' : 'bg-[#FF453A] animate-pulse'
                    }`}
                  />
                  <span
                    ref={recTimerTextRef}
                    className="text-[11px] font-mono font-bold tabular-nums text-white leading-none"
                  />
                </div>
              </>
            )}

            {/* Tap-to-focus box */}
            {focusPoint && (
              <div
                className="absolute w-16 h-16 border-[1.5px] border-[#FFD60A] rounded-[10px] pointer-events-none -translate-x-1/2 -translate-y-1/2 animate-in zoom-in-75 duration-100 z-20"
                style={{ left: focusPoint.x, top: focusPoint.y }}
              />
            )}
            </div>

            {/* Composition coach live tip */}
            {shootMode === 'photo' && look.coach && coachInfo && !cameraPermissionDenied && (
              <div
                className="absolute left-1/2 -translate-x-1/2 bottom-[54px] z-20 max-w-[calc(100%-24px)] flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#0A0A0C]/55 backdrop-blur-md pointer-events-none"
                title={`COACH ${coachInfo.score}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#30D158] shrink-0" />
                <span className="text-[9.5px] font-semibold text-white/90 truncate min-w-0">
                  {coachInfo.tip}
                  {coachInfo.exposureHint ? ` · ${coachInfo.exposureHint}` : ''}
                  <span className="ml-1.5 font-mono font-bold text-[#FF453A]">{coachInfo.score}</span>
                </span>
              </div>
            )}

            {/* Pro heads-up display */}
            {shootMode === 'photo' && proHud && !cameraPermissionDenied && (
              <div className="absolute top-3 right-3 z-20 max-w-[64%] truncate pointer-events-none font-mono text-[8.5px] font-semibold tracking-[0.03em] text-white/85 bg-[#0A0A0C]/50 backdrop-blur-md rounded-full px-2.5 py-[5px] whitespace-nowrap">
                {[
                  `${focalMm}mm`,
                  ...(look.iso > 0 ? [`ISO ${look.iso}`] : []),
                  ...(look.shutter > 0 ? [formatShutterLabel(look.shutter)] : []),
                  ...(look.kelvin > 0 ? [`${look.kelvin}K`] : []),
                  ...(look.raw ? ['RAW'] : []),
                  ...(look.log ? ['LOG'] : []),
                  `EV ${signedValue(look.ev, 1)}`,
                ].join(' · ')}
              </div>
            )}

            {/* Selfie screen fill light */}
            {screenFillLight && (
              <div
                className="absolute inset-0 z-30 pointer-events-none border-[14px] sm:border-[22px] border-[#FFFDF5] animate-pulse"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(255,253,245,0) 40%, rgba(255,253,245,0.85) 100%)',
                }}
              />
            )}

            {/* Exposure compensation ruler */}
            {shootMode === 'photo' && showEvRuler && !cameraPermissionDenied && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 z-20">
                <EvRuler ev={look.ev} onChange={(ev) => updateLook({ ev })} />
              </div>
            )}

            {/* Live RGB histogram */}
            {shootMode === 'photo' && showHistogram && !cameraPermissionDenied && (
              <div className="absolute left-3 bottom-[54px] z-20">
                <LiveHistogram binsRef={histBinsRef} active={previewActive} />
              </div>
            )}

            {/* Zoom presets */}
            {!cameraPermissionDenied && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 bottom-3 z-20 flex items-center gap-0.5 p-[3px] rounded-full bg-[#0A0A0C]/55 backdrop-blur-md transition-opacity ${
                  isRecording ? 'opacity-40 pointer-events-none' : ''
                }`}
              >
                {zoomPresets.map((z) => {
                  const active = Math.abs(opticalZoom - z) < 0.05;
                  return (
                    <button
                      key={z}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSetOpticalZoom(z);
                      }}
                      aria-label={`Zoom ${z === 0.5 ? '0.5' : z}x`}
                      aria-pressed={active}
                      className={`h-7 min-w-[30px] px-[7px] rounded-full font-mono text-[10.5px] font-bold transition-colors cursor-pointer ${
                        active ? 'bg-[#F5F5F7] text-black' : 'text-white/70'
                      }`}
                    >
                      {z === 0.5 ? '.5' : z}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Camera offline fallback */}
            {cameraPermissionDenied && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center bg-black text-white/80 space-y-4">
                <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white/70 border border-white/10 ">
                  <Camera className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white tracking-wide">
                    {cameraErrorKind === 'denied' ? 'Camera Access Needed' : 'Camera Unavailable'}
                  </h3>
                  <p className="text-xs text-white/50 max-w-xs leading-relaxed">
                    {cameraErrorKind === 'denied'
                      ? 'Allow camera access for this browser in Settings, then try again — or open Photos to import a shot.'
                      : 'No camera feed was found. Check that no other app is using the camera, then try again — or open Photos to import a shot.'}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2 w-full max-w-xs">
                  <button
                    type="button"
                    onClick={retryLiveFeed}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#FF453A] text-white font-bold text-xs flex items-center justify-center gap-2  active:scale-95 transition-all cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{cameraErrorKind === 'denied' ? 'Try Again' : 'Start Live Camera'}</span>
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

            {/* Active mode chips: capture mode, compute stack summary, pro aids, scene */}
            {shootMode === 'photo' && hasStatusChips && !cameraPermissionDenied && (
              <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1.5 pointer-events-none max-w-[66%]">
                {rollChip && (
                  <span className={`${statusChip} text-white/90`}>{rollChip}</span>
                )}
                {captureChip && (
                  <span
                    className={`${statusChip} ${
                      autoCaptureChip ? 'text-[#FFD60A]' : 'text-[#FF453A]'
                    }`}
                  >
                    {captureChip}
                  </span>
                )}
                {stackChip && (
                  <span
                    className={`${statusChip} text-[#FFD60A]`}
                    title={stackTags.join(' · ')}
                  >
                    {stackChip}
                  </span>
                )}
                {aidChip && (
                  <span className={`${statusChip} text-white/90`} title={aidChip}>
                    {aidChip}
                  </span>
                )}
                {sceneChip && (
                  <span className={`${statusChip} text-white/90`}>{sceneChip}</span>
                )}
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

            {/* Developing / computational merge overlay */}
            {isDeveloping && (
              <div className="absolute inset-0 z-40 bg-black/70 flex flex-col items-center justify-center gap-3">
                <div className="w-9 h-9 rounded-full border-2 border-white/20 border-t-[#FF453A] animate-spin" />
                <span className="text-[11px] font-mono tracking-widest text-white/80 font-bold uppercase">
                  {developStage === 'hdr'
                    ? 'Merging HDR exposures...'
                    : developStage === 'night'
                      ? `Stacking ${NIGHT_FRAMES} night frames...`
                      : developStage === 'burst'
                        ? 'Finding the perfect moment...'
                        : developStage === 'long'
                          ? 'Building long exposure...'
                          : developStage === 'stack'
                            ? 'Focus stacking...'
                            : developStage === 'motion'
                              ? 'Stabilizing motion...'
                              : developStage === 'steady'
                                ? 'Stabilizing shot...'
                                : developStage === 'ai'
                                ? 'AI processing...'
                                : 'Developing film...'}
                </span>
                {developDetail && (
                  <span className="text-[10px] font-mono text-white/50">{developDetail}</span>
                )}
              </div>
            )}
          </div>

          {/* Live deck */}
          {!cameraPermissionDenied && (
            <section className="shrink-0 z-20 bg-[#0F0F12] rounded-t-[28px] px-3.5 pt-3 pb-[max(env(safe-area-inset-bottom),22px)] flex flex-col gap-2.5">
              {/* Quick control chips */}
              {shootMode === 'video' ? (
                isRecording ? (
                  <div className="h-10 rounded-[14px] bg-[#18181B] px-3 flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isRecordingPaused ? 'bg-[#FFD60A]' : 'bg-[#FF453A] animate-pulse'
                      }`}
                    />
                    <span
                      className={`text-[9.5px] font-extrabold tracking-[0.12em] uppercase shrink-0 ${
                        isRecordingPaused ? 'text-[#FFD60A]' : 'text-[#FF453A]'
                      }`}
                    >
                      {isRecordingPaused ? 'Paused' : 'REC'}
                    </span>
                    <span
                      ref={recStripMetaRef}
                      className="text-[10.5px] font-semibold font-mono text-[#C7C7CC] tabular-nums truncate min-w-0"
                    />
                    <span className="flex-1" />
                    {micOn ? (
                      <span className="flex items-end gap-[2px] h-4 shrink-0" aria-hidden="true">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <span
                            key={i}
                            className="tg-eq-bar w-[2.5px] rounded-full bg-[#30D158]"
                            style={{
                              height: `${[40, 90, 60, 100, 45][i]}%`,
                              animationDelay: `${[0, 0.14, 0.3, 0.06, 0.24][i]}s`,
                              animationPlayState: isRecordingPaused ? 'paused' : 'running',
                            }}
                          />
                        ))}
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-[#8E8E93] shrink-0">
                        <MicOff className="w-3.5 h-3.5" />
                        <span>Mic off</span>
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      aria-label="Record microphone"
                      aria-pressed={micOn}
                      className={`${quickChip} ${
                        micOn
                          ? 'bg-[#F5F5F7] text-black font-bold'
                          : 'bg-[#18181B] text-[#A1A1A6]'
                      }`}
                    >
                      {micOn ? (
                        <Mic className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <MicOff className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{micOn ? 'Mic' : 'Muted'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={cycleTimer}
                      aria-label="Self timer"
                      aria-pressed={look.timer !== 0}
                      className={`${quickChip} ${
                        look.timer !== 0
                          ? 'bg-[#F5F5F7] text-black font-bold'
                          : 'bg-[#18181B] text-[#A1A1A6]'
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{look.timer !== 0 ? `${look.timer}s` : 'Timer'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={cycleVideoFrameRatio}
                      aria-label="Video frame aspect"
                      aria-pressed={videoFrameRatio !== 'native'}
                      className={`${quickChip} ${
                        videoFrameRatio !== 'native'
                          ? 'bg-[#F5F5F7] text-black font-bold'
                          : 'bg-[#18181B] text-[#A1A1A6]'
                      }`}
                    >
                      <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{videoFrameRatioLabel}</span>
                    </button>

                    <button
                      type="button"
                      onClick={cycleVideoGrid}
                      aria-label="Composition grid"
                      className={`${quickChip} bg-[#18181B] text-[#A1A1A6]`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{videoGridLabel}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleStab}
                      aria-label="Electronic stabilization"
                      aria-pressed={videoStab}
                      className={`${quickChip} ${
                        videoStab
                          ? 'bg-[#F5F5F7] text-black font-bold'
                          : 'bg-[#18181B] text-[#A1A1A6]'
                      }`}
                    >
                      <Waves className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Steady</span>
                    </button>
                  </div>
                )
              ) : (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={cycleTimer}
                    aria-label="Self timer"
                    aria-pressed={look.timer !== 0}
                    className={`${quickChip} ${
                      look.timer !== 0
                        ? 'bg-[#F5F5F7] text-black font-bold'
                        : 'bg-[#18181B] text-[#A1A1A6]'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{look.timer !== 0 ? `${look.timer}s` : 'Timer'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={cycleAspect}
                    aria-label="Aspect ratio"
                    aria-pressed={Math.abs(look.aspect - 4 / 3) > 0.01}
                    className={`${quickChip} ${
                      Math.abs(look.aspect - 4 / 3) > 0.01
                        ? 'bg-[#F5F5F7] text-black font-bold'
                        : 'bg-[#18181B] text-[#A1A1A6]'
                    }`}
                  >
                    <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{aspectLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={cycleGrain}
                    aria-label="Film grain"
                    aria-pressed={look.grain > 0}
                    className={`${quickChip} ${
                      look.grain > 0
                        ? 'bg-[#F5F5F7] text-black font-bold'
                        : 'bg-[#18181B] text-[#A1A1A6]'
                    }`}
                  >
                    <Grip className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Grain</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateLook({ bracket: !look.bracket })}
                    disabled={look.raw}
                    aria-label="Film bracketing"
                    aria-pressed={look.bracket && !look.raw}
                    title={look.raw ? 'Film bracketing is unavailable with ProRAW' : 'Film bracketing'}
                    className={`${quickChip} ${
                      look.bracket && !look.raw
                        ? 'bg-[#F5F5F7] text-black font-bold'
                        : 'bg-[#18181B] text-[#A1A1A6]'
                    } ${look.raw ? 'opacity-40' : ''}`}
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Bracket</span>
                    {look.bracket && !look.raw && (
                      <span className="text-[8px] font-bold leading-none">3</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleStab}
                    disabled={look.raw}
                    aria-label="Hand-held stabilization"
                    aria-pressed={videoStab && !look.raw}
                    title={look.raw ? 'Stabilization is unavailable with ProRAW' : 'Hand-held stabilization'}
                    className={`${quickChip} ${
                      videoStab && !look.raw
                        ? 'bg-[#F5F5F7] text-black font-bold'
                        : 'bg-[#18181B] text-[#A1A1A6]'
                    } ${look.raw ? 'opacity-40' : ''}`}
                  >
                    <Waves className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Steady</span>
                  </button>
                </div>
              )}

              {/* Photo / Video capsule — swaps to lock hint while recording */}
              {isRecording ? (
                <div className="flex items-center justify-center h-[38px]">
                  <span className="inline-flex items-center gap-1.5 h-[30px] px-3 rounded-full bg-[#17171A] text-[10px] font-semibold tracking-[0.01em] text-[#8E8E93]">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>{isRecordingPaused ? 'Paused · resume or stop' : 'Recording · tap stop to finish'}</span>
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-center h-[38px]">
                  <div
                    className="inline-flex items-center gap-[2px] p-[3px] rounded-full bg-[#17171A] h-[38px]"
                    role="tablist"
                    aria-label="Capture mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={shootMode === 'photo'}
                      onClick={() => handleShootModeChange('photo')}
                      className={`h-8 px-5 rounded-full text-[11.5px] font-bold tracking-[0.01em] transition-colors cursor-pointer ${
                        shootMode === 'photo' ? 'bg-[#F5F5F7] text-black' : 'text-[#8E8E93]'
                      }`}
                    >
                      Photo
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={shootMode === 'video'}
                      onClick={() => handleShootModeChange('video')}
                      className={`h-8 px-5 rounded-full text-[11.5px] font-bold tracking-[0.01em] transition-colors cursor-pointer ${
                        shootMode === 'video' ? 'bg-[#F5F5F7] text-black' : 'text-[#8E8E93]'
                      }`}
                    >
                      Video
                    </button>
                  </div>
                </div>
              )}

              {/* Shutter row */}
              <footer className="flex items-center justify-between px-7 pt-0.5">
                <div className="relative w-[46px] h-[46px] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (shootMode === 'video' && recordedClip) {
                        setClipTime(0);
                        setClipPlaying(false);
                        setClipMuted(false);
                        setIsClipPreviewOpen(true);
                        setIsLiveCamera(false);
                        return;
                      }
                      router.push('/photos');
                    }}
                    className={`absolute inset-0 w-full h-full rounded-full overflow-hidden bg-[#242429] active:scale-90 transition-all flex items-center justify-center cursor-pointer ${
                      isRecording ? 'opacity-0 scale-75 pointer-events-none' : 'opacity-100'
                    }`}
                    title={shootMode === 'video' ? 'Open latest clip' : 'Open Photos'}
                    aria-label={shootMode === 'video' ? 'Open latest clip' : 'Open Photos'}
                  >
                    {shootMode === 'video' && recordedClip ? (
                      <>
                        <video
                          src={`${recordedClip.url}#t=0.1`}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                        <span className="absolute left-0 right-0 bottom-0 pt-2 pb-[3px] bg-gradient-to-t from-black/80 to-transparent text-[8px] font-bold tracking-[0.03em] text-center text-white tabular-nums">
                          {formatClipTime(recordedClip.duration)}
                        </span>
                      </>
                    ) : latestPhoto?.thumb ? (
                      <img src={latestPhoto.thumb} alt="Latest photo" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-white/80" />
                    )}
                  </button>

                  {isRecording && (
                    <button
                      type="button"
                      onClick={toggleRecordingPause}
                      aria-label={isRecordingPaused ? 'Resume recording' : 'Pause recording'}
                      className="absolute inset-0 w-full h-full rounded-full bg-[#1A1A1E] text-white flex items-center justify-center active:scale-90 transition-all z-10 cursor-pointer"
                    >
                      {isRecordingPaused ? (
                        <Play className="w-[18px] h-[18px] fill-current" />
                      ) : (
                        <Pause className="w-[18px] h-[18px] fill-current" />
                      )}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleShutterPress}
                  disabled={isDeveloping || countdown !== null}
                  className={`w-[74px] h-[74px] rounded-full border-[3.5px] flex items-center justify-center active:scale-[0.92] transition-all focus:outline-none shrink-0 relative disabled:opacity-60 cursor-pointer ${
                    shootMode === 'video' && isRecording
                      ? isRecordingPaused
                        ? 'border-[#FF453A]/55'
                        : 'border-[#FF453A]'
                      : 'border-[#F5F5F7]'
                  }`}
                  aria-label={
                    shootMode === 'video'
                      ? isRecording
                        ? 'Stop recording'
                        : 'Record video'
                      : 'Take photograph'
                  }
                >
                  {shootMode === 'video' ? (
                    isRecording ? (
                      <span
                        className={`block w-[26px] h-[26px] rounded-[9px] transition-all duration-200 ${
                          isRecordingPaused ? 'bg-white/85' : 'bg-[#F5F5F7]'
                        }`}
                      />
                    ) : (
                      <span className="w-[58px] h-[58px] rounded-full bg-[#FF453A] block transition-all duration-200" />
                    )
                  ) : (
                    <span className="w-[58px] h-[58px] rounded-full bg-[#F5F5F7] block" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleCameraFacing}
                  aria-label="Flip camera"
                  className={`w-12 h-12 rounded-full bg-[#1A1A1E] text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer ${
                    isRecording && recRawFallbackRef.current ? 'opacity-40' : ''
                  }`}
                >
                  <SwitchCamera className="w-[18px] h-[18px]" />
                </button>
              </footer>
            </section>
          )}
        </>
      ) : recordedClip && isClipPreviewOpen && !capturedImageSrc ? (
        // ============================================================
        // CLIP PREVIEW (recorded video)
        // ============================================================
        <>
          <header
            className="w-full px-3 pb-2 z-30 flex items-center gap-2 text-white bg-black shrink-0"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 48px), 48px)' }}
          >
            <button
              type="button"
              onClick={handleRetakeClip}
              className="w-[38px] h-[38px] rounded-full bg-[#17171A] hover:bg-[#222226] text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer"
              title="Retake video"
              aria-label="Retake video"
            >
              <RotateCcw className="w-[18px] h-[18px]" />
            </button>

            <div className="flex items-baseline gap-1.5 min-w-0">
              <h1 className="text-[15px] font-bold tracking-tight whitespace-nowrap">Clip</h1>
              <span className="text-[10px] font-semibold text-[#6E6E73] tabular-nums whitespace-nowrap truncate">
                {formatClipTime(recordedClip.duration)} · {recordedClip.quality} · {recordedClip.fps} fps
              </span>
            </div>

            <div className="flex-1 min-w-0" />

            <button
              type="button"
              onClick={() => void handleSaveClip()}
              disabled={isExporting}
              className="h-[34px] px-3 rounded-full bg-[#17171A] hover:bg-[#222226] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0 disabled:opacity-50"
              title="Save video"
              aria-label="Save video"
            >
              {isExporting ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FF453A]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#FF453A]" />
              )}
              <span>Save</span>
            </button>
          </header>

          <div className="flex-1 min-h-0 relative flex flex-col bg-black overflow-hidden select-none">
            <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden px-3.5 pt-2 pb-2">
              <div className="relative max-h-full max-w-full flex items-center justify-center rounded-[26px] overflow-hidden bg-[#0C0C0E]">
                <video
                  ref={clipVideoRef}
                  src={recordedClip.url}
                  playsInline
                  muted={clipMuted || recordedClip.muted}
                  preload="metadata"
                  onClick={toggleClipPlayback}
                  onPlay={() => setClipPlaying(true)}
                  onPause={() => {
                    setClipPlaying(false);
                    const v = clipVideoRef.current;
                    if (v) {
                      const t = Number.isFinite(v.currentTime)
                        ? Math.min(v.currentTime, recordedClip.duration)
                        : 0;
                      setClipTime(t);
                      syncClipTimeDom(t);
                    }
                  }}
                  onEnded={() => {
                    setClipPlaying(false);
                    setClipTime(recordedClip.duration);
                    syncClipTimeDom(recordedClip.duration);
                  }}
                  onSeeked={(e) => syncClipTimeDom(e.currentTarget.currentTime)}
                  className="max-h-[min(72vh,calc(100dvh-420px))] max-w-full object-contain block mx-auto select-none cursor-pointer"
                />
                <canvas
                  ref={clipPreviewCanvasRef}
                  aria-hidden="true"
                  className={`absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-150 ${
                    clipGradeActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {clipGradeProgress !== null && (
                  <div className="absolute inset-0 z-30 bg-black/60 flex flex-col items-center justify-center gap-2.5 pointer-events-none">
                    <RefreshCw className="w-5 h-5 animate-spin text-[#FF453A]" />
                    <span className="text-[11px] font-semibold text-white tabular-nums">
                      Applying color · {Math.round(clipGradeProgress * 100)}%
                    </span>
                    <div className="w-36 h-1 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full bg-[#FF453A] transition-[width] duration-150"
                        style={{ width: `${Math.round(clipGradeProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {!recordedClip.muted && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setClipMuted((p) => !p);
                    }}
                    aria-label={clipMuted ? 'Unmute clip preview' : 'Mute clip preview'}
                    className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-[#0A0A0C]/55 backdrop-blur-md flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
                  >
                    {clipMuted ? (
                      <VolumeX className="w-[15px] h-[15px]" />
                    ) : (
                      <Volume2 className="w-[15px] h-[15px]" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleClipPlayback();
                  }}
                  aria-label={clipPlaying ? 'Pause clip' : 'Play clip'}
                  className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[62px] h-[62px] rounded-full bg-[#0A0A0C]/50 backdrop-blur-md flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer ${
                    clipPlaying ? 'opacity-20' : 'opacity-100'
                  }`}
                >
                  {clipPlaying ? (
                    <Pause className="w-[22px] h-[22px] fill-current" />
                  ) : (
                    <Play className="w-[22px] h-[22px] fill-current ml-0.5" />
                  )}
                </button>

                <div className="absolute left-0 right-0 bottom-0 z-10 pt-7 px-3 pb-2.5 flex flex-col gap-1.5 bg-gradient-to-t from-black/70 to-transparent">
                  <div className="flex justify-between font-mono text-[9.5px] font-bold text-white/85 tabular-nums">
                    <span ref={clipTimeTextRef}>{formatClipTime(clipTime)}</span>
                    <span>{formatClipTime(recordedClip.duration)}</span>
                  </div>
                  <input
                    ref={clipScrubRef}
                    type="range"
                    min={0}
                    max={Math.max(0.1, recordedClip.duration)}
                    step={0.05}
                    value={Math.min(clipTime, recordedClip.duration)}
                    onChange={(e) => {
                      const t = Number(e.target.value);
                      setClipTime(t);
                      syncClipTimeDom(t);
                      const v = clipVideoRef.current;
                      if (v) v.currentTime = Math.min(t, recordedClip.duration);
                    }}
                    aria-label="Scrub clip"
                    className="review-range w-full"
                    style={{
                      '--p': `${(Math.min(clipTime, recordedClip.duration) / Math.max(0.1, recordedClip.duration)) * 100}%`,
                    } as React.CSSProperties}
                  />
                </div>
              </div>
            </div>

            <section className="shrink-0 z-20 bg-[#0F0F12] rounded-t-[28px] px-3.5 pt-3 pb-[max(env(safe-area-inset-bottom),22px)] flex flex-col gap-2.5">
              <div className="flex gap-1.5 overflow-hidden">
                <span className="h-7 px-2.5 rounded-full bg-[#18181B] text-[9.5px] font-bold tracking-[0.03em] text-[#A1A1A6] inline-flex items-center whitespace-nowrap shrink-0 tabular-nums">
                  {recordedClip.quality}
                </span>
                <span className="h-7 px-2.5 rounded-full bg-[#18181B] text-[9.5px] font-bold tracking-[0.03em] text-[#A1A1A6] inline-flex items-center whitespace-nowrap shrink-0 tabular-nums">
                  {recordedClip.fps} fps
                </span>
                <span className="h-7 px-2.5 rounded-full bg-[#18181B] text-[9.5px] font-bold tracking-[0.03em] text-[#A1A1A6] inline-flex items-center whitespace-nowrap shrink-0 tabular-nums">
                  {recordedClip.frameLabel}
                </span>
                <span className="h-7 px-2.5 rounded-full bg-[#18181B] text-[9.5px] font-bold tracking-[0.03em] text-[#A1A1A6] inline-flex items-center whitespace-nowrap shrink-0 tabular-nums">
                  {(recordedClip.blob.size / (1024 * 1024)).toFixed(1)} MB
                </span>
              </div>

              <div className="flex items-center gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={handleRetakeClip}
                  disabled={isExporting}
                  className="w-12 h-12 rounded-full bg-[#1B1B1E] hover:bg-[#252529] text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                  title="Retake video"
                  aria-label="Retake video"
                >
                  <RotateCcw className="w-[19px] h-[19px]" />
                </button>

                <button
                  type="button"
                  onClick={() => setClipAdjustOpen(true)}
                  disabled={isExporting}
                  className="relative w-12 h-12 rounded-full bg-[#1B1B1E] hover:bg-[#252529] text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                  title="Adjust color"
                  aria-label="Adjust color"
                >
                  <SlidersHorizontal className="w-[19px] h-[19px]" />
                  {clipGradeActive && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#FF453A]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsTelegramShareOpen(true)}
                  disabled={isExporting}
                  className="flex-1 h-12 rounded-full bg-[#0A84FF] hover:bg-[#0A84FF]/90 text-white text-[13.5px] font-bold tracking-tight flex items-center justify-center gap-2 active:scale-[0.98] transition-all px-4 cursor-pointer disabled:opacity-50"
                  title="Send to Telegram"
                  aria-label="Send to Telegram"
                >
                  <Send className="w-4 h-4 fill-current -ml-0.5" />
                  <span>Send to Telegram</span>
                </button>
              </div>
            </section>
          </div>
        </>
      ) : (
        // ============================================================
        // REVIEW: recompose / 3D / depth (existing pipeline, film baked in)
        // ============================================================
        <>
          <header
            className="w-full px-3 pb-2 z-30 flex items-center gap-2 text-white bg-black shrink-0"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 48px), 48px)' }}
          >
            <button
              type="button"
              onClick={handleRetake}
              className="w-[38px] h-[38px] rounded-full bg-[#17171A] hover:bg-[#222226] text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer"
              title="Retake photograph"
              aria-label="Retake photograph"
            >
              <RotateCcw className="w-[18px] h-[18px]" />
            </button>

            <div className="flex items-baseline gap-1.5 min-w-0">
              <h1 className="text-[15px] font-bold tracking-tight whitespace-nowrap">
                {capturedImageSrc ? 'Review' : 'Camera'}
              </h1>
              {capturedImageSrc && captureStats && (
                <span
                  className="text-[10px] font-semibold text-[#6E6E73] tabular-nums whitespace-nowrap"
                  title={`${captureStats.mode} · ${captureStats.frames} frame${captureStats.frames === 1 ? '' : 's'} · ${Math.round(captureStats.totalMs)}ms`}
                >
                  {(captureStats.totalMs / 1000).toFixed(1)}s
                  {captureStats.frames > 1 ? ` · ${captureStats.frames}f` : ' · 1 frame'}
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0" />

            {capturedImageSrc && (
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                disabled={isAnalyzing}
                className="h-[34px] px-3 rounded-full bg-[#17171A] hover:bg-[#222226] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0 disabled:opacity-40"
                title="Open AI Relighting Studio"
                aria-label="Open AI Relighting Studio"
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Studio</span>
              </button>
            )}
            {capturedImageSrc && (
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={isExporting}
                className="h-[34px] px-3 rounded-full bg-[#17171A] hover:bg-[#222226] text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0 disabled:opacity-50"
                title="Export composed photograph"
              >
                {isExporting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FF453A]" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#FF453A]" />
                )}
                <span>Save</span>
              </button>
            )}
          </header>

          {/* Main stage */}
          <div className="flex-1 min-h-0 relative flex flex-col bg-black overflow-hidden select-none">
            {shutterFlashing && (
              <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-out fade-out duration-150" />
            )}

            {isAnalyzing && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none h-7 px-3 rounded-full bg-black/70 backdrop-blur-md flex items-center gap-2">
                <div className="w-3 h-3 rounded-full border-[1.5px] border-white/25 border-t-[#FF453A] animate-spin" />
                <span className="text-[10px] font-semibold tracking-wide text-white/75 whitespace-nowrap">
                  Analyzing framing...
                </span>
              </div>
            )}

            <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden px-3.5 pt-2">
              {!isLiveCamera && cameraMode === 'RECOMPOSE' && capturedImageSrc && (
                <div
                  className="relative max-h-full max-w-full flex items-center justify-center rounded-[26px] overflow-hidden bg-[#0C0C0E] touch-none"
                  {...compareGestureProps}
                >
                  <img
                    src={capturedImageSrc}
                    alt="Captured Photograph"
                    draggable={false}
                    className="max-h-[min(72vh,calc(100dvh-420px))] max-w-full object-contain block mx-auto select-none"
                  />
                  {!(comparing && compareOriginalSrc) && (
                    <CompositionGrid
                      crop={selectedCrop}
                      analysis={analysis}
                      gridType={look.grid === 'diagonal' ? 'thirds' : look.grid}
                      editable={!isAnalyzing && candidates.length > 0}
                      onCropChange={(next) => setCustomCrop(next)}
                    />
                  )}
                  {compareOverlay}
                </div>
              )}

              {!isLiveCamera && cameraMode === 'PHOTO' && capturedImageSrc && (
                <div
                  className="relative max-h-full max-w-full flex items-center justify-center rounded-[26px] overflow-hidden bg-[#0C0C0E] touch-none"
                  {...compareGestureProps}
                >
                  <img
                    src={capturedImageSrc}
                    alt="Photograph"
                    draggable={false}
                    className="max-h-[min(72vh,calc(100dvh-420px))] max-w-full object-contain block mx-auto select-none"
                  />
                  {compareOverlay}
                </div>
              )}

              {!isLiveCamera && cameraMode === '3D_CAMERA' && (
                <div className="relative max-h-full max-w-full flex items-center justify-center rounded-[26px] overflow-hidden bg-[#0C0C0E]">
                  <canvas
                    ref={cameraCanvasRef}
                    className="max-h-[min(72vh,calc(100dvh-420px))] max-w-full object-contain block mx-auto rounded-[26px]"
                  />
                </div>
              )}

              {!isLiveCamera && cameraMode === 'DEPTH' && (
                <div className="relative max-h-full max-w-full flex items-center justify-center rounded-[26px] overflow-hidden bg-[#0C0C0E]">
                  <canvas
                    ref={depthView === 'map' ? depthCanvasRef : depthBlurCanvasRef}
                    className="max-h-[min(72vh,calc(100dvh-420px))] max-w-full object-contain block mx-auto rounded-[26px]"
                  />
                </div>
              )}

              {!isLiveCamera && !capturedImageSrc && (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-black text-white/80 space-y-4">
                  <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white/70">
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
                      onClick={retryLiveFeed}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#FF453A] text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Start Live Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/photos')}
                      className="w-full py-2.5 px-4 rounded-xl bg-white/15 hover:bg-white/20 text-white font-semibold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Open Photos</span>
                    </button>
                  </div>
                </div>
              )}
              {showReviewCompareHint && (
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 text-[9.5px] font-semibold text-white/75 bg-[#0A0A0C]/50 backdrop-blur-md px-2.5 py-[5px] rounded-full whitespace-nowrap pointer-events-none">
                  Hold to compare
                </span>
              )}
            </div>
          </div>

          {/* Bottom control panel */}
          <section className="z-30 shrink-0 bg-[#0F0F12] rounded-t-[28px] px-3.5 pt-3 pb-[max(env(safe-area-inset-bottom),22px)] flex flex-col gap-2.5">
            {/* Film bracket variants */}
            {!isLiveCamera && bracketVariants.length > 0 && look.bracket && !look.raw && (
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide py-0.5">
                {bracketVariants.map((variant, idx) => {
                  const isSel = activeVariantIdx === idx;
                  return (
                    <button
                      key={variant.simId}
                      type="button"
                      onClick={() => {
                        if (idx === activeVariantIdx) return;
                        if (relightUrlRef.current) {
                          URL.revokeObjectURL(relightUrlRef.current);
                          relightUrlRef.current = null;
                        }
                        if (dofUrlRef.current) {
                          URL.revokeObjectURL(dofUrlRef.current);
                          dofUrlRef.current = null;
                        }
                        relightBaseRef.current = null;
                        dofBaseUrlRef.current = null;
                        setRelightActive(false);
                        setDofApplied(false);
                        setDofBusy(false);
                        setDepthView('map');
                        setStudioOpen(false);
                        preserveSourceSwapRef.current = false;
                        setActiveVariantIdx(idx);
                        setCapturedImageSrc(variant.url);
                      }}
                      className={`h-[42px] w-[42px] rounded-xl overflow-hidden shrink-0 active:scale-95 transition-all cursor-pointer ${
                        isSel ? 'outline outline-2 outline-[#FF453A] outline-offset-1' : 'opacity-55'
                      }`}
                      title={variant.simName}
                      aria-label={`Film variant ${variant.simName}`}
                    >
                      <img src={variant.url} alt={variant.simName} className="w-full h-full object-cover block" />
                    </button>
                  );
                })}
                <div className="ml-1 flex flex-col justify-center min-w-0">
                  <span className="text-[9px] font-mono uppercase tracking-wider text-white/45">Film bracket</span>
                  <span className="text-[11px] font-bold text-white truncate">{bracketVariants[activeVariantIdx]?.simName}</span>
                </div>
              </div>
            )}

            {/* Mode segmented control */}
            <div
              className="grid grid-cols-4 gap-0.5 bg-[#17171A] rounded-[15px] p-[3px]"
              role="tablist"
              aria-label="Review mode"
            >
              {[
                { id: 'PHOTO', label: 'Photo' },
                { id: 'RECOMPOSE', label: 'Recompose' },
                { id: '3D_CAMERA', label: '3D' },
                { id: 'DEPTH', label: 'Depth' },
              ].map((m) => {
                const active = cameraMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      clearComparePress();
                      comparePressRef.current = null;
                      comparingRef.current = false;
                      setComparing(false);
                      setCameraMode(m.id as CameraMode);
                    }}
                    className={`h-[34px] rounded-[12px] text-[11px] tracking-tight whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2A2A2E] text-white font-bold'
                        : 'bg-transparent text-[#8E8E93] hover:text-white/80 font-semibold'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* AI framing recommendations */}
            {!isLiveCamera && cameraMode === 'RECOMPOSE' && candidates.length > 0 && (
              <div
                className="flex gap-2 overflow-x-auto scrollbar-hide -mx-3.5 px-3.5 py-0.5"
                aria-label="Framing suggestions"
              >
                {customCrop && (
                  <span className="h-8 rounded-full px-3 text-[11.5px] font-bold inline-flex items-center gap-1.5 bg-[#FF453A] text-white shrink-0 whitespace-nowrap">
                    Custom
                  </span>
                )}
                {candidates.map((c, idx) => {
                  const isSel = !customCrop && selectedCropIndex === idx;
                  const displayName = c.presetName
                    .replace(' Symmetry', '')
                    .replace(' Narrative', '')
                    .replace('Intimate ', '');

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCropIndex(idx);
                        setCustomCrop(null);
                      }}
                      className={`h-8 rounded-full px-3 text-[11.5px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer ${
                        isSel
                          ? 'bg-[#FF453A] text-white font-bold'
                          : 'bg-[#19191C] text-[#C7C7CC] font-semibold hover:text-white'
                      }`}
                    >
                      <span>{displayName}</span>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          isSel ? 'text-white/90' : 'text-[#FF453A]'
                        }`}
                      >
                        {c.compositionScore}%
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {showReviewDragHint && (
              <p className="text-[10px] text-[#636368] text-center">Drag to move · corners resize</p>
            )}

            {/* 3D virtual camera deck */}
            {!isLiveCamera && cameraMode === '3D_CAMERA' && (
              <div className="flex flex-col gap-0.5 pt-0.5">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-white/45">
                    Parallax
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVirtualPanX(0);
                      setVirtualPanY(0);
                      setVirtualZoom(1.06);
                      setVirtualTilt(0);
                    }}
                    className="h-6 px-2.5 rounded-full bg-[#1C1C1F] hover:bg-[#252529] text-white/70 hover:text-white text-[10px] font-bold flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
                    title="Reset"
                    aria-label="Reset parallax"
                  >
                    Reset
                  </button>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-semibold text-[#C7C7CC] w-[58px] shrink-0">Pan (X)</span>
                  <input
                    type="range"
                    min="-0.05"
                    max="0.05"
                    step="0.002"
                    value={virtualPanX}
                    onChange={(e) => setVirtualPanX(parseFloat(e.target.value))}
                    aria-label="Pan X"
                    className="review-range flex-1"
                    style={{ '--p': `${((virtualPanX + 0.05) / 0.1) * 100}%` } as React.CSSProperties}
                  />
                  <span className="text-[10.5px] font-mono text-[#8E8E93] tabular-nums text-right w-[42px] shrink-0">
                    {virtualPanX.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-semibold text-[#C7C7CC] w-[58px] shrink-0">Zoom</span>
                  <input
                    type="range"
                    min="1.0"
                    max="1.4"
                    step="0.01"
                    value={virtualZoom}
                    onChange={(e) => setVirtualZoom(parseFloat(e.target.value))}
                    aria-label="Zoom"
                    className="review-range flex-1"
                    style={{ '--p': `${((virtualZoom - 1.0) / 0.4) * 100}%` } as React.CSSProperties}
                  />
                  <span className="text-[10.5px] font-mono text-[#8E8E93] tabular-nums text-right w-[42px] shrink-0">
                    {virtualZoom.toFixed(2)}×
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-semibold text-[#C7C7CC] w-[58px] shrink-0">Depth 3D</span>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={depthIntensity}
                    onChange={(e) => setDepthIntensity(parseFloat(e.target.value))}
                    aria-label="Depth 3D"
                    className="review-range flex-1"
                    style={{ '--p': `${((depthIntensity - 0.1) / 0.9) * 100}%` } as React.CSSProperties}
                  />
                  <span className="text-[10.5px] font-mono text-[#8E8E93] tabular-nums text-right w-[42px] shrink-0">
                    {depthIntensity.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {/* Review depth-of-field deck */}
            {!isLiveCamera && cameraMode === 'DEPTH' && (
              <div className="flex flex-col gap-2 pt-0.5">
                <div className="grid grid-cols-2 gap-0.5 bg-[#17171A] rounded-[13px] p-[3px]">
                  {([
                    { id: 'map', label: 'Depth map' },
                    { id: 'blur', label: 'Field blur' },
                  ] as const).map((v) => {
                    const active = depthView === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDepthView(v.id)}
                        className={`h-8 rounded-[10px] text-[11px] tracking-tight transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2A2A2E] text-white font-bold'
                            : 'bg-transparent text-[#8E8E93] hover:text-white/80 font-semibold'
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
                {depthView === 'blur' && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-semibold text-[#C7C7CC] w-[70px] shrink-0">Focus plane</span>
                      <input
                        type="range"
                        min="0.1"
                        max="0.95"
                        step="0.01"
                        value={dofFocus}
                        onChange={(e) => setDofFocus(parseFloat(e.target.value))}
                        aria-label="Focus plane"
                        className="review-range flex-1"
                        style={{ '--p': `${((dofFocus - 0.1) / 0.85) * 100}%` } as React.CSSProperties}
                      />
                      <span className="text-[10.5px] font-mono text-[#8E8E93] tabular-nums text-right w-[46px] shrink-0">
                        {dofFocus < 0.4 ? 'Far' : dofFocus < 0.65 ? 'Mid' : 'Near'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-semibold text-[#C7C7CC] w-[70px] shrink-0">Blur strength</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={dofStrength}
                        onChange={(e) => setDofStrength(parseFloat(e.target.value))}
                        aria-label="Blur strength"
                        className="review-range flex-1"
                        style={{ '--p': `${dofStrength}%` } as React.CSSProperties}
                      />
                      <span className="text-[10.5px] font-mono text-[#8E8E93] tabular-nums text-right w-[46px] shrink-0">
                        {dofStrength}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handleApplyDepthBlur()}
                        disabled={dofBusy || !depthResult || !capturedImageSrc}
                        className="flex-1 h-9 rounded-full bg-[#FF453A] hover:bg-[#FF453A]/90 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                      >
                        {dofBusy ? (
                          <>
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                            <span>Applying…</span>
                          </>
                        ) : (
                          <span>{dofApplied ? 'Apply again' : 'Apply depth blur'}</span>
                        )}
                      </button>
                      {dofApplied && (
                        <button
                          type="button"
                          onClick={handleResetDepthBlur}
                          disabled={dofBusy}
                          className="h-9 px-4 rounded-full bg-[#1C1C1F] hover:bg-[#252529] text-white/80 hover:text-white text-[12px] font-bold active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRetake}
                disabled={isExporting}
                className="w-12 h-12 rounded-full bg-[#1B1B1E] hover:bg-[#252529] text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                title="Retake photograph"
                aria-label="Retake photograph"
              >
                <RotateCcw className="w-[19px] h-[19px]" />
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
                className="flex-1 h-12 rounded-full bg-[#0A84FF] hover:bg-[#0A84FF]/90 text-white text-[13.5px] font-bold tracking-tight flex items-center justify-center gap-2 active:scale-[0.98] transition-all px-4 cursor-pointer"
                title="Send to Telegram in full quality"
                aria-label="Send to Telegram in full quality"
              >
                <Send className="w-4 h-4 fill-current -ml-0.5" />
                <span>Send to Telegram</span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* Global shutter flash */}
      {showLive && shutterFlashing && (
        <div className="absolute inset-0 bg-white z-50 pointer-events-none animate-out fade-out duration-150" />
      )}

      {/* Film simulation picker */}
      <FilmPickerSheet
        isOpen={filmSheetOpen && showLive && !cameraPermissionDenied && shootMode === 'photo'}
        onClose={() => setFilmSheetOpen(false)}
        value={look.sim}
        onChange={(id) => updateLook({ sim: id })}
      />

      {/* Video controls sheet */}
      <VideoControlsSheet
        isOpen={videoControlsOpen && showLive && !cameraPermissionDenied && shootMode === 'video' && !isRecording}
        onClose={() => setVideoControlsOpen(false)}
        quality={videoQuality}
        fps={videoFps}
        micOn={micOn}
        stabilization={videoStab}
        grid={look.grid === 'diagonal' ? 'off' : look.grid}
        onQualityChange={handleVideoQualityChange}
        onFpsChange={handleVideoFpsChange}
        onToggleMic={handleToggleMic}
        onToggleStabilization={handleToggleStab}
        onGridChange={handleVideoGridChange}
      />

      {/* Unified Controls sheet: Look · Pro · Camera OS */}
      <ControlsSheet
        isOpen={controlsOpen && showLive && !cameraPermissionDenied && shootMode === 'photo'}
        onClose={() => setControlsOpen(false)}
        tab={controlsTab}
        onTabChange={setControlsTab}
        look={look}
        onUpdate={updateLook}
        recipes={recipes}
        activeRecipeId={activeRecipeId}
        onCycleRecipe={cycleRecipe}
        onApplyRecipe={applyRecipeById}
        onSaveRecipe={saveRecipe}
        onToggleLevel={() => void toggleLevel()}
        lenses={lenses}
        activeDeviceId={activeDeviceId}
        onSelectLens={handleSelectLens}
        zoom={opticalZoom}
        zoomRange={{ min: zoomRangeMin, max: zoomRangeMax, step: 0.1 }}
        zoomMode={zoomModeLabel}
        onZoomChange={(v) => void handleSetOpticalZoom(v)}
        hwCaps={hwCaps}
        hwEv={hwEv}
        hwEvRange={hwCaps?.exposureCompensation ?? null}
        onHwEvChange={(v) => void handleHwEvChange(v)}
        grid={look.grid}
        onGridChange={(grid) => updateLook({ grid })}
        streamInfo={streamInfo}
        scene={sceneInsight}
        coach={coachInfo}
        motion={motionInfo}
        onApplyAssistant={handleApplyAssistant}
        proHud={proHud}
        onToggleProHud={() => setProHud((p) => !p)}
        showHistogram={showHistogram}
        onToggleHistogram={() => setShowHistogram((p) => !p)}
        showEvRuler={showEvRuler}
        onToggleEvRuler={() => setShowEvRuler((p) => !p)}
        torchOn={flashOn || screenFillLight}
        onToggleTorch={() => void handleToggleFlash()}
        focalMm={focalMm}
      />

      {/* AI Relighting review studio */}
      <ReviewStudioSheet
        isOpen={studioOpen && !showLive && Boolean(capturedImageSrc)}
        onClose={() => setStudioOpen(false)}
        onApply={(opts) => void handleApplyRelight(opts)}
        onReset={handleResetRelight}
        busy={studioBusy}
        active={relightActive}
      />

      {/* Color adjust sheet for recorded clips */}
      <ClipAdjustSheet
        isOpen={clipAdjustOpen && !showLive && isClipPreviewOpen && Boolean(recordedClip) && !capturedImageSrc && !isExporting}
        onClose={() => setClipAdjustOpen(false)}
        grade={clipGrade}
        onChange={(patch) => setClipGrade((g) => ({ ...g, ...patch }))}
        onReset={() => setClipGrade(DEFAULT_CLIP_GRADE)}
        busy={isExporting}
      />

      {/* Send to Telegram sheet */}
      <TelegramShareSheet
        isOpen={isTelegramShareOpen}
        onClose={() => setIsTelegramShareOpen(false)}
        onSendToChat={handleSendToTelegram}
        isSending={isSendingToTelegram}
        previewUrl={capturedImageSrc}
        mode={recordedClip && isClipPreviewOpen && !capturedImageSrc ? 'video' : 'photo'}
      />

      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileUpload}
      />
    </div>
  );
}
