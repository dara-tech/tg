import type { ImageAnalysis, CropCandidate, ScoreBreakdown } from '../types';

/**
 * Smart Composition Engine:
 * Generates candidate crop windows based on photography rules:
 * - Rule of Thirds
 * - Golden Ratio
 * - Face & Eye-line alignment
 * - Negative space balance
 * - Headroom safety
 *
 * Scores each candidate using:
 * S = 0.25R + 0.25F + 0.15B + 0.15N + 0.10H + 0.10D
 */
export function generateCompositionSuggestions(
  analysis: ImageAnalysis,
  targetAspectRatio = 0 // 0 means preserve original image ratio
): CropCandidate[] {
  const origAspect = analysis.width / analysis.height;
  const targetAspect = targetAspectRatio > 0 ? targetAspectRatio : origAspect;
  // Crop boxes are normalized to image coordinates, so the pixel aspect ratio
  // must be divided by the source image's aspect to keep it in pixel space.
  const normAspect = targetAspect / origAspect;

  const primarySubject = analysis.subjects[0];
  const primaryFace = analysis.faces[0];

  // Raw candidates list
  const rawCandidates: {
    presetName: string;
    description: string;
    crop: { x: number; y: number; width: number; height: number };
  }[] = [];

  // --- 1. Candidate: Rule of Thirds Optimization ---
  const thirdsCrop = computeThirdsCrop(analysis, normAspect);
  rawCandidates.push({
    presetName: 'Rule of Thirds',
    description: 'Places main subject at the optimal intersection of visual interest.',
    crop: thirdsCrop,
  });

  // --- 2. Candidate: Centered Symmetry ---
  const centeredCrop = computeCenteredCrop(analysis, normAspect);
  rawCandidates.push({
    presetName: 'Centered Symmetry',
    description: 'Classic balanced framing, ideal for portraits and direct eye contact.',
    crop: centeredCrop,
  });

  // --- 3. Candidate: Golden Ratio / Phi Grid (0.618) ---
  const goldenCrop = computeGoldenRatioCrop(analysis, normAspect);
  rawCandidates.push({
    presetName: 'Golden Ratio',
    description: 'Harmonious natural spiral proportion (1 : 1.618) for artistic depth.',
    crop: goldenCrop,
  });

  // --- 4. Candidate: Cinematic Reframe ---
  const cinematicCrop = computeCinematicCrop(analysis, normAspect);
  rawCandidates.push({
    presetName: 'Cinematic Narrative',
    description: 'Wide panoramic feel with dynamic leading negative space.',
    crop: cinematicCrop,
  });

  // --- 5. Candidate: Close-up Portrait / Tight Focus ---
  const portraitCrop = computeTightPortraitCrop(analysis, normAspect);
  rawCandidates.push({
    presetName: 'Intimate Portrait',
    description: 'Emphasizes facial expressions with tailored professional headroom.',
    crop: portraitCrop,
  });

  // --- 6. Candidate: Balanced Overall ---
  const balancedCrop = computeBalancedCrop(analysis, normAspect);
  rawCandidates.push({
    presetName: 'Best Overall',
    description: 'AI-calculated optimal trade-off between negative space and subject safety.',
    crop: balancedCrop,
  });

  // Score, validate, and rank each candidate
  const evaluatedCandidates: CropCandidate[] = rawCandidates.map((c, idx) => {
    const clampedCrop = clampCropToBounds(c.crop, normAspect, analysis);
    const { totalScore, breakdown, warnings } = scoreCrop(clampedCrop, analysis);

    return {
      id: `crop_${idx}_${c.presetName.toLowerCase().replace(/\s+/g, '_')}`,
      x: clampedCrop.x,
      y: clampedCrop.y,
      width: clampedCrop.width,
      height: clampedCrop.height,
      aspectRatio: targetAspect,
      compositionScore: totalScore,
      presetName: c.presetName,
      description: c.description,
      scoreBreakdown: breakdown,
      warnings,
    };
  });

  // Sort by score descending and return top 5 unique framing recommendations
  return evaluatedCandidates
    .sort((a, b) => b.compositionScore - a.compositionScore)
    .slice(0, 5);
}

/**
 * Calculates composition score for a crop candidate
 * S = 0.25R + 0.25F + 0.15B + 0.15N + 0.10H + 0.10D
 */
export function scoreCrop(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): { totalScore: number; breakdown: ScoreBreakdown; warnings: string[] } {
  const warnings: string[] = [];

  // R: Rule of thirds alignment score (0 - 100)
  const R = calculateRuleOfThirdsScore(crop, analysis);

  // F: Face and eye-line positioning score (0 - 100)
  const { score: F, faceWarnings } = calculateFaceScore(crop, analysis);
  warnings.push(...faceWarnings);

  // B: Subject balance (0 - 100)
  const B = calculateSubjectBalanceScore(crop, analysis);

  // N: Negative space balance (0 - 100)
  const N = calculateNegativeSpaceScore(crop, analysis);

  // H: Headroom and safe margins (0 - 100)
  const H = calculateHeadroomScore(crop, analysis);

  // D: Depth and visual distribution (0 - 100)
  const D = calculateDepthDistributionScore(crop, analysis);

  // Weighted sum formula from specification:
  // S = 0.25R + 0.25F + 0.15B + 0.15N + 0.10H + 0.10D
  let S = 0.25 * R + 0.25 * F + 0.15 * B + 0.15 * N + 0.10 * H + 0.10 * D;

  // Penalize unsafe cuts
  if (warnings.length > 0) {
    S = Math.max(30, S - 15 * warnings.length);
  }

  const breakdown: ScoreBreakdown = {
    ruleOfThirds: Math.round(R),
    facePosition: Math.round(F),
    subjectBalance: Math.round(B),
    negativeSpace: Math.round(N),
    headroom: Math.round(H),
    depthDistribution: Math.round(D),
  };

  return {
    totalScore: Math.min(99, Math.max(50, Math.round(S))),
    breakdown,
    warnings,
  };
}

/**
 * R: Calculates alignment of main subject / face with the 1/3 and 2/3 grid lines
 */
function calculateRuleOfThirdsScore(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): number {
  const targetX1 = crop.x + crop.width * (1 / 3);
  const targetX2 = crop.x + crop.width * (2 / 3);
  const targetY1 = crop.y + crop.height * (1 / 3);
  const targetY2 = crop.y + crop.height * (2 / 3);

  const subject = analysis.subjects[0];
  if (!subject) return 75;

  const subjCenterX = subject.bounds.x + subject.bounds.width / 2;
  const subjCenterY = subject.bounds.y + subject.bounds.height / 3; // eye/chest level

  // Distance to closest vertical third line
  const distXV1 = Math.abs(subjCenterX - targetX1) / crop.width;
  const distXV2 = Math.abs(subjCenterX - targetX2) / crop.width;
  const minXDist = Math.min(distXV1, distXV2);

  // Distance to upper horizontal third line (standard eye line)
  const minYDist = Math.abs(subjCenterY - targetY1) / crop.height;

  const xScore = Math.max(0, 100 - minXDist * 300);
  const yScore = Math.max(0, 100 - minYDist * 250);

  return (xScore + yScore) / 2;
}

/**
 * F: Face positioning & eye line validation
 */
function calculateFaceScore(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): { score: number; faceWarnings: string[] } {
  const warnings: string[] = [];
  if (analysis.faces.length === 0) {
    return { score: 85, faceWarnings: [] };
  }

  let totalFaceScore = 0;
  for (const face of analysis.faces) {
    // Check if face is cropped out
    const faceRight = face.bounds.x + face.bounds.width;
    const faceBottom = face.bounds.y + face.bounds.height;
    const cropRight = crop.x + crop.width;
    const cropBottom = crop.y + crop.height;

    const isCutLeft = face.bounds.x < crop.x;
    const isCutRight = faceRight > cropRight;
    const isCutTop = face.bounds.y < crop.y;
    const isCutBottom = faceBottom > cropBottom;

    if (isCutLeft || isCutRight || isCutTop || isCutBottom) {
      warnings.push(`Face is partially cropped by frame edge`);
      totalFaceScore += 30;
      continue;
    }

    // Desirable eye-line: upper 30-40% of the frame
    const eyeYInCrop = (face.landmarks.leftEye[1] - crop.y) / crop.height;
    const eyeDistFromIdeal = Math.abs(eyeYInCrop - 0.33);
    const eyeScore = Math.max(20, 100 - eyeDistFromIdeal * 250);

    totalFaceScore += eyeScore;
  }

  return {
    score: totalFaceScore / analysis.faces.length,
    faceWarnings: warnings,
  };
}

/**
 * B: Subject balance in frame
 */
function calculateSubjectBalanceScore(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): number {
  const visualCenterX = (analysis.visualCenter[0] - crop.x) / crop.width;
  const visualCenterY = (analysis.visualCenter[1] - crop.y) / crop.height;

  // Good balance is when visual center sits between 0.35 and 0.65 horizontally
  const xDist = Math.abs(visualCenterX - 0.5);
  const yDist = Math.abs(visualCenterY - 0.5);

  const balanceScore = Math.max(40, 100 - (xDist * 120 + yDist * 80));
  return balanceScore;
}

/**
 * N: Negative-space distribution
 */
function calculateNegativeSpaceScore(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): number {
  const subject = analysis.subjects[0];
  if (!subject) return 80;

  // Subject area vs crop area ratio
  const subjArea = subject.bounds.width * subject.bounds.height;
  const cropArea = crop.width * crop.height;
  const occupancy = subjArea / cropArea;

  // Optimal occupancy in photography is usually 25% to 55%
  if (occupancy >= 0.25 && occupancy <= 0.60) {
    return 95;
  } else if (occupancy < 0.25) {
    // Too much empty space
    return Math.max(50, 95 - (0.25 - occupancy) * 180);
  } else {
    // Too cramped
    return Math.max(50, 95 - (occupancy - 0.6) * 150);
  }
}

/**
 * H: Headroom and safe top margin
 */
function calculateHeadroomScore(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): number {
  if (analysis.faces.length === 0) return 85;
  const face = analysis.faces[0];

  const topGap = (face.bounds.y - crop.y) / crop.height;
  // Ideal headroom is around 8% to 18% of frame height
  if (topGap >= 0.08 && topGap <= 0.22) {
    return 98;
  } else if (topGap < 0.08) {
    // Dangerous cutting top of head
    return Math.max(20, 100 - (0.08 - topGap) * 600);
  } else {
    // Too much empty headroom above head
    return Math.max(50, 100 - (topGap - 0.22) * 180);
  }
}

/**
 * D: Depth and vertical visual gradient distribution
 */
function calculateDepthDistributionScore(
  crop: { x: number; y: number; width: number; height: number },
  analysis: ImageAnalysis
): number {
  // If horizon exists, check if it aligns with lower or upper third
  if (analysis.horizon && analysis.horizon.confidence > 0.5) {
    const horizonInCrop = (analysis.horizon.yPosition - crop.y) / crop.height;
    const distToThird1 = Math.abs(horizonInCrop - 0.33);
    const distToThird2 = Math.abs(horizonInCrop - 0.67);
    const minDist = Math.min(distToThird1, distToThird2);
    return Math.max(50, 100 - minDist * 180);
  }
  return 82;
}

// -------------------------------------------------------------
// Generator Functions for Various Presets
// -------------------------------------------------------------

function computeThirdsCrop(analysis: ImageAnalysis, aspect: number) {
  const subj = analysis.subjects[0];
  const targetX = subj ? subj.bounds.x + subj.bounds.width * 0.5 : 0.5;
  const targetY = subj ? subj.bounds.y + subj.bounds.height * 0.4 : 0.5;

  // Make crop encompass subject comfortably
  const scale = 0.85;
  return buildCropAroundPoint(targetX, targetY, scale, aspect);
}

function computeCenteredCrop(analysis: ImageAnalysis, aspect: number) {
  const subj = analysis.subjects[0];
  const cx = subj ? subj.bounds.x + subj.bounds.width * 0.5 : 0.5;
  const cy = subj ? subj.bounds.y + subj.bounds.height * 0.5 : 0.5;

  const scale = 0.88;
  return buildCropAroundPoint(cx, cy, scale, aspect);
}

function computeGoldenRatioCrop(analysis: ImageAnalysis, aspect: number) {
  const subj = analysis.subjects[0];
  // Align to 0.618 golden spiral focal line
  const focalX = subj ? subj.bounds.x + subj.bounds.width * 0.4 : 0.618;
  const focalY = subj ? subj.bounds.y + subj.bounds.height * 0.38 : 0.382;

  const scale = 0.82;
  return buildCropAroundPoint(focalX, focalY, scale, aspect);
}

function computeCinematicCrop(analysis: ImageAnalysis, aspect: number) {
  const subj = analysis.subjects[0];
  const cx = subj ? subj.bounds.x + subj.bounds.width * 0.45 : 0.5;
  const cy = subj ? subj.bounds.y + subj.bounds.height * 0.45 : 0.5;

  const scale = 0.78;
  return buildCropAroundPoint(cx, cy, scale, aspect);
}

function computeTightPortraitCrop(analysis: ImageAnalysis, aspect: number) {
  if (analysis.faces.length > 0) {
    const face = analysis.faces[0];
    const cx = face.bounds.x + face.bounds.width * 0.5;
    const cy = face.bounds.y + face.bounds.height * 0.55;
    const scale = Math.max(0.45, Math.min(0.75, face.bounds.height * 2.4));
    return buildCropAroundPoint(cx, cy, scale, aspect);
  }
  return buildCropAroundPoint(0.5, 0.45, 0.7, aspect);
}

function computeBalancedCrop(analysis: ImageAnalysis, aspect: number) {
  const [vx, vy] = analysis.visualCenter;
  const scale = 0.92;
  return buildCropAroundPoint(vx, vy, scale, aspect);
}

function buildCropAroundPoint(
  cx: number,
  cy: number,
  scale: number,
  aspect: number
) {
  let w = scale;
  let h = scale;

  if (aspect >= 1) {
    // Landscape-oriented crop
    w = scale;
    h = scale / aspect;
  } else {
    // Portrait-oriented crop
    h = scale;
    w = scale * aspect;
  }

  // Ensure dimensions <= 1.0
  if (w > 1.0) {
    w = 1.0;
    h = 1.0 / aspect;
  }
  if (h > 1.0) {
    h = 1.0;
    w = 1.0 * aspect;
  }

  const x = cx - w * 0.5;
  const y = cy - h * 0.45;

  return { x, y, width: w, height: h };
}

function clampCropToBounds(
  crop: { x: number; y: number; width: number; height: number },
  aspect: number,
  analysis: ImageAnalysis
) {
  let w = Math.min(1.0, Math.max(0.2, crop.width));
  let h = Math.min(1.0, Math.max(0.2, crop.height));

  // Maintain aspect ratio strictly
  if (aspect >= 1) {
    h = w / aspect;
    if (h > 1.0) {
      h = 1.0;
      w = h * aspect;
    }
  } else {
    w = h * aspect;
    if (w > 1.0) {
      w = 1.0;
      h = w / aspect;
    }
  }

  let x = Math.max(0, Math.min(1.0 - w, crop.x));
  let y = Math.max(0, Math.min(1.0 - h, crop.y));

  return { x, y, width: w, height: h };
}
