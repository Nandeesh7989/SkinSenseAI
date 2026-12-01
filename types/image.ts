export interface ImageQualityBreakdown {
  resolution: "Good" | "Sufficient" | "Low";
  brightness: "Good" | "Slightly Dark" | "Slightly Bright" | "Extreme";
  sharpness: "Sharp" | "Acceptable" | "Blurry";
  exposure: "Balanced" | "Uneven Lighting" | "High Contrast" | "Uneven Shadows" | "Low Contrast";
  face_visibility?: string;
  averageLuminance?: number;
  contrastStd?: number;
  laplacianVariance?: number;
  width?: number;
  height?: number;
}

export interface ImageQualityValidationResult {
  isValid: boolean;
  score: number; // 0 - 100
  breakdown: ImageQualityBreakdown;
  status: "good" | "warning" | "error";
  messages: string[];
  warnings: string[];
  errors: string[];
}

export interface SkinImageRecord {
  id: string;
  userId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  width: number;
  height: number;
  qualityScore: number;
  qualityBreakdown: ImageQualityBreakdown;
  originalImageUrl: string;
  processedImageUrl: string;
  status: "ready_for_analysis" | "preprocessed" | "analyzing" | "completed" | "insufficient_quality";
  createdAt: string;
  updatedAt: string;
}

export interface PreprocessingStepProgress {
  step: number;
  name: string;
  description: string;
  status: "pending" | "processing" | "completed" | "error";
}

export interface ImageUploadResponse {
  success: boolean;
  imageId: string;
  qualityScore: number;
  qualityBreakdown: ImageQualityBreakdown;
  originalImageUrl: string;
  processedImageUrl: string;
  status: string;
  message?: string;
  record?: SkinImageRecord;
}
