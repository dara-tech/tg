/**
 * Deterministic palette generator for the "Random" background theme.
 *
 * A numeric seed maps to a complete dark palette: a tinted near-black canvas,
 * a complementary accent/bubble hue tuned for white-text contrast, and
 * readable text tiers. Providers injects the tokens as CSS variables under
 * [data-theme='random'] via a style element, so the palette can change at
 * runtime while every theme token stays scoped to the theme selector.
 */

export interface RandomPalette {
  bg: string;
  bgRgb: string;
  bgSecondary: string;
  bgSecondaryRgb: string;
  bgTertiary: string;
  bgTertiaryRgb: string;
  surface: string;
  surfaceRgb: string;
  text: string;
  textRgb: string;
  textSecondary: string;
  textSecondaryRgb: string;
  textHint: string;
  textHintRgb: string;
  border: string;
  borderRgb: string;
  accent: string;
  accentRgb: string;
  accentDark: string;
  accentDarkRgb: string;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hslToRgb(h: number, sPct: number, lPct: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function toLinear(v: number) {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function whiteContrast(rgb: [number, number, number]) {
  const lum = 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
  return 1.05 / (lum + 0.05);
}

/** Light hues carry far more luminance, so darken until white text stays legible. */
function tuneAccentLightness(hue: number, sat: number, startL: number) {
  let l = startL;
  while (l > 26 && whiteContrast(hslToRgb(hue, sat, l)) < 4.0) l -= 2;
  return l;
}

function color(h: number, s: number, l: number) {
  const [r, g, b] = hslToRgb(h, s, l);
  const hex =
    '#' +
    [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  return { hex, rgb: `${r} ${g} ${b}` };
}

export function newRandomThemeSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}

export function generateRandomPalette(seed: number): RandomPalette {
  const rand = mulberry32(seed);
  const range = (min: number, max: number) => min + rand() * (max - min);

  const hue = Math.floor(rand() * 360);
  // Accent sits 120°–240° away so it never melts into the canvas tint.
  const accentHue = (hue + 120 + Math.floor(rand() * 121)) % 360;
  const accentSat = range(72, 88);
  const accentL = tuneAccentLightness(accentHue, accentSat, range(58, 64));

  const bg = color(hue, range(30, 42), range(4.5, 6.5));
  const bgSecondary = color(hue, range(24, 34), range(8, 10.5));
  const bgTertiary = color(hue, range(32, 44), range(2.5, 4));
  const surface = color(hue, range(16, 24), range(14, 17));
  const border = color(hue, range(20, 28), range(18, 22));
  const text = color(hue, range(24, 40), range(96, 98));
  const textSecondary = color(hue, range(12, 18), range(64, 70));
  const textHint = color(hue, range(10, 15), range(44, 50));
  const accent = color(accentHue, accentSat, accentL);
  const accentDark = color(accentHue, accentSat, Math.max(24, accentL - 10));

  return {
    bg: bg.hex,
    bgRgb: bg.rgb,
    bgSecondary: bgSecondary.hex,
    bgSecondaryRgb: bgSecondary.rgb,
    bgTertiary: bgTertiary.hex,
    bgTertiaryRgb: bgTertiary.rgb,
    surface: surface.hex,
    surfaceRgb: surface.rgb,
    text: text.hex,
    textRgb: text.rgb,
    textSecondary: textSecondary.hex,
    textSecondaryRgb: textSecondary.rgb,
    textHint: textHint.hex,
    textHintRgb: textHint.rgb,
    border: border.hex,
    borderRgb: border.rgb,
    accent: accent.hex,
    accentRgb: accent.rgb,
    accentDark: accentDark.hex,
    accentDarkRgb: accentDark.rgb,
  };
}

/** Picker swatch preview that mirrors the active seed. */
export function randomThemePreview(seed: number): string {
  const p = generateRandomPalette(seed);
  return `linear-gradient(135deg, ${p.bg} 0%, ${p.bgSecondary} 45%, ${p.accent} 100%)`;
}

/** Full token block injected for [data-theme='random']. */
export function randomThemeCss(p: RandomPalette): string {
  return `[data-theme='random'] {
  color-scheme: dark;
  --tg-bg: ${p.bg};
  --tg-bg-rgb: ${p.bgRgb};
  --tg-bg-secondary: ${p.bgSecondary};
  --tg-bg-secondary-rgb: ${p.bgSecondaryRgb};
  --tg-bg-tertiary: ${p.bgTertiary};
  --tg-bg-tertiary-rgb: ${p.bgTertiaryRgb};
  --tg-surface: ${p.surface};
  --tg-surface-rgb: ${p.surfaceRgb};
  --tg-text: ${p.text};
  --tg-text-rgb: ${p.textRgb};
  --tg-text-secondary: ${p.textSecondary};
  --tg-text-secondary-rgb: ${p.textSecondaryRgb};
  --tg-text-hint: ${p.textHint};
  --tg-text-hint-rgb: ${p.textHintRgb};
  --tg-border: ${p.border};
  --tg-border-rgb: ${p.borderRgb};
  --tg-blue: ${p.accent};
  --tg-blue-rgb: ${p.accentRgb};
  --tg-blue-dark: ${p.accentDark};
  --tg-blue-dark-rgb: ${p.accentDarkRgb};
  --tg-bubble: ${p.accent};
  --tg-bubble-rgb: ${p.accentRgb};
}`;
}
