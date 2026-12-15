/**
 * Scene intelligence: estimates whether the current frame needs Night
 * (low light) or HDR (clipped highlights + deep shadows) computational capture.
 */

export type SceneMode = 'night' | 'hdr' | null;

export interface SceneAnalysis {
  meanLuma: number;
  shadowRatio: number;
  highlightRatio: number;
  contrast: number;
  mode: SceneMode;
  confidence: number;
}

const EMPTY_SCENE: SceneAnalysis = {
  meanLuma: 0,
  shadowRatio: 0,
  highlightRatio: 0,
  contrast: 0,
  mode: null,
  confidence: 0,
};

export function analyzeScene(
  data: Uint8ClampedArray,
  width: number,
  height: number
): SceneAnalysis {
  const total = width * height;
  if (!total) return EMPTY_SCENE;
  const hist = new Uint32Array(64);
  const step = Math.max(1, Math.floor(total / 8000));
  let samples = 0;
  let sum = 0;
  for (let px = 0; px < total; px += step) {
    const p = px * 4;
    const l = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
    hist[l >> 2]++;
    sum += l;
    samples++;
  }
  if (!samples) return EMPTY_SCENE;

  const meanLuma = sum / samples;
  let acc = 0;
  let p5 = 0;
  let p95 = 255;
  let found5 = false;
  for (let b = 0; b < 64; b++) {
    acc += hist[b];
    if (!found5 && acc >= samples * 0.05) {
      p5 = b * 4;
      found5 = true;
    }
    if (acc >= samples * 0.95) {
      p95 = b * 4 + 3;
      break;
    }
  }
  let hiCount = 0;
  for (let b = 60; b < 64; b++) hiCount += hist[b];
  let loCount = 0;
  for (let b = 0; b <= 7; b++) loCount += hist[b];
  const highlightRatio = hiCount / samples;
  const shadowRatio = loCount / samples;
  const contrast = p95 - p5;

  let mode: SceneMode = null;
  let confidence = 0;
  if (meanLuma < 64 && highlightRatio < 0.02) {
    mode = 'night';
    confidence = Math.min(1, (64 - meanLuma) / 40);
  } else if (highlightRatio > 0.035 && shadowRatio > 0.1) {
    mode = 'hdr';
    confidence = Math.min(1, (highlightRatio - 0.02) * 12 + (shadowRatio - 0.08) * 2);
  } else if (contrast > 190 && highlightRatio > 0.015) {
    mode = 'hdr';
    confidence = Math.min(1, (contrast - 170) / 60);
  }

  return {
    meanLuma: Math.round(meanLuma),
    shadowRatio,
    highlightRatio,
    contrast,
    mode,
    confidence,
  };
}

// ---------------------------------------------------------------------------
// AI Scene Intelligence — multi-class scene understanding
// ---------------------------------------------------------------------------

export type SceneKind =
  | 'person'
  | 'food'
  | 'architecture'
  | 'animal'
  | 'landscape'
  | 'night'
  | 'general';

export interface SceneInsight {
  kind: SceneKind;
  label: string;
  confidence: number;
  mode: SceneMode;
  meanLuma: number;
  shadowRatio: number;
  highlightRatio: number;
  contrast: number;
  tips: string[];
}

const SCENE_LABELS: Record<SceneKind, string> = {
  person: 'Person',
  food: 'Food',
  architecture: 'Architecture',
  animal: 'Animal',
  landscape: 'Landscape',
  night: 'Night',
  general: 'Scene',
};

const SCENE_TIPS: Record<SceneKind, string[]> = {
  person: ['Portrait engine keeps skin tones natural', 'Place eyes on the upper third line'],
  food: ['Warm 4800 K balance makes food appetizing', 'Shoot from 45° for depth'],
  architecture: ['Focus stack for edge-to-edge sharpness', 'Keep verticals straight · enable level'],
  animal: ['Motion intelligence picks the sharpest frame', 'Get low to eye level'],
  landscape: ['Intelligent HDR recovers sky and shadows', 'Level the horizon'],
  night: ['Night fusion stacks 6 frames to cut noise', 'Brace the phone or use a timer'],
  general: ['Smart capture is ready for any scene', 'Try rule-of-thirds placement'],
};

/** Multi-class scene classification from colour, skin, sky and edge statistics. */
export function analyzeSceneInsight(
  data: Uint8ClampedArray,
  width: number,
  height: number
): SceneInsight {
  const total = width * height;
  if (!total) {
    return {
      kind: 'general',
      label: 'Scene',
      confidence: 0,
      mode: null,
      meanLuma: 0,
      shadowRatio: 0,
      highlightRatio: 0,
      contrast: 0,
      tips: SCENE_TIPS.general,
    };
  }
  const hist = new Uint32Array(64);
  const step = Math.max(1, Math.floor(total / 8000));
  let samples = 0;
  let sumLuma = 0;
  let skin = 0;
  let green = 0;
  let warm = 0;
  let lowSat = 0;
  let blueTop = 0;
  let brown = 0;
  for (let px = 0; px < total; px += step) {
    const p = px * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const l = (77 * r + 150 * g + 29 * b) >> 8;
    hist[l >> 2]++;
    sumLuma += l;
    samples++;

    const mx = r > g ? (r > b ? r : b) : g > b ? g : b;
    const mn = r < g ? (r < b ? r : b) : g < b ? g : b;
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    if (sat < 0.18) lowSat++;
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15 && r - mn > 18) skin++;
    if (g > 50 && g > r * 1.08 && g > b * 1.04) green++;
    if (r > 120 && r > b * 1.22 && sat > 0.28) warm++;
    if (g > 60 && r > g * 1.05 && r < g * 1.45 && b < g * 0.82 && sat > 0.2) brown++;
    const y = Math.floor(px / width);
    if (y < height * 0.5 && b > 100 && b > r * 1.08 && b > g * 0.96) blueTop++;
  }
  if (!samples) {
    return {
      kind: 'general',
      label: 'Scene',
      confidence: 0,
      mode: null,
      meanLuma: 0,
      shadowRatio: 0,
      highlightRatio: 0,
      contrast: 0,
      tips: SCENE_TIPS.general,
    };
  }

  const meanLuma = sumLuma / samples;
  let acc = 0;
  let p5 = 0;
  let p95 = 255;
  let found5 = false;
  for (let b = 0; b < 64; b++) {
    acc += hist[b];
    if (!found5 && acc >= samples * 0.05) {
      p5 = b * 4;
      found5 = true;
    }
    if (acc >= samples * 0.95) {
      p95 = b * 4 + 3;
      break;
    }
  }
  let hiCount = 0;
  for (let b = 60; b < 64; b++) hiCount += hist[b];
  let loCount = 0;
  for (let b = 0; b <= 7; b++) loCount += hist[b];
  const highlightRatio = hiCount / samples;
  const shadowRatio = loCount / samples;
  const contrast = p95 - p5;

  let mode: SceneMode = null;
  let modeConfidence = 0;
  if (meanLuma < 64 && highlightRatio < 0.02) {
    mode = 'night';
    modeConfidence = Math.min(1, (64 - meanLuma) / 40);
  } else if (highlightRatio > 0.035 && shadowRatio > 0.1) {
    mode = 'hdr';
    modeConfidence = Math.min(1, (highlightRatio - 0.02) * 12 + (shadowRatio - 0.08) * 2);
  } else if (contrast > 190 && highlightRatio > 0.015) {
    mode = 'hdr';
    modeConfidence = Math.min(1, (contrast - 170) / 60);
  }

  // Edge density on a coarse lattice (vertical edges vs horizontal edges)
  let vEdge = 0;
  let hEdge = 0;
  let edgeSamples = 0;
  const stride = Math.max(2, Math.floor(Math.sqrt(total) / 48));
  for (let y = stride; y < height - stride; y += stride * 2) {
    for (let x = stride; x < width - stride; x += stride * 2) {
      const i = (y * width + x) * 4;
      const ir = (y * width + x + stride) * 4;
      const id = ((y + stride) * width + x) * 4;
      const l0 = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
      const lr = (77 * data[ir] + 150 * data[ir + 1] + 29 * data[ir + 2]) >> 8;
      const ld = (77 * data[id] + 150 * data[id + 1] + 29 * data[id + 2]) >> 8;
      vEdge += Math.abs(lr - l0);
      hEdge += Math.abs(ld - l0);
      edgeSamples++;
    }
  }
  const edgeDensity = edgeSamples ? (vEdge + hEdge) / edgeSamples : 0;
  const vShare = vEdge + hEdge > 0 ? vEdge / (vEdge + hEdge) : 0.5;

  const skinRatio = skin / samples;
  const greenRatio = green / samples;
  const warmRatio = warm / samples;
  const brownRatio = brown / samples;
  const lowSatRatio = lowSat / samples;
  const blueTopRatio = blueTop / samples;

  let kind: SceneKind = 'general';
  let confidence = 0.42;

  if (meanLuma < 62 && highlightRatio < 0.03) {
    kind = 'night';
    confidence = 0.62 + modeConfidence * 0.3;
  } else if (skinRatio > 0.06) {
    kind = 'person';
    confidence = 0.55 + Math.min(0.4, (skinRatio - 0.06) * 5);
  } else if (warmRatio > 0.14 && greenRatio < 0.12) {
    kind = 'food';
    confidence = 0.55 + Math.min(0.35, (warmRatio - 0.14) * 3);
  } else if (
    (lowSatRatio > 0.46 && edgeDensity > 12 && vShare > 0.44) ||
    (lowSatRatio > 0.55 && edgeDensity > 9)
  ) {
    kind = 'architecture';
    confidence = 0.52 + Math.min(0.38, (edgeDensity - 9) / 32);
  } else if (greenRatio > 0.16 || (blueTopRatio > 0.12 && greenRatio > 0.05)) {
    kind = 'landscape';
    confidence = 0.55 + Math.min(0.35, Math.max(greenRatio, blueTopRatio) * 1.4);
  } else if (brownRatio > 0.16 && edgeDensity > 10) {
    kind = 'animal';
    confidence = 0.48 + Math.min(0.3, (brownRatio - 0.16) * 2);
  }

  const tips = SCENE_TIPS[kind];
  return {
    kind,
    label: SCENE_LABELS[kind],
    confidence: Math.max(0.35, Math.min(0.97, confidence)),
    mode,
    meanLuma: Math.round(meanLuma),
    shadowRatio,
    highlightRatio,
    contrast,
    tips,
  };
}

// ---------------------------------------------------------------------------
// Real-time Composition Coach
// ---------------------------------------------------------------------------

export interface CoachInfo {
  subjectX: number;
  subjectY: number;
  targetX: number;
  targetY: number;
  tip: string;
  exposureHint: string | null;
  score: number;
}

const THIRD_POINTS: Array<[number, number]> = [
  [1 / 3, 1 / 3],
  [2 / 3, 1 / 3],
  [1 / 3, 2 / 3],
  [2 / 3, 2 / 3],
];

/** Live framing coach: locates the salient subject and suggests rule-of-thirds placement. */
export function analyzeCompositionLive(
  data: Uint8ClampedArray,
  width: number,
  height: number
): CoachInfo {
  const cols = 32;
  const rows = 24;
  const cellW = width / cols;
  const cellH = height / rows;
  const luma = new Float32Array(cols * rows);
  const skin = new Float32Array(cols * rows);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const sx = Math.min(width - 1, Math.floor((gx + 0.5) * cellW));
      const sy = Math.min(height - 1, Math.floor((gy + 0.5) * cellH));
      const p = (sy * width + sx) * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      luma[gy * cols + gx] = (77 * r + 150 * g + 29 * b) >> 8;
      if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) {
        skin[gy * cols + gx] = 1;
      }
    }
  }
  // Saliency proxy: local gradient energy + warm/skin weight, boosted toward center
  let wSum = 0;
  let wX = 0;
  let wY = 0;
  let totalLuma = 0;
  for (let gy = 1; gy < rows - 1; gy++) {
    for (let gx = 1; gx < cols - 1; gx++) {
      const i = gy * cols + gx;
      const gxv = Math.abs(luma[i + 1] - luma[i - 1]);
      const gyv = Math.abs(luma[i + cols] - luma[i - cols]);
      const nx = (gx + 0.5) / cols - 0.5;
      const ny = (gy + 0.5) / rows - 0.5;
      const center = 1 - Math.min(1, Math.hypot(nx, ny) * 1.5);
      const sal = (gxv + gyv + 6) * (0.35 + center * 0.9) + skin[i] * 80;
      wSum += sal;
      wX += sal * ((gx + 0.5) / cols);
      wY += sal * ((gy + 0.5) / rows);
      totalLuma += luma[i];
    }
  }
  const subjectX = wSum > 0 ? Math.max(0.08, Math.min(0.92, wX / wSum)) : 0.5;
  const subjectY = wSum > 0 ? Math.max(0.08, Math.min(0.92, wY / wSum)) : 0.5;

  let best: [number, number] = THIRD_POINTS[0];
  let bestD = Infinity;
  for (const pt of THIRD_POINTS) {
    const d = Math.hypot(pt[0] - subjectX, pt[1] - subjectY);
    if (d < bestD) {
      bestD = d;
      best = pt;
    }
  }
  const [tx, ty] = best;
  const off = Math.hypot(subjectX - tx, subjectY - ty);
  const centerDist = Math.hypot(subjectX - 0.5, subjectY - 0.5);

  let tip: string;
  let score: number;
  if (off < 0.075) {
    tip = 'Framing is balanced · hold';
    score = 92;
  } else if (centerDist < 0.065) {
    tip = 'Subject is dead-center · try stepping left or right';
    score = 68;
  } else {
    const side = subjectX < tx ? 'right' : 'left';
    const vert = subjectY < ty ? 'down' : 'up';
    tip = `Subject near ${subjectX < 0.5 ? 'left' : 'right'} · pan ${side}`;
    if (Math.abs(subjectY - ty) > 0.12) tip += ` and tilt ${vert}`;
    score = Math.max(35, Math.round(92 - off * 120));
  }

  let exposureHint: string | null = null;
  const avgLuma = totalLuma / Math.max(1, (rows - 2) * (cols - 2));
  if (avgLuma < 58) exposureHint = 'Low light · raise EV or use Night';
  else if (avgLuma > 188) exposureHint = 'Bright scene · lower EV to protect highlights';

  return { subjectX, subjectY, targetX: tx, targetY: ty, tip, exposureHint, score };
}

// ---------------------------------------------------------------------------
// Motion Intelligence helpers
// ---------------------------------------------------------------------------

export function sampleLumaGrid(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cols = 32,
  rows = 24
): Uint8Array {
  const grid = new Uint8Array(cols * rows);
  const cellW = width / cols;
  const cellH = height / rows;
  for (let gy = 0; gy < rows; gy++) {
    const sy = Math.min(height - 1, Math.floor((gy + 0.5) * cellH));
    for (let gx = 0; gx < cols; gx++) {
      const sx = Math.min(width - 1, Math.floor((gx + 0.5) * cellW));
      const p = (sy * width + sx) * 4;
      grid[gy * cols + gx] = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
    }
  }
  return grid;
}

/** Frame-to-frame motion energy 0..100 from two luma grids. */
export function motionScore(prev: Uint8Array, cur: Uint8Array): number {
  if (!prev || prev.length !== cur.length || !cur.length) return 0;
  let sum = 0;
  for (let i = 0; i < cur.length; i++) sum += Math.abs(cur[i] - prev[i]);
  const mean = sum / cur.length;
  return Math.min(100, Math.round(mean * 5));
}

/** Fast shutter recommendation in seconds for a motion score (auto mode). */
export function recommendedShutter(score: number): number {
  if (score < 10) return 1 / 60;
  if (score < 24) return 1 / 250;
  if (score < 48) return 1 / 500;
  return 1 / 1000;
}
