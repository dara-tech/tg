import type { BeautyFace } from './beauty';

interface FaceReply {
  id: number;
  ok: boolean;
  faces?: Float32Array[];
  error?: string;
}

interface PendingEntry {
  resolve: (reply: FaceReply) => void;
  reject: (err: Error) => void;
}

let faceWorker: Worker | null = null;
let initPromise: Promise<void> | null = null;
let workerUnavailable = false;
let requestSeq = 0;
const pending = new Map<number, PendingEntry>();

function rejectPending(message: string) {
  pending.forEach((entry) => entry.reject(new Error(message)));
  pending.clear();
}

function getFaceWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === 'undefined') return null;
  if (faceWorker) return faceWorker;
  try {
    const worker = new Worker(new URL('./face.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (ev: MessageEvent) => {
      const reply = ev.data as FaceReply;
      const entry = pending.get(reply.id);
      if (!entry) return;
      pending.delete(reply.id);
      if (reply.ok) entry.resolve(reply);
      else entry.reject(new Error(reply.error || 'Face tracker failed'));
    };
    worker.onerror = () => {
      workerUnavailable = true;
      faceWorker = null;
      initPromise = null;
      rejectPending('Face tracker crashed');
    };
    faceWorker = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

function callFaceWorker(
  payload: Record<string, unknown>,
  transfer?: Transferable[]
): Promise<FaceReply> {
  const worker = getFaceWorker();
  if (!worker) return Promise.reject(new Error('Face tracker unavailable'));
  const id = ++requestSeq;
  return new Promise<FaceReply>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      worker.postMessage({ ...payload, id }, transfer ?? []);
    } catch (err) {
      pending.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/** Lazy-load the on-device MediaPipe face mesh model (~18 MB, cached after first use). */
export function preloadFaceLandmarks(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = callFaceWorker({ type: 'init' })
    .then(() => undefined)
    .catch((err) => {
      initPromise = null;
      throw err;
    });
  return initPromise;
}

/** Detect up to 3 faces; returns 478×3 normalized landmarks per face, [] when no face. */
export async function detectFaceLandmarks(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Promise<BeautyFace[]> {
  const copy = new Uint8ClampedArray(data);
  const reply = await callFaceWorker(
    { type: 'detect', buffer: copy.buffer, width, height },
    [copy.buffer]
  );
  return reply.faces ?? [];
}
