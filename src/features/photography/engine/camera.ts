import type { CameraParameters, DepthResult } from '../types';

/**
 * 2.5D Virtual Camera & Parallax Renderer:
 * Displaces image pixels based on depth map:
 * Foreground elements move more intensely than distant background,
 * simulating physical camera repositioning and perspective shift.
 */
export function renderVirtualCamera(
  sourceCanvas: HTMLCanvasElement,
  depth: DepthResult,
  camera: CameraParameters,
  targetCanvas: HTMLCanvasElement
) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  // Cap the per-pixel pass so high-megapixel captures stay interactive while dragging
  const scale = Math.min(1, 1024 / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  targetCanvas.width = width;
  targetCanvas.height = height;

  let src: Uint8ClampedArray;
  if (scale < 1) {
    const downCanvas = document.createElement('canvas');
    downCanvas.width = width;
    downCanvas.height = height;
    const downCtx = downCanvas.getContext('2d', { willReadFrequently: true });
    if (!downCtx) return;
    downCtx.drawImage(sourceCanvas, 0, 0, width, height);
    src = downCtx.getImageData(0, 0, width, height).data;
  } else {
    const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) return;
    src = srcCtx.getImageData(0, 0, width, height).data;
  }

  const dstCtx = targetCanvas.getContext('2d');
  if (!dstCtx) return;

  const dstData = dstCtx.createImageData(width, height);
  const dst = dstData.data;

  const dw = depth.width;
  const dh = depth.height;
  const depthValues = depth.values;

  // Maximum parallax displacement in pixels
  const maxShiftX = camera.x * width * 1.5 * camera.depthIntensity;
  const maxShiftY = camera.y * height * 1.5 * camera.depthIntensity;
  const zoom = camera.zoom;
  const rad = (camera.rotation * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);

  const cx = width / 2;
  const cy = height / 2;

  // Step 1: Forward/Reverse mapping with depth displacement
  for (let y = 0; y < height; y++) {
    // Normalized depth lookup coordinates
    const dyIdx = Math.min(dh - 1, Math.floor((y / height) * dh));

    for (let x = 0; x < width; x++) {
      const dxIdx = Math.min(dw - 1, Math.floor((x / width) * dw));
      const z = depthValues[dyIdx * dw + dxIdx]; // 0.0 to 1.0 (1.0 = foreground)

      // Foreground (z near 1) shifts with camera; background (z near 0) remains stable
      const parallaxFactor = (z - 0.4);
      const shiftX = maxShiftX * parallaxFactor;
      const shiftY = maxShiftY * parallaxFactor;

      // Centered rotation and zoom
      let rx = (x - cx) / zoom;
      let ry = (y - cy) / zoom;

      const rotX = rx * cosR - ry * sinR + cx - shiftX;
      const rotY = rx * sinR + ry * cosR + cy - shiftY;

      const srcX = Math.round(rotX);
      const srcY = Math.round(rotY);

      const dIdx = (y * width + x) * 4;

      if (srcX >= 0 && srcX < width && srcY >= 0 && srcY < height) {
        const sIdx = (srcY * width + srcX) * 4;
        dst[dIdx] = src[sIdx];
        dst[dIdx + 1] = src[sIdx + 1];
        dst[dIdx + 2] = src[sIdx + 2];
        dst[dIdx + 3] = 255;
      } else {
        // Edge clamping for missing regions (safe outpainting)
        const clampX = Math.max(0, Math.min(width - 1, srcX));
        const clampY = Math.max(0, Math.min(height - 1, srcY));
        const sIdx = (clampY * width + clampX) * 4;
        dst[dIdx] = src[sIdx];
        dst[dIdx + 1] = src[sIdx + 1];
        dst[dIdx + 2] = src[sIdx + 2];
        dst[dIdx + 3] = 255;
      }
    }
  }

  dstCtx.putImageData(dstData, 0, 0);
}
