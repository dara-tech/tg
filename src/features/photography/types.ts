export interface FoodDetectionItem {
  id: string;
  name: string;
  shortName: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
  serving: string;
  confidence: number; // e.g. 0.96 -> 96%
  pinX: number; // percentage coordinate 0-100 on viewfinder
  pinY: number; // percentage coordinate 0-100 on viewfinder
  image: string;
}

export interface MealScanResult {
  id: string;
  name: string;
  timestamp: string;
  photoUrl: string;
  items: FoodDetectionItem[];
  totalCalories: number;
  totalCarbs: number;
  totalProtein: number;
  totalFat: number;
}

export interface FriendActivity {
  id: string;
  author: string;
  avatar: string;
  time: string;
  location: string;
  caption: string;
  foodImage: string;
  calories: number;
  carbs: number;
  protein: number;
  fat: number;
}

export interface SubjectDetection {
  id: string;
  type: 'person' | 'animal' | 'object';
  confidence: number;
  bounds: {
    x: number;      // normalized 0-1
    y: number;      // normalized 0-1
    width: number;  // normalized 0-1
    height: number; // normalized 0-1
  };
  importance: number; // 0-1
}

export interface FaceDetection {
  id: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  landmarks: {
    leftEye: [number, number];
    rightEye: [number, number];
    nose: [number, number];
    mouth?: [number, number];
  };
  confidence: number;
}

export interface ImageAnalysis {
  width: number;
  height: number;
  subjects: SubjectDetection[];
  faces: FaceDetection[];
  depthMap?: Float32Array;
  depthWidth?: number;
  depthHeight?: number;
  horizon?: {
    angle: number;       // in degrees (-45 to 45)
    yPosition: number;   // normalized 0-1
    confidence: number;
  };
  saliencyMap?: Float32Array;
  visualCenter: [number, number]; // normalized [x, y]
  brightness: number;  // 0-1
  contrast: number;    // 0-1
}

export interface ScoreBreakdown {
  ruleOfThirds: number;     // R: 0-100
  facePosition: number;     // F: 0-100
  subjectBalance: number;   // B: 0-100
  negativeSpace: number;    // N: 0-100
  headroom: number;         // H: 0-100
  depthDistribution: number;// D: 0-100
}

export interface CropCandidate {
  id: string;
  x: number;      // normalized 0-1
  y: number;      // normalized 0-1
  width: number;  // normalized 0-1
  height: number; // normalized 0-1
  aspectRatio: number;
  compositionScore: number; // Overall S: 0-100
  presetName: string;
  description: string;
  scoreBreakdown: ScoreBreakdown;
  warnings: string[];
}

export interface DepthResult {
  width: number;
  height: number;
  values: Float32Array;
  confidence: number;
}

export interface CameraParameters {
  x: number;             // -0.05 to +0.05
  y: number;             // -0.05 to +0.05
  zoom: number;          // 1.0 to 1.5
  rotation: number;      // -3 to +3 degrees
  depthIntensity: number;// 0 to 1
}

export type CompositionPreset =
  | 'auto'
  | 'thirds'
  | 'centered'
  | 'golden'
  | 'cinematic'
  | 'portrait'
  | 'landscape'
  | 'social';

export type AspectRatioOption = {
  label: string;
  value: number; // width / height, 0 = original
};

export type ActiveStudioTab =
  | 'recompose'
  | 'camera'
  | 'depth'
  | 'compare'
  | 'analysis';


export interface FaceDetection {
  id: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  landmarks: {
    leftEye: [number, number];
    rightEye: [number, number];
    nose: [number, number];
    mouth?: [number, number];
  };
  confidence: number;
}

export interface ImageAnalysis {
  width: number;
  height: number;
  subjects: SubjectDetection[];
  faces: FaceDetection[];
  depthMap?: Float32Array;
  depthWidth?: number;
  depthHeight?: number;
  horizon?: {
    angle: number;       // in degrees (-45 to 45)
    yPosition: number;   // normalized 0-1
    confidence: number;
  };
  saliencyMap?: Float32Array;
  visualCenter: [number, number]; // normalized [x, y]
  brightness: number;  // 0-1
  contrast: number;    // 0-1
}

export interface ScoreBreakdown {
  ruleOfThirds: number;     // R: 0-100
  facePosition: number;     // F: 0-100
  subjectBalance: number;   // B: 0-100
  negativeSpace: number;    // N: 0-100
  headroom: number;         // H: 0-100
  depthDistribution: number;// D: 0-100
}

export interface CropCandidate {
  id: string;
  x: number;      // normalized 0-1
  y: number;      // normalized 0-1
  width: number;  // normalized 0-1
  height: number; // normalized 0-1
  aspectRatio: number;
  compositionScore: number; // Overall S: 0-100
  presetName: string;
  description: string;
  scoreBreakdown: ScoreBreakdown;
  warnings: string[];
}

export interface DepthResult {
  width: number;
  height: number;
  values: Float32Array;
  confidence: number;
}

export interface CameraParameters {
  x: number;             // -0.05 to +0.05
  y: number;             // -0.05 to +0.05
  zoom: number;          // 1.0 to 1.5
  rotation: number;      // -3 to +3 degrees
  depthIntensity: number;// 0 to 1
}

export type CompositionPreset =
  | 'auto'
  | 'thirds'
  | 'centered'
  | 'golden'
  | 'cinematic'
  | 'portrait'
  | 'landscape'
  | 'social';

export type AspectRatioOption = {
  label: string;
  value: number; // width / height, 0 = original
};

export type ActiveStudioTab =
  | 'recompose'
  | 'camera'
  | 'depth'
  | 'compare'
  | 'analysis';
