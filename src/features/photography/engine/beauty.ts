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
  const wantsSkin = kSmooth > 0.005 || kTone > 0.005 || kSmile > 0.005;
  if (!wantsBase && !(kTone > 0.005) && !(kTeeth > 0.005)) return data;
  if (width < 2 || height < 2) return data;

  const n = width * height;
  if (data.length < n * 4) return data;

  const landmarkMode = Array.isArray(faces);
  const geometries: FaceGeometry[] = [];
  if (landmarkMode) {
    for (const face of faces as BeautyFace[]) {
      if (geometries.length >= 3) break;
      const geom = buildFaceGeometry(face, width, height);
      if (geom) geometries.push(geom);
    }
    if (geometries.length === 0) return data;
  }

  const minDim = Math.min(width, height);
  let faceW = minDim * 0.45;
  let faceAvgLuma = 145;
  const skinMask = new Float32Array(n);

  if (landmarkMode) {
    for (const geom of geometries) {
      fillPolygon(skinMask, polygonPoints(geom, FACE_OVAL), width, height, 1);
      fillPolygon(skinMask, polygonPoints(geom, RIGHT_EYE), width, height, 0);
      fillPolygon(skinMask, polygonPoints(geom, LEFT_EYE), width, height, 0);
      fillPolygon(skinMask, polygonPoints(geom, LIPS_OUTER), width, height, 0);
    }
    let sumLuma = 0;
    let sumWeight = 0;
    let totalW = 0;
    for (const geom of geometries) totalW += geom.width;
    faceW = totalW / geometries.length;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      let m = skinMask[i];
      if (m <= 0) continue;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const conf = skinConfidence(r, g, b);
      m = Math.min(1, conf * 1.25);
      skinMask[i] = m;
      if (m > 0.35) {
        sumLuma += (0.299 * r + 0.587 * g + 0.114 * b) * m;
        sumWeight += m;
      }
    }
    if (sumWeight > 0) faceAvgLuma = sumLuma / sumWeight;
  } else {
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

  const maskFeather = landmarkMode
    ? Math.max(1, Math.round(faceW * 0.012))
    : Math.max(2, Math.round(minDim * 0.006));
  const softSkin = featherPlane(skinMask, width, height, maskFeather);

  const needsBase =
    wantsBase && (landmarkMode || kSmooth > 0.005 || kTone > 0.005);
  const blurRadius = landmarkMode
    ? Math.max(2, Math.round(faceW * (0.012 + 0.024 * kSmooth)))
    : Math.max(2, Math.round(minDim * (0.004 + 0.009 * kSmooth)));
  const base = needsBase ? blurRgb(data, width, height, blurRadius) : null;

  // ---- Eye brilliance: local contrast + iris/sclera sparkle inside eye masks ----
  if (landmarkMode && kEyes > 0.005 && base) {
    const eyeMask = new Float32Array(n);
    for (const geom of geometries) {
      fillPolygon(eyeMask, polygonPoints(geom, RIGHT_EYE), width, height, 1);
      fillPolygon(eyeMask, polygonPoints(geom, LEFT_EYE), width, height, 1);
    }
    const eyeSoft = featherPlane(eyeMask, width, height, Math.max(1, Math.round(faceW * 0.005)), 1);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const m = eyeSoft[i];
      if (m <= 0.01) continue;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const k = kEyes * m;
      const dr = r - base[p];
      const dg = g - base[p + 1];
      const db = b - base[p + 2];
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

  // ---- Teeth whitening inside inner-lip mask ----
  if (landmarkMode && kTeeth > 0.005) {
    const teethMask = new Float32Array(n);
    for (const geom of geometries) {
      fillPolygon(teethMask, polygonPoints(geom, LIPS_INNER), width, height, 1);
    }
    const teethSoft = featherPlane(teethMask, width, height, Math.max(1, Math.round(faceW * 0.004)), 1);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const m = teethSoft[i];
      if (m <= 0.01) continue;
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

  // ---- Under-eye: adaptive lift toward face luminance + warm correction ----
  if (landmarkMode && kUnder > 0.005) {
    const underMask = new Float32Array(n);
    for (const geom of geometries) {
      for (const eye of [RIGHT_EYE, LEFT_EYE]) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const idx of eye) {
          const x = geom.pts[idx * 2];
          const y = geom.pts[idx * 2 + 1];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        const eyeW = maxX - minX;
        const eyeH = maxY - minY;
        const cx = (minX + maxX) / 2;
        const cy = maxY + eyeH * 0.55;
        ellipseInto(underMask, cx, cy, eyeW * 0.58, Math.max(eyeH * 0.8, eyeW * 0.2), width, height);
      }
    }
    const underSoft = featherPlane(underMask, width, height, Math.max(1, Math.round(faceW * 0.022)), 1);
    const targetLuma = faceAvgLuma * 0.93;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const m = underSoft[i];
      if (m <= 0.01) continue;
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

  // ---- Smile lines: soften + brighten along nasolabial fold capsules ----
  if (landmarkMode && kSmile > 0.005 && base) {
    const smileMask = new Float32Array(n);
    for (const geom of geometries) {
      const pairs: Array<[number, number]> = [
        [NOSE_LEFT, MOUTH_LEFT],
        [NOSE_RIGHT, MOUTH_RIGHT],
      ];
      for (const [noseIdx, mouthIdx] of pairs) {
        const nx = geom.pts[noseIdx * 2];
        const ny = geom.pts[noseIdx * 2 + 1];
        const mx = geom.pts[mouthIdx * 2];
        const my = geom.pts[mouthIdx * 2 + 1];
        const ax = nx + (mx - nx) * 0.18;
        const ay = ny + (my - ny) * 0.18;
        const bx = nx + (mx - nx) * 0.9;
        const by = ny + (my - ny) * 0.9;
        capsuleInto(smileMask, ax, ay, bx, by, faceW * 0.042, width, height);
      }
    }
    const smileSoft = featherPlane(smileMask, width, height, Math.max(1, Math.round(faceW * 0.028)), 1);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const sm = smileSoft[i];
      if (sm <= 0.01) continue;
      const m = sm * Math.min(1, softSkin[i] * 1.5 + 0.15);
      const k = kSmile * m;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const br = base[p];
      const bg = base[p + 1];
      const bb = base[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const baseLuma = 0.299 * br + 0.587 * bg + 0.114 * bb;
      const lift = Math.max(0, baseLuma - luma) * k * 0.5;
      data[p] = r + (br - r) * k * 0.5 + lift;
      data[p + 1] = g + (bg - g) * k * 0.5 + lift;
      data[p + 2] = b + (bb - b) * k * 0.5 + lift;
    }
  }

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
