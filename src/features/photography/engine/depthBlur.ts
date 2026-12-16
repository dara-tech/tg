/**
 * Depth-of-field synthesis from a shallow monocular depth field (pure, worker-safe).
 *
 * Pixels far from the chosen focal plane are blended toward progressively
 * larger box-blurred copies of the frame, producing a smooth focus falloff
 * while keeping the focal plane crisp.
 */

export interface DepthField {
  width: number;
  height: number;
  values: Float32Array;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function boxBlurRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  passes = 2
): Uint8ClampedArray {
  const r = Math.max(1, Math.round(radius));
  let cur = new Uint8ClampedArray(src);
  const tmp = new Uint8ClampedArray(src.length);
  const inv = 1 / (2 * r + 1);
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let x = -r; x <= r; x++) {
        const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
        const p = row + cx * 4;
        sr += cur[p];
        sg += cur[p + 1];
        sb += cur[p + 2];
      }
      for (let x = 0; x < width; x++) {
        const o = row + x * 4;
        tmp[o] = sr * inv;
        tmp[o + 1] = sg * inv;
        tmp[o + 2] = sb * inv;
        tmp[o + 3] = cur[o + 3];
        const addX = x + r + 1 >= width ? width - 1 : x + r + 1;
        const remX = x - r < 0 ? 0 : x - r;
        const pa = row + addX * 4;
        const pr = row + remX * 4;
        sr += cur[pa] - cur[pr];
        sg += cur[pa + 1] - cur[pr + 1];
        sb += cur[pa + 2] - cur[pr + 2];
      }
    }
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let y = -r; y <= r; y++) {
        const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
        const p = (cy * width + x) * 4;
        sr += tmp[p];
        sg += tmp[p + 1];
        sb += tmp[p + 2];
      }
      for (let y = 0; y < height; y++) {
        const o = (y * width + x) * 4;
        cur[o] = sr * inv;
        cur[o + 1] = sg * inv;
        cur[o + 2] = sb * inv;
        const addY = y + r + 1 >= height ? height - 1 : y + r + 1;
        const remY = y - r < 0 ? 0 : y - r;
        const pa = (addY * width + x) * 4;
        const pr = (remY * width + x) * 4;
        sr += tmp[pa] - tmp[pr];
        sg += tmp[pa + 1] - tmp[pr + 1];
        sb += tmp[pa + 2] - tmp[pr + 2];
      }
    }
  }
  return cur;
}

/**
 * Applies depth-driven lens blur. `focus` is the depth value kept sharp
 * (0 = far plane, 1 = near plane); `strength` scales the maximum blur (0..100).
 */
export function depthBlurBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  depth: DepthField,
  strength: number,
  focus: number
): Uint8ClampedArray {
  const k = clamp(strength, 0, 100) / 100;
  if (k <= 0.01) return data;
  const f = clamp(focus, 0, 1);
  const maxR = Math.max(2, Math.round(Math.min(width, height) * 0.015 * k));
  const r1 = Math.max(1, Math.round(maxR * 0.35));
  const r2 = Math.max(r1 + 1, Math.round(maxR * 0.7));
  const r3 = Math.max(r2 + 1, maxR);
  const layer1 = boxBlurRGBA(data, width, height, r1, 2);
  const layer2 = boxBlurRGBA(data, width, height, r2, 2);
  const layer3 = boxBlurRGBA(data, width, height, r3, 2);

  const out = new Uint8ClampedArray(data.length);
  const dw = depth.width;
  const dh = depth.height;
  const dv = depth.values;
  const xRatio = dw / Math.max(1, width);
  const yRatio = dh / Math.max(1, height);
  const rowIdx = new Int32Array(height);
  for (let y = 0; y < height; y++) {
    rowIdx[y] = Math.min(dh - 1, Math.floor(y * yRatio)) * dw;
  }
  const colIdx = new Int32Array(width);
  for (let x = 0; x < width; x++) {
    colIdx[x] = Math.min(dw - 1, Math.floor(x * xRatio));
  }

  for (let y = 0; y < height; y++) {
    const dRow = rowIdx[y];
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      const p = row + x * 4;
      const z = dv[dRow + colIdx[x]];
      const dist = Math.abs(z - f);
      const t = clamp((dist - 0.03) / 0.5, 0, 1);
      const b = k * (t * t * (3 - 2 * t)) * 3;
      let or = data[p];
      let og = data[p + 1];
      let ob = data[p + 2];
      if (b > 0.001) {
        if (b <= 1) {
          const w = b;
          or += (layer1[p] - or) * w;
          og += (layer1[p + 1] - og) * w;
          ob += (layer1[p + 2] - ob) * w;
        } else if (b <= 2) {
          const w = b - 1;
          or = layer1[p] + (layer2[p] - layer1[p]) * w;
          og = layer1[p + 1] + (layer2[p + 1] - layer1[p + 1]) * w;
          ob = layer1[p + 2] + (layer2[p + 2] - layer1[p + 2]) * w;
        } else {
          const w = Math.min(1, b - 2);
          or = layer2[p] + (layer3[p] - layer2[p]) * w;
          og = layer2[p + 1] + (layer3[p + 1] - layer2[p + 1]) * w;
          ob = layer2[p + 2] + (layer3[p + 2] - layer2[p + 2]) * w;
        }
      }
      out[p] = or;
      out[p + 1] = og;
      out[p + 2] = ob;
      out[p + 3] = 255;
    }
  }
  return out;
}
