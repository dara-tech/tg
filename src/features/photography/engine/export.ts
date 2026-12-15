import type { CropCandidate } from '../types';
import { applyLightingToCanvas, type LightingMode } from './lighting';

export interface ExportOptions {
  format: 'image/jpeg' | 'image/png' | 'image/webp';
  quality: number; // 0.1 to 1.0
  customFilename?: string;
  cssFilter?: string;
  lightingMode?: LightingMode;
  lightingIntensity?: number;
  ambientLux?: number;
}

/**
 * Renders the chosen crop framing at full original source resolution
 * and triggers immediate local device download.
 */
export async function exportComposedPhotograph(
  sourceImage: HTMLImageElement | HTMLCanvasElement,
  crop?: CropCandidate | null,
  options: ExportOptions = { format: 'image/jpeg', quality: 0.95 }
): Promise<string> {
  const origW = 'naturalWidth' in sourceImage ? sourceImage.naturalWidth : sourceImage.width;
  const origH = 'naturalHeight' in sourceImage ? sourceImage.naturalHeight : sourceImage.height;

  const actualCrop: CropCandidate = crop || {
    id: 'crop_original',
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    aspectRatio: origW / origH,
    compositionScore: 100,
    presetName: 'Original Shot',
    description: 'Full frame composition',
    scoreBreakdown: {
      ruleOfThirds: 100,
      facePosition: 100,
      subjectBalance: 100,
      negativeSpace: 100,
      headroom: 100,
      depthDistribution: 100,
    },
    warnings: [],
  };

  // Calculate pixel bounds from normalized crop
  const pxX = Math.round(actualCrop.x * origW);
  const pxY = Math.round(actualCrop.y * origH);
  const pxW = Math.round(actualCrop.width * origW);
  const pxH = Math.round(actualCrop.height * origH);

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = pxW;
  exportCanvas.height = pxH;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = exportCanvas.getContext('2d', { colorSpace: 'display-p3' });
  } catch {}
  if (!ctx) ctx = exportCanvas.getContext('2d');
  if (!ctx) throw new Error('Could not get export context');

  // Apply EXACT same GPU shader filter as live viewfinder for 100% consistency
  if (options.cssFilter && options.cssFilter !== 'none') {
    try {
      ctx.filter = options.cssFilter;
    } catch {}
  }

  // Draw crisp high resolution crop
  ctx.drawImage(
    sourceImage,
    pxX,
    pxY,
    pxW,
    pxH,
    0,
    0,
    pxW,
    pxH
  );

  // If ctx.filter was not supported or not applied, fallback to CPU tone curve
  if (
    (!ctx.filter || ctx.filter === 'none') &&
    options.lightingMode &&
    options.lightingMode !== 'off'
  ) {
    applyLightingToCanvas(
      ctx,
      pxW,
      pxH,
      options.lightingMode,
      options.lightingIntensity ?? 1.0,
      options.ambientLux ?? 0.5
    );
  }

  return new Promise((resolve, reject) => {
    exportCanvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Export blob creation failed'));
          return;
        }

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const ext = options.format === 'image/png' ? 'png' : options.format === 'image/webp' ? 'webp' : 'jpg';
        a.href = url;
        a.download = options.customFilename || `ai_recomposed_${actualCrop.presetName.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        resolve(url);
      },
      options.format,
      options.quality
    );
  });
}

/**
 * Renders the chosen crop framing at full original source resolution
 * and returns the high-quality Blob without downloading.
 */
export async function getComposedPhotographBlob(
  sourceImage: HTMLImageElement | HTMLCanvasElement,
  crop?: CropCandidate | null,
  options: ExportOptions = { format: 'image/jpeg', quality: 1.0 }
): Promise<Blob> {
  const origW = 'naturalWidth' in sourceImage ? sourceImage.naturalWidth : sourceImage.width;
  const origH = 'naturalHeight' in sourceImage ? sourceImage.naturalHeight : sourceImage.height;

  const actualCrop: CropCandidate = crop || {
    id: 'crop_original',
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    aspectRatio: origW / origH,
    compositionScore: 100,
    presetName: 'Original Shot',
    description: 'Full frame composition',
    scoreBreakdown: {
      ruleOfThirds: 100,
      facePosition: 100,
      subjectBalance: 100,
      negativeSpace: 100,
      headroom: 100,
      depthDistribution: 100,
    },
    warnings: [],
  };

  const pxX = Math.round(actualCrop.x * origW);
  const pxY = Math.round(actualCrop.y * origH);
  const pxW = Math.round(actualCrop.width * origW);
  const pxH = Math.round(actualCrop.height * origH);

  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = pxW;
  exportCanvas.height = pxH;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = exportCanvas.getContext('2d', { colorSpace: 'display-p3' });
  } catch {}
  if (!ctx) ctx = exportCanvas.getContext('2d');
  if (!ctx) throw new Error('Could not get export context');

  if (options.cssFilter && options.cssFilter !== 'none') {
    try {
      ctx.filter = options.cssFilter;
    } catch {}
  }

  ctx.drawImage(sourceImage, pxX, pxY, pxW, pxH, 0, 0, pxW, pxH);

  if (
    (!ctx.filter || ctx.filter === 'none') &&
    options.lightingMode &&
    options.lightingMode !== 'off'
  ) {
    applyLightingToCanvas(
      ctx,
      pxW,
      pxH,
      options.lightingMode,
      options.lightingIntensity ?? 1.0,
      options.ambientLux ?? 0.5
    );
  }

  return new Promise((resolve, reject) => {
    exportCanvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Export blob creation failed'));
        else resolve(blob);
      },
      options.format,
      options.quality
    );
  });
}
