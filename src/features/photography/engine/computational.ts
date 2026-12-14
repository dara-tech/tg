/**
 * Computational photography + pro monitoring helpers.
 *
 * - exposureFuse: Mertens-style exposure fusion for HDR capture
 * - averageFrames: multi-frame temporal averaging for night mode
 * - drawOverlays: highlight zebra + focus peaking painted on preview frames
 */

/** Merges multiple exposures into one tone-mapped ImageData (well-exposedness × contrast × saturation). */
export function exposureFuse(frames: ImageData[], width: number, height: number): ImageData {
  const out = new ImageData(width, height);
  if (!frames.length) return out;
  if (frames.length === 1) {
    out.data.set(frames[0].data);
    return out;
  }

  const count = width * height;
  const accR = new Float32Array(count);
  const accG = new Float32Array(count);
  const accB = new Float32Array(count);
  const accW = new Float32Array(count);
  const sigma2 = 2 * 0.22 * 0.22;

  for (const frame of frames) {
    const d = frame.data;
    for (let y = 0; y < height; y++) {
      const upRow = y > 0 ? -width : 0;
      const downRow = y < height - 1 ? width : 0;
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const p = idx * 4;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        const lx = l / 255 - 0.5;
        const wExp = Math.exp(-(lx * lx) / sigma2);

        const mean = (r + g + b) / 3;
        const sat = (Math.abs(r - mean) + Math.abs(g - mean) + Math.abs(b - mean)) / 255;

        const xl = x > 0 ? p - 4 : p;
        const xr = x < width - 1 ? p + 4 : p;
        const yu = p + upRow * 4;
        const yd = p + downRow * 4;
        const lu = 0.299 * d[yu] + 0.587 * d[yu + 1] + 0.114 * d[yu + 2];
        const ld = 0.299 * d[yd] + 0.587 * d[yd + 1] + 0.114 * d[yd + 2];
        const ll = 0.299 * d[xl] + 0.587 * d[xl + 1] + 0.114 * d[xl + 2];
        const lr = 0.299 * d[xr] + 0.587 * d[xr + 1] + 0.114 * d[xr + 2];
        const contrast = (Math.abs(lu - ld) + Math.abs(ll - lr)) / 255;

        const w = (wExp + 1e-4) * (0.4 + contrast) * (0.4 + sat);
        accR[idx] += r * w;
        accG[idx] += g * w;
        accB[idx] += b * w;
        accW[idx] += w;
      }
    }
  }

  const od = out.data;
  for (let i = 0; i < count; i++) {
    const w = accW[i] || 1;
    const p = i * 4;
    od[p] = accR[i] / w;
    od[p + 1] = accG[i] / w;
    od[p + 2] = accB[i] / w;
    od[p + 3] = 255;
  }
  return out;
}

/** Temporal mean of aligned frames — reduces sensor noise in low light. */
export function averageFrames(frames: ImageData[], width: number, height: number): ImageData {
  const out = new ImageData(width, height);
  const n = frames.length;
  if (!n) return out;
  if (n === 1) {
    out.data.set(frames[0].data);
    return out;
  }

  const count = width * height;
  const accR = new Uint32Array(count);
  const accG = new Uint32Array(count);
  const accB = new Uint32Array(count);
  for (const frame of frames) {
    const d = frame.data;
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      accR[i] += d[p];
      accG[i] += d[p + 1];
      accB[i] += d[p + 2];
    }
  }

  const od = out.data;
  for (let i = 0, p = 0; i < count; i++, p += 4) {
    od[p] = accR[i] / n;
    od[p + 1] = accG[i] / n;
    od[p + 2] = accB[i] / n;
    od[p + 3] = 255;
  }
  return out;
}

export interface OverlayOptions {
  zebra: boolean;
  peaking: boolean;
}

/** Paints preview-only pro aids in place: red focus-peaking edges and white highlight zebra stripes. */
export function drawOverlays(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: OverlayOptions
) {
  const { zebra, peaking } = opts;
  if (!zebra && !peaking) return;

  const total = width * height;
  const luma = new Uint8Array(total);
  for (let i = 0, p = 0; i < total; i++, p += 4) {
    luma[i] = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2]) >> 8;
  }

  if (peaking) {
    const threshold = 380;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const gx = Math.abs(
          luma[i - width + 1] + 2 * luma[i + 1] + luma[i + width + 1] -
            luma[i - width - 1] - 2 * luma[i - 1] - luma[i + width - 1]
        );
        const gy = Math.abs(
          luma[i + width - 1] + 2 * luma[i + width] + luma[i + width + 1] -
            luma[i - width - 1] - 2 * luma[i - width] - luma[i - width + 1]
        );
        if (gx + gy > threshold) {
          const p = i * 4;
          data[p] = 255;
          data[p + 1] = 69;
          data[p + 2] = 58;
        }
      }
    }
  }

  if (zebra) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (luma[i] >= 242 && (x + y) % 10 < 5) {
          const p = i * 4;
          data[p] = 255;
          data[p + 1] = 255;
          data[p + 2] = 255;
        }
      }
    }
  }
}
