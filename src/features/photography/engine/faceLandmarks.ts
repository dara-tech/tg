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

const FACE_INPUT_MAX_DIM = 640;

/** Bilinear proxy for the landmark model; normalized output coordinates stay valid. */
function downscaleForDetection(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  maxDim: number
): { data: Uint8ClampedArray; width: number; height: number } {
  const scale = maxDim / Math.max(width, height);
  const sw = Math.max(1, Math.round(width * scale));
  const sh = Math.max(1, Math.round(height * scale));
  const out = new Uint8ClampedArray(sw * sh * 4);
  const x0s = new Int32Array(sw);
  const x1s = new Int32Array(sw);
  const fxs = new Float32Array(sw);
  for (let x = 0; x < sw; x++) {
    const sx = (x + 0.5) / scale - 0.5;
    const i0 = Math.max(0, Math.min(width - 1, Math.floor(sx)));
    x0s[x] = i0 * 4;
    x1s[x] = Math.min(width - 1, i0 + 1) * 4;
    fxs[x] = Math.max(0, Math.min(1, sx - i0));
  }
  const rowLen = width * 4;
  for (let y = 0; y < sh; y++) {
    const sy = (y + 0.5) / scale - 0.5;
    const j0 = Math.max(0, Math.min(height - 1, Math.floor(sy)));
    const j1 = Math.min(height - 1, j0 + 1);
    const fy = Math.max(0, Math.min(1, sy - j0));
    const r0 = j0 * rowLen;
    const r1 = j1 * rowLen;
    let o = y * sw * 4;
    for (let x = 0; x < sw; x++, o += 4) {
      const a = r0 + x0s[x];
      const b = r0 + x1s[x];
      const c = r1 + x0s[x];
      const d = r1 + x1s[x];
      const fx = fxs[x];
      const tr = data[a] + (data[b] - data[a]) * fx;
      const tg = data[a + 1] + (data[b + 1] - data[a + 1]) * fx;
      const tb = data[a + 2] + (data[b + 2] - data[a + 2]) * fx;
      const br = data[c] + (data[d] - data[c]) * fx;
      const bg = data[c + 1] + (data[d + 1] - data[c + 1]) * fx;
      const bb = data[c + 2] + (data[d + 2] - data[c + 2]) * fx;
      out[o] = tr + (br - tr) * fy;
      out[o + 1] = tg + (bg - tg) * fy;
      out[o + 2] = tb + (bb - tb) * fy;
      out[o + 3] = 255;
    }
  }
  return { data: out, width: sw, height: sh };
}

/** Detect up to 3 faces; returns 478×3 normalized landmarks per face, [] when no face. */
export async function detectFaceLandmarks(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Promise<BeautyFace[]> {
  let input: Uint8ClampedArray;
  let w = width;
  let h = height;
  if (Math.max(width, height) > FACE_INPUT_MAX_DIM) {
    const proxy = downscaleForDetection(data, width, height, FACE_INPUT_MAX_DIM);
    input = proxy.data;
    w = proxy.width;
    h = proxy.height;
  } else {
    input = new Uint8ClampedArray(data);
  }
  const reply = await callFaceWorker(
    { type: 'detect', buffer: input.buffer, width: w, height: h },
    [input.buffer]
  );
  return reply.faces ?? [];
}
