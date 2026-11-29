/**
 * AI Smart Photography Engine - iPhone Optical Zoom System
 *
 * Implements iPhone-grade optical lens switching and continuous zoom:
 * - 0.5x (13mm Ultra Wide)
 * - 1x   (24mm Main Wide)
 * - 2x   (48mm Telephoto / Sensor Crop)
 * - 3x   (77mm Telephoto)
 *
 * Supports hardware MediaStreamTrack zoom constraints, camera device
 * lens switching (Ultra-Wide vs Wide vs Telephoto), and sensor-crop
 * fallback with 100% viewfinder-to-export capture consistency.
 */

export interface OpticalPreset {
  id: string;
  label: string;
  activeLabel: string;
  multiplier: number;
  focalLength: string;
  description: string;
}

export const IPHONE_OPTICAL_PRESETS: OpticalPreset[] = [
  {
    id: '0.5x',
    label: '.5',
    activeLabel: '.5',
    multiplier: 0.5,
    focalLength: '13mm',
    description: 'Ultra Wide',
  },
  {
    id: '1x',
    label: '1',
    activeLabel: '1x',
    multiplier: 1.0,
    focalLength: '24mm',
    description: 'Main Wide',
  },
  {
    id: '2x',
    label: '2',
    activeLabel: '2',
    multiplier: 2.0,
    focalLength: '48mm',
    description: 'Fusion Telephoto',
  },
  {
    id: '4x',
    label: '4',
    activeLabel: '4',
    multiplier: 4.0,
    focalLength: '100mm',
    description: '17 Pro Max Optical',
  },
  {
    id: '8x',
    label: '8',
    activeLabel: '8',
    multiplier: 8.0,
    focalLength: '200mm',
    description: '17 Pro Max Super Telephoto',
  },
];

/**
 * Checks if the current camera track supports hardware zoom constraints.
 */
export function getTrackZoomCapabilities(track: MediaStreamTrack | null): {
  supported: boolean;
  min: number;
  max: number;
  step: number;
} {
  if (!track || typeof (track as any).getCapabilities !== 'function') {
    return { supported: false, min: 1, max: 1, step: 0.1 };
  }

  try {
    const caps = (track as any).getCapabilities();
    if (caps && 'zoom' in caps) {
      return {
        supported: true,
        min: caps.zoom.min ?? 1,
        max: caps.zoom.max ?? 10,
        step: caps.zoom.step ?? 0.1,
      };
    }
  } catch (err) {
    console.debug('Error querying track zoom capabilities:', err);
  }

  return { supported: false, min: 1, max: 1, step: 0.1 };
}

/**
 * Applies hardware zoom constraint to the device's camera stream track.
 * Returns true if hardware zoom was successfully applied.
 */
export async function applyHardwareZoom(
  track: MediaStreamTrack | null,
  zoomMultiplier: number
): Promise<boolean> {
  if (!track || typeof (track as any).applyConstraints !== 'function') {
    return false;
  }

  const { supported, min, max } = getTrackZoomCapabilities(track);
  if (!supported) return false;

  try {
    const target = Math.max(min, Math.min(max, zoomMultiplier));
    await (track as any).applyConstraints({
      advanced: [{ zoom: target }],
    });
    return true;
  } catch (err) {
    console.debug('Hardware zoom applyConstraints failed, falling back to sensor crop:', err);
    return false;
  }
}

/**
 * Queries device video inputs to find the best physical camera device (Ultra Wide, Telephoto, Wide)
 * if the user's browser grants device enumeration labels.
 */
export async function findPhysicalCameraDevice(
  zoomMultiplier: number
): Promise<string | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return null;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    if (videoInputs.length <= 1) return null;

    if (zoomMultiplier <= 0.7) {
      // Find Ultra Wide camera
      const ultraWide = videoInputs.find((d) =>
        /ultra[\s-]?wide|0\.5/i.test(d.label)
      );
      if (ultraWide) return ultraWide.deviceId;
    } else if (zoomMultiplier >= 3.5) {
      // Find Telephoto / Periscope camera for 4x / 8x
      const tele = videoInputs.find((d) =>
        /telephoto|tele|periscope|tetraprism|4x|5x|8x/i.test(d.label)
      );
      if (tele) return tele.deviceId;
    } else {
      // Standard Wide camera (back camera, not front, not ultrawide)
      const wide = videoInputs.find(
        (d) =>
          /back|rear|environment/i.test(d.label) &&
          !/ultra[\s-]?wide/i.test(d.label) &&
          !/telephoto/i.test(d.label)
      );
      if (wide) return wide.deviceId;
    }
  } catch {
    // Permission or enumeration blocked
  }

  return null;
}

/**
 * Calculates sensor-crop bounding box when digital/sensor-crop zoom is used.
 * Used for both live viewfinder scaling and high-resolution snapshot capture.
 */
export function calculateSensorCrop(
  sourceW: number,
  sourceH: number,
  zoomMultiplier: number
): { sx: number; sy: number; sw: number; sh: number } {
  const zoom = Math.max(0.5, zoomMultiplier);

  if (zoom <= 1.0) {
    // 0.5x - 1.0x wide frame
    return { sx: 0, sy: 0, sw: sourceW, sh: sourceH };
  }

  const sw = Math.round(sourceW / zoom);
  const sh = Math.round(sourceH / zoom);
  const sx = Math.round((sourceW - sw) / 2);
  const sy = Math.round((sourceH - sh) / 2);

  return { sx, sy, sw, sh };
}
