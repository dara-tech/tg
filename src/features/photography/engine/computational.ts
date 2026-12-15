/**
 * Computational photography helpers.
 *
 * The buffer functions are pure (no DOM access) so they can run inside the
 * capture Web Worker as well as on the main thread as a fallback.
 */

function clampIdx(v: number, max: number): number {
  return v < 0 ? 0 : v > max ? max : v;
}

/** Mertens-style exposure fusion (well-exposedness × contrast × saturation). */
export function fuseExposureBuffers(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): Uint8ClampedArray {
  const count = width * height;
  const out = new Uint8ClampedArray(count * 4);
  if (!frames.length) return out;
  if (frames.length === 1) {
    out.set(frames[0]);
    return out;
  }

  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  const sigma2 = 2 * 0.22 * 0.22;

  for (const d of frames) {
    for (let y = 0; y < height; y++) {
      const upRow = y > 0 ? -width : 0;
      const downRow = y < height - 1 ? width : 0;
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const p = idx * 4;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        const lx = l / 255 - 0.5;
        const wExp = Math.exp(-(lx * lx) / sigma2);

        const mean = (r + g + b) / 3;
        const sat = (Math.abs(r - mean) + Math.abs(g - mean) + Math.abs(b - mean)) / 255;

        const xl = x > 0 ? p - 4 : p;
        const xr = x < width - 1 ? p + 4 : p;
        const yu = p + upRow * 4;
        const yd = p + downRow * 4;
        const lu = 0.299 * d[yu] + 0.587 * d[yu + 1] + 0.114 * d[yu + 2];
        const ld = 0.299 * d[yd] + 0.587 * d[yd + 1] + 0.114 * d[yd + 2];
        const ll = 0.299 * d[xl] + 0.587 * d[xl + 1] + 0.114 * d[xl + 2];
        const lr = 0.299 * d[xr] + 0.587 * d[xr + 1] + 0.114 * d[xr + 2];
        const contrast = (Math.abs(lu - ld) + Math.abs(ll - lr)) / 255;

        const w = (wExp + 1e-4) * (0.4 + contrast) * (0.4 + sat);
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

function buildProjections(
  luma: Uint8Array,
  width: number,
  height: number,
  col: Float32Array,
  row: Float32Array
) {
  for (let y = 0; y < height; y++) {
    const off = y * width;
    let rsum = 0;
    for (let x = 0; x < width; x++) {
      const v = luma[off + x];
      rsum += v;
      col[x] += v;
    }
    row[y] = rsum;
  }
  const invH = 1 / Math.max(1, height);
  const invW = 1 / Math.max(1, width);
  for (let x = 0; x < width; x++) col[x] *= invH;
  for (let y = 0; y < height; y++) row[y] *= invW;
}

function findBestShift(base: Float32Array, cur: Float32Array, maxShift: number): number {
  const len = base.length;
  let best = 0;
  let bestErr = Infinity;
  for (let s = -maxShift; s <= maxShift; s++) {
    const start = Math.max(0, -s);
    const end = Math.min(len, len - s);
    const overlap = end - start;
    if (overlap < 16) continue;
    let err = 0;
    for (let i = start; i < end; i++) {
      err += Math.abs(base[i] - cur[i + s]);
    }
    err /= overlap;
    if (err < bestErr) {
      bestErr = err;
      best = s;
    }
  }
  return best;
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

/**
 * Hand-held night stacking:
 * 1. Estimate global translation between frames from luminance projections.
 * 2. Normalize frame brightness to the base frame.
 * 3. Weighted temporal average that damps moving pixels (reduces ghosting).
 * 4. Lift dark results with an adaptive gamma curve.
 */
export function stackNightBuffers(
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
    return applyNightLift(out, count, estimateMeanLuma(out, count));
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
  const baseLuma = lumas[0];
  const baseMean = Math.max(1, means[0]);

  const colBase = new Float32Array(width);
  const rowBase = new Float32Array(height);
  buildProjections(baseLuma, width, height, colBase, rowBase);
  const shifts: Array<[number, number]> = [[0, 0]];
  const maxShiftX = Math.max(2, Math.round(width * 0.03));
  const maxShiftY = Math.max(2, Math.round(height * 0.03));
  for (let f = 1; f < n; f++) {
    const colCur = new Float32Array(width);
    const rowCur = new Float32Array(height);
    buildProjections(lumas[f], width, height, colCur, rowCur);
    shifts.push([
      findBestShift(colBase, colCur, maxShiftX),
      findBestShift(rowBase, rowCur, maxShiftY),
    ]);
  }

  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  for (let f = 0; f < n; f++) {
    const d = frames[f];
    const luma = lumas[f];
    const dx = shifts[f][0];
    const dy = shifts[f][1];
    const gain = Math.min(1.5, Math.max(0.7, baseMean / Math.max(1, means[f])));
    for (let y = 0; y < height; y++) {
      const sy = clampIdx(y + dy, height - 1);
      const rowOut = y * width;
      const rowIn = sy * width;
      for (let x = 0; x < width; x++) {
        const idx = rowOut + x;
        const sx = clampIdx(x + dx, width - 1);
        const sIdx = rowIn + sx;
        const diff = Math.abs(luma[sIdx] - baseLuma[idx]);
        const w = diff > 48 ? 0.12 : diff > 24 ? 0.5 : 1;
        const p = sIdx * 4;
        accR[idx] += d[p] * gain * w;
        accG[idx] += d[p + 1] * gain * w;
        accB[idx] += d[p + 2] * gain * w;
        accW[idx] += w;
      }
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
  return applyNightLift(out, count, sumLuma / Math.max(1, count));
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
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (luma[i] >= 242 && (x + y) % 10 < 5) {
          const p = i * 4;
          data[p] = 255;
          data[p + 1] = 255;
          data[p + 2] = 255;
        }
      }
    }
  }
}
