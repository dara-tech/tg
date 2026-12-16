/**
 * Hardware capability layer for the camera.
 *
 * Probes everything WebKit/Chromium exposes on a MediaStreamTrack
 * (lens enumeration, zoom, torch, exposure compensation, focus/WB modes)
 * and applies constraints only when the device reports support.
 */

export type LensFacing = 'user' | 'environment' | 'unknown';
export type LensKind = 'front' | 'ultrawide' | 'wide' | 'tele' | 'unknown';

export interface VideoInputInfo {
  deviceId: string;
  label: string;
  kind: LensKind;
  lensLabel: string;
  facing: LensFacing;
  order: number;
}

export interface HwRange {
  min: number;
  max: number;
  step: number;
}

export interface HwSpan {
  min: number;
  max: number;
}

export interface HwCapabilities {
  zoom: HwRange | null;
  torch: boolean;
  exposureCompensation: HwRange | null;
  exposureMode: boolean;
  focusMode: boolean;
  whiteBalanceMode: boolean;
  width: HwSpan | null;
  height: HwSpan | null;
  frameRate: HwSpan | null;
  /** manual focus distance range (meters, 0 = far) when the sensor exposes it */
  focusDistance: HwRange | null;
  exposureTime: HwRange | null;
  iso: HwRange | null;
}

const EMPTY_CAPS: HwCapabilities = {
  zoom: null,
  torch: false,
  exposureCompensation: null,
  exposureMode: false,
  focusMode: false,
  whiteBalanceMode: false,
  width: null,
  height: null,
  frameRate: null,
  focusDistance: null,
  exposureTime: null,
  iso: null,
};

function toRange(value: unknown): HwRange | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { min: value, max: value, step: 1 };
  }
  if (value && typeof value === 'object') {
    const v = value as { min?: unknown; max?: unknown; step?: unknown };
    if (typeof v.min === 'number' && typeof v.max === 'number') {
      return {
        min: v.min,
        max: v.max,
        step: typeof v.step === 'number' && v.step > 0 ? v.step : 0.1,
      };
    }
  }
  return null;
}

function toSpan(value: unknown): HwSpan | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { min: value, max: value };
  }
  if (value && typeof value === 'object') {
    const v = value as { min?: unknown; max?: unknown };
    if (typeof v.min === 'number' && typeof v.max === 'number') {
      return { min: v.min, max: v.max };
    }
    if (typeof v.max === 'number') return { min: 0, max: v.max };
  }
  return null;
}

function hasModes(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

export function readHwCapabilities(track: MediaStreamTrack | null): HwCapabilities {
  if (!track || typeof (track as any).getCapabilities !== 'function') return { ...EMPTY_CAPS };
  try {
    const caps = (track as any).getCapabilities() ?? {};
    return {
      zoom: toRange(caps.zoom),
      torch: Boolean(caps.torch),
      exposureCompensation: toRange(caps.exposureCompensation),
      exposureMode: hasModes(caps.exposureMode),
      focusMode: hasModes(caps.focusMode),
      whiteBalanceMode: hasModes(caps.whiteBalanceMode),
      width: toSpan(caps.width),
      height: toSpan(caps.height),
      frameRate: toSpan(caps.frameRate),
      focusDistance: toRange(caps.focusDistance),
      exposureTime: toRange(caps.exposureTime),
      iso: toRange(caps.iso),
    };
  } catch {
    return { ...EMPTY_CAPS };
  }
}

function classifyLabel(label: string): {
  kind: LensKind;
  lensLabel: string;
  facing: LensFacing;
  order: number;
} {
  const trimmed = label.trim();
  const l = trimmed.toLowerCase();
  if (!trimmed) {
    return { kind: 'unknown', lensLabel: 'Camera', facing: 'unknown', order: 50 };
  }
  if (/front|facetime|user|true\s?depth/.test(l)) {
    return { kind: 'front', lensLabel: 'Front', facing: 'user', order: 90 };
  }
  if (/ultra[\s-]?wide|ultrawide|0\.5/.test(l)) {
    return { kind: 'ultrawide', lensLabel: '0.5×', facing: 'environment', order: 10 };
  }
  if (/tele|periscope|tetraprism/.test(l)) {
    const m = l.match(/(\d+(?:\.\d+)?)\s*x/);
    const n = m ? Number(m[1]) : 2;
    const label = Number.isInteger(n) ? `${n}×` : `${n.toFixed(1)}×`;
    return { kind: 'tele', lensLabel: label, facing: 'environment', order: 30 + n };
  }
  if (/back|rear|environment|main|wide|camera/.test(l)) {
    return { kind: 'wide', lensLabel: '1×', facing: 'environment', order: 20 };
  }
  return { kind: 'unknown', lensLabel: '1×', facing: 'unknown', order: 50 };
}

export async function listVideoInputs(): Promise<VideoInputInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const seen = new Set<string>();
    const inputs: VideoInputInfo[] = [];
    let i = 0;
    for (const d of devices) {
      if (d.kind !== 'videoinput') continue;
      const key = d.deviceId || `cam_${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const c = classifyLabel(d.label || '');
      inputs.push({
        deviceId: d.deviceId,
        label: d.label || `Camera ${i + 1}`,
        kind: c.kind,
        lensLabel: c.lensLabel,
        facing: c.facing,
        order: c.order,
      });
      i++;
    }
    return inputs.sort((a, b) => a.order - b.order);
  } catch {
    return [];
  }
}

export function clampToRange(range: HwRange, value: number): number {
  return Math.max(range.min, Math.min(range.max, value));
}

/** Applies sensor zoom. Returns the zoom the hardware accepted, or null if unsupported. */
export async function applyZoomConstraint(
  track: MediaStreamTrack | null,
  zoom: number
): Promise<number | null> {
  if (!track || typeof (track as any).applyConstraints !== 'function') return null;
  const caps = readHwCapabilities(track);
  if (!caps.zoom) return null;
  const target = clampToRange(caps.zoom, zoom);
  try {
    await (track as any).applyConstraints({ advanced: [{ zoom: target }] });
    return target;
  } catch {
    return null;
  }
}

/** Applies hardware exposure compensation in EV stops, or resets to 0 when null. */
export async function applyExposureCompensation(
  track: MediaStreamTrack | null,
  value: number | null
): Promise<boolean> {
  if (!track || typeof (track as any).applyConstraints !== 'function') return false;
  const caps = readHwCapabilities(track);
  if (!caps.exposureCompensation) return false;
  const target = clampToRange(caps.exposureCompensation, value ?? 0);
  try {
    await (track as any).applyConstraints({ advanced: [{ exposureCompensation: target }] });
    return true;
  } catch {
    return false;
  }
}

/** Sets manual focus distance (meters) when the device supports it — used for focus bracketing. */
export async function applyFocusDistance(
  track: MediaStreamTrack | null,
  distance: number
): Promise<boolean> {
  if (!track || typeof (track as any).applyConstraints !== 'function') return false;
  const caps = readHwCapabilities(track);
  if (!caps.focusDistance) return false;
  const target = clampToRange(caps.focusDistance, distance);
  try {
    await (track as any).applyConstraints({ advanced: [{ focusDistance: target }] });
    return true;
  } catch {
    return false;
  }
}

/** Triggers a focus/exposure point pulse where the sensor exposes focus or metering points. */
export async function applyTapFocus(
  track: MediaStreamTrack | null,
  x: number,
  y: number
): Promise<boolean> {
  if (!track || typeof (track as any).applyConstraints !== 'function') return false;
  const caps = readHwCapabilities(track);
  const nx = Math.max(0, Math.min(1, x));
  const ny = Math.max(0, Math.min(1, y));
  let applied = false;
  const point = [{ x: nx, y: ny }];
  if (caps.focusMode) {
    try {
      await (track as any).applyConstraints({
        advanced: [{ focusMode: 'single-shot', pointsOfInterest: point }],
      });
      applied = true;
    } catch {
      try {
        await (track as any).applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
        applied = true;
      } catch {
        // single-shot focus not accepted
      }
    }
  }
  if (!applied) {
    try {
      await (track as any).applyConstraints({
        advanced: [{ pointsOfInterest: point }],
      });
      applied = true;
    } catch {
      // metering points not exposed
    }
  }
  if (applied && caps.focusMode) {
    setTimeout(() => {
      (track as any)
        .applyConstraints({ advanced: [{ focusMode: 'continuous' }] })
        .catch(() => {});
    }, 1400);
  }
  return applied;
}
