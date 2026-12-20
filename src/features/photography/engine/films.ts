export type FilmSimId =
  | 'provia'
  | 'velvia'
  | 'astia'
  | 'classic-chrome'
  | 'classic-neg'
  | 'acros';

export interface FilmSim {
  id: FilmSimId;
  name: string;
  short: string;
  dot: string;
  description: string;
  contrast: number;
  saturation: number;
  blackLift: number;
  mono?: boolean;
  grainBoost?: number;
  channel: [number, number, number];
  /** additive tint in 0..1 luminance space, multiplied by 255 when applied */
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
}

export const FILM_SIMS: FilmSim[] = [
  {
    id: 'provia',
    name: 'Provia',
    short: 'PROVIA',
    dot: '#3B82F6',
    description: 'Standard · true-to-life color',
    contrast: 1.02,
    saturation: 1.06,
    blackLift: 0,
    channel: [1, 1, 1],
    shadowTint: [0, 0, 0],
    highlightTint: [0, 0, 0],
  },
  {
    id: 'velvia',
    name: 'Velvia',
    short: 'VELVIA',
    dot: '#22C55E',
    description: 'Vivid · deep greens and punchy reds',
    contrast: 1.18,
    saturation: 1.42,
    blackLift: 0,
    channel: [1.02, 1.0, 0.98],
    shadowTint: [-0.008, 0.0, 0.02],
    highlightTint: [0.02, 0.008, -0.012],
  },
  {
    id: 'astia',
    name: 'Astia',
    short: 'ASTIA',
    dot: '#F59E0B',
    description: 'Soft · gentle contrast, warm skin tones',
    contrast: 0.95,
    saturation: 1.12,
    blackLift: 0.015,
    channel: [1.015, 1.0, 0.99],
    shadowTint: [0.004, 0.006, 0.01],
    highlightTint: [0.03, 0.014, -0.018],
  },
  {
    id: 'classic-chrome',
    name: 'Classic Chrome',
    short: 'CHROME',
    dot: '#FF453A',
    description: 'Muted · documentary tones, teal shadows',
    contrast: 1.08,
    saturation: 0.76,
    blackLift: 0.02,
    channel: [1.03, 1.0, 0.965],
    shadowTint: [-0.008, 0.01, 0.03],
    highlightTint: [0.03, 0.014, -0.014],
  },
  {
    id: 'classic-neg',
    name: 'Classic Neg',
    short: 'NEG',
    dot: '#14B8A6',
    description: 'Vintage · high contrast, amber highlights',
    contrast: 1.2,
    saturation: 0.92,
    blackLift: 0.04,
    channel: [1.04, 0.99, 0.95],
    shadowTint: [0.0, 0.014, 0.038],
    highlightTint: [0.04, 0.02, -0.028],
  },
  {
    id: 'acros',
    name: 'Acros',
    short: 'ACROS',
    dot: '#A1A1AA',
    description: 'Monochrome · fine tonality, rich blacks',
    contrast: 1.16,
    saturation: 0,
    blackLift: 0.012,
    mono: true,
    grainBoost: 1.35,
    channel: [1.015, 1.0, 0.985],
    shadowTint: [0, 0, 0],
    highlightTint: [0, 0, 0],
  },
];

export const FILM_ASPECTS: Array<{ label: string; value: number }> = [
  { label: '4:3', value: 4 / 3 },
  { label: '1:1', value: 1 },
  { label: '16:9', value: 16 / 9 },
];

export type GridStyle = 'off' | 'thirds' | 'golden' | 'center' | 'diagonal';

export const GRID_STYLES: Array<{ id: GridStyle; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'thirds', label: 'Thirds' },
  { id: 'golden', label: 'Golden' },
  { id: 'center', label: 'Center' },
  { id: 'diagonal', label: 'Diagonal' },
];

export interface FilmLook {
  sim: FilmSimId;
  /** exposure compensation in stops, -2..+2 */
  ev: number;
  /** film grain 0..100 */
  grain: number;
  /** shadow tone, -2..+2 */
  shadow: number;
  /** highlight tone, -2..+2 */
  highlight: number;
  /** white balance shift -4..+4 (positive = warmer / red) */
  wbShift: number;
  /** color saturation offset -2..+2 */
  color: number;
  /** midtone contrast -2..+2 */
  clarity: number;
  /** output detail sharpening 0..100 */
  detail: number;
  /** capture aspect ratio */
  aspect: number;
  /** horizon level overlay */
  level: boolean;
  /** self timer seconds */
  timer: 0 | 3 | 10;
  /** capture 3 film-sim variants in one press */
  bracket: boolean;
  /** film roll counter mode */
  roll: boolean;
  /** highlight clipping zebra stripes (preview only) */
  zebra: boolean;
  /** focus peaking edge overlay (preview only) */
  peaking: boolean;
  /** computational HDR exposure fusion on capture */
  hdr: boolean;
  /** multi-frame night noise reduction on capture */
  night: boolean;
  /** auto scene intelligence picks Night or HDR per frame when neither is forced */
  smart: boolean;
  /** viewfinder grid style */
  grid: GridStyle;

  // ---- CAMERA OS: professional ----
  /** ProRAW: bypass grading and save the ungraded frame as lossless PNG */
  raw: boolean;
  /** LOG: flat, low-contrast wide-latitude capture profile */
  log: boolean;
  /** live cinematic color science profile layered over the film sim */
  cine: CineProfileId;
  /** manual ISO (0 = auto), 100..3200 */
  iso: number;
  /** manual shutter seconds (0 = auto); also drives computational long exposure duration */
  shutter: number;
  /** manual white balance in Kelvin (0 = auto), 2500..9500 */
  kelvin: number;
  /** false colour exposure visualisation overlay (preview only) */
  falseColor: boolean;
  /** focus stacking: fuse sharpest regions across focus bracket */
  focusStack: boolean;

  // ---- CAMERA OS: computational + AI ----
  /** computational long exposure from a frame burst */
  longExposure: boolean;
  /** long exposure blend: smooth = silky motion, trails = light painting */
  leMode: 'smooth' | 'trails';
  /** AI Portrait Engine: subject segmentation + natural background bokeh */
  portrait: boolean;
  /** background bokeh strength 0..100 */
  bokehStrength: number;
  /** AI Beauty Engine: skin smoothing + tone enhancement */
  beauty: boolean;
  /** beauty skin smoothing strength 0..100 */
  beautyStrength: number;
  /** beauty tone/glow enhancement 0..100 */
  beautyTone: number;
  /** beauty texture retention 0..100 (0 = full smooth base, 100 = keep skin detail) */
  beautyTexture: number;
  /** under-eye brightening 0..100 */
  beautyUnderEye: number;
  /** smile-line softening 0..100 */
  beautySmile: number;
  /** eye brilliance 0..100 */
  beautyEyes: number;
  /** teeth whitening 0..100 */
  beautyTeeth: number;
  /** reflection removal for glass */
  reflection: boolean;
  /** reflection removal strength 0..100 */
  reflectionStrength: number;
  /** super resolution 2× reconstruction on capture */
  superRes: boolean;
  /** Perfect Moment Detection: burst and keep the best frame */
  burst: boolean;
  /** Motion Intelligence: pick the sharpest frame from a quick burst */
  motion: boolean;
  /** Real-time Composition Coach overlay */
  coach: boolean;

  // ---- Highlight protection ----
  /** auto highlight guard: pulls sensor exposure at capture when bright lights start clipping */
  htpGuard: boolean;
  /** filmic highlight roll-off strength 0..100 (soft shoulder, hue-preserving) */
  htpRolloff: number;
  /** HDR bracket uses −2 / 0 / +2 EV instead of −1 / 0 / +1 EV */
  htpBracket: boolean;
  /** chroma-safe saturation: bright colours compress toward luma instead of clipping */
  htpChroma: boolean;
}

export type CineProfileId =
  | 'none'
  | 'teal-orange'
  | 'bleach-bypass'
  | 'warm-cinema'
  | 'cool-noir'
  | 'emerald';

export interface CineProfile {
  id: CineProfileId;
  name: string;
  short: string;
  description: string;
  contrastMul: number;
  saturationMul: number;
  blackLift: number;
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
}

/** Live Color Science — cinematic grading profiles previewed before capture. */
export const CINE_PROFILES: CineProfile[] = [
  {
    id: 'none',
    name: 'None',
    short: 'OFF',
    description: 'Film simulation only',
    contrastMul: 1,
    saturationMul: 1,
    blackLift: 0,
    shadowTint: [0, 0, 0],
    highlightTint: [0, 0, 0],
  },
  {
    id: 'teal-orange',
    name: 'Teal & Orange',
    short: 'T&O',
    description: 'Blockbuster · teal shadows, warm skin',
    contrastMul: 1.06,
    saturationMul: 1.05,
    blackLift: 0.01,
    shadowTint: [-0.02, 0.012, 0.032],
    highlightTint: [0.038, 0.014, -0.03],
  },
  {
    id: 'bleach-bypass',
    name: 'Bleach Bypass',
    short: 'BYPASS',
    description: 'Steel contrast, desaturated',
    contrastMul: 1.16,
    saturationMul: 0.62,
    blackLift: 0,
    shadowTint: [-0.004, 0, 0.008],
    highlightTint: [0.01, 0.008, 0.004],
  },
  {
    id: 'warm-cinema',
    name: 'Warm Cinema',
    short: 'WARM',
    description: 'Golden-hour filmic warmth',
    contrastMul: 1.04,
    saturationMul: 1.02,
    blackLift: 0.02,
    shadowTint: [0.012, 0.004, -0.004],
    highlightTint: [0.04, 0.02, -0.024],
  },
  {
    id: 'cool-noir',
    name: 'Cool Noir',
    short: 'NOIR',
    description: 'Cold shadows, muted palette',
    contrastMul: 1.08,
    saturationMul: 0.72,
    blackLift: 0.015,
    shadowTint: [-0.022, -0.006, 0.028],
    highlightTint: [-0.01, 0, 0.012],
  },
  {
    id: 'emerald',
    name: 'Emerald',
    short: 'EMR',
    description: 'Lush greens, rich contrast',
    contrastMul: 1.05,
    saturationMul: 1.08,
    blackLift: 0,
    shadowTint: [-0.014, 0.018, 0.006],
    highlightTint: [0.004, 0.02, -0.008],
  },
];

export function getCineProfile(id: CineProfileId): CineProfile {
  return CINE_PROFILES.find((p) => p.id === id) ?? CINE_PROFILES[0];
}

export const DEFAULT_FILM_LOOK: FilmLook = {
  sim: 'classic-chrome',
  ev: 0,
  grain: 0,
  shadow: 0,
  highlight: 0,
  wbShift: 0,
  color: 0,
  clarity: 0,
  detail: 40,
  aspect: 4 / 3,
  level: false,
  timer: 0,
  bracket: false,
  roll: false,
  zebra: false,
  peaking: false,
  hdr: false,
  night: false,
  smart: true,
  grid: 'thirds',
  raw: false,
  log: false,
  cine: 'none',
  iso: 0,
  shutter: 0,
  kelvin: 0,
  falseColor: false,
  focusStack: false,
  longExposure: false,
  leMode: 'smooth',
  portrait: false,
  bokehStrength: 65,
  beauty: false,
  beautyStrength: 60,
  beautyTone: 45,
  beautyTexture: 60,
  beautyUnderEye: 35,
  beautySmile: 30,
  beautyEyes: 25,
  beautyTeeth: 15,
  reflection: false,
  reflectionStrength: 70,
  superRes: false,
  burst: false,
  motion: false,
  coach: false,
  htpGuard: true,
  htpRolloff: 70,
  htpBracket: true,
  htpChroma: true,
};

/** Stops shift produced by simulated manual exposure (clamped to ±2 stops). */
export function manualExposureStops(iso: number, shutter: number): number {
  const isoStops = iso > 0 ? Math.log2(iso / 100) : 0;
  const shutterFactor = shutter > 0 ? Math.max(0.25, Math.min(4, 60 * shutter)) : 1;
  const shutterStops = Math.log2(shutterFactor);
  const total = isoStops + shutterStops;
  return Math.max(-2, Math.min(2, total));
}

export interface CompiledFilm {
  lutR: Uint8Array;
  lutG: Uint8Array;
  lutB: Uint8Array;
  saturation: number;
  mono: boolean;
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  grainAmp: number;
  grainBoost: number;
  chromaSafe: boolean;
}

/** Soft-shoulder highlight compression applied after the tone curve. */
const SHOULDER_START = 0.86;
const SHOULDER_CEIL = 0.985;
const SHOULDER_KNEE = 0.11;

/** Output ceiling (0..255) for chroma-safe gamut compression. */
const CHROMA_CEIL = SHOULDER_CEIL * 255;

export function getFilmSim(id: FilmSimId): FilmSim {
  return FILM_SIMS.find((s) => s.id === id) ?? FILM_SIMS[0];
}

export function compileFilm(look: FilmLook): CompiledFilm {
  const sim = getFilmSim(look.sim);
  const cine = getCineProfile(look.cine);
  const gain = Math.pow(2, look.ev + manualExposureStops(look.iso, look.shutter));
  const wb = look.wbShift / 4;
  const kelvinShift = look.kelvin > 0 ? (look.kelvin - 6500) / 6500 : 0;
  const warmR = Math.max(0.6, Math.min(1.6, (1 + wb * 0.16) * (1 + kelvinShift * 0.35)));
  const warmB = Math.max(0.6, Math.min(1.6, (1 - wb * 0.16) * (1 - kelvinShift * 0.35)));

  // RAW bypasses the simulation entirely; LOG flattens contrast and saturation
  const useNeutral = look.raw || look.log;
  const baseContrast = look.raw ? 0.92 : look.log ? 0.6 : sim.contrast;
  const baseSaturation = look.raw ? 1 : look.log ? 0.62 : sim.saturation;
  const baseBlackLift = look.raw ? 0.01 : look.log ? 0.085 : sim.blackLift;
  const baseChannel: [number, number, number] = useNeutral ? [1, 1, 1] : sim.channel;

  const contrast = Math.max(
    0.55,
    (baseContrast + (look.raw ? 0 : look.clarity * 0.08)) * cine.contrastMul
  );
  const shadowAmt = look.shadow * 0.11;
  const highlightAmt = look.highlight * 0.11;
  const rolloff = look.raw ? 0 : Math.max(0, Math.min(1, look.htpRolloff / 100));
  const chromaSafe = !look.raw && look.htpChroma;
  const highlightTintScale = 1 - 0.5 * rolloff;
  const blackLift = Math.max(0, Math.min(0.25, baseBlackLift + (useNeutral ? 0 : cine.blackLift)));
  const shadowTint: [number, number, number] = useNeutral
    ? [0, 0, 0]
    : [
        sim.shadowTint[0] + cine.shadowTint[0],
        sim.shadowTint[1] + cine.shadowTint[1],
        sim.shadowTint[2] + cine.shadowTint[2],
      ];
  const highlightTint: [number, number, number] = useNeutral
    ? [0, 0, 0]
    : [
        (sim.highlightTint[0] + cine.highlightTint[0]) * highlightTintScale,
        (sim.highlightTint[1] + cine.highlightTint[1]) * highlightTintScale,
        (sim.highlightTint[2] + cine.highlightTint[2]) * highlightTintScale,
      ];

  const build = (channelGain: number): Uint8Array => {
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      let x = (i / 255) * gain * channelGain;
      const over = x > 1;
      const xc = Math.min(1, x);
      let y =
        xc < 0.5
          ? 0.5 * Math.pow(2 * xc, contrast)
          : 1 - 0.5 * Math.pow(2 * (1 - xc), contrast);
      if (over) y = 1 + (x - 1) * 0.15;
      y += shadowAmt * Math.pow(1 - xc, 3);
      y += highlightAmt * Math.pow(xc, 3);
      if (rolloff > 0 && y > SHOULDER_START) {
        const soft =
          SHOULDER_START +
          (SHOULDER_CEIL - SHOULDER_START) * (1 - Math.exp(-(y - SHOULDER_START) / SHOULDER_KNEE));
        y += (soft - y) * rolloff;
      }
      y = blackLift + y * (1 - blackLift);
      lut[i] = Math.max(0, Math.min(255, Math.round(y * 255)));
    }
    return lut;
  };

  return {
    lutR: build(baseChannel[0] * warmR),
    lutG: build(baseChannel[1]),
    lutB: build(baseChannel[2] * warmB),
    saturation: Math.max(0, (baseSaturation + (look.raw || look.log ? 0 : look.color * 0.15)) * cine.saturationMul),
    mono: !useNeutral && Boolean(sim.mono),
    shadowTint,
    highlightTint,
    grainAmp: (look.grain / 100) * 0.16,
    grainBoost: sim.grainBoost ?? 1,
    chromaSafe,
  };
}

const GRAIN_SIZE = 128;
const GRAIN_MASK = GRAIN_SIZE - 1;
const grainTile = new Int8Array(GRAIN_SIZE * GRAIN_SIZE);
let grainTileSeed = -1;

function ensureGrainTile(seed: number) {
  if (grainTileSeed === seed) return;
  grainTileSeed = seed;
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  for (let i = 0; i < grainTile.length; i++) {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    grainTile[i] = (s & 0xff) - 128;
  }
}

export function applyFilmToImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  film: CompiledFilm,
  seed = 1
) {
  const { lutR, lutG, lutB, saturation, mono, grainAmp, grainBoost } = film;
  const sr = film.shadowTint[0] * 255;
  const sg = film.shadowTint[1] * 255;
  const sb = film.shadowTint[2] * 255;
  const hr = film.highlightTint[0] * 255;
  const hg = film.highlightTint[1] * 255;
  const hb = film.highlightTint[2] * 255;
  const hasTint =
    sr !== 0 || sg !== 0 || sb !== 0 || hr !== 0 || hg !== 0 || hb !== 0;
  const grain = grainAmp * grainBoost;
  const hasGrain = grain > 0;
  if (hasGrain) ensureGrainTile(seed);
  const chromaSafe = film.chromaSafe;

  let p = 0;
  for (let y = 0; y < height; y++) {
    const row = (y & GRAIN_MASK) << 7;
    for (let x = 0; x < width; x++, p += 4) {
      let r = lutR[data[p]];
      let g = lutG[data[p + 1]];
      let b = lutB[data[p + 2]];

      if (mono) {
        const m = 0.34 * r + 0.54 * g + 0.12 * b;
        r = g = b = m;
      } else if (saturation !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * saturation;
        g = l + (g - l) * saturation;
        b = l + (b - l) * saturation;
      }

      if (hasTint) {
        const w = (r + g + b) / 765;
        const sh = 1 - w;
        r += sh * sr + w * hr;
        g += sh * sg + w * hg;
        b += sh * sb + w * hb;
      }

      if (chromaSafe) {
        let l = 0.299 * r + 0.587 * g + 0.114 * b;
        if (!mono && l > 150) {
          // Bright colours drift toward luma instead of clipping to white
          const fade = 1 - 0.55 * Math.min(1, (l - 150) / 85);
          r = l + (r - l) * fade;
          g = l + (g - l) * fade;
          b = l + (b - l) * fade;
        }
        const m = r > g ? (r > b ? r : b) : g > b ? g : b;
        if (m > CHROMA_CEIL) {
          if (l >= CHROMA_CEIL) {
            r = g = b = CHROMA_CEIL;
          } else {
            // Hue-preserving gamut compression toward luma
            const f = (CHROMA_CEIL - l) / (m - l);
            r = l + (r - l) * f;
            g = l + (g - l) * f;
            b = l + (b - l) * f;
          }
        }
      }

      if (hasGrain) {
        const n = grainTile[row + (x & GRAIN_MASK)] * grain;
        r += n;
        g += n;
        b += n;
      }

      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
    }
  }
}

/** Luma unsharp mask applied to the final capture (not the live preview). */
export function applyDetailSharpen(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number
) {
  const strength = Math.max(0, Math.min(1.2, amount));
  if (strength <= 0 || width < 3 || height < 3) return;
  const rowLen = width * 4;
  let prev = new Float32Array(width);
  let cur = new Float32Array(width);
  let next = new Float32Array(width);
  const readLuma = (row: Float32Array, y: number) => {
    const base = y * rowLen;
    for (let x = 0; x < width; x++) {
      const i = base + x * 4;
      row[x] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
  };
  readLuma(cur, 0);
  prev.set(cur);
  for (let y = 0; y < height; y++) {
    if (y + 1 < height) readLuma(next, y + 1);
    else next.set(cur);
    const base = y * rowLen;
    for (let x = 0; x < width; x++) {
      const l = x > 0 ? cur[x - 1] : cur[x];
      const r = x + 1 < width ? cur[x + 1] : cur[x];
      const blur = (prev[x] + next[x] + l + r) * 0.25;
      const diff = cur[x] - blur;
      const mag = Math.abs(diff);
      if (mag <= 1.5) continue;
      const delta = (diff > 0 ? 1 : -1) * (mag - 1.5) * strength;
      const i = base + x * 4;
      data[i] = data[i] + delta;
      data[i + 1] = data[i + 1] + delta;
      data[i + 2] = data[i + 2] + delta;
    }
    const swap = prev;
    prev = cur;
    cur = next;
    next = swap;
  }
}

export function detailSharpenAmount(look: FilmLook): number {
  if (look.raw || look.log) return 0;
  const detail = typeof look.detail === 'number' && Number.isFinite(look.detail) ? look.detail : 0;
  return (Math.max(0, Math.min(100, detail)) / 100) * 0.85;
}

export function applyFilmToCanvas(
  canvas: HTMLCanvasElement,
  look: FilmLook,
  seed?: number,
  filmOverride?: CompiledFilm
) {
  const ctx =
    canvas.getContext('2d', { willReadFrequently: true }) ?? canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const film = filmOverride ?? compileFilm(look);
  applyFilmToImageData(
    img.data,
    canvas.width,
    canvas.height,
    film,
    seed ?? ((Date.now() & 0xffff) || 1)
  );
  ctx.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------------------
// Recipes + persisted look
// ---------------------------------------------------------------------------

export interface FilmRecipe {
  id: string;
  name: string;
  sim: FilmSimId;
  ev: number;
  grain: number;
  shadow: number;
  highlight: number;
  wbShift: number;
  color: number;
  clarity: number;
  detail?: number;
}

const RECIPES_KEY = 'tg_film_recipes_v1';
const LOOK_KEY = 'tg_film_look_v1';

export function recipeFromLook(name: string, look: FilmLook): FilmRecipe {
  return {
    id: `rc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    sim: look.sim,
    ev: look.ev,
    grain: look.grain,
    shadow: look.shadow,
    highlight: look.highlight,
    wbShift: look.wbShift,
    color: look.color,
    clarity: look.clarity,
    detail: look.detail,
  };
}

export function applyRecipeToLook(look: FilmLook, recipe: FilmRecipe): FilmLook {
  return {
    ...look,
    sim: recipe.sim,
    ev: recipe.ev,
    grain: recipe.grain,
    shadow: recipe.shadow,
    highlight: recipe.highlight,
    wbShift: recipe.wbShift,
    color: recipe.color,
    clarity: recipe.clarity,
    detail: recipe.detail ?? DEFAULT_FILM_LOOK.detail,
  };
}

export function loadRecipes(): FilmRecipe[] {
  try {
    const raw = localStorage.getItem(RECIPES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((r) => r && r.id && r.name) : [];
  } catch {
    return [];
  }
}

export function saveRecipes(recipes: FilmRecipe[]) {
  try {
    localStorage.setItem(RECIPES_KEY, JSON.stringify(recipes));
  } catch {
    // storage unavailable — recipes stay in memory for this session
  }
}

export function loadFilmLook(): FilmLook {
  try {
    const raw = localStorage.getItem(LOOK_KEY);
    if (!raw) return { ...DEFAULT_FILM_LOOK };
    const parsed = JSON.parse(raw) as Partial<FilmLook>;
    const merged = { ...DEFAULT_FILM_LOOK, ...parsed };
    if (!FILM_SIMS.some((s) => s.id === merged.sim)) merged.sim = DEFAULT_FILM_LOOK.sim;
    if (![4 / 3, 1, 16 / 9].some((a) => Math.abs(a - merged.aspect) < 0.01)) {
      merged.aspect = DEFAULT_FILM_LOOK.aspect;
    }
    if (![0, 3, 10].includes(merged.timer)) merged.timer = 0;
    if (!GRID_STYLES.some((g) => g.id === merged.grid)) merged.grid = DEFAULT_FILM_LOOK.grid;
    if (typeof merged.smart !== 'boolean') merged.smart = DEFAULT_FILM_LOOK.smart;
    if (!CINE_PROFILES.some((p) => p.id === merged.cine)) merged.cine = 'none';
    if (merged.leMode !== 'smooth' && merged.leMode !== 'trails') merged.leMode = 'smooth';
    const clampNum = (value: unknown, min: number, max: number, fallback: number) => {
      const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
      return Math.max(min, Math.min(max, n));
    };
    merged.iso = clampNum(merged.iso, 0, 3200, 0);
    merged.shutter = clampNum(merged.shutter, 0, 4, 0);
    merged.kelvin = clampNum(merged.kelvin, 0, 9500, 0);
    merged.bokehStrength = clampNum(merged.bokehStrength, 0, 100, 65);
    merged.beautyStrength = clampNum(merged.beautyStrength, 0, 100, 60);
    merged.beautyTone = clampNum(merged.beautyTone, 0, 100, 45);
    merged.beautyTexture = clampNum(merged.beautyTexture, 0, 100, 60);
    merged.beautyUnderEye = clampNum(merged.beautyUnderEye, 0, 100, 35);
    merged.beautySmile = clampNum(merged.beautySmile, 0, 100, 30);
    merged.beautyEyes = clampNum(merged.beautyEyes, 0, 100, 25);
    merged.beautyTeeth = clampNum(merged.beautyTeeth, 0, 100, 15);
    merged.reflectionStrength = clampNum(merged.reflectionStrength, 0, 100, 70);
    merged.detail = clampNum(merged.detail, 0, 100, DEFAULT_FILM_LOOK.detail);
    merged.htpRolloff = clampNum(merged.htpRolloff, 0, 100, DEFAULT_FILM_LOOK.htpRolloff);
    const boolKeys: Array<keyof FilmLook> = [
      'raw', 'log', 'falseColor', 'focusStack', 'longExposure', 'portrait', 'beauty',
      'reflection', 'superRes', 'burst', 'motion', 'coach',
      'htpGuard', 'htpBracket', 'htpChroma',
    ];
    for (const key of boolKeys) {
      if (typeof merged[key] !== 'boolean') {
        (merged as Record<string, unknown>)[key] = DEFAULT_FILM_LOOK[key];
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_FILM_LOOK };
  }
}

export function saveFilmLook(look: FilmLook) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    // ignore persistence failures
  }
}

export function signedValue(value: number, digits = 0): string {
  const rounded = digits ? Number(value.toFixed(digits)) : Math.round(value);
  if (rounded === 0) return digits ? (0).toFixed(digits) : '0';
  const s = digits ? Math.abs(rounded).toFixed(digits) : String(Math.abs(rounded));
  return `${rounded > 0 ? '+' : '−'}${s}`;
}
