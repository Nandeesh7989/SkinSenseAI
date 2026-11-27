export interface SkinCharacteristicsScores {
  acne_like: number; // 0.00 to 1.00
  pigmentation: number;
  dark_spots: number;
  redness: number;
  dryness: number;
  oiliness: number;
  uneven_texture: number;
}

export interface CharacteristicDetail {
  key: keyof SkinCharacteristicsScores;
  name: string;
  score: number; // 0.00 to 1.00
  percentage: number; // 0 to 100
  level: "Low" | "Moderate" | "Prominent";
  isStrongFinding: boolean; // >= ANALYSIS_THRESHOLD (0.50)
  description: string;
  clinicalNote: string;
}

export interface ModelInfo {
  name: string; // e.g. "EfficientNet-B0-Skin"
  version: string; // e.g. "v1.2.0"
  architecture: "EfficientNet" | "MobileNet" | "ResNet" | "VGG16";
  isDemoMode: boolean;
  statusLabel: "AI Model Analysis" | "Demo Analysis";
  inferenceDevice: "CPU" | "CUDA/GPU";
}

export interface ExplainabilityData {
  method: "Grad-CAM" | "Grad-CAM++" | "Feature-Activation-Map";
  heatmapDataUrl?: string;
  label: "Model Attention Visualization";
  featureExplanations: string[];
  disclaimer: string;
}

export interface QuestionnaireCorrelation {
  skinType?: string;
  sensitivity?: string;
  currentRoutine?: string;
  reportedConcerns?: string[];
  matchedConcerns: string[];
  additionalVisualFindings: string[];
}

export interface SkinAnalysisRecord {
  id: string;
  userId: string;
  imageId: string;
  imageThumbnailUrl?: string;
  status: "processing" | "completed" | "failed";
  modelInfo: ModelInfo;
  scores: SkinCharacteristicsScores;
  characteristicDetails: CharacteristicDetail[];
  strongFindings: CharacteristicDetail[];
  summary: string;
  explainability: ExplainabilityData;
  questionnaireContext?: QuestionnaireCorrelation;
  createdAt: string;
  updatedAt: string;
}

export interface StartAnalysisRequest {
  image_id: string;
  user_id?: string;
}

export interface StartAnalysisResponse {
  analysis_id: string;
  status: "completed" | "processing";
  message?: string;
  record?: SkinAnalysisRecord;
}

