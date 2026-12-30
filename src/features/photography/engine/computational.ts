/**
 * Computational photography helpers.
 *
 * The buffer functions are pure (no DOM access) so they can run inside the
 * capture Web Worker as well as on the main thread as a fallback.
 */
import {
  estimateAlignmentsFromFrames,
  estimateAlignmentsFromLumas,
  pickMedianLumaIndex,
  warpFrameBilinear,
} from './align';

/** Mertens-style exposure fusion (well-exposedness × contrast × saturation) with sub-pixel alignment. */
export function fuseExposureBuffers(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  preAligned = false
): Uint8ClampedArray {
  const count = width * height;
  const out = new Uint8ClampedArray(count * 4);
  if (!frames.length) return out;
  if (frames.length === 1) {
    out.set(frames[0]);
    return out;
  }

  const refIndex = preAligned ? Math.min(1, frames.length - 1) : pickMedianLumaIndex(frames, width, height);
  const shifts = preAligned
    ? frames.map(() => ({ dx: 0, dy: 0, confidence: 1 }))
    : estimateAlignmentsFromFrames(frames, width, height, refIndex, 0.06);

  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  const sigma2 = 2 * 0.22 * 0.22;
  // Well-exposedness weight only depends on luma, so precompute it instead of calling exp per pixel.
  const expLut = new Float32Array(256);
  for (let l = 0; l < 256; l++) {
    const lx = l / 255 - 0.5;
    expLut[l] = Math.exp(-(lx * lx) / sigma2) + 1e-4;
  }
  const luma = new Float32Array(count);

  for (let f = 0; f < frames.length; f++) {
    const shift = shifts[f];
    const d = warpFrameBilinear(frames[f], width, height, shift.dx, shift.dy);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      luma[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
    }
    for (let y = 0; y < height; y++) {
      const row = y * width;
      const upRow = y > 0 ? row - width : row;
      const downRow = y < height - 1 ? row + width : row;
      for (let x = 0; x < width; x++) {
        const idx = row + x;
        const p = idx * 4;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const lx = luma[idx];
        const wExp = expLut[lx < 0 ? 0 : lx > 255 ? 255 : lx | 0];

        const mean = (r + g + b) / 3;
        const sat = (Math.abs(r - mean) + Math.abs(g - mean) + Math.abs(b - mean)) / 255;

        const xl = x > 0 ? idx - 1 : idx;
        const xr = x < width - 1 ? idx + 1 : idx;
        const contrast = (Math.abs(luma[upRow + x] - luma[downRow + x]) + Math.abs(luma[xl] - luma[xr])) / 255;

        const w = wExp * (0.4 + contrast) * (0.4 + sat);
        accR[idx] += r * w;
        accG[idx] += g * w;
        accB[idx] += b * w;
        accW[idx] += w;
      }
    }
  }

  const od = out;
  for (let i = 0; i < count; i++) {
    const w = accW[i] || 1;
    const p = i * 4;
    od[p] = accR[i] / w;
    od[p + 1] = accG[i] / w;
    od[p + 2] = accB[i] / w;
    od[p + 3] = 255;
  }
  return out;
}

/** Gamma-shifted virtual exposure of a single frame (software HDR fallback). */
export function makeVirtualExposure(src: Uint8ClampedArray, gamma: number): Uint8ClampedArray {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.round(255 * Math.pow(i / 255, gamma));
  }
  const out = new Uint8ClampedArray(src.length);
  for (let p = 0; p < src.length; p += 4) {
    out[p] = lut[src[p]];
    out[p + 1] = lut[src[p + 1]];
    out[p + 2] = lut[src[p + 2]];
    out[p + 3] = 255;
  }
  return out;
}

function estimateSharpnessLuma(luma: Uint8Array, width: number, height: number): number {
  const step = Math.max(2, Math.round(Math.min(width, height) / 270));
  let sum = 0;
  let n = 0;
  for (let y = step; y < height - step; y += step) {
    const row = y * width;
    for (let x = step; x < width - step; x += step) {
      const i = row + x;
      sum +=
        Math.abs(luma[i + 1] - luma[i - 1]) + Math.abs(luma[i + width] - luma[i - width]);
      n++;
    }
  }
  return n ? sum / n : 0;
}

/** Robust sensor-noise estimate (luma sigma) from the low percentile of adjacent-pixel diffs. */
function estimateNoiseSigma(luma: Uint8Array, width: number, height: number): number {
  const stepX = Math.max(1, Math.floor(width / 128));
  const stepY = Math.max(1, Math.floor(height / 128));
  const diffs: number[] = [];
  for (let y = stepY; y < height - stepY; y += stepY) {
    const row = y * width;
    for (let x = stepX; x < width - stepX; x += stepX) {
      const i = row + x;
      diffs.push(Math.abs(luma[i + 1] - luma[i]));
      diffs.push(Math.abs(luma[i + width] - luma[i]));
    }
  }
  if (diffs.length < 16) return 6;
  diffs.sort((a, b) => a - b);
  const p25 = diffs[Math.floor(diffs.length * 0.25)];
  const sigma = p25 / (0.3186 * 1.4142);
  return Math.max(1.5, Math.min(28, sigma));
}

function alignTrust(confidence: number): number {
  const t = Math.max(0, Math.min(1, (confidence - 0.2) / 0.55));
  return 0.35 + 0.65 * t;
}

/** Edge-preserving bilateral pass for residual low-light noise (rolling-row memory, in place). */
function denoiseBilateralRGBA(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number,
  rangeSigma: number
) {
  if (strength <= 0.02) return;
  const rowLen = width * 4;
  let prev = new Uint8ClampedArray(rowLen);
  let cur = new Uint8ClampedArray(rowLen);
  let nxt = new Uint8ClampedArray(rowLen);
  cur.set(data.subarray(0, rowLen));
  prev.set(cur);
  const lut = new Float32Array(256);
  const denom = 2 * rangeSigma * rangeSigma;
  for (let d = 0; d < 256; d++) lut[d] = Math.exp(-(d * d) / denom);
  // Neighbor luma is read many times per pixel; compute it once up front.
  const luma = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    luma[i] = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
  }

  for (let y = 0; y < height; y++) {
    const nextStart = Math.min(height - 1, y + 1) * rowLen;
    nxt.set(data.subarray(nextStart, nextStart + rowLen));
    const outRow = y * rowLen;
    const row = y * width;
    const upRow = y > 0 ? row - width : row;
    const downRow = y < height - 1 ? row + width : row;
    for (let x = 0; x < width; x++) {
      const q = x * 4;
      const cr = cur[q];
      const cg = cur[q + 1];
      const cb = cur[q + 2];
      const iC = row + x;
      const lC = luma[iC];
      let sr = cr * 4;
      let sg = cg * 4;
      let sb = cb * 4;
      let sw = 4;
      for (let ky = -1; ky <= 1; ky++) {
        const rbuf = ky < 0 ? prev : ky === 0 ? cur : nxt;
        for (let kx = -1; kx <= 1; kx++) {
          if (kx !== 0 && ky !== 0) continue;
          if (kx === 0 && ky === 0) continue;
          let nx = x + kx;
          if (nx < 0) nx = 0;
          else if (nx >= width) nx = width - 1;
          const t = nx * 4;
          const nr = rbuf[t];
          const ng = rbuf[t + 1];
          const nb = rbuf[t + 2];
          const lN = kx === 0 ? luma[ky < 0 ? upRow + x : downRow + x] : luma[row + nx];
          let d = lN - lC;
          if (d < 0) d = -d;
          const wt = 2 * lut[d];
          sr += nr * wt;
          sg += ng * wt;
          sb += nb * wt;
          sw += wt;
        }
      }
      const inv = 1 / sw;
      const o = outRow + q;
      data[o] = cr + (sr * inv - cr) * strength;
      data[o + 1] = cg + (sg * inv - cg) * strength;
      data[o + 2] = cb + (sb * inv - cb) * strength;
    }
    const tmp = prev;
    prev = cur;
    cur = nxt;
    nxt = tmp;
  }
}

/** Adaptive tone lift for dark stacked frames — computational long-exposure feel. */
function applyNightLift(data: Uint8ClampedArray, count: number, meanLuma: number) {
  if (meanLuma >= 100) return data;
  const strength = Math.min(1, (100 - meanLuma) / 100);
  const gamma = 1 - 0.38 * strength;
  const gain = 1 + 0.18 * strength;
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const v = Math.pow(i / 255, gamma) * gain;
    lut[i] = Math.round(255 * Math.min(1, v));
  }
  for (let p = 0; p < data.length; p += 4) {
    data[p] = lut[data[p]];
    data[p + 1] = lut[data[p + 1]];
    data[p + 2] = lut[data[p + 2]];
  }
  return data;
}

interface StackOptions {
  nightLift: boolean;
  denoiseCap: number;
}

/**
 * Hand-held multi-frame stacking:
 * 1. Sub-pixel global alignment to the sharpest frame (edge-map NCC pyramid).
 * 2. Bilinear warping and robust brightness normalization.
 * 3. Noise-adaptive temporal weighting that suppresses ghosts and moving subjects.
 * 4. Edge-preserving bilateral cleanup of residual chroma/luma noise.
 * 5. Optional adaptive tone lift for dark results.
 */
function stackAlignedFrames(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  options: StackOptions
): Uint8ClampedArray {
  const count = width * height;
  const out = new Uint8ClampedArray(count * 4);
  const n = frames.length;
  if (!n) return out;
  if (n === 1) {
    out.set(frames[0]);
    return options.nightLift ? applyNightLift(out, count, estimateMeanLuma(out, count)) : out;
  }

  const lumas: Uint8Array[] = [];
  const means: number[] = [];
  for (const d of frames) {
    const l = new Uint8Array(count);
    let sum = 0;
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      const v = (77 * d[p] + 150 * d[p + 1] + 29 * d[p + 2]) >> 8;
      l[i] = v;
      sum += v;
    }
    lumas.push(l);
    means.push(sum / Math.max(1, count));
  }

  let refIndex = 0;
  let bestSharpness = -1;
  for (let f = 0; f < n; f++) {
    const sharpness = estimateSharpnessLuma(lumas[f], width, height);
    if (sharpness > bestSharpness) {
      bestSharpness = sharpness;
      refIndex = f;
    }
  }
  const baseLuma = lumas[refIndex];
  const baseMean = Math.max(1, means[refIndex]);
  const shifts = estimateAlignmentsFromLumas(lumas, width, height, refIndex, 0.06);
  lumas.length = 0;

  const noiseSigma = estimateNoiseSigma(baseLuma, width, height);
  const tau = Math.max(10, Math.min(46, noiseSigma * 2.4));
  const diffWeight = new Float32Array(256);
  for (let d = 0; d < 256; d++) {
    const nd = d / tau;
    let w = Math.exp(-nd * nd);
    if (nd > 2.4) w *= 0.1;
    diffWeight[d] = Math.max(0.0005, w);
  }

  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  const refFrame = frames[refIndex];
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    accR[i] = refFrame[p];
    accG[i] = refFrame[p + 1];
    accB[i] = refFrame[p + 2];
    accW[i] = 1;
  }
  for (let f = 0; f < n; f++) {
    if (f === refIndex) continue;
    const shift = shifts[f];
    const d = warpFrameBilinear(frames[f], width, height, shift.dx, shift.dy);
    const gain = Math.min(1.5, Math.max(0.7, baseMean / Math.max(1, means[f])));
    const trust = alignTrust(shift.confidence);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      const sr = d[p];
      const sg = d[p + 1];
      const sb = d[p + 2];
      const l = (77 * sr + 150 * sg + 29 * sb) >> 8;
      const diff = Math.abs(l * gain - baseLuma[i]);
      const w = diffWeight[diff < 255 ? diff | 0 : 255] * trust;
      const gw = gain * w;
      accR[i] += sr * gw;
      accG[i] += sg * gw;
      accB[i] += sb * gw;
      accW[i] += w;
    }
  }

  let sumLuma = 0;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    const w = accW[i] || 1;
    const r = accR[i] / w;
    const g = accG[i] / w;
    const b = accB[i] / w;
    out[p] = r;
    out[p + 1] = g;
    out[p + 2] = b;
    out[p + 3] = 255;
    sumLuma += (77 * r + 150 * g + 29 * b) / 256;
  }

  const denoiseStrength = Math.min(
    options.denoiseCap,
    Math.max(0, (0.18 + noiseSigma / 45) * Math.sqrt(4 / n))
  );
  if (denoiseStrength > 0.03) {
    denoiseBilateralRGBA(
      out,
      width,
      height,
      denoiseStrength,
      Math.max(10, Math.min(40, noiseSigma * 2.2))
    );
  }
  const meanLuma = denoiseStrength > 0.03 ? estimateMeanLuma(out, count) : sumLuma / Math.max(1, count);
  return options.nightLift ? applyNightLift(out, count, meanLuma) : out;
}

/** Night stacking: aligned frame fusion followed by adaptive tone lift for dark results. */
export function stackNightBuffers(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): Uint8ClampedArray {
  return stackAlignedFrames(frames, width, height, { nightLift: true, denoiseCap: 0.55 });
}

/**
 * Hand-held shot stabilization: align a short burst to its sharpest frame and
 * fuse motion-consistent pixels, without the night tone lift.
 */
export function stabilizeHandheldBuffers(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): Uint8ClampedArray {
  return stackAlignedFrames(frames, width, height, { nightLift: false, denoiseCap: 0.35 });
}

function estimateMeanLuma(data: Uint8ClampedArray, count: number): number {
  let sum = 0;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    sum += (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
  }
  return sum / Math.max(1, count);
}

export interface OverlayOptions {
  zebra: boolean;
  peaking: boolean;
  falseColor?: boolean;
  /** luma threshold for zebra stripes (default 242) */
  zebraThreshold?: number;
}

/** False colour exposure map: replaces the frame with IRE-zoned colours. */
function paintFalseColor(data: Uint8ClampedArray, width: number, height: number) {
  const total = width * height;
  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const luma = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
    let r: number;
    let g: number;
    let b: number;
    if (luma >= 244) {
      // ≥95% clipped
      r = 255; g = 36; b = 36;
    } else if (luma >= 190) {
      // 75–95% near clip
      r = 255; g = 214; b = 0;
    } else if (luma >= 140) {
      // 55–75% light skin tones
      r = 205; g = 205; b = 205;
    } else if (luma >= 90) {
      // 35–55% mid grey reference
      r = 30; g = 200; b = 90;
    } else if (luma >= 50) {
      // 20–35% dark skin tones
      r = 255; g = 116; b = 188;
    } else if (luma >= 20) {
      // 8–20% shadows
      r = 44; g = 92; b = 255;
    } else {
      // <8% crushed blacks
      r = 10; g = 16; b = 70;
    }
    data[p] = r;
    data[p + 1] = g;
    data[p + 2] = b;
  }
}

/** Paints preview-only pro aids in place: false colour, red focus-peaking edges and white zebra stripes. */
export function drawOverlays(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: OverlayOptions
) {
  const { zebra, peaking, falseColor } = opts;
  if (falseColor) {
    paintFalseColor(data, width, height);
    return;
  }
  if (!zebra && !peaking) return;

  const total = width * height;
  const luma = new Uint8Array(total);
  for (let i = 0, p = 0; i < total; i++, p += 4) {
    luma[i] = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
  }

  if (peaking) {
    const threshold = 380;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const gx = Math.abs(
          luma[i - width + 1] + 2 * luma[i + 1] + luma[i + width + 1] -
            luma[i - width - 1] - 2 * luma[i - 1] - luma[i + width - 1]
        );
        const gy = Math.abs(
          luma[i + width - 1] + 2 * luma[i + width] + luma[i + width + 1] -
            luma[i - width - 1] - 2 * luma[i - width] - luma[i - width + 1]
        );
        if (gx + gy > threshold) {
          const p = i * 4;
          data[p] = 255;
          data[p + 1] = 69;
          data[p + 2] = 58;
        }
      }
    }
  }

  if (zebra) {
    const zebraThreshold = opts.zebraThreshold ?? 242;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (luma[i] >= zebraThreshold && (x + y) % 10 < 5) {
          const p = i * 4;
          data[p] = 255;
          data[p + 1] = 255;
          data[p + 2] = 255;
        }
      }
    }
  }
}
