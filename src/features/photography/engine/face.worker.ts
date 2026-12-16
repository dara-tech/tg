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

async function createLandmarker(delegate: 'GPU' | 'CPU'): Promise<FaceLandmarker> {
  // Module worker: the ES-module wasm loader binds ModuleFactory on globalThis
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH, true);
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
    } catch {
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
      await ensureLandmarker();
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
