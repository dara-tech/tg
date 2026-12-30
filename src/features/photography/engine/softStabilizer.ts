/**
 * Software electronic stabilization (EIS) for the live video pipeline.
 *
 * Browsers do not implement the `videoStabilizationMode` track constraint, so
 * stabilization has to happen in software. Each frame is reduced to a tiny
 * luma grid, the global inter-frame scene displacement is estimated with SAD
 * block matching (+ sub-pixel parabola fit), and the stacked camera trajectory
 * is low-pass filtered. The compositor then draws the frame through a crop
 * window that is slightly zoomed in and shifted by the high-frequency part of
 * the trajectory (actual − smoothed), which cancels hand jitter while keeping
 * slow intentional pans. Shifts are clamped to the safety margin, so the crop
 * window can never leave the source frame.
 */

export interface StabCorrection {
  /** crop-window offset relative to the margin, in [-1, 1] */
  x: number;
  y: number;
}

export interface FrameDisplacement {
  /** scene displacement since the previous frame, as a fraction of frame width/height */
  dx: number;
  dy: number;
  /** 0..1 estimate reliability */
  confidence: number;
}

/** Safety margin each side of the crop window, as a fraction of the viewfinder frame. */
export const STAB_CROP_MARGIN = 0.035;
const GRID_W = 96;
const MAX_GRID_H = 128;
const SEARCH_RADIUS = 6;
const MAX_STEP_FRACTION = 0.06;
const MIN_STEP_CONFIDENCE = 0.12;
const SMOOTH_TAU_S = 0.36;

let gridCanvas: HTMLCanvasElement | null = null;
let gridCtx: CanvasRenderingContext2D | null = null;

function sampleLumaGrid(
  video: HTMLVideoElement
): { luma: Float32Array; w: number; h: number } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const w = GRID_W;
  const h = Math.max(24, Math.min(MAX_GRID_H, Math.round((GRID_W * vh) / vw)));
  if (!gridCanvas) {
    gridCanvas = document.createElement('canvas');
    gridCtx = gridCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!gridCanvas || !gridCtx) return null;
  if (gridCanvas.width !== w || gridCanvas.height !== h) {
    gridCanvas.width = w;
    gridCanvas.height = h;
  }
  try {
    gridCtx.drawImage(video, 0, 0, w, h);
    const img = gridCtx.getImageData(0, 0, w, h);
    const luma = new Float32Array(w * h);
    const d = img.data;
    for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
      luma[i] = (77 * d[p] + 150 * d[p + 1] + 29 * d[p + 2]) >> 8;
    }
    return { luma, w, h };
  } catch {
    return null;
  }
}

/** Estimates how far the scene moved between two luma grids. */
export function estimateFrameDisplacement(
  prev: Float32Array,
  cur: Float32Array,
  width: number,
  height: number,
  radius = SEARCH_RADIUS
): FrameDisplacement {
  const r = Math.max(1, Math.min(radius, Math.floor(Math.min(width, height) / 4)));
  const x0 = Math.max(r + 1, Math.floor(width * 0.12));
  const x1 = Math.min(width - r - 1, Math.ceil(width * 0.88));
  const y0 = Math.max(r + 1, Math.floor(height * 0.12));
  const y1 = Math.min(height - r - 1, Math.ceil(height * 0.88));
  if (x1 - x0 < 8 || y1 - y0 < 8) return { dx: 0, dy: 0, confidence: 0 };
  const stepX = Math.max(1, Math.floor((x1 - x0) / 48));
  const stepY = Math.max(1, Math.floor((y1 - y0) / 36));

  // Normalise brightness so auto-exposure steps are not mistaken for motion.
  let prevSum = 0;
  let curSum = 0;
  let n = 0;
  for (let y = y0; y < y1; y += stepY) {
    const row = y * width;
    for (let x = x0; x < x1; x += stepX) {
      prevSum += prev[row + x];
      curSum += cur[row + x];
      n++;
    }
  }
  const gain = n && curSum > 1 ? prevSum / curSum : 1;

  const sadAt = (sx: number, sy: number): number => {
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y1; y += stepY) {
      const aRow = y * width;
      const bRow = (y + sy) * width + sx;
      for (let x = x0; x < x1; x += stepX) {
        const d = cur[bRow + x] * gain - prev[aRow + x];
        sum += d < 0 ? -d : d;
        count++;
      }
    }
    return count ? sum / count : 0;
  };

  const zeroSad = sadAt(0, 0);
  if (zeroSad < 0.5) return { dx: 0, dy: 0, confidence: 0 };

  let bestX = 0;
  let bestY = 0;
  let bestSad = zeroSad;
  for (let sy = -r; sy <= r; sy++) {
    for (let sx = -r; sx <= r; sx++) {
      if (sx === 0 && sy === 0) continue;
      const sad = sadAt(sx, sy);
      if (sad < bestSad) {
        bestSad = sad;
        bestX = sx;
        bestY = sy;
      }
    }
  }
  const confidence = Math.max(0, Math.min(1, 1 - bestSad / zeroSad));
  if ((bestX === 0 && bestY === 0) || confidence < MIN_STEP_CONFIDENCE) {
    return { dx: 0, dy: 0, confidence: 0 };
  }

  let subX = 0;
  let subY = 0;
  if (bestX > -r && bestX < r) {
    const sL = sadAt(bestX - 1, bestY);
    const sR = sadAt(bestX + 1, bestY);
    const denom = sL - 2 * bestSad + sR;
    if (denom > 1e-6) subX = Math.max(-0.5, Math.min(0.5, (0.5 * (sL - sR)) / denom));
  }
  if (bestY > -r && bestY < r) {
    const sU = sadAt(bestX, bestY - 1);
    const sD = sadAt(bestX, bestY + 1);
    const denom = sU - 2 * bestSad + sD;
    if (denom > 1e-6) subY = Math.max(-0.5, Math.min(0.5, (0.5 * (sU - sD)) / denom));
  }

  // Alignment shift a satisfies cur(x + a) ≈ prev(x); with cur(x) = prev(x - s)
  // for scene motion s, a = s, so a is the scene displacement itself.
  const dxLim = Math.min(MAX_STEP_FRACTION, (r / width) * 1.25);
  const dyLim = Math.min(MAX_STEP_FRACTION, (r / height) * 1.25);
  const dx = Math.max(-dxLim, Math.min(dxLim, (bestX + subX) / width));
  const dy = Math.max(-dyLim, Math.min(dyLim, (bestY + subY) / height));
  return { dx, dy, confidence };
}

export class SoftStabilizer {
  private prevGrid: Float32Array | null = null;
  private gridW = 0;
  private gridH = 0;
  private accX = 0;
  private accY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private primed = false;
  private lastSource: unknown = null;
  private lastTime = 0;

  reset() {
    this.prevGrid = null;
    this.gridW = 0;
    this.gridH = 0;
    this.accX = 0;
    this.accY = 0;
    this.smoothX = 0;
    this.smoothY = 0;
    this.primed = false;
    this.lastSource = null;
    this.lastTime = 0;
  }

  /** Feed the newest video frame; returns the crop correction for that frame. */
  update(video: HTMLVideoElement): StabCorrection {
    if (this.lastSource !== video.srcObject) {
      this.reset();
      this.lastSource = video.srcObject;
    }
    const grid = sampleLumaGrid(video);
    if (!grid) return { x: 0, y: 0 };
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dt = this.lastTime
      ? Math.max(0.008, Math.min(0.25, (now - this.lastTime) / 1000))
      : 0.033;
    if (
      this.prevGrid &&
      this.gridW === grid.w &&
      this.gridH === grid.h &&
      this.prevGrid.length === grid.luma.length
    ) {
      const step = estimateFrameDisplacement(this.prevGrid, grid.luma, grid.w, grid.h);
      if (step.confidence >= MIN_STEP_CONFIDENCE) {
        this.accX += step.dx;
        this.accY += step.dy;
      }
      if (!this.primed) {
        this.smoothX = this.accX;
        this.smoothY = this.accY;
        this.primed = true;
      } else {
        const alpha = 1 - Math.exp(-dt / SMOOTH_TAU_S);
        this.smoothX += (this.accX - this.smoothX) * alpha;
        this.smoothY += (this.accY - this.smoothY) * alpha;
      }
    }
    this.lastTime = now;
    this.prevGrid = grid.luma;
    this.gridW = grid.w;
    this.gridH = grid.h;
    if (!this.primed) return { x: 0, y: 0 };
    const cx = (this.accX - this.smoothX) / STAB_CROP_MARGIN;
    const cy = (this.accY - this.smoothY) / STAB_CROP_MARGIN;
    return {
      x: Math.max(-1, Math.min(1, cx)),
      y: Math.max(-1, Math.min(1, cy)),
    };
  }
}
