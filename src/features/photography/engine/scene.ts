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
