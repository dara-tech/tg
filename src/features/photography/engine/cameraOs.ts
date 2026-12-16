/**
 * CAMERA OS — next-generation computational photography kernels.
 *
 * Pure buffer functions (no DOM) so they run in the capture Web Worker as well
 * as inline on the main thread. Everything here operates on RGBA buffers.
 */
import type { FilmLook } from './films';
import {
  estimateAlignmentsFromLumas,
  warpFrameBilinear,
  warpLumaBilinear,
} from './align';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Fast box blur helpers
// ---------------------------------------------------------------------------

/** In-place-safe 2-pass separable box blur over an RGBA buffer (alpha untouched). */
function boxBlurRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  passes = 2
): Uint8ClampedArray {
  const r = Math.max(1, Math.round(radius));
  let cur = new Uint8ClampedArray(src);
  let tmp = new Uint8ClampedArray(src.length);
  const win = 2 * r + 1;
  const inv = 1 / win;
  for (let pass = 0; pass < passes; pass++) {
    // horizontal: cur -> tmp
    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let x = -r; x <= r; x++) {
        const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
        const p = row + cx * 4;
        sr += cur[p];
        sg += cur[p + 1];
        sb += cur[p + 2];
      }
      for (let x = 0; x < width; x++) {
        const o = row + x * 4;
        tmp[o] = sr * inv;
        tmp[o + 1] = sg * inv;
        tmp[o + 2] = sb * inv;
        tmp[o + 3] = cur[o + 3];
        const addX = x + r + 1 >= width ? width - 1 : x + r + 1;
        const remX = x - r < 0 ? 0 : x - r;
        const pa = row + addX * 4;
        const pr = row + remX * 4;
        sr += cur[pa] - cur[pr];
        sg += cur[pa + 1] - cur[pr + 1];
        sb += cur[pa + 2] - cur[pr + 2];
      }
    }
    // vertical: tmp -> cur
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let y = -r; y <= r; y++) {
        const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
        const p = (cy * width + x) * 4;
        sr += tmp[p];
        sg += tmp[p + 1];
        sb += tmp[p + 2];
      }
      for (let y = 0; y < height; y++) {
        const o = (y * width + x) * 4;
        cur[o] = sr * inv;
        cur[o + 1] = sg * inv;
        cur[o + 2] = sb * inv;
        const addY = y + r + 1 >= height ? height - 1 : y + r + 1;
        const remY = y - r < 0 ? 0 : y - r;
        const pa = (addY * width + x) * 4;
        const pr = (remY * width + x) * 4;
        sr += tmp[pa] - tmp[pr];
        sg += tmp[pa + 1] - tmp[pr + 1];
        sb += tmp[pa + 2] - tmp[pr + 2];
      }
    }
    tmp = tmp; // keep reference (reused next pass)
  }
  return cur;
}

function boxBlurFloat(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
  passes = 2
): Float32Array {
  const r = Math.max(1, Math.round(radius));
  let cur = new Float32Array(src);
  let tmp = new Float32Array(src.length);
  const inv = 1 / (2 * r + 1);
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += cur[row + (x < 0 ? 0 : x >= width ? width - 1 : x)];
      for (let x = 0; x < width; x++) {
        tmp[row + x] = sum * inv;
        const addX = x + r + 1 >= width ? width - 1 : x + r + 1;
        const remX = x - r < 0 ? 0 : x - r;
        sum += cur[row + addX] - cur[row + remX];
      }
    }
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) {
        sum += tmp[(y < 0 ? 0 : y >= height ? height - 1 : y) * width + x];
      }
      for (let y = 0; y < height; y++) {
        cur[y * width + x] = sum * inv;
        const addY = y + r + 1 >= height ? height - 1 : y + r + 1;
        const remY = y - r < 0 ? 0 : y - r;
        sum += tmp[addY * width + x] - tmp[remY * width + x];
      }
    }
  }
  return cur;
}

// ---------------------------------------------------------------------------
// Computational Long Exposure
// ---------------------------------------------------------------------------

export type LongExposureMode = 'smooth' | 'trails';

/**
 * Merges a burst of frames into one computational long exposure:
 * - 'trails': per-channel maximum blend (light painting / traffic trails)
 * - 'smooth': noise-rejected temporal mean (silky water, cloud motion)
 */
export function longExposeBuffers(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  mode: LongExposureMode = 'smooth'
): Uint8ClampedArray {
  const count = width * height;
  const out = new Uint8ClampedArray(count * 4);
  const n = frames.length;
  if (!n) return out;
  if (n === 1) {
    out.set(frames[0]);
    return out;
  }

  if (mode === 'trails') {
    // Start from a dimmed base so non-moving areas keep detail but trails dominate
    const base = frames[0];
    for (let p = 0; p < out.length; p += 4) {
      let r = base[p] * 0.86;
      let g = base[p + 1] * 0.86;
      let b = base[p + 2] * 0.86;
      for (let f = 1; f < n; f++) {
        const d = frames[f];
        if (d[p] > r) r = d[p];
        if (d[p + 1] > g) g = d[p + 1];
        if (d[p + 2] > b) b = d[p + 2];
      }
      // Soft lighten so trails glow without harsh clipping
      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = 255;
    }
    return out;
  }

  // Smooth: align hand-held drift, then two-pass mean with outlier rejection
  const lumas: Uint8Array[] = [];
  for (let f = 0; f < n; f++) {
    const d = frames[f];
    const luma = new Uint8Array(count);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      luma[i] = (77 * d[p] + 150 * d[p + 1] + 29 * d[p + 2]) >> 8;
    }
    lumas.push(luma);
  }
  const shifts = estimateAlignmentsFromLumas(lumas, width, height, 0, 0.05);
  const meanL = new Float32Array(count);
  const tolL = new Float32Array(count);
  for (let f = 0; f < n; f++) {
    const l = warpLumaBilinear(lumas[f], width, height, shifts[f].dx, shifts[f].dy);
    for (let i = 0; i < count; i++) {
      const v = l[i];
      meanL[i] += v;
      tolL[i] += v * v;
    }
  }
  lumas.length = 0;
  const invN = 1 / n;
  for (let i = 0; i < count; i++) {
    const mean = meanL[i] * invN;
    const variance = tolL[i] * invN - mean * mean;
    meanL[i] = mean;
    tolL[i] = Math.max(20, Math.sqrt(variance > 0 ? variance : 0) * 2.2);
  }
  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  for (let f = 0; f < n; f++) {
    const d = warpFrameBilinear(frames[f], width, height, shifts[f].dx, shifts[f].dy);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      const l = (77 * r + 150 * g + 29 * b) >> 8;
      const dev = l - meanL[i];
      const tol = tolL[i];
      const adev = dev < 0 ? -dev : dev;
      const w = adev > tol * 1.6 ? 0.06 : adev > tol ? 0.4 : 1;
      accR[i] += r * w;
      accG[i] += g * w;
      accB[i] += b * w;
      accW[i] += w;
    }
  }
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const w = accW[i] || 1;
    out[p] = accR[i] / w;
    out[p + 1] = accG[i] / w;
    out[p + 2] = accB[i] / w;
    out[p + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Focus Stacking
// ---------------------------------------------------------------------------

/**
 * Extends depth of field by fusing the sharpest regions from a focus bracket.
 * Local gradient magnitude drives per-pixel softmax weights across frames.
 */
export function focusStackBuffers(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): Uint8ClampedArray {
  const count = width * height;
  const out = new Uint8ClampedArray(count * 4);
  const n = frames.length;
  if (!n) return out;
  if (n === 1) {
    out.set(frames[0]);
    return out;
  }

  const lumas: Uint8Array[] = [];
  for (let f = 0; f < n; f++) {
    const d = frames[f];
    const luma = new Uint8Array(count);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      luma[i] = (77 * d[p] + 150 * d[p + 1] + 29 * d[p + 2]) >> 8;
    }
    lumas.push(luma);
  }
  const shifts = estimateAlignmentsFromLumas(lumas, width, height, 0, 0.04);
  lumas.length = 0;

  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  for (let f = 0; f < n; f++) {
    const d = warpFrameBilinear(frames[f], width, height, shifts[f].dx, shifts[f].dy);
    const luma = new Uint8Array(count);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      luma[i] = (77 * d[p] + 150 * d[p + 1] + 29 * d[p + 2]) >> 8;
    }
    for (let y = 0; y < height; y++) {
      const row = y * width;
      const up = y > 0 ? row - width : row;
      const down = y < height - 1 ? row + width : row;
      for (let x = 0; x < width; x++) {
        const i = row + x;
        const gx = Math.abs(luma[x < width - 1 ? i + 1 : i] - luma[x > 0 ? i - 1 : i]);
        const gy = Math.abs(luma[down + x] - luma[up + x]);
        const gv = gx + gy;
        // Sharp pixels dominate; flat areas average for noise reduction
        const w = gv * gv * 0.01 + 1;
        const p = i * 4;
        accR[i] += d[p] * w;
        accG[i] += d[p + 1] * w;
        accB[i] += d[p + 2] * w;
        accW[i] += w;
      }
    }
  }
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const w = accW[i] || 1;
    out[p] = accR[i] / w;
    out[p + 1] = accG[i] / w;
    out[p + 2] = accB[i] / w;
    out[p + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// AI Beauty Engine — skin smoothing + tone enhancement
// ---------------------------------------------------------------------------

/**
 * Retouches skin with a soft box-blur blend limited to a chroma-derived skin
 * mask, then lifts skin shadows/midtones with a warm glow while taming harsh
 * specular shine. Eyes, hair and non-skin areas stay untouched.
 */
export function beautyRetouch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  smoothStrength: number,
  toneStrength: number
): Uint8ClampedArray {
  const kSmooth = clamp(smoothStrength, 0, 100) / 100;
  const kTone = clamp(toneStrength, 0, 100) / 100;
  if (kSmooth <= 0.01 && kTone <= 0.01) return data;
  const count = width * height;
  const skinRaw = new Float32Array(count);
  let skinCount = 0;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    if (
      r > 75 &&
      g > 32 &&
      b > 16 &&
      r > g &&
      r > b &&
      r - g > 10 &&
      r - mn > 15 &&
      mx - mn > 12
    ) {
      skinRaw[i] = 1;
      skinCount++;
    }
  }
  if (skinCount < count * 0.0005) return data;

  const mask = boxBlurFloat(
    skinRaw,
    width,
    height,
    Math.max(2, Math.round(Math.min(width, height) * 0.006)),
    2
  );
  for (let i = 0; i < count; i++) mask[i] = clamp(mask[i] * 1.9, 0, 1);

  const blurRadius = Math.max(
    2,
    Math.round(Math.min(width, height) * (0.0012 + 0.0024 * kSmooth))
  );
  const blurred = kSmooth > 0.01 ? boxBlurRGBA(data, width, height, blurRadius, 2) : data;

  const out = new Uint8ClampedArray(data.length);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const m = mask[i];
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    let or = r;
    let og = g;
    let ob = b;
    if (kSmooth > 0.01 && m > 0.01) {
      const a = kSmooth * m * 0.72;
      or += (blurred[p] - or) * a;
      og += (blurred[p + 1] - og) * a;
      ob += (blurred[p + 2] - ob) * a;
    }
    if (kTone > 0.01 && m > 0.01) {
      const luma = (77 * or + 150 * og + 29 * ob) / 256;
      const lum01 = clamp(luma / 255, 0, 1);
      const shadowLift = 1 - lum01;
      const mid = Math.sin(lum01 * Math.PI);
      const glow = kTone * m;
      or += glow * (10 * shadowLift + 4 * mid + 2.2);
      og += glow * (8 * shadowLift + 4 * mid + 1.2);
      ob += glow * (6 * shadowLift + 3 * mid + 0.2);
      if (luma > 205) {
        const comp = (luma - 205) * 0.22 * glow;
        or -= comp;
        og -= comp;
        ob -= comp;
      }
    }
    out[p] = or;
    out[p + 1] = og;
    out[p + 2] = ob;
    out[p + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// AI Portrait Engine — subject segmentation + natural bokeh
// ---------------------------------------------------------------------------

/**
 * Segments the subject (center prior + skin-chroma refinement), renders
 * progressive background bokeh, keeps hair/edge detail and protects skin tones.
 */
export function portraitBokeh(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Uint8ClampedArray {
  const k = clamp(strength, 0, 100) / 100;
  if (k <= 0.01) return data;
  const count = width * height;
  const prior = new Float32Array(count);
  const skinRaw = new Float32Array(count);

  const cx = width * 0.5;
  const cy = height * 0.43;
  const rx = Math.max(8, width * 0.38);
  const ry = Math.max(8, height * 0.5);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15 && r - Math.min(g, b) > 18) {
        skinRaw[i] = 1;
      }
      const ex = (x - cx) / rx;
      const ey = (y - cy) / ry;
      prior[i] = 1 - smoothstep(0.78, 1.16, ex * ex + ey * ey);
    }
  }

  const skinBlur = boxBlurFloat(skinRaw, width, height, Math.max(2, Math.round(width * 0.03)), 2);
  let mask: Float32Array = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const v = prior[i] * 0.92 + Math.min(1, skinBlur[i] * 2.4) * 0.6;
    mask[i] = clamp(v, 0, 1);
  }
  mask = boxBlurFloat(mask, width, height, Math.max(2, Math.round(width * 0.014)), 2);
  for (let i = 0; i < count; i++) mask[i] = clamp(mask[i], 0, 1);

  const radius = Math.max(2, Math.round(width * (0.004 + k * 0.021)));
  const blurred = boxBlurRGBA(data, width, height, radius, 3);
  const fine = boxBlurRGBA(data, width, height, 2, 1);

  const out = new Uint8ClampedArray(data.length);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const m = mask[i];
    const bg = 1 - m;
    const edge = m * bg * 4;
    for (let c = 0; c < 3; c++) {
      let v = data[p + c] * m + blurred[p + c] * bg;
      if (edge > 0.02) {
        // Preserve hair + garment edges along the segmentation boundary
        v += (data[p + c] - fine[p + c]) * edge * 0.85;
      }
      out[p + c] = v;
    }
    out[p + 3] = 255;
  }

  // Skin-tone preservation: gently counter color drift where skin was detected
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    if (skinBlur[i] > 0.22 && mask[i] > 0.45) {
      const r = out[p];
      const g = out[p + 1];
      const b = out[p + 2];
      out[p] = r + (g - b) * 0.025;
      out[p + 2] = b - (g - r) * 0.018;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Reflection Removal
// ---------------------------------------------------------------------------

/**
 * Suppresses glass reflections: a bright, low-saturation veil is estimated and
 * removed with an additive-reflection model, then local saturation is restored.
 */
export function removeReflections(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Uint8ClampedArray {
  const k = clamp(strength, 0, 100) / 100;
  if (k <= 0.01) return data;
  const count = width * height;
  const veil = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const luma = (77 * r + 150 * g + 29 * b) >> 8;
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    veil[i] = luma * smoothstep(100, 225, luma) * (1 - smoothstep(0.12, 0.5, sat));
  }
  const smoothVeil = boxBlurFloat(veil, width, height, Math.max(4, Math.round(Math.min(width, height) * 0.07)), 2);

  const out = new Uint8ClampedArray(data.length);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const m = (veil[i] * 0.45 + smoothVeil[i] * 0.55) / 255;
    const alpha = Math.min(0.62, k * m * 1.35);
    const head = alpha * 255 * 0.55;
    const denom = 1 - alpha * 0.6;
    const r = Math.max(0, (data[p] - head) / denom);
    const g = Math.max(0, (data[p + 1] - head) / denom);
    const b = Math.max(0, (data[p + 2] - head) / denom);
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const satBoost = 1 + alpha * 0.5;
    out[p] = l + (r - l) * satBoost;
    out[p + 1] = l + (g - l) * satBoost;
    out[p + 2] = l + (b - l) * satBoost;
    out[p + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Super Resolution (2×)
// ---------------------------------------------------------------------------

/**
 * Computational 2× reconstruction: bilinear resample followed by edge-aware
 * luminance unsharp masking that sharpens gradients without haloing flat areas.
 */
export function superResolve(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { data: Uint8ClampedArray; width: number; height: number } {
  const ow = width * 2;
  const oh = height * 2;
  const out = new Uint8ClampedArray(ow * oh * 4);
  for (let y = 0; y < oh; y++) {
    const sy = (y + 0.5) / 2 - 0.5;
    const y0 = clamp(Math.floor(sy), 0, height - 1);
    const y1 = Math.min(height - 1, y0 + 1);
    const fy = clamp(sy - y0, 0, 1);
    for (let x = 0; x < ow; x++) {
      const sx = (x + 0.5) / 2 - 0.5;
      const x0 = clamp(Math.floor(sx), 0, width - 1);
      const x1 = Math.min(width - 1, x0 + 1);
      const fx = clamp(sx - x0, 0, 1);
      const p00 = (y0 * width + x0) * 4;
      const p10 = (y0 * width + x1) * 4;
      const p01 = (y1 * width + x0) * 4;
      const p11 = (y1 * width + x1) * 4;
      const o = (y * ow + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = data[p00 + c] + (data[p10 + c] - data[p00 + c]) * fx;
        const bot = data[p01 + c] + (data[p11 + c] - data[p01 + c]) * fx;
        out[o + c] = top + (bot - top) * fy;
      }
      out[o + 3] = 255;
    }
  }

  const src2 = new Uint8ClampedArray(out);
  for (let y = 1; y < oh - 1; y++) {
    const row = y * ow;
    for (let x = 1; x < ow - 1; x++) {
      const o = (row + x) * 4;
      const lC = (77 * src2[o] + 150 * src2[o + 1] + 29 * src2[o + 2]) >> 8;
      const lL = (77 * src2[o - 4] + 150 * src2[o - 3] + 29 * src2[o - 2]) >> 8;
      const lR = (77 * src2[o + 4] + 150 * src2[o + 5] + 29 * src2[o + 6]) >> 8;
      const uo = o - ow * 4;
      const doff = o + ow * 4;
      const lU = (77 * src2[uo] + 150 * src2[uo + 1] + 29 * src2[uo + 2]) >> 8;
      const lD = (77 * src2[doff] + 150 * src2[doff + 1] + 29 * src2[doff + 2]) >> 8;
      const detail = clamp(lC - (lL + lR + lU + lD) * 0.25, -26, 26);
      const grad = Math.abs(lR - lL) + Math.abs(lD - lU);
      const amount = 0.55 + Math.min(0.45, grad / 90);
      const delta = detail * amount;
      out[o] = src2[o] + delta;
      out[o + 1] = src2[o + 1] + delta;
      out[o + 2] = src2[o + 2] + delta;
    }
  }
  return { data: out, width: ow, height: oh };
}

// ---------------------------------------------------------------------------
// AI Relighting
// ---------------------------------------------------------------------------

/**
 * Re-lights an image using a shape-from-shading pseudo-normal field: the
 * smoothed luminance gradient becomes a surface normal, shaded against a
 * user-chosen light direction, with a subtle specular glint.
 */
export function relightBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  dx: number,
  dy: number,
  intensity: number
): Uint8ClampedArray {
  const k = clamp(intensity, 0, 100) / 100;
  const count = width * height;
  if (k <= 0.01) return new Uint8ClampedArray(data);
  const luma = new Float32Array(count);
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    luma[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }
  const smooth = boxBlurFloat(luma, width, height, Math.max(2, Math.round(width * 0.012)), 2);

  const lz = 0.72;
  const lLen = Math.hypot(dx, dy, lz) || 1;
  const Lx = dx / lLen;
  const Ly = dy / lLen;
  const Lz = lz / lLen;
  const relief = 2.6;

  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      const xl = x > 0 ? i - 1 : i;
      const xr = x < width - 1 ? i + 1 : i;
      const yu = y > 0 ? i - width : i;
      const yd = y < height - 1 ? i + width : i;
      const gx = ((smooth[xr] - smooth[xl]) * 0.5 * relief) / 128;
      const gy = ((smooth[yd] - smooth[yu]) * 0.5 * relief) / 128;
      const nLen = Math.hypot(gx, gy, 1);
      const nx = -gx / nLen;
      const ny = -gy / nLen;
      const nz = 1 / nLen;
      const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
      const baseLam = nz;
      let gain = (0.3 + 0.7 * lam) / Math.max(0.05, 0.3 + 0.7 * baseLam);
      gain = 1 + (gain - 1) * 1.5 * k;
      const spec = Math.pow(lam, 14) * k * 42 * (smooth[i] > 96 ? 1 : 0.25);
      const p = i * 4;
      out[p] = data[p] * gain + spec;
      out[p + 1] = data[p + 1] * gain + spec;
      out[p + 2] = data[p + 2] * gain + spec * 0.92;
      out[p + 3] = 255;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Perfect Moment Detection — frame sharpness + exposure scoring
// ---------------------------------------------------------------------------

/** Scores a frame 0..100 combining micro-sharpness (Laplacian) and exposure. */
export function scoreSharpness(data: Uint8ClampedArray, width: number, height: number): number {
  const count = width * height;
  const luma = new Uint8Array(count);
  let sum = 0;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const l = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
    luma[i] = l;
    sum += l;
  }
  const mean = sum / Math.max(1, count);
  let lapSum = 0;
  let n = 0;
  const yStart = Math.max(1, Math.floor(height * 0.06));
  const yEnd = Math.min(height - 1, Math.ceil(height * 0.94));
  const xStart = Math.max(1, Math.floor(width * 0.06));
  const xEnd = Math.min(width - 1, Math.ceil(width * 0.94));
  for (let y = yStart; y < yEnd; y += 2) {
    const row = y * width;
    for (let x = xStart; x < xEnd; x += 2) {
      const i = row + x;
      const lap = Math.abs(
        4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - width] - luma[i + width]
      );
      lapSum += lap;
      n++;
    }
  }
  const lapMean = n ? lapSum / n : 0;
  const sharp = Math.min(100, lapMean * 7);
  const exposure = Math.max(0, 1 - Math.abs(mean - 128) / 128);
  return Math.round((sharp * 0.78 + exposure * 22) * 10) / 10;
}

// ---------------------------------------------------------------------------
// AI Camera Assistant — natural-language → recommended settings
// ---------------------------------------------------------------------------

export interface AssistantRecommendation {
  title: string;
  notes: string[];
  settings: Partial<FilmLook>;
}

const ASSISTANT_RULES: Array<{
  match: RegExp;
  build: () => AssistantRecommendation;
}> = [
  {
    match: /night|low\s*light|dark|evening|midnight|夜/,
    build: () => ({
      title: 'Night Fusion',
      notes: ['Night fusion · 6-frame noise stack', 'Classic Neg · −0.3 EV', 'Steady or brace the phone'],
      settings: { night: true, hdr: false, burst: false, longExposure: false, sim: 'classic-neg', ev: -0.3, iso: 0, shutter: 0, smart: true },
    }),
  },
  {
    match: /portrait|selfie|person|people|face|人像|model/,
    build: () => ({
      title: 'Portrait Engine',
      notes: ['Portrait bokeh 70% · skin-tone protected', 'Astia · +0.3 EV', '5600 K daylight balance'],
      settings: { portrait: true, bokehStrength: 70, sim: 'astia', ev: 0.3, kelvin: 5600, reflection: false, night: false },
    }),
  },
  {
    match: /food|meal|coffee|cake|dish|drink|美食|餐/,
    build: () => ({
      title: 'Food Close-up',
      notes: ['Velvia color · +0.3 EV', '4800 K warm balance', 'Get closer · 45° angle'],
      settings: { sim: 'velvia', ev: 0.3, kelvin: 4800, color: 1, clarity: 1, iso: 0, shutter: 0 },
    }),
  },
  {
    match: /landscape|mountain|sunset|sunrise|beach|sky|nature|风景/,
    build: () => ({
      title: 'Landscape HDR',
      notes: ['Intelligent HDR · −1/0/+1 EV fusion', 'Velvia · clarity +1', 'Level horizon on'],
      settings: { hdr: true, night: false, sim: 'velvia', ev: 0, clarity: 1, level: true, grid: 'thirds' },
    }),
  },
  {
    match: /sport|action|motion|dance|running|fast|kid|pet\s*run|运动/,
    build: () => ({
      title: 'Motion Intelligence',
      notes: ['Motion tracking · picks sharpest frame', 'Perfect Moment burst on', 'Fast shutter 1/500 · ISO 400'],
      settings: { motion: true, burst: true, night: false, hdr: false, sim: 'provia', shutter: 1 / 500, iso: 400 },
    }),
  },
  {
    match: /architect|building|interior|room|real\s*estate|城市|建筑/,
    build: () => ({
      title: 'Architecture Deep Focus',
      notes: ['Focus stacking for edge-to-edge sharpness', 'Provia · clarity +1', 'Grid lines on'],
      settings: { focusStack: true, clarity: 1, sim: 'provia', grid: 'diagonal', level: true },
    }),
  },
  {
    match: /street|documentary|candid|market|街头/,
    build: () => ({
      title: 'Street Documentary',
      notes: ['Classic Chrome · +0.3 EV', 'Motion intelligence on', 'Coach for framing hints'],
      settings: { sim: 'classic-chrome', ev: 0.3, clarity: 1, motion: true, coach: true, grid: 'thirds' },
    }),
  },
  {
    match: /glass|window|reflection|museum|mirror|玻璃|反光/,
    build: () => ({
      title: 'Reflection Removal',
      notes: ['Reflection removal 75%', 'Slight −0.3 EV to protect glass highlights'],
      settings: { reflection: true, reflectionStrength: 75, ev: -0.3 },
    }),
  },
  {
    match: /long\s*exposure|waterfall|trail|light\s*paint|star|silky|长曝/,
    build: () => ({
      title: 'Computational Long Exposure',
      notes: ['Smooth long exposure · 2.4 s', 'Night-style temporal denoise', 'Hold very still'],
      settings: { longExposure: true, leMode: 'smooth', night: false, hdr: false, shutter: 2, sim: 'velvia' },
    }),
  },
  {
    match: /traffic|car\s*light|city\s*light|neon|车流/,
    build: () => ({
      title: 'Light Trails',
      notes: ['Long exposure · trails mode', 'Classic Neg · low light look'],
      settings: { longExposure: true, leMode: 'trails', night: false, hdr: false, shutter: 2, sim: 'classic-neg' },
    }),
  },
  {
    match: /cinema|cinematic|movie|film\s*look|电影/,
    build: () => ({
      title: 'Cinematic Look',
      notes: ['Live Color Science · Teal & Orange', 'Smart capture on', '2.39:1 keep inside 16:9 frame'],
      settings: { cine: 'teal-orange', sim: 'provia', ev: 0, smart: true },
    }),
  },
  {
    match: /macro|detail|tiny|flower|insect|微距/,
    build: () => ({
      title: 'Macro Detail',
      notes: ['Super Resolution ×2 reconstruction', 'Focus stacking for macro depth', 'Astia · +0.3 EV'],
      settings: { superRes: true, focusStack: true, sim: 'astia', ev: 0.3, kelvin: 5600 },
    }),
  },
];

export function recommendSettings(prompt: string): AssistantRecommendation {
  const text = (prompt || '').toLowerCase().trim();
  if (text) {
    for (const rule of ASSISTANT_RULES) {
      if (rule.match.test(text)) return rule.build();
    }
  }
  return {
    title: 'Balanced Auto',
    notes: [
      'Smart capture · auto Night / HDR',
      'Classic Chrome · EV 0',
      'Rule-of-thirds grid',
      'Describe the subject for tailored settings',
    ],
    settings: { smart: true, sim: 'classic-chrome', ev: 0, iso: 0, shutter: 0, kelvin: 0, grid: 'thirds' },
  };
}

/** Human-readable shutter label: 0 → Auto, 1/250s style. */
export function formatShutterLabel(shutter: number): string {
  if (!shutter || shutter <= 0) return 'Auto';
  if (shutter >= 1) return `${Number(shutter.toFixed(1))}s`;
  return `1/${Math.round(1 / shutter)}`;
}
