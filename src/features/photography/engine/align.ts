/**
 * Lightweight multi-frame alignment (pure, worker-safe).
 *
 * Estimates global translation between frames with a coarse-to-fine
 * normalized cross-correlation on illumination-invariant edge maps, then
 * refines to sub-pixel precision. Bilinear warping is used for merging.
 */

export interface AlignResult {
  dx: number;
  dy: number;
  confidence: number;
}

interface Pyramid {
  levels: Float32Array[];
  lumas: Float32Array[];
  widths: number[];
  heights: number[];
}

const MAX_FEATURE_EDGE = 360;

function smallLumaFromRGBA(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { data: Float32Array; width: number; height: number } {
  const scale = Math.min(1, MAX_FEATURE_EDGE / Math.max(1, width, height));
  const sw = Math.max(16, Math.round(width * scale));
  const sh = Math.max(16, Math.round(height * scale));
  const out = new Float32Array(sw * sh);
  const xRatio = width / sw;
  const yRatio = height / sh;
  // Coarse alignment only needs the low-frequency structure, so sample every
  // other pixel when the downscale block is large enough.
  const xStep = Math.max(1, Math.floor(xRatio / 2));
  const yStep = Math.max(1, Math.floor(yRatio / 2));
  for (let y = 0; y < sh; y++) {
    const y0 = Math.floor(y * yRatio);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * yRatio));
    for (let x = 0; x < sw; x++) {
      const x0 = Math.floor(x * xRatio);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * xRatio));
      let sum = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < height; yy += yStep) {
        const row = yy * width;
        for (let xx = x0; xx < x1 && xx < width; xx += xStep) {
          const p = (row + xx) * 4;
          sum += 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          n++;
        }
      }
      out[y * sw + x] = n ? sum / n : 0;
    }
  }
  return { data: out, width: sw, height: sh };
}

function smallLumaFromPlane(
  luma: Uint8Array,
  width: number,
  height: number
): { data: Float32Array; width: number; height: number } {
  const scale = Math.min(1, MAX_FEATURE_EDGE / Math.max(1, width, height));
  const sw = Math.max(16, Math.round(width * scale));
  const sh = Math.max(16, Math.round(height * scale));
  const out = new Float32Array(sw * sh);
  const xRatio = width / sw;
  const yRatio = height / sh;
  const xStep = Math.max(1, Math.floor(xRatio / 2));
  const yStep = Math.max(1, Math.floor(yRatio / 2));
  for (let y = 0; y < sh; y++) {
    const y0 = Math.floor(y * yRatio);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * yRatio));
    for (let x = 0; x < sw; x++) {
      const x0 = Math.floor(x * xRatio);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * xRatio));
      let sum = 0;
      let n = 0;
      for (let yy = y0; yy < y1 && yy < height; yy += yStep) {
        const row = yy * width;
        for (let xx = x0; xx < x1 && xx < width; xx += xStep) {
          sum += luma[row + xx];
          n++;
        }
      }
      out[y * sw + x] = n ? sum / n : 0;
    }
  }
  return { data: out, width: sw, height: sh };
}

function halveLuma(
  src: Float32Array,
  width: number,
  height: number
): { data: Float32Array; width: number; height: number } {
  const nw = Math.max(8, Math.ceil(width / 2));
  const nh = Math.max(8, Math.ceil(height / 2));
  const out = new Float32Array(nw * nh);
  for (let y = 0; y < nh; y++) {
    const sy0 = Math.min(height - 1, y * 2);
    const sy1 = Math.min(height - 1, sy0 + 1);
    for (let x = 0; x < nw; x++) {
      const sx0 = Math.min(width - 1, x * 2);
      const sx1 = Math.min(width - 1, sx0 + 1);
      out[y * nw + x] =
        (src[sy0 * width + sx0] +
          src[sy0 * width + sx1] +
          src[sy1 * width + sx0] +
          src[sy1 * width + sx1]) *
        0.25;
    }
  }
  return { data: out, width: nw, height: nh };
}

function edgeFeature(luma: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = y > 0 ? y - 1 : y;
    const y1 = y < height - 1 ? y + 1 : y;
    const row = y * width;
    const rowUp = y0 * width;
    const rowDown = y1 * width;
    for (let x = 0; x < width; x++) {
      const x0 = x > 0 ? x - 1 : x;
      const x1 = x < width - 1 ? x + 1 : x;
      const gx = luma[row + x1] - luma[row + x0];
      const gy = luma[rowDown + x] - luma[rowUp + x];
      out[row + x] = Math.abs(gx) + Math.abs(gy);
    }
  }
  return out;
}

function buildPyramid(small: { data: Float32Array; width: number; height: number }): Pyramid {
  const l2 = small.data;
  const w2 = small.width;
  const h2 = small.height;
  const l1 = halveLuma(l2, w2, h2);
  const l0 = halveLuma(l1.data, l1.width, l1.height);
  const raw = [
    { data: l0.data, width: l0.width, height: l0.height },
    { data: l1.data, width: l1.width, height: l1.height },
    { data: l2, width: w2, height: h2 },
  ];
  return {
    levels: raw.map((r) => edgeFeature(r.data, r.width, r.height)),
    lumas: raw.map((r) => r.data),
    widths: raw.map((r) => r.width),
    heights: raw.map((r) => r.height),
  };
}

/**
 * Sub-pixel refinement on small luma planes via affine brightness-normalized
 * Lucas–Kanade. Runs only on the top pyramid level, so it is cheap.
 */
function refineLumaLK(
  a: Float32Array,
  b: Float32Array,
  width: number,
  height: number,
  initX: number,
  initY: number
): { dx: number; dy: number } {
  let sx = initX;
  let sy = initY;
  for (let iter = 0; iter < 6; iter++) {
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const fx = sx - ix;
    const fy = sy - iy;
    const xStart = Math.max(1, -ix);
    const xEnd = Math.min(width - 2, width - 2 - ix);
    const yStart = Math.max(1, -iy);
    const yEnd = Math.min(height - 2, height - 2 - iy);
    if (xEnd - xStart < 8 || yEnd - yStart < 8) break;
    const gx0 = 1 - fx;
    const gy0 = 1 - fy;
    const w00 = gx0 * gy0;
    const w01 = fx * gy0;
    const w10 = gx0 * fy;
    const w11 = fx * fy;

    let n = 0;
    let sa = 0;
    let sb = 0;
    let saa = 0;
    let sbb = 0;
    let sab = 0;
    for (let y = yStart; y <= yEnd; y++) {
      const rowA = y * width;
      const rowB = (y + iy) * width + ix;
      for (let x = xStart; x <= xEnd; x++) {
        const av = a[rowA + x];
        if (av <= 8 || av >= 246) continue;
        const bi = rowB + x;
        const b00 = b[bi];
        const b01 = b[bi + 1];
        const b10 = b[bi + width];
        const b11 = b[bi + width + 1];
        const bv = b00 * w00 + b01 * w01 + b10 * w10 + b11 * w11;
        if (bv <= 4 || bv >= 250) continue;
        sa += av;
        sb += bv;
        saa += av * av;
        sbb += bv * bv;
        sab += av * bv;
        n++;
      }
    }
    if (n < 64) break;
    const varA = saa / n - (sa / n) * (sa / n);
    const varB = sbb / n - (sb / n) * (sb / n);
    if (varB <= 1e-4 || varA <= 1e-4) break;
    const cov = sab / n - (sa / n) * (sb / n);
    let gain = cov / varB;
    if (!Number.isFinite(gain) || gain <= 0.05) gain = 1;
    if (gain > 8) gain = 8;
    const offset = sa / n - gain * (sb / n);

    let hxx = 0;
    let hxy = 0;
    let hyy = 0;
    let bx = 0;
    let by = 0;
    for (let y = yStart; y <= yEnd; y++) {
      const rowA = y * width;
      const rowB = (y + iy) * width + ix;
      for (let x = xStart; x <= xEnd; x++) {
        const av = a[rowA + x];
        if (av <= 8 || av >= 246) continue;
        const bi = rowB + x;
        const b00 = b[bi];
        const b01 = b[bi + 1];
        const b10 = b[bi + width];
        const b11 = b[bi + width + 1];
        const bv = b00 * w00 + b01 * w01 + b10 * w10 + b11 * w11;
        if (bv <= 4 || bv >= 250) continue;
        const r = av - (gain * bv + offset);
        const dbx = gain * (gy0 * (b01 - b00) + fy * (b11 - b10));
        const dby = gain * (gx0 * (b10 - b00) + fx * (b11 - b01));
        hxx += dbx * dbx;
        hxy += dbx * dby;
        hyy += dby * dby;
        bx += dbx * r;
        by += dby * r;
      }
    }
    const det = hxx * hyy - hxy * hxy;
    if (Math.abs(det) < 1e-6) break;
    let dsx = (hyy * bx - hxy * by) / det;
    let dsy = (hxx * by - hxy * bx) / det;
    if (!Number.isFinite(dsx) || !Number.isFinite(dsy)) break;
    dsx = Math.max(-0.75, Math.min(0.75, dsx));
    dsy = Math.max(-0.75, Math.min(0.75, dsy));
    sx += dsx;
    sy += dsy;
    if (dsx * dsx + dsy * dsy < 0.00001) break;
  }
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return { dx: initX, dy: initY };
  if (Math.abs(sx - initX) > 1.25 || Math.abs(sy - initY) > 1.25) {
    return { dx: initX, dy: initY };
  }
  return { dx: sx, dy: sy };
}

function nccAt(
  ref: Float32Array,
  tgt: Float32Array,
  width: number,
  height: number,
  sx: number,
  sy: number,
  stride = 1
): number {
  const xStart = Math.max(0, -sx);
  const xEnd = Math.min(width, width - sx);
  const yStart = Math.max(0, -sy);
  const yEnd = Math.min(height, height - sy);
  const cols = xEnd - xStart;
  const rows = yEnd - yStart;
  if (cols <= 1 || rows <= 1) return -1;
  const n = cols * rows;
  if (n < width * height * 0.25) return -1;

  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  let samples = 0;
  for (let y = yStart; y < yEnd; y += stride) {
    const rowA = y * width;
    const rowB = (y + sy) * width + sx;
    for (let x = xStart; x < xEnd; x += stride) {
      const va = ref[rowA + x];
      const vb = tgt[rowB + x];
      sa += va;
      sb += vb;
      saa += va * va;
      sbb += vb * vb;
      sab += va * vb;
      samples++;
    }
  }
  if (samples < 16) return -1;
  const num = samples * sab - sa * sb;
  const denA = samples * saa - sa * sa;
  const denB = samples * sbb - sb * sb;
  if (denA <= 1e-5 || denB <= 1e-5) return 0;
  return num / Math.sqrt(denA * denB);
}

function searchShift(
  ref: Float32Array,
  tgt: Float32Array,
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  radiusX: number,
  radiusY: number,
  stride = 1
): { x: number; y: number; corr: number } {
  let bestX = centerX;
  let bestY = centerY;
  let bestCorr = -Infinity;
  for (let dy = -radiusY; dy <= radiusY; dy++) {
    const sy = centerY + dy;
    if (Math.abs(sy) >= height) continue;
    for (let dx = -radiusX; dx <= radiusX; dx++) {
      const sx = centerX + dx;
      if (Math.abs(sx) >= width) continue;
      const corr = nccAt(ref, tgt, width, height, sx, sy, stride);
      if (corr > bestCorr) {
        bestCorr = corr;
        bestX = sx;
        bestY = sy;
      }
    }
  }
  return { x: bestX, y: bestY, corr: bestCorr === -Infinity ? 0 : bestCorr };
}

function estimateFromPyramids(
  ref: Pyramid,
  tgt: Pyramid,
  width: number,
  height: number,
  maxShiftFraction: number
): AlignResult {
  const levels = ref.levels.length;
  let bestX = 0;
  let bestY = 0;
  let corr = 0;

  for (let level = 0; level < levels; level++) {
    const fw = ref.widths[level];
    const fh = ref.heights[level];
    const a = ref.levels[level];
    const b = tgt.levels[level];
    if (level === 0) {
      const rx = Math.max(2, Math.min(10, Math.ceil(maxShiftFraction * fw)));
      const ry = Math.max(2, Math.min(10, Math.ceil(maxShiftFraction * fh)));
      const res = searchShift(a, b, fw, fh, 0, 0, rx, ry);
      bestX = res.x;
      bestY = res.y;
      corr = res.corr;
    } else {
      const prevW = ref.widths[level - 1];
      const prevH = ref.heights[level - 1];
      const cx = Math.round((bestX * fw) / Math.max(1, prevW));
      const cy = Math.round((bestY * fh) / Math.max(1, prevH));
      const rx = Math.min(3, Math.max(1, fw - Math.abs(cx) - 1));
      const ry = Math.min(3, Math.max(1, fh - Math.abs(cy) - 1));
      const res = searchShift(a, b, fw, fh, cx, cy, rx, ry, level === levels - 1 ? 2 : 1);
      bestX = res.x;
      bestY = res.y;
      corr = res.corr;
    }
  }

  const fw = ref.widths[levels - 1];
  const fh = ref.heights[levels - 1];
  const a = ref.levels[levels - 1];
  const b = tgt.levels[levels - 1];
  const c0 = corr;
  const cl = nccAt(a, b, fw, fh, bestX - 1, bestY);
  const cr = nccAt(a, b, fw, fh, bestX + 1, bestY);
  const cu = nccAt(a, b, fw, fh, bestX, bestY - 1);
  const cd = nccAt(a, b, fw, fh, bestX, bestY + 1);
  let subX = 0;
  let subY = 0;
  if (cl > -0.5 && cr > -0.5) {
    const denom = cl - 2 * c0 + cr;
    if (Math.abs(denom) > 1e-6) {
      subX = Math.max(-0.5, Math.min(0.5, (0.5 * (cl - cr)) / denom));
    }
  }
  if (cu > -0.5 && cd > -0.5) {
    const denom = cu - 2 * c0 + cd;
    if (Math.abs(denom) > 1e-6) {
      subY = Math.max(-0.5, Math.min(0.5, (0.5 * (cu - cd)) / denom));
    }
  }

  if (!Number.isFinite(c0) || c0 < 0.18) {
    return { dx: 0, dy: 0, confidence: Math.max(0, Number.isFinite(c0) ? c0 : 0) };
  }
  const refined = refineLumaLK(
    ref.lumas[levels - 1],
    tgt.lumas[levels - 1],
    fw,
    fh,
    bestX + subX,
    bestY + subY
  );
  const dx = refined.dx * (width / fw);
  const dy = refined.dy * (height / fh);
  const limitX = width * Math.max(0.02, maxShiftFraction) * 1.35;
  const limitY = height * Math.max(0.02, maxShiftFraction) * 1.35;
  return {
    dx: Math.max(-limitX, Math.min(limitX, dx)),
    dy: Math.max(-limitY, Math.min(limitY, dy)),
    confidence: Math.max(0, Math.min(1, c0)),
  };
}

function estimateAlignmentsFromPyramids(
  pyramids: Pyramid[],
  referenceIndex: number,
  width: number,
  height: number,
  maxShiftFraction: number
): AlignResult[] {
  const results: AlignResult[] = new Array(pyramids.length);
  for (let i = 0; i < pyramids.length; i++) {
    if (i === referenceIndex) {
      results[i] = { dx: 0, dy: 0, confidence: 1 };
    } else {
      results[i] = estimateFromPyramids(
        pyramids[referenceIndex],
        pyramids[i],
        width,
        height,
        maxShiftFraction
      );
    }
  }
  return results;
}

/** Estimate translation of each frame relative to referenceIndex from precomputed luma planes. */
export function estimateAlignmentsFromLumas(
  lumas: Uint8Array[],
  width: number,
  height: number,
  referenceIndex = 0,
  maxShiftFraction = 0.06
): AlignResult[] {
  if (lumas.length < 2) return lumas.map(() => ({ dx: 0, dy: 0, confidence: 1 }));
  const pyramids = lumas.map((l) => buildPyramid(smallLumaFromPlane(l, width, height)));
  return estimateAlignmentsFromPyramids(
    pyramids,
    Math.max(0, Math.min(lumas.length - 1, referenceIndex)),
    width,
    height,
    maxShiftFraction
  );
}

/** Estimate translation of each RGBA frame relative to referenceIndex. */
export function estimateAlignmentsFromFrames(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  referenceIndex = 0,
  maxShiftFraction = 0.06
): AlignResult[] {
  if (frames.length < 2) return frames.map(() => ({ dx: 0, dy: 0, confidence: 1 }));
  const pyramids = frames.map((f) => buildPyramid(smallLumaFromRGBA(f, width, height)));
  return estimateAlignmentsFromPyramids(
    pyramids,
    Math.max(0, Math.min(frames.length - 1, referenceIndex)),
    width,
    height,
    maxShiftFraction
  );
}

/** Pick the frame with median average brightness (best exposed reference for HDR brackets). */
export function pickMedianLumaIndex(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): number {
  if (frames.length < 2) return 0;
  const step = Math.max(1, Math.floor((width * height) / 2048));
  const scores = frames.map((d) => {
    let sum = 0;
    let n = 0;
    for (let p = 0; p < width * height; p += step) {
      const i = p * 4;
      sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      n++;
    }
    return n ? sum / n : 0;
  });
  const order = scores.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  return order[Math.floor(order.length / 2)].i;
}

/** Single-channel bilinear warp sampling the source at (x + dx, y + dy). */
export function warpLumaBilinear(
  data: Uint8Array,
  width: number,
  height: number,
  dx: number,
  dy: number
): Uint8Array {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return data;
  const out = new Uint8Array(data.length);
  const x0s = new Int32Array(width);
  const x1s = new Int32Array(width);
  const wxs = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    const sx = x + dx;
    if (sx <= 0) {
      x0s[x] = 0;
      x1s[x] = 0;
      wxs[x] = 0;
    } else if (sx >= width - 1) {
      x0s[x] = width - 1;
      x1s[x] = width - 1;
      wxs[x] = 0;
    } else {
      const xi = Math.floor(sx);
      x0s[x] = xi;
      x1s[x] = xi + 1;
      wxs[x] = sx - xi;
    }
  }
  const rowA = new Float32Array(width);
  const rowB = new Float32Array(width);
  let idxA = -2;
  let idxB = -2;
  const fillRow = (buf: Float32Array, srcRow: number) => {
    const base = srcRow * width;
    for (let x = 0; x < width; x++) {
      const v0 = data[base + x0s[x]];
      buf[x] = v0 + (data[base + x1s[x]] - v0) * wxs[x];
    }
  };
  for (let y = 0; y < height; y++) {
    const sy = y + dy;
    let r0: number;
    let r1: number;
    let wy: number;
    if (sy <= 0) {
      r0 = 0;
      r1 = 0;
      wy = 0;
    } else if (sy >= height - 1) {
      r0 = height - 1;
      r1 = height - 1;
      wy = 0;
    } else {
      r0 = Math.floor(sy);
      r1 = r0 + 1;
      wy = sy - r0;
    }
    let top: Float32Array;
    if (r0 === idxA) {
      top = rowA;
    } else if (r0 === idxB) {
      top = rowB;
    } else {
      fillRow(rowA, r0);
      idxA = r0;
      top = rowA;
    }
    let bot: Float32Array;
    if (r1 === r0) {
      bot = top;
    } else if (r1 === idxA) {
      bot = rowA;
    } else if (r1 === idxB) {
      bot = rowB;
    } else if (top === rowA) {
      fillRow(rowB, r1);
      idxB = r1;
      bot = rowB;
    } else {
      fillRow(rowA, r1);
      idxA = r1;
      bot = rowA;
    }
    const dst = y * width;
    const wy0 = 1 - wy;
    if (wy === 0) {
      for (let x = 0; x < width; x++) out[dst + x] = top[x];
    } else {
      for (let x = 0; x < width; x++) out[dst + x] = top[x] * wy0 + bot[x] * wy;
    }
  }
  return out;
}

/** Bilinear warp sampling the source at (x + dx, y + dy); returns original data when shift ≈ 0. */
export function warpFrameBilinear(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  dx: number,
  dy: number
): Uint8ClampedArray {
  if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return data;
  const out = new Uint8ClampedArray(data.length);
  const x0s = new Int32Array(width);
  const x1s = new Int32Array(width);
  const wxs = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let sx = x + dx;
    if (sx <= 0) {
      x0s[x] = 0;
      x1s[x] = 0;
      wxs[x] = 0;
    } else if (sx >= width - 1) {
      x0s[x] = (width - 1) * 4;
      x1s[x] = (width - 1) * 4;
      wxs[x] = 0;
    } else {
      const xi = Math.floor(sx);
      x0s[x] = xi * 4;
      x1s[x] = (xi + 1) * 4;
      wxs[x] = sx - xi;
    }
  }

  // Horizontal interpolation is done once per source row and reused by the
  // two output rows that blend it, cutting bilinear work roughly in half.
  const rowA = new Float32Array(width * 3);
  const rowB = new Float32Array(width * 3);
  let idxA = -2;
  let idxB = -2;
  const fillRow = (buf: Float32Array, srcRow: number) => {
    const base = srcRow * width * 4;
    for (let x = 0; x < width; x++) {
      const p0 = base + x0s[x];
      const p1 = base + x1s[x];
      const wx = wxs[x];
      const r0 = data[p0];
      const g0 = data[p0 + 1];
      const b0 = data[p0 + 2];
      const o = x * 3;
      buf[o] = r0 + (data[p1] - r0) * wx;
      buf[o + 1] = g0 + (data[p1 + 1] - g0) * wx;
      buf[o + 2] = b0 + (data[p1 + 2] - b0) * wx;
    }
  };

  for (let y = 0; y < height; y++) {
    let sy = y + dy;
    let r0: number;
    let r1: number;
    let wy: number;
    if (sy <= 0) {
      r0 = 0;
      r1 = 0;
      wy = 0;
    } else if (sy >= height - 1) {
      r0 = height - 1;
      r1 = height - 1;
      wy = 0;
    } else {
      r0 = Math.floor(sy);
      r1 = r0 + 1;
      wy = sy - r0;
    }

    let top: Float32Array;
    if (r0 === idxA) {
      top = rowA;
    } else if (r0 === idxB) {
      top = rowB;
    } else {
      fillRow(rowA, r0);
      idxA = r0;
      top = rowA;
    }
    let bot: Float32Array;
    if (r1 === r0) {
      bot = top;
    } else if (r1 === idxA) {
      bot = rowA;
    } else if (r1 === idxB) {
      bot = rowB;
    } else if (top === rowA) {
      fillRow(rowB, r1);
      idxB = r1;
      bot = rowB;
    } else {
      fillRow(rowA, r1);
      idxA = r1;
      bot = rowA;
    }

    const dstRow = y * width * 4;
    const wy0 = 1 - wy;
    if (wy === 0) {
      for (let x = 0, o = 0; x < width; x++, o += 3) {
        const p = dstRow + x * 4;
        out[p] = top[o];
        out[p + 1] = top[o + 1];
        out[p + 2] = top[o + 2];
        out[p + 3] = 255;
      }
    } else {
      for (let x = 0, o = 0; x < width; x++, o += 3) {
        const p = dstRow + x * 4;
        out[p] = top[o] * wy0 + bot[o] * wy;
        out[p + 1] = top[o + 1] * wy0 + bot[o + 1] * wy;
        out[p + 2] = top[o + 2] * wy0 + bot[o + 2] * wy;
        out[p + 3] = 255;
      }
    }
  }
  return out;
}
