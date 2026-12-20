import {
  fuseExposureBuffers,
  makeVirtualExposure,
  stackNightBuffers,
} from './computational';
import {
  applyDetailSharpen,
  applyFilmToImageData,
  compileFilm,
  detailSharpenAmount,
  type FilmLook,
} from './films';
import {
  beautyRetouch,
  type BeautyFace,
  type BeautyOptions,
} from './beauty';
import {
  focusStackBuffers,
  longExposeBuffers,
  portraitBokeh,
  relightBuffer,
  removeReflections,
  superResolve,
  type LongExposureMode,
} from './cameraOs';
import { depthBlurBuffer, type DepthField } from './depthBlur';

interface WorkerReply {
  id: number;
  ok: boolean;
  buffer?: ArrayBuffer;
  width?: number;
  height?: number;
  error?: string;
}

interface PendingEntry {
  resolve: (reply: WorkerReply) => void;
  reject: (err: Error) => void;
}

let captureWorker: Worker | null = null;
let workerUnavailable = false;
let requestSeq = 0;
const pending = new Map<number, PendingEntry>();

function getWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === 'undefined') return null;
  if (captureWorker) return captureWorker;
  try {
    const worker = new Worker(new URL('./capture.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev: MessageEvent) => {
      const reply = ev.data as WorkerReply;
      const entry = pending.get(reply.id);
      if (!entry) return;
      pending.delete(reply.id);
      if (reply.ok && reply.buffer) entry.resolve(reply);
      else entry.reject(new Error(reply.error || 'Capture worker failed'));
    };
    worker.onerror = () => {
      workerUnavailable = true;
      captureWorker = null;
      pending.forEach((entry) => entry.reject(new Error('Capture worker crashed')));
      pending.clear();
    };
    captureWorker = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

function callWorker(
  payload: Record<string, unknown>,
  transfer?: Transferable[]
): Promise<WorkerReply> {
  const worker = getWorker();
  if (!worker) return Promise.reject(new Error('Capture worker unavailable'));
  const id = ++requestSeq;
  return new Promise<WorkerReply>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      worker.postMessage({ ...payload, id }, transfer ?? []);
    } catch (err) {
      pending.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/** Align + stack night frames off the main thread; falls back to inline compute. */
export async function computeNightStack(
  frames: ImageData[],
  width: number,
  height: number
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'night',
      frames: frames.map((f) => f.data.buffer),
      width,
      height,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return stackNightBuffers(
      frames.map((f) => f.data),
      width,
      height
    );
  }
}

/** Fuse exposure brackets off the main thread; falls back to inline compute. */
export async function computeHdrFuse(
  frames: ImageData[],
  width: number,
  height: number,
  preAligned = false
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'hdr',
      frames: frames.map((f) => f.data.buffer),
      width,
      height,
      preAligned,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return fuseExposureBuffers(
      frames.map((f) => f.data),
      width,
      height,
      preAligned
    );
  }
}

/**
 * Single-frame HDR: synthesize bright/dark virtual exposures and fuse them in
 * the worker (the input copy is transferred; the caller's buffer stays usable).
 */
export async function computeHdrVirtual(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Promise<Uint8ClampedArray> {
  const copy = new Uint8ClampedArray(data);
  try {
    const reply = await callWorker(
      { type: 'hdr-virtual', buffer: copy.buffer, width, height },
      [copy.buffer]
    );
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    const bright = makeVirtualExposure(data, 0.55);
    const dark = makeVirtualExposure(data, 1.75);
    return fuseExposureBuffers([bright, data, dark], width, height, true);
  }
}

/** Apply a film look to an RGBA buffer in the worker (buffer is transferred). */
export async function computeFilmInWorker(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  look: FilmLook,
  seed: number
): Promise<Uint8ClampedArray> {
  const reply = await callWorker(
    { type: 'film', buffer: data.buffer, width, height, look, seed },
    [data.buffer]
  );
  return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
}

/** Film look + 2× super resolution in a single worker round trip (buffer is transferred). */
export async function computeFilmAndSuperRes(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  look: FilmLook,
  seed: number
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const reply = await callWorker(
    { type: 'film-super', buffer: data.buffer, width, height, look, seed },
    [data.buffer]
  );
  return {
    data: new Uint8ClampedArray(reply.buffer as ArrayBuffer),
    width: reply.width ?? width * 2,
    height: reply.height ?? height * 2,
  };
}

/** Inline film render used when the worker is unavailable. */
export function applyFilmLocally(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  look: FilmLook,
  seed: number
): Uint8ClampedArray {
  applyFilmToImageData(data, width, height, compileFilm(look), seed);
  applyDetailSharpen(data, width, height, detailSharpenAmount(look));
  return data;
}

// ---------------------------------------------------------------------------
// CAMERA OS ops — worker first, inline fallback
// ---------------------------------------------------------------------------

/** Merge a burst into a computational long exposure ('smooth' | 'trails'). */
export async function computeLongExposure(
  frames: ImageData[],
  width: number,
  height: number,
  mode: LongExposureMode
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'long-exposure',
      frames: frames.map((f) => f.data.buffer),
      width,
      height,
      mode,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return longExposeBuffers(
      frames.map((f) => f.data),
      width,
      height,
      mode
    );
  }
}

/** Fuse a focus bracket into an extended-depth-of-field frame. */
export async function computeFocusStack(
  frames: ImageData[],
  width: number,
  height: number
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'focus-stack',
      frames: frames.map((f) => f.data.buffer),
      width,
      height,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return focusStackBuffers(
      frames.map((f) => f.data),
      width,
      height
    );
  }
}

/** AI Portrait Engine: segmentation + natural background bokeh. */
export async function computePortrait(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({ type: 'portrait', buffer: data.buffer, width, height, strength });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return portraitBokeh(data, width, height, strength);
  }
}

/** Reflection removal for shooting through glass. */
export async function computeReflectionRemoval(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({ type: 'reflection', buffer: data.buffer, width, height, strength });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return removeReflections(data, width, height, strength);
  }
}

/** Super resolution 2× reconstruction. */
export async function computeSuperRes(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  try {
    const reply = await callWorker({ type: 'super-res', buffer: data.buffer, width, height });
    return {
      data: new Uint8ClampedArray(reply.buffer as ArrayBuffer),
      width: reply.width ?? width * 2,
      height: reply.height ?? height * 2,
    };
  } catch {
    return superResolve(data, width, height);
  }
}

/** Face-mesh Beauty retouch: landmark-masked frequency separation + regional enhancement. */
export async function computeBeauty(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: Partial<BeautyOptions>,
  faces?: BeautyFace[]
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'beauty',
      buffer: data.buffer,
      width,
      height,
      options,
      faces: faces ?? null,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return beautyRetouch(data, width, height, options, faces);
  }
}

/** Review-depth lens blur driven by the estimated depth field. */
export async function computeDepthBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  depth: DepthField,
  strength: number,
  focus: number
): Promise<Uint8ClampedArray> {
  const depthPayload = { width: depth.width, height: depth.height, values: depth.values };
  try {
    const reply = await callWorker({
      type: 'depth-blur',
      buffer: data.buffer,
      width,
      height,
      depth: depthPayload,
      strength,
      focus,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return depthBlurBuffer(data, width, height, depthPayload, strength, focus);
  }
}

/** AI relighting review operation. */
export async function computeRelight(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  dx: number,
  dy: number,
  intensity: number
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'relight',
      buffer: data.buffer,
      width,
      height,
      dx,
      dy,
      intensity,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return relightBuffer(data, width, height, dx, dy, intensity);
  }
}
