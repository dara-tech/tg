export interface BeautyOptions {
  smooth: number;
  tone: number;
  texture: number;
  underEye: number;
  smile: number;
  eyes: number;
  teeth: number;
}

export interface BeautyLookFields {
  beautyStrength: number;
  beautyTone: number;
  beautyTexture: number;
  beautyUnderEye: number;
  beautySmile: number;
  beautyEyes: number;
  beautyTeeth: number;
}

/** Normalized MediaPipe face mesh landmarks: 478 points × (x, y, z). */
export type BeautyFace = Float32Array;

export const FACE_LANDMARK_COUNT = 478;
const FACE_STRIDE = 3;

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54,
  103, 67, 109,
];
const RIGHT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const LEFT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const LIPS_OUTER = [
  61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39,
  40, 185,
];
const LIPS_INNER = [
  78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81,
  80, 191,
];
const NOSE_LEFT = 129;
const NOSE_RIGHT = 358;
const MOUTH_LEFT = 61;
const MOUTH_RIGHT = 291;

const clampOpt = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : fallback;

export function normalizeBeautyOptions(
  options: Partial<BeautyOptions> | BeautyLookFields | undefined
): BeautyOptions {
  const o = options as Partial<BeautyOptions> | undefined;
  return {
    smooth: clampOpt(o?.smooth, 60),
    tone: clampOpt(o?.tone, 45),
    texture: clampOpt(o?.texture, 60),
    underEye: clampOpt(o?.underEye, 35),
    smile: clampOpt(o?.smile, 30),
    eyes: clampOpt(o?.eyes, 25),
    teeth: clampOpt(o?.teeth, 15),
  };
}

export function beautyOptionsFromLook(look: BeautyLookFields): BeautyOptions {
  return normalizeBeautyOptions({
    smooth: look.beautyStrength,
    tone: look.beautyTone,
    texture: look.beautyTexture,
    underEye: look.beautyUnderEye,
    smile: look.beautySmile,
    eyes: look.beautyEyes,
    teeth: look.beautyTeeth,
  });
}

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Soft YCbCr skin likelihood: broad enough for deep and fair tones. */
function skinConfidence(r: number, g: number, b: number): number {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luma < 14) return 0;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  if (cb < 68 || cb > 136 || cr < 124 || cr > 188) return 0;
  const cbW = smoothstep(68, 82, cb) * (1 - smoothstep(122, 136, cb));
  const crW = smoothstep(124, 135, cr) * (1 - smoothstep(172, 186, cr));
  const lumW = smoothstep(14, 44, luma);
  return cbW * crW * lumW;
}

function featherPlane(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  passes = 2
): Float32Array {
  if (radius < 1) return src.slice();
  let cur = src.slice();
  const tmp = new Float32Array(w * h);
  const win = radius * 2 + 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += cur[row + Math.min(w - 1, Math.max(0, k))];
      }
      for (let x = 0; x < w; x++) {
        tmp[row + x] = sum / win;
        sum += cur[row + Math.min(w - 1, x + radius + 1)] - cur[row + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
      }
      for (let y = 0; y < h; y++) {
        cur[y * w + x] = sum / win;
        sum += tmp[Math.min(h - 1, y + radius + 1) * w + x] - tmp[Math.max(0, y - radius) * w + x];
      }
    }
  }
  return cur;
}

function blurRgb(src: Uint8ClampedArray, w: number, h: number, radius: number): Uint8ClampedArray {
  const n = w * h;
  const out = new Uint8ClampedArray(src.length);
  const cur = new Float32Array(n * 3);
  const tmp = new Float32Array(n * 3);
  for (let i = 0, p = 0, q = 0; i < n; i++, p += 4, q += 3) {
    cur[q] = src[p];
    cur[q + 1] = src[p + 1];
    cur[q + 2] = src[p + 2];
  }
  const win = radius * 2 + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let k = -radius; k <= radius; k++) {
        const q = (row + Math.min(w - 1, Math.max(0, k))) * 3;
        sr += cur[q];
        sg += cur[q + 1];
        sb += cur[q + 2];
      }
      for (let x = 0; x < w; x++) {
        const q = (row + x) * 3;
        tmp[q] = sr / win;
        tmp[q + 1] = sg / win;
        tmp[q + 2] = sb / win;
        const add = (row + Math.min(w - 1, x + radius + 1)) * 3;
        const sub = (row + Math.max(0, x - radius)) * 3;
        sr += cur[add] - cur[sub];
        sg += cur[add + 1] - cur[sub + 1];
        sb += cur[add + 2] - cur[sub + 2];
      }
    }
    for (let x = 0; x < w; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let k = -radius; k <= radius; k++) {
        const q = (Math.min(h - 1, Math.max(0, k)) * w + x) * 3;
        sr += tmp[q];
        sg += tmp[q + 1];
        sb += tmp[q + 2];
      }
      for (let y = 0; y < h; y++) {
        const q = (y * w + x) * 3;
        cur[q] = sr / win;
        cur[q + 1] = sg / win;
        cur[q + 2] = sb / win;
        const add = (Math.min(h - 1, y + radius + 1) * w + x) * 3;
        const sub = (Math.max(0, y - radius) * w + x) * 3;
        sr += tmp[add] - tmp[sub];
        sg += tmp[add + 1] - tmp[sub + 1];
        sb += tmp[add + 2] - tmp[sub + 2];
      }
    }
  }
  for (let i = 0, p = 0, q = 0; i < n; i++, p += 4, q += 3) {
    out[p] = cur[q];
    out[p + 1] = cur[q + 1];
    out[p + 2] = cur[q + 2];
    out[p + 3] = 255;
  }
  return out;
}

function fillPolygon(
  mask: Float32Array,
  pts: Float32Array,
  w: number,
  h: number,
  value: number
): void {
  const n = pts.length >> 1;
  if (n < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = pts[i * 2 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(h - 1, Math.ceil(maxY));
  const xs: number[] = [];
  for (let y = yStart; y <= yEnd; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = pts[i * 2];
      const yi = pts[i * 2 + 1];
      const xj = pts[j * 2];
      const yj = pts[j * 2 + 1];
      if (yi > sy !== yj > sy) {
        xs.push(xi + ((sy - yi) * (xj - xi)) / (yj - yi));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k] - 0.5));
      const x1 = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5));
      const row = y * w;
      for (let x = x0; x <= x1; x++) mask[row + x] = value;
    }
  }
}

function ellipseInto(
  mask: Float32Array,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  w: number,
  h: number
): void {
  if (rx < 0.5 || ry < 0.5) return;
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry));
  const invRx = 1 / rx;
  const invRy = 1 / ry;
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) * invRy;
    const dy2 = dy * dy;
    if (dy2 >= 1) continue;
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) * invRx;
      if (dx * dx + dy2 < 1) mask[row + x] = 1;
    }
  }
}

function capsuleInto(
  mask: Float32Array,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
  w: number,
  h: number
): void {
  if (radius < 0.5) return;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - radius));
  const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + radius));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - radius));
  const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + radius));
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const r2 = radius * radius;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const row = y * w;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const qx = ax + dx * t - px;
      const qy = ay + dy * t - py;
      if (qx * qx + qy * qy < r2) mask[row + x] = 1;
    }
  }
}

/** Sub-rectangle of the frame that a landmark-masked pass actually touches. */
interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

function regionFromBounds(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  width: number,
  height: number,
  margin: number
): Region | null {
  const x0 = Math.max(0, Math.floor(minX - margin));
  const y0 = Math.max(0, Math.floor(minY - margin));
  const x1 = Math.min(width - 1, Math.ceil(maxX + margin));
  const y1 = Math.min(height - 1, Math.ceil(maxY + margin));
  if (x1 < x0 || y1 < y0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Region-local variants of the mask rasterizers. Coordinates stay in frame
// pixels; writes land in the local rect-relative buffer.
function fillPolygonLocal(
  mask: Float32Array,
  rect: Region,
  pts: Float32Array,
  value: number
): void {
  const n = pts.length >> 1;
  if (n < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = pts[i * 2 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const yStart = Math.max(rect.y, Math.floor(minY));
  const yEnd = Math.min(rect.y + rect.h - 1, Math.ceil(maxY));
  const xMax = rect.x + rect.w - 1;
  const xs: number[] = [];
  for (let y = yStart; y <= yEnd; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = pts[i * 2];
      const yi = pts[i * 2 + 1];
      const xj = pts[j * 2];
      const yj = pts[j * 2 + 1];
      if (yi > sy !== yj > sy) {
        xs.push(xi + ((sy - yi) * (xj - xi)) / (yj - yi));
      }
    }
    xs.sort((a, b) => a - b);
    const row = (y - rect.y) * rect.w - rect.x;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(rect.x, Math.ceil(xs[k] - 0.5));
      const x1 = Math.min(xMax, Math.floor(xs[k + 1] - 0.5));
      for (let x = x0; x <= x1; x++) mask[row + x] = value;
    }
  }
}

function ellipseIntoLocal(
  mask: Float32Array,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rect: Region
): void {
  if (rx < 0.5 || ry < 0.5) return;
  const x0 = Math.max(rect.x, Math.floor(cx - rx));
  const x1 = Math.min(rect.x + rect.w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(rect.y, Math.floor(cy - ry));
  const y1 = Math.min(rect.y + rect.h - 1, Math.ceil(cy + ry));
  const invRx = 1 / rx;
  const invRy = 1 / ry;
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) * invRy;
    const dy2 = dy * dy;
    if (dy2 >= 1) continue;
    const row = (y - rect.y) * rect.w - rect.x;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) * invRx;
      if (dx * dx + dy2 < 1) mask[row + x] = 1;
    }
  }
}

function capsuleIntoLocal(
  mask: Float32Array,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
  rect: Region
): void {
  if (radius < 0.5) return;
  const x0 = Math.max(rect.x, Math.floor(Math.min(ax, bx) - radius));
  const x1 = Math.min(rect.x + rect.w - 1, Math.ceil(Math.max(ax, bx) + radius));
  const y0 = Math.max(rect.y, Math.floor(Math.min(ay, by) - radius));
  const y1 = Math.min(rect.y + rect.h - 1, Math.ceil(Math.max(ay, by) + radius));
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const r2 = radius * radius;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const row = (y - rect.y) * rect.w - rect.x;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      const qx = ax + dx * t - px;
      const qy = ay + dy * t - py;
      if (qx * qx + qy * qy < r2) mask[row + x] = 1;
    }
  }
}

/** Box-blur the RGB of a region only; same kernel as blurRgb, rect-relative output. */
function blurRgbRegion(
  data: Uint8ClampedArray,
  fullWidth: number,
  rect: Region,
  radius: number
): Uint8ClampedArray {
  const w = rect.w;
  const h = rect.h;
  const n = w * h;
  const out = new Uint8ClampedArray(n * 4);
  const cur = new Float32Array(n * 3);
  const tmp = new Float32Array(n * 3);
  for (let y = 0; y < h; y++) {
    const srcRow = (rect.y + y) * fullWidth + rect.x;
    for (let x = 0; x < w; x++) {
      const p = (srcRow + x) * 4;
      const q = (y * w + x) * 3;
      cur[q] = data[p];
      cur[q + 1] = data[p + 1];
      cur[q + 2] = data[p + 2];
    }
  }
  const win = radius * 2 + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let k = -radius; k <= radius; k++) {
        const q = (row + Math.min(w - 1, Math.max(0, k))) * 3;
        sr += cur[q];
        sg += cur[q + 1];
        sb += cur[q + 2];
      }
      for (let x = 0; x < w; x++) {
        const q = (row + x) * 3;
        tmp[q] = sr / win;
        tmp[q + 1] = sg / win;
        tmp[q + 2] = sb / win;
        const add = (row + Math.min(w - 1, x + radius + 1)) * 3;
        const sub = (row + Math.max(0, x - radius)) * 3;
        sr += cur[add] - cur[sub];
        sg += cur[add + 1] - cur[sub + 1];
        sb += cur[add + 2] - cur[sub + 2];
      }
    }
    for (let x = 0; x < w; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let k = -radius; k <= radius; k++) {
        const q = (Math.min(h - 1, Math.max(0, k)) * w + x) * 3;
        sr += tmp[q];
        sg += tmp[q + 1];
        sb += tmp[q + 2];
      }
      for (let y = 0; y < h; y++) {
        const q = (y * w + x) * 3;
        cur[q] = sr / win;
        cur[q + 1] = sg / win;
        cur[q + 2] = sb / win;
        const add = (Math.min(h - 1, y + radius + 1) * w + x) * 3;
        const sub = (Math.max(0, y - radius) * w + x) * 3;
        sr += tmp[add] - tmp[sub];
        sg += tmp[add + 1] - tmp[sub + 1];
        sb += tmp[add + 2] - tmp[sub + 2];
      }
    }
  }
  for (let i = 0, p = 0, q = 0; i < n; i++, p += 4, q += 3) {
    out[p] = cur[q];
    out[p + 1] = cur[q + 1];
    out[p + 2] = cur[q + 2];
    out[p + 3] = 255;
  }
  return out;
}

interface FaceGeometry {
  pts: Float32Array;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
}

function buildFaceGeometry(face: BeautyFace, w: number, h: number): FaceGeometry | null {
  if (!face || face.length < FACE_LANDMARK_COUNT * FACE_STRIDE) return null;
  const pts = new Float32Array(FACE_LANDMARK_COUNT * 2);
  for (let i = 0; i < FACE_LANDMARK_COUNT; i++) {
    let x = face[i * FACE_STRIDE] * w;
    let y = face[i * FACE_STRIDE + 1] * h;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    x = Math.max(-w, Math.min(w * 2, x));
    y = Math.max(-h, Math.min(h * 2, y));
    pts[i * 2] = x;
    pts[i * 2 + 1] = y;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const idx of FACE_OVAL) {
    const x = pts[idx * 2];
    const y = pts[idx * 2 + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const fw = maxX - minX;
  const fh = maxY - minY;
  if (fw < 10 || fh < 10) return null;
  return { pts, minX, maxX, minY, maxY, width: fw, height: fh };
}

function polygonPoints(geom: FaceGeometry, indices: number[]): Float32Array {
  const out = new Float32Array(indices.length * 2);
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    out[i * 2] = geom.pts[idx * 2];
    out[i * 2 + 1] = geom.pts[idx * 2 + 1];
  }
  return out;
}

function pointsBounds(geom: FaceGeometry, indices: number[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const idx of indices) {
    const x = geom.pts[idx * 2];
    const y = geom.pts[idx * 2 + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

interface EllipseShape {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

interface CapsuleShape {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  radius: number;
}

/**
 * Landmark-masked retouch. Every mask, blur and blend pass is clipped to the
 * face bounding box (plus kernel margins) so capture-time cost scales with the
 * face area instead of the full frame.
 */
function retouchLandmarkMode(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  o: BeautyOptions,
  faces: BeautyFace[]
): Uint8ClampedArray {
  const kSmooth = o.smooth / 100;
  const kTone = o.tone / 100;
  const kUnder = o.underEye / 100;
  const kSmile = o.smile / 100;
  const kEyes = o.eyes / 100;
  const kTeeth = o.teeth / 100;

  const geometries: FaceGeometry[] = [];
  for (const face of faces) {
    if (geometries.length >= 3) break;
    const geom = buildFaceGeometry(face, width, height);
    if (geom) geometries.push(geom);
  }
  if (geometries.length === 0) return data;

  let totalW = 0;
  for (const geom of geometries) totalW += geom.width;
  const faceW = totalW / geometries.length;

  const maskFeather = Math.max(1, Math.round(faceW * 0.012));
  const blurRadius = Math.max(2, Math.round(faceW * (0.012 + 0.024 * kSmooth)));
  const eyeFeather = Math.max(1, Math.round(faceW * 0.005));
  const teethFeather = Math.max(1, Math.round(faceW * 0.004));
  const underFeather = Math.max(1, Math.round(faceW * 0.022));
  const smileFeather = Math.max(1, Math.round(faceW * 0.028));

  const underEllipses: EllipseShape[] = [];
  const smileCapsules: CapsuleShape[] = [];
  for (const geom of geometries) {
    if (kUnder > 0.005) {
      for (const eye of [RIGHT_EYE, LEFT_EYE]) {
        const eb = pointsBounds(geom, eye);
        underEllipses.push({
          cx: (eb.minX + eb.maxX) / 2,
          cy: eb.maxY + eb.h * 0.55,
          rx: eb.w * 0.58,
          ry: Math.max(eb.h * 0.8, eb.w * 0.2),
        });
      }
    }
    if (kSmile > 0.005) {
      const pairs: Array<[number, number]> = [
        [NOSE_LEFT, MOUTH_LEFT],
        [NOSE_RIGHT, MOUTH_RIGHT],
      ];
      for (const [noseIdx, mouthIdx] of pairs) {
        const nx = geom.pts[noseIdx * 2];
        const ny = geom.pts[noseIdx * 2 + 1];
        const mx = geom.pts[mouthIdx * 2];
        const my = geom.pts[mouthIdx * 2 + 1];
        smileCapsules.push({
          ax: nx + (mx - nx) * 0.18,
          ay: ny + (my - ny) * 0.18,
          bx: nx + (mx - nx) * 0.9,
          by: ny + (my - ny) * 0.9,
          radius: faceW * 0.042,
        });
      }
    }
  }

  // Union bounds of every shape the landmark pipeline can touch
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const addPoint = (x: number, y: number, pad: number) => {
    if (x - pad < minX) minX = x - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y - pad < minY) minY = y - pad;
    if (y + pad > maxY) maxY = y + pad;
  };
  for (const geom of geometries) {
    for (const list of [FACE_OVAL, RIGHT_EYE, LEFT_EYE, LIPS_OUTER, LIPS_INNER]) {
      for (const idx of list) addPoint(geom.pts[idx * 2], geom.pts[idx * 2 + 1], 0);
    }
  }
  for (const e of underEllipses) {
    addPoint(e.cx - e.rx, e.cy - e.ry, 0);
    addPoint(e.cx + e.rx, e.cy + e.ry, 0);
  }
  for (const c of smileCapsules) {
    addPoint(c.ax, c.ay, c.radius);
    addPoint(c.bx, c.by, c.radius);
  }
  const maxFeather = Math.max(
    2 * maskFeather,
    eyeFeather,
    teethFeather,
    underFeather,
    smileFeather
  );
  const maskRect = regionFromBounds(minX, minY, maxX, maxY, width, height, maxFeather + 2);
  if (!maskRect) return data;
  const rw = maskRect.w;
  const rh = maskRect.h;

  const skinMask = new Float32Array(rw * rh);
  for (const geom of geometries) {
    fillPolygonLocal(skinMask, maskRect, polygonPoints(geom, FACE_OVAL), 1);
    fillPolygonLocal(skinMask, maskRect, polygonPoints(geom, RIGHT_EYE), 0);
    fillPolygonLocal(skinMask, maskRect, polygonPoints(geom, LEFT_EYE), 0);
    fillPolygonLocal(skinMask, maskRect, polygonPoints(geom, LIPS_OUTER), 0);
  }
  let sumLuma = 0;
  let sumWeight = 0;
  for (let ly = 0; ly < rh; ly++) {
    const gRow = (maskRect.y + ly) * width + maskRect.x;
    const lRow = ly * rw;
    for (let lx = 0; lx < rw; lx++) {
      let m = skinMask[lRow + lx];
      if (m <= 0) continue;
      const p = (gRow + lx) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const conf = skinConfidence(r, g, b);
      m = Math.min(1, conf * 1.25);
      skinMask[lRow + lx] = m;
      if (m > 0.35) {
        sumLuma += (0.299 * r + 0.587 * g + 0.114 * b) * m;
        sumWeight += m;
      }
    }
  }
  let faceAvgLuma = 145;
  if (sumWeight > 0) faceAvgLuma = sumLuma / sumWeight;

  const softSkin = featherPlane(skinMask, rw, rh, maskFeather);

  // Blurred base only feeds eye sparkle, smile softening and smoothing
  const needsBase = kSmooth > 0.005 || kSmile > 0.005 || kEyes > 0.005;
  const baseRect = needsBase
    ? regionFromBounds(
        maskRect.x,
        maskRect.y,
        maskRect.x + rw - 1,
        maskRect.y + rh - 1,
        width,
        height,
        2 * blurRadius + 2
      )
    : null;
  const base = baseRect ? blurRgbRegion(data, width, baseRect, blurRadius) : null;

  // ---- Eye brilliance: local contrast + iris/sclera sparkle inside eye masks ----
  if (kEyes > 0.005 && base && baseRect) {
    let eMinX = Infinity;
    let eMinY = Infinity;
    let eMaxX = -Infinity;
    let eMaxY = -Infinity;
    for (const geom of geometries) {
      for (const eye of [RIGHT_EYE, LEFT_EYE]) {
        const b = pointsBounds(geom, eye);
        if (b.minX < eMinX) eMinX = b.minX;
        if (b.maxX > eMaxX) eMaxX = b.maxX;
        if (b.minY < eMinY) eMinY = b.minY;
        if (b.maxY > eMaxY) eMaxY = b.maxY;
      }
    }
    const eyeRect = regionFromBounds(eMinX, eMinY, eMaxX, eMaxY, width, height, eyeFeather + 2);
    if (eyeRect) {
      const ew = eyeRect.w;
      const eh = eyeRect.h;
      const eyeMask = new Float32Array(ew * eh);
      for (const geom of geometries) {
        fillPolygonLocal(eyeMask, eyeRect, polygonPoints(geom, RIGHT_EYE), 1);
        fillPolygonLocal(eyeMask, eyeRect, polygonPoints(geom, LEFT_EYE), 1);
      }
      const eyeSoft = featherPlane(eyeMask, ew, eh, eyeFeather, 1);
      for (let ly = 0; ly < eh; ly++) {
        const gy = eyeRect.y + ly;
        const gRow = gy * width;
        const bRow = ((gy - baseRect.y) * baseRect.w - baseRect.x) * 4;
        for (let lx = 0; lx < ew; lx++) {
          const m = eyeSoft[ly * ew + lx];
          if (m <= 0.01) continue;
          const gx = eyeRect.x + lx;
          const p = (gRow + gx) * 4;
          const bp = bRow + gx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const k = kEyes * m;
          const dr = r - base[bp];
          const dg = g - base[bp + 1];
          const db = b - base[bp + 2];
          const sat = 1 + k * 0.3;
          let nr = luma + (r - luma) * sat + dr * k * 0.9;
          let ng = luma + (g - luma) * sat + dg * k * 0.9;
          let nb = luma + (b - luma) * sat + db * k * 0.9;
          if (luma > 95) {
            const lift = ((luma - 95) / 160) * k * 12;
            nr += lift;
            ng += lift;
            nb += lift;
          }
          data[p] = nr;
          data[p + 1] = ng;
          data[p + 2] = nb;
        }
      }
    }
  }

  // ---- Teeth whitening inside inner-lip mask ----
  if (kTeeth > 0.005) {
    let tMinX = Infinity;
    let tMinY = Infinity;
    let tMaxX = -Infinity;
    let tMaxY = -Infinity;
    for (const geom of geometries) {
      const b = pointsBounds(geom, LIPS_INNER);
      if (b.minX < tMinX) tMinX = b.minX;
      if (b.maxX > tMaxX) tMaxX = b.maxX;
      if (b.minY < tMinY) tMinY = b.minY;
      if (b.maxY > tMaxY) tMaxY = b.maxY;
    }
    const teethRect = regionFromBounds(tMinX, tMinY, tMaxX, tMaxY, width, height, teethFeather + 2);
    if (teethRect) {
      const tw = teethRect.w;
      const th = teethRect.h;
      const teethMask = new Float32Array(tw * th);
      for (const geom of geometries) {
        fillPolygonLocal(teethMask, teethRect, polygonPoints(geom, LIPS_INNER), 1);
      }
      const teethSoft = featherPlane(teethMask, tw, th, teethFeather, 1);
      for (let ly = 0; ly < th; ly++) {
        const gy = teethRect.y + ly;
        const gRow = gy * width;
        for (let lx = 0; lx < tw; lx++) {
          const m = teethSoft[ly * tw + lx];
          if (m <= 0.01) continue;
          const p = (gRow + teethRect.x + lx) * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          const sat = mx > 0 ? (mx - mn) / mx : 0;
          if (luma < 68 || r - g > 52 || sat > 46 / 100) continue;
          const k = kTeeth * m;
          const nr = r + (luma - r) * k * 0.4;
          const ng = g + (luma - g) * k * 0.4;
          const nb = b + (luma - b) * k * 0.72;
          const lift = k * 14;
          data[p] = nr + lift;
          data[p + 1] = ng + lift;
          data[p + 2] = nb + lift;
        }
      }
    }
  }

  // ---- Under-eye: adaptive lift toward face luminance + warm correction ----
  if (kUnder > 0.005 && underEllipses.length) {
    let uMinX = Infinity;
    let uMinY = Infinity;
    let uMaxX = -Infinity;
    let uMaxY = -Infinity;
    for (const e of underEllipses) {
      if (e.cx - e.rx < uMinX) uMinX = e.cx - e.rx;
      if (e.cx + e.rx > uMaxX) uMaxX = e.cx + e.rx;
      if (e.cy - e.ry < uMinY) uMinY = e.cy - e.ry;
      if (e.cy + e.ry > uMaxY) uMaxY = e.cy + e.ry;
    }
    const underRect = regionFromBounds(uMinX, uMinY, uMaxX, uMaxY, width, height, underFeather + 2);
    if (underRect) {
      const uw = underRect.w;
      const uh = underRect.h;
      const underMask = new Float32Array(uw * uh);
      for (const e of underEllipses) ellipseIntoLocal(underMask, e.cx, e.cy, e.rx, e.ry, underRect);
      const underSoft = featherPlane(underMask, uw, uh, underFeather, 1);
      const targetLuma = faceAvgLuma * 0.93;
      for (let ly = 0; ly < uh; ly++) {
        const gy = underRect.y + ly;
        const gRow = gy * width;
        for (let lx = 0; lx < uw; lx++) {
          const m = underSoft[ly * uw + lx];
          if (m <= 0.01) continue;
          const p = (gRow + underRect.x + lx) * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const k = kUnder * m * 0.85;
          const lift = Math.max(0, targetLuma - luma) * k * 0.55;
          const purple = Math.max(0, b - (r + g) * 0.5);
          data[p] = r + lift + k * 2.4;
          data[p + 1] = g + lift + k * 1.3;
          data[p + 2] = b + lift * 0.85 - purple * k * 0.18 - k * 0.4;
        }
      }
    }
  }

  // ---- Smile lines: soften + brighten along nasolabial fold capsules ----
  if (kSmile > 0.005 && base && baseRect && smileCapsules.length) {
    let sMinX = Infinity;
    let sMinY = Infinity;
    let sMaxX = -Infinity;
    let sMaxY = -Infinity;
    for (const c of smileCapsules) {
      if (Math.min(c.ax, c.bx) - c.radius < sMinX) sMinX = Math.min(c.ax, c.bx) - c.radius;
      if (Math.max(c.ax, c.bx) + c.radius > sMaxX) sMaxX = Math.max(c.ax, c.bx) + c.radius;
      if (Math.min(c.ay, c.by) - c.radius < sMinY) sMinY = Math.min(c.ay, c.by) - c.radius;
      if (Math.max(c.ay, c.by) + c.radius > sMaxY) sMaxY = Math.max(c.ay, c.by) + c.radius;
    }
    const smileRect = regionFromBounds(sMinX, sMinY, sMaxX, sMaxY, width, height, smileFeather + 2);
    if (smileRect) {
      const sw = smileRect.w;
      const sh = smileRect.h;
      const smileMask = new Float32Array(sw * sh);
      for (const c of smileCapsules) {
        capsuleIntoLocal(smileMask, c.ax, c.ay, c.bx, c.by, c.radius, smileRect);
      }
      const smileSoft = featherPlane(smileMask, sw, sh, smileFeather, 1);
      for (let ly = 0; ly < sh; ly++) {
        const gy = smileRect.y + ly;
        const gRow = gy * width;
        const skinRow = (gy - maskRect.y) * rw - maskRect.x;
        const bRow = ((gy - baseRect.y) * baseRect.w - baseRect.x) * 4;
        for (let lx = 0; lx < sw; lx++) {
          const sm = smileSoft[ly * sw + lx];
          if (sm <= 0.01) continue;
          const gx = smileRect.x + lx;
          const m = sm * Math.min(1, softSkin[skinRow + gx] * 1.5 + 0.15);
          const k = kSmile * m;
          const p = (gRow + gx) * 4;
          const bp = bRow + gx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const br = base[bp];
          const bg = base[bp + 1];
          const bb = base[bp + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const baseLuma = 0.299 * br + 0.587 * bg + 0.114 * bb;
          const lift = Math.max(0, baseLuma - luma) * k * 0.5;
          data[p] = r + (br - r) * k * 0.5 + lift;
          data[p + 1] = g + (bg - g) * k * 0.5 + lift;
          data[p + 2] = b + (bb - b) * k * 0.5 + lift;
        }
      }
    }
  }

  // ---- Frequency-separation smoothing + tone glow ----
  const retention = 0.18 + 0.77 * (o.texture / 100);
  const detailRemove = 1 - retention;
  const toneGlow = kTone;
  if (kSmooth > 0.005 || kTone > 0.005) {
    for (let ly = 0; ly < rh; ly++) {
      const gy = maskRect.y + ly;
      const gRow = gy * width;
      const bRow = baseRect ? ((gy - baseRect.y) * baseRect.w - baseRect.x) * 4 : 0;
      const lRow = ly * rw;
      for (let lx = 0; lx < rw; lx++) {
        const m = softSkin[lRow + lx];
        if (m <= 0.01) continue;
        const gx = maskRect.x + lx;
        const p = (gRow + gx) * 4;
        let r = data[p];
        let g = data[p + 1];
        let b = data[p + 2];

        if (base && baseRect && kSmooth > 0.005) {
          const bp = bRow + gx * 4;
          const a = m * kSmooth * 1.05 * detailRemove;
          r += (base[bp] - r) * a;
          g += (base[bp + 1] - g) * a;
          b += (base[bp + 2] - b) * a;
        }

        if (toneGlow > 0.005) {
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const shadowLift = 1 - smoothstep(0, 140, luma);
          const mid = smoothstep(40, 120, luma) * (1 - smoothstep(160, 230, luma));
          const lift = m * toneGlow;
          r += lift * (10 * shadowLift + 4 * mid + 2.2);
          g += lift * (8 * shadowLift + 4 * mid + 1.2);
          b += lift * (6 * shadowLift + 3 * mid + 0.2);
          if (luma > 205) {
            const compress = (luma - 205) * 0.22 * lift;
            r -= compress;
            g -= compress;
            b -= compress;
          }
        }

        data[p] = r;
        data[p + 1] = g;
        data[p + 2] = b;
        data[p + 3] = 255;
      }
    }
  }

  return data;
}

/**
 * Natural-retouch Beauty kernel.
 * - `faces` undefined → chroma fallback (smooth + tone only)
 * - `faces` = [] → face tracker saw no face → untouched original
 * - `faces` present → landmark-masked frequency-separation retouch
 */
export function beautyRetouch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  rawOptions: Partial<BeautyOptions> | BeautyLookFields | undefined,
  faces?: BeautyFace[] | null
): Uint8ClampedArray {
  const o = normalizeBeautyOptions(rawOptions);
  const kSmooth = o.smooth / 100;
  const kTone = o.tone / 100;
  const kUnder = o.underEye / 100;
  const kSmile = o.smile / 100;
  const kEyes = o.eyes / 100;
  const kTeeth = o.teeth / 100;
  const wantsBase =
    kSmooth > 0.005 || kUnder > 0.005 || kSmile > 0.005 || kEyes > 0.005;
  if (!wantsBase && !(kTone > 0.005) && !(kTeeth > 0.005)) return data;
  if (width < 2 || height < 2) return data;

  const n = width * height;
  if (data.length < n * 4) return data;

  if (Array.isArray(faces)) {
    return retouchLandmarkMode(data, width, height, o, faces as BeautyFace[]);
  }

  // Without a face mesh only smoothing + tone apply; eye/teeth/under/smile need landmarks.
  if (!(kSmooth > 0.005) && !(kTone > 0.005)) return data;

  const minDim = Math.min(width, height);
  let faceAvgLuma = 145;
  const skinMask = new Float32Array(n);
  {
    let sumLuma = 0;
    let sumWeight = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const conf = skinConfidence(r, g, b);
      if (conf <= 0) continue;
      const m = Math.min(1, conf * 1.35);
      skinMask[i] = m;
      if (m > 0.35) {
        sumLuma += (0.299 * r + 0.587 * g + 0.114 * b) * m;
        sumWeight += m;
      }
    }
    if (sumWeight < 24) return data;
    if (sumWeight > 0) faceAvgLuma = sumLuma / sumWeight;
  }

  const maskFeather = Math.max(2, Math.round(minDim * 0.006));
  const softSkin = featherPlane(skinMask, width, height, maskFeather);

  const blurRadius = Math.max(2, Math.round(minDim * (0.004 + 0.009 * kSmooth)));
  const base = blurRgb(data, width, height, blurRadius);

  // ---- Frequency-separation smoothing + tone glow ----
  const retention = 0.18 + 0.77 * (o.texture / 100);
  const detailRemove = 1 - retention;
  const toneGlow = kTone;
  if ((kSmooth > 0.005 || kTone > 0.005) && softSkin) {
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const m = softSkin[i];
      if (m <= 0.01) continue;
      let r = data[p];
      let g = data[p + 1];
      let b = data[p + 2];

      if (base && kSmooth > 0.005) {
        const a = m * kSmooth * 1.05 * detailRemove;
        r += (base[p] - r) * a;
        g += (base[p + 1] - g) * a;
        b += (base[p + 2] - b) * a;
      }

      if (toneGlow > 0.005) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const shadowLift = 1 - smoothstep(0, 140, luma);
        const mid = smoothstep(40, 120, luma) * (1 - smoothstep(160, 230, luma));
        const lift = m * toneGlow;
        r += lift * (10 * shadowLift + 4 * mid + 2.2);
        g += lift * (8 * shadowLift + 4 * mid + 1.2);
        b += lift * (6 * shadowLift + 3 * mid + 0.2);
        if (luma > 205) {
          const compress = (luma - 205) * 0.22 * lift;
          r -= compress;
          g -= compress;
          b -= compress;
        }
      }

      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  }

  return data;
}
