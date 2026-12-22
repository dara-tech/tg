// Real-time clip color grading: WebGL preview renderer + baked re-encode for export.

export interface ClipGrade {
  /** exposure stops -2..+2 */
  exposure: number;
  /** -100..+100 */
  contrast: number;
  /** -100..+100 */
  saturation: number;
  /** -100..+100 (positive = warmer) */
  warmth: number;
  /** -100..+100 (positive = magenta, negative = green) */
  tint: number;
  /** -100..+100 */
  highlights: number;
  /** -100..+100 */
  shadows: number;
  /** 0..100 */
  vignette: number;
  /** 0..100 */
  grain: number;
}

export type ClipGradeKey = keyof ClipGrade;

export const DEFAULT_CLIP_GRADE: ClipGrade = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  vignette: 0,
  grain: 0,
};

export const CLIP_GRADE_SLIDERS: Array<{
  key: ClipGradeKey;
  label: string;
  min: number;
  max: number;
  step: number;
  display: (v: number) => string;
}> = [
  {
    key: 'exposure',
    label: 'Exposure',
    min: -2,
    max: 2,
    step: 0.1,
    display: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} EV`,
  },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 1, display: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}` },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 1, display: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}` },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 1, display: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}` },
  { key: 'tint', label: 'Tint', min: -100, max: 100, step: 1, display: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}` },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100, step: 1, display: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}` },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100, step: 1, display: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}` },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100, step: 1, display: (v) => `${Math.round(v)}` },
  { key: 'grain', label: 'Grain', min: 0, max: 100, step: 1, display: (v) => `${Math.round(v)}` },
];

export const CLIP_GRADE_PRESETS: Array<{
  id: string;
  label: string;
  grade: Partial<ClipGrade>;
}> = [
  { id: 'original', label: 'Original', grade: {} },
  { id: 'warm', label: 'Warm', grade: { warmth: 38, exposure: 0.1, contrast: 8 } },
  { id: 'cool', label: 'Cool', grade: { warmth: -36, tint: -8, contrast: 6 } },
  { id: 'vivid', label: 'Vivid', grade: { contrast: 16, saturation: 30, exposure: 0.15 } },
  { id: 'film', label: 'Film', grade: { contrast: 14, saturation: -16, warmth: 12, vignette: 28, grain: 22, shadows: 12 } },
  { id: 'mono', label: 'Mono', grade: { saturation: -100, contrast: 18, grain: 12 } },
];

export function isDefaultClipGrade(g: ClipGrade): boolean {
  for (const key of Object.keys(DEFAULT_CLIP_GRADE) as ClipGradeKey[]) {
    if (Math.abs(g[key] - DEFAULT_CLIP_GRADE[key]) > 0.001) return false;
  }
  return true;
}

export function gradeMatchesPreset(g: ClipGrade, preset: Partial<ClipGrade>): boolean {
  for (const key of Object.keys(DEFAULT_CLIP_GRADE) as ClipGradeKey[]) {
    const target = preset[key] ?? 0;
    if (Math.abs(g[key] - target) > 0.001) return false;
  }
  return true;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_exposure;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_warmth;
uniform float u_tint;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_vignette;
uniform float u_grain;
uniform float u_seed;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 c = texture2D(u_tex, v_uv).rgb;

  // Exposure in stops
  c *= pow(2.0, u_exposure);

  // White balance: warmth shifts red/blue, tint shifts magenta/green
  c.r *= 1.0 + 0.22 * u_warmth + 0.07 * u_tint;
  c.b *= 1.0 - 0.24 * u_warmth + 0.08 * u_tint;
  c.g *= 1.0 - 0.10 * u_tint;

  // Tonal recovery weighted by luminance
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float shadowMask = 1.0 - smoothstep(0.02, 0.55, luma);
  float highlightMask = smoothstep(0.45, 0.98, luma);
  c += vec3(u_shadows * 0.26 * shadowMask);
  c += vec3(u_highlights * 0.26 * highlightMask);

  // Saturation
  float luma2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma2), c, 1.0 + u_saturation);

  // Contrast around mid gray
  c = (c - 0.5) * (1.0 + u_contrast * 0.75) + 0.5;

  // Vignette
  vec2 d = v_uv - 0.5;
  float vig = smoothstep(0.26, 0.78, length(d));
  c *= 1.0 - u_vignette * 0.85 * vig;

  // Film grain
  if (u_grain > 0.001) {
    float n = hash(v_uv * u_res + vec2(u_seed * 13.7, u_seed * 7.3)) - 0.5;
    c += vec3(n * u_grain * 0.22);
  }

  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export interface ClipGrader {
  canvas: HTMLCanvasElement;
  maxTextureSize: number;
  draw: (video: HTMLVideoElement, grade: ClipGrade, seed: number) => boolean;
  dispose: () => void;
}

export function createClipGrader(canvas: HTMLCanvasElement): ClipGrader | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    }) as WebGLRenderingContext | null;
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const ctx = gl;

  const compile = (type: number, src: string): WebGLShader | null => {
    const sh = ctx.createShader(type);
    if (!sh) return null;
    ctx.shaderSource(sh, src);
    ctx.compileShader(sh);
    if (!ctx.getShaderParameter(sh, ctx.COMPILE_STATUS)) {
      ctx.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(ctx.VERTEX_SHADER, VERT_SRC);
  const fs = compile(ctx.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    if (vs) ctx.deleteShader(vs);
    if (fs) ctx.deleteShader(fs);
    return null;
  }
  const prog = ctx.createProgram();
  if (!prog) return null;
  ctx.attachShader(prog, vs);
  ctx.attachShader(prog, fs);
  ctx.linkProgram(prog);
  ctx.deleteShader(vs);
  ctx.deleteShader(fs);
  if (!ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
    ctx.deleteProgram(prog);
    return null;
  }

  const buf = ctx.createBuffer();
  ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), ctx.STATIC_DRAW);
  const aPos = ctx.getAttribLocation(prog, 'a_pos');
  ctx.enableVertexAttribArray(aPos);
  ctx.vertexAttribPointer(aPos, 2, ctx.FLOAT, false, 0, 0);

  const tex = ctx.createTexture();
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);

  ctx.useProgram(prog);
  const u = {
    tex: ctx.getUniformLocation(prog, 'u_tex'),
    res: ctx.getUniformLocation(prog, 'u_res'),
    exposure: ctx.getUniformLocation(prog, 'u_exposure'),
    contrast: ctx.getUniformLocation(prog, 'u_contrast'),
    saturation: ctx.getUniformLocation(prog, 'u_saturation'),
    warmth: ctx.getUniformLocation(prog, 'u_warmth'),
    tint: ctx.getUniformLocation(prog, 'u_tint'),
    highlights: ctx.getUniformLocation(prog, 'u_highlights'),
    shadows: ctx.getUniformLocation(prog, 'u_shadows'),
    vignette: ctx.getUniformLocation(prog, 'u_vignette'),
    grain: ctx.getUniformLocation(prog, 'u_grain'),
    seed: ctx.getUniformLocation(prog, 'u_seed'),
  };
  const maxTextureSize = Math.max(2048, ctx.getParameter(ctx.MAX_TEXTURE_SIZE) as number);
  let disposed = false;

  return {
    canvas,
    maxTextureSize,
    draw(video, grade, seed) {
      if (disposed || !video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        return false;
      }
      if (canvas.width < 2 || canvas.height < 2) return false;
      try {
        ctx.viewport(0, 0, canvas.width, canvas.height);
        ctx.useProgram(prog);
        ctx.activeTexture(ctx.TEXTURE0);
        ctx.bindTexture(ctx.TEXTURE_2D, tex);
        ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGB, ctx.RGB, ctx.UNSIGNED_BYTE, video);
        ctx.uniform1i(u.tex, 0);
        ctx.uniform2f(u.res, canvas.width, canvas.height);
        ctx.uniform1f(u.exposure, grade.exposure);
        ctx.uniform1f(u.contrast, grade.contrast / 100);
        ctx.uniform1f(u.saturation, grade.saturation / 100);
        ctx.uniform1f(u.warmth, grade.warmth / 100);
        ctx.uniform1f(u.tint, grade.tint / 100);
        ctx.uniform1f(u.highlights, grade.highlights / 100);
        ctx.uniform1f(u.shadows, grade.shadows / 100);
        ctx.uniform1f(u.vignette, grade.vignette / 100);
        ctx.uniform1f(u.grain, grade.grain / 100);
        ctx.uniform1f(u.seed, seed % 997);
        ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
        return true;
      } catch {
        return false;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        ctx.deleteTexture(tex);
        ctx.deleteBuffer(buf);
        ctx.deleteProgram(prog);
      } catch {
        // context already lost
      }
    },
  };
}

export interface ClipGradeSource {
  url: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  muted: boolean;
  bitrate: number;
}

export interface GradedClipResult {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  muted: boolean;
  duration: number;
}

const EXPORT_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=h264,aac',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/**
 * Re-encodes a recorded clip through the WebGL grader in real time.
 * Resolves null when the environment cannot capture or grade the clip.
 */
export async function renderGradedClip(
  source: ClipGradeSource,
  grade: ClipGrade,
  onProgress?: (fraction: number) => void
): Promise<GradedClipResult | null> {
  if (typeof MediaRecorder === 'undefined' || typeof document === 'undefined') return null;

  const video = document.createElement('video');
  video.src = source.url;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  // Must stay unmuted for the WebAudio bridge to receive samples; it is never routed to speakers.
  video.muted = false;
  video.volume = 1;

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener('loadeddata', ok);
        video.removeEventListener('error', fail);
      };
      const ok = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const fail = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Could not open recorded clip for grading'));
      };
      const timer = setTimeout(fail, 6000);
      if (video.readyState >= 2) {
        ok();
        return;
      }
      video.addEventListener('loadeddata', ok);
      video.addEventListener('error', fail);
    });
  } catch {
    return null;
  }

  const canvas = document.createElement('canvas');
  const grader = createClipGrader(canvas);
  if (!grader) {
    video.src = '';
    return null;
  }
  if (typeof canvas.captureStream !== 'function') {
    grader.dispose();
    video.src = '';
    return null;
  }

  const srcW = video.videoWidth || source.width || 1280;
  const srcH = video.videoHeight || source.height || 720;
  let outW = Math.max(2, srcW);
  let outH = Math.max(2, srcH);
  const longEdge = Math.max(outW, outH);
  if (longEdge > grader.maxTextureSize) {
    const s = grader.maxTextureSize / longEdge;
    outW = Math.floor(outW * s);
    outH = Math.floor(outH * s);
  }
  outW -= outW % 2;
  outH -= outH % 2;
  canvas.width = Math.max(2, outW);
  canvas.height = Math.max(2, outH);

  let audioCtx: AudioContext | null = null;
  let hasAudio = false;
  const stream = canvas.captureStream(source.fps);

  if (!source.muted) {
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const elementSource = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        elementSource.connect(dest);
        const audioTrack = dest.stream.getAudioTracks()[0];
        if (audioTrack) {
          stream.addTrack(audioTrack);
          hasAudio = true;
        }
      }
    } catch {
      hasAudio = false;
    }
  }

  const videoBitsPerSecond = Math.max(1_000_000, Math.round(source.bitrate));
  const mimeType = EXPORT_MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
  let recorder: MediaRecorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond,
          audioBitsPerSecond: 128_000,
        })
      : new MediaRecorder(stream, { videoBitsPerSecond });
  } catch {
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      grader.dispose();
      stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close().catch(() => {});
      video.src = '';
      return null;
    }
  }

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let stopped = false;
  let rafId = 0;
  let rvfcId = 0;
  let frameSeed = 0;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;

  let resolveFinished: (() => void) | null = null;
  const finished = new Promise<void>((resolve) => {
    resolveFinished = resolve;
    recorder.onstop = () => resolve();
    recorder.onerror = () => resolve();
  });

  const vAny = video as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
  };

  try {
    recorder.start(500);
  } catch {
    recorder.ondataavailable = null;
    recorder.onstop = null;
    recorder.onerror = null;
    grader.dispose();
    stream.getTracks().forEach((t) => t.stop());
    if (audioCtx) void audioCtx.close().catch(() => {});
    video.src = '';
    return null;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      stopped = true;
      cancelAnimationFrame(rafId);
      if (rvfcId && typeof vAny.cancelVideoFrameCallback === 'function') {
        try {
          vAny.cancelVideoFrameCallback(rvfcId);
        } catch {
          // callback already fired
        }
      }
      if (safetyTimer) clearTimeout(safetyTimer);
      resolve();
    };
    const paint = () => {
      if (stopped) return;
      grader.draw(video, grade, frameSeed++);
    };

    const tick = () => {
      if (stopped) return;
      paint();
      const dur =
        Number.isFinite(video.duration) && video.duration > 0 ? video.duration : source.duration;
      if (dur > 0) onProgress?.(Math.min(1, video.currentTime / dur));
      if (video.ended) {
        stopRecorder();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const onVideoFrame = () => {
      if (stopped) return;
      paint();
      if (typeof vAny.requestVideoFrameCallback === 'function') {
        rvfcId = vAny.requestVideoFrameCallback(onVideoFrame);
      }
    };

    const stopRecorder = () => {
      if (stopped) return;
      done();
      onProgress?.(1);
      try {
        if (recorder.state !== 'inactive') recorder.stop();
        else resolveFinished?.();
      } catch {
        resolveFinished?.();
      }
      // Never let a stalled recorder keep the export promise pending.
      window.setTimeout(() => resolveFinished?.(), 1500);
    };

    video.addEventListener('ended', stopRecorder);
    // Safety stop in case the recorded container reports an unknown duration and never fires ended.
    const maxMs = Math.max(1500, source.duration * 1000 + 1500);
    safetyTimer = setTimeout(stopRecorder, maxMs);

    paint();
    rafId = requestAnimationFrame(tick);
    if (typeof vAny.requestVideoFrameCallback === 'function') {
      rvfcId = vAny.requestVideoFrameCallback(onVideoFrame);
    }
    video.play().catch(() => stopRecorder());
  });

  await finished;

  video.pause();
  try {
    video.removeAttribute('src');
    video.load();
  } catch {
    // ignore teardown issues
  }
  try {
    grader.dispose();
  } catch {
    // ignore
  }
  stream.getTracks().forEach((t) => t.stop());
  if (audioCtx) void audioCtx.close().catch(() => {});

  if (!chunks.length) return null;
  const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' });
  return {
    blob,
    mimeType: blob.type || 'video/webm',
    width: canvas.width,
    height: canvas.height,
    muted: source.muted || !hasAudio,
    duration: source.duration,
  };
}
