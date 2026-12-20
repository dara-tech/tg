import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { FACE_LANDMARK_COUNT } from './beauty';

const ctx: any = self;

const WASM_PATH = '/mediapipe/wasm';
const MODEL_PATH = '/models/face_landmarker.task';

let landmarker: FaceLandmarker | null = null;
let initTask: Promise<FaceLandmarker> | null = null;
let loaderTask: Promise<unknown> | null = null;
let wasmFactory: unknown = null;

/**
 * Module workers can't use importScripts, and MediaPipe's resolver falls back
 * to dynamic import() which scopes the Emscripten loader's `var ModuleFactory`
 * to the module instead of the global. Evaluate the classic loader globally so
 * `self.ModuleFactory` exists — and restore it before every graph creation,
 * since MediaPipe clears the global once the first attempt consumes it (which
 * would otherwise break the GPU→CPU fallback).
 */
function ensureWasmFactory(): Promise<unknown> {
  const g: any = self;
  if (wasmFactory) return Promise.resolve(wasmFactory);
  if (!loaderTask) {
    loaderTask = (async () => {
      const res = await fetch(`${WASM_PATH}/vision_wasm_internal.js`);
      if (!res.ok) throw new Error(`WASM loader HTTP ${res.status}`);
      const code = await res.text();
      // Indirect eval runs as a classic script, so top-level vars land on self.
      (0, eval)(code);
      if (!g.ModuleFactory) throw new Error('WASM loader did not initialize');
      wasmFactory = g.ModuleFactory;
      return wasmFactory;
    })().catch((err) => {
      loaderTask = null;
      throw err;
    });
  }
  return loaderTask;
}

async function createLandmarker(delegate: 'GPU' | 'CPU'): Promise<FaceLandmarker> {
  const factory = await ensureWasmFactory();
  (self as any).ModuleFactory = factory;
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'IMAGE',
    numFaces: 3,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: false,
  });
}

function ensureLandmarker(): Promise<FaceLandmarker> {
  if (landmarker) return Promise.resolve(landmarker);
  if (initTask) return initTask;
  initTask = (async () => {
    try {
      landmarker = await createLandmarker('GPU');
    } catch (gpuErr) {
      console.warn('[face] GPU delegate failed, retrying on CPU:', String(gpuErr));
      landmarker = await createLandmarker('CPU');
    }
    return landmarker;
  })().catch((err) => {
    initTask = null;
    throw err;
  });
  return initTask;
}

function flatten(result: FaceLandmarkerResult): Float32Array[] {
  const faces: Float32Array[] = [];
  for (const face of result.faceLandmarks.slice(0, 3)) {
    const flat = new Float32Array(FACE_LANDMARK_COUNT * 3);
    const count = Math.min(face.length, FACE_LANDMARK_COUNT);
    for (let i = 0; i < count; i++) {
      const p = face[i];
      flat[i * 3] = p.x;
      flat[i * 3 + 1] = p.y;
      flat[i * 3 + 2] = p.z ?? 0;
    }
    faces.push(flat);
  }
  return faces;
}

ctx.onmessage = async (ev: MessageEvent) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') {
      const tracker = await ensureLandmarker();
      try {
        // Warm up the graph/shaders now so the first capture detect doesn't pay init cost.
        if (typeof ImageData !== 'undefined') {
          tracker.detect(new ImageData(new Uint8ClampedArray(256 * 256 * 4), 256, 256));
        }
      } catch {
        // Warmup is best-effort only
      }
      ctx.postMessage({ id: msg.id, ok: true });
      return;
    }
    if (msg.type === 'detect') {
      const tracker = await ensureLandmarker();
      const width = msg.width as number;
      const height = msg.height as number;
      const data = new Uint8ClampedArray(msg.buffer as ArrayBuffer);
      if (typeof ImageData === 'undefined') throw new Error('ImageData unavailable in worker');
      const image = new ImageData(data, width, height);
      const result = tracker.detect(image);
      ctx.postMessage({ id: msg.id, ok: true, faces: flatten(result) });
      return;
    }
  } catch (err) {
    ctx.postMessage({ id: msg.id, ok: false, error: String(err) });
  }
};
