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
};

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
}

export function getFilmSim(id: FilmSimId): FilmSim {
  return FILM_SIMS.find((s) => s.id === id) ?? FILM_SIMS[0];
}

export function compileFilm(look: FilmLook): CompiledFilm {
  const sim = getFilmSim(look.sim);
  const gain = Math.pow(2, look.ev);
  const wb = look.wbShift / 4;
  const warmR = 1 + wb * 0.16;
  const warmB = 1 - wb * 0.16;
  const contrast = Math.max(0.7, sim.contrast + look.clarity * 0.08);
  const shadowAmt = look.shadow * 0.11;
  const highlightAmt = look.highlight * 0.11;
  const blackLift = sim.blackLift;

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
      y = blackLift + y * (1 - blackLift);
      lut[i] = Math.max(0, Math.min(255, Math.round(y * 255)));
    }
    return lut;
  };

  return {
    lutR: build(sim.channel[0] * warmR),
    lutG: build(sim.channel[1]),
    lutB: build(sim.channel[2] * warmB),
    saturation: Math.max(0, sim.saturation + look.color * 0.15),
    mono: Boolean(sim.mono),
    shadowTint: sim.shadowTint,
    highlightTint: sim.highlightTint,
    grainAmp: (look.grain / 100) * 0.16,
    grainBoost: sim.grainBoost ?? 1,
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
