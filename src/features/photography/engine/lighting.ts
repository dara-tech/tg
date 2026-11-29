/**
 * AI Smart Photography Engine - Lighting & Exposure System
 * Real-time luminance histogram metering, Adaptive Smart HDR,
 * Studio Portrait Lighting, and Canvas Tone Mapping.
 */

export type LightingMode = 'off' | 'auto' | 'studio' | 'golden' | 'night';

export interface LightingPreset {
  id: LightingMode;
  name: string;
  khmerName: string;
  badge: string;
  description: string;
  getCssFilter: (intensity: number, ambientLux: number) => string;
}

export const LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'off',
    name: 'Raw Natural',
    khmerName: 'ធម្មជាតិ',
    badge: 'RAW',
    description: 'Unprocessed direct optical sensor feed',
    getCssFilter: () => 'none',
  },
  {
    id: 'auto',
    name: 'Smart HDR',
    khmerName: 'ពន្លឺស្វ័យប្រវត្តិ',
    badge: 'AI HDR',
    description: 'Intelligently lifts dark shadows while protecting highlights and reflections',
    getCssFilter: (intensity, ambientLux) => {
      // Natural exposure curve: Only lift if scene is genuinely low-light (< 0.38)
      // In normal/well-lit scenes, preserve 100% natural colors and prevent highlight reflection glare!
      if (ambientLux >= 0.38) {
        return 'none';
      }
      const shadowLift = 1 + Math.min(0.20, (0.38 - ambientLux) * 0.8 * intensity);
      const contrast = 1 + Math.min(0.05, (0.38 - ambientLux) * 0.2 * intensity);
      return `brightness(${shadowLift.toFixed(2)}) contrast(${contrast.toFixed(2)})`;
    },
  },
  {
    id: 'studio',
    name: 'Studio Light',
    khmerName: 'ស្ទូឌីយោ Softbox',
    badge: 'STUDIO',
    description: 'Flattering soft-diffused portrait lighting with warm skin glow',
    getCssFilter: (intensity) => {
      const brightness = 1.15 + 0.15 * intensity;
      const contrast = 1.08 + 0.06 * intensity;
      const saturate = 1.12 + 0.1 * intensity;
      return `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)}) sepia(0.06)`;
    },
  },
  {
    id: 'golden',
    name: 'Golden Hour',
    khmerName: 'ពន្លឺពណ៌មាស',
    badge: 'GOLDEN',
    description: 'Radiant sunset glow with warm cinematic amber tones',
    getCssFilter: (intensity) => {
      const brightness = 1.12 + 0.12 * intensity;
      const contrast = 1.1 + 0.08 * intensity;
      const saturate = 1.25 + 0.15 * intensity;
      return `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)}) sepia(0.22) hue-rotate(-6deg)`;
    },
  },
  {
    id: 'night',
    name: 'Night Sight',
    khmerName: 'ថតពេលយប់',
    badge: 'NIGHT',
    description: 'Maximum low-light exposure amplification for dark scenes',
    getCssFilter: (intensity) => {
      const brightness = 1.35 + 0.35 * intensity;
      const contrast = 1.18 + 0.1 * intensity;
      const saturate = 1.15;
      return `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)})`;
    },
  },
];

export interface LuminanceAnalysis {
  lux: number;            // 0.0 (pitch black) to 1.0 (pure white)
  isLowLight: boolean;    // true if lux < 0.36
  evOffset: number;       // recommended EV boost, e.g. +0.4 to +1.6
  histogram: number[];    // 16-bin luminance distribution
}

// Reusable micro canvas for real-time < 1ms luminance sampling
let sampleCanvas: HTMLCanvasElement | null = null;
let sampleCtx: CanvasRenderingContext2D | null = null;

/**
 * Rapidly measures the average luminance and shadow clipping of a video/image frame
 */
export function analyzeFrameLuminance(
  source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement
): LuminanceAnalysis {
  if (typeof document === 'undefined') {
    return { lux: 0.5, isLowLight: false, evOffset: 0, histogram: [] };
  }

  if (!sampleCanvas) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 64;
    sampleCanvas.height = 48;
    sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  if (!sampleCtx) {
    return { lux: 0.5, isLowLight: false, evOffset: 0, histogram: [] };
  }

  try {
    sampleCtx.drawImage(source, 0, 0, 64, 48);
    const imgData = sampleCtx.getImageData(0, 0, 64, 48);
    const data = imgData.data;
    const len = data.length;

    let totalLum = 0;
    const bins = new Array(16).fill(0);
    const pixelCount = len / 4;

    for (let i = 0; i < len; i += 4) {
      // ITU-R BT.601 standard luma formula
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      totalLum += luma;
      const binIdx = Math.min(15, Math.floor((luma / 256) * 16));
      bins[binIdx]++;
    }

    const avgLuma = totalLum / pixelCount / 255;
    const isLowLight = avgLuma < 0.36;

    // Calculate recommended EV boost
    let evOffset = 0;
    if (avgLuma < 0.15) {
      evOffset = 1.6;
    } else if (avgLuma < 0.28) {
      evOffset = 1.2;
    } else if (avgLuma < 0.36) {
      evOffset = 0.7;
    } else if (avgLuma < 0.45) {
      evOffset = 0.3;
    }

    return {
      lux: Number(avgLuma.toFixed(3)),
      isLowLight,
      evOffset,
      histogram: bins.map((b) => b / pixelCount),
    };
  } catch {
    return { lux: 0.5, isLowLight: false, evOffset: 0, histogram: [] };
  }
}

/**
 * High-precision canvas tone-mapping: enhances shadows and colors for high-res output
 */
export function applyLightingToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mode: LightingMode,
  intensity: number = 1.0,
  ambientLux: number = 0.5
) {
  if (mode === 'off' || intensity <= 0) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const len = data.length;

  // Precompute Lookup Table (LUT) for 256 luminance values for blazing speed
  const lutR = new Uint8Array(256);
  const lutG = new Uint8Array(256);
  const lutB = new Uint8Array(256);

  // Gamma curve: lifts shadows without blowing out pure highlights
  let gamma = 1.0;
  let gain = 1.0;
  let colorTempR = 1.0;
  let colorTempG = 1.0;
  let colorTempB = 1.0;

  switch (mode) {
    case 'auto':
      // Adaptive Smart HDR: only lifts dark shadows, 100% preserves original color fidelity
      gamma = ambientLux < 0.35 ? 0.78 - (0.35 - ambientLux) * 0.3 * intensity : 0.90;
      gain = 1.04 + 0.08 * intensity;
      colorTempR = 1.0;
      colorTempG = 1.0;
      colorTempB = 1.0;
      break;

    case 'studio':
      // Softbox Portrait Lighting
      gamma = 0.78;
      gain = 1.15 * intensity;
      colorTempR = 1.06;
      colorTempG = 1.02;
      colorTempB = 0.96;
      break;

    case 'golden':
      // Sunset Golden Amber
      gamma = 0.84;
      gain = 1.12 * intensity;
      colorTempR = 1.18;
      colorTempG = 1.04;
      colorTempB = 0.82;
      break;

    case 'night':
      // Night Sight Aggressive Boost
      gamma = 0.58;
      gain = 1.35 * intensity;
      colorTempR = 1.02;
      colorTempG = 1.02;
      colorTempB = 1.02;
      break;
  }

  // Populate LUT with highlight protection knee
  for (let i = 0; i < 256; i++) {
    const normalized = i / 255;
    // Power law tone curve (shadow lift)
    const lifted = Math.pow(normalized, gamma) * gain;
    // Soft knee compression near 1.0
    const compressed = lifted / (1 + (lifted - normalized) * 0.25);

    lutR[i] = Math.min(255, Math.max(0, Math.round(compressed * 255 * colorTempR)));
    lutG[i] = Math.min(255, Math.max(0, Math.round(compressed * 255 * colorTempG)));
    lutB[i] = Math.min(255, Math.max(0, Math.round(compressed * 255 * colorTempB)));
  }

  // Apply LUT to all pixels in single pass
  for (let i = 0; i < len; i += 4) {
    data[i] = lutR[data[i]];
    data[i + 1] = lutG[data[i + 1]];
    data[i + 2] = lutB[data[i + 2]];
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Toggles the real device hardware torch (rear camera flash)
 */
export async function setDeviceTorch(
  stream: MediaStream | null,
  enabled: boolean
): Promise<boolean> {
  if (!stream) return false;

  const track = stream.getVideoTracks()[0];
  if (!track) return false;

  try {
    const capabilities = (track.getCapabilities && track.getCapabilities()) as any;
    if (capabilities && capabilities.torch) {
      await track.applyConstraints({
        advanced: [{ torch: enabled } as any],
      });
      return true;
    }
  } catch (err) {
    console.warn('Hardware torch constraint not supported:', err);
  }

  return false;
}
