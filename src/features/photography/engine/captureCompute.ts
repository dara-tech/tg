import { fuseExposureBuffers, stackNightBuffers } from './computational';
import { applyFilmToImageData, compileFilm, type FilmLook } from './films';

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
  height: number
): Promise<Uint8ClampedArray> {
  try {
    const reply = await callWorker({
      type: 'hdr',
      frames: frames.map((f) => f.data.buffer),
      width,
      height,
    });
    return new Uint8ClampedArray(reply.buffer as ArrayBuffer);
  } catch {
    return fuseExposureBuffers(
      frames.map((f) => f.data),
      width,
      height
    );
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

/** Inline film render used when the worker is unavailable. */
export function applyFilmLocally(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  look: FilmLook,
  seed: number
): Uint8ClampedArray {
  applyFilmToImageData(data, width, height, compileFilm(look), seed);
  return data;
}
