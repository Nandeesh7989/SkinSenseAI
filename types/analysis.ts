export interface SkinCharacteristicsScores {
  acne_like: number;
  pigmentation: number;
  dark_spots: number;
  redness: number;
  dryness: number;
  oiliness: number;
  uneven_texture: number;
  uneven_tone?: number;
  visible_pores?: number;
  dullness?: number;
}

export interface CharacteristicDetail {
  key: keyof SkinCharacteristicsScores | string;
  name: string;
  score: number; // 0.00 to 1.00
  percentage: number; // 0 to 100
  level: "Low" | "Moderate" | "Prominent";
  signalStrength?: string;
  status?: "detected" | "low_signal" | "insufficient_evidence";
  confidence?: number;
  affectedRegions?: string[];
  isStrongFinding: boolean;
  description: string;
  clinicalNote?: string;
  evidence?: string;
}

export interface SkinTypeClassification {
  key: string;
  label: string;
  confidence: number | null;
  tzoneOiliness?: number;
  cheekOiliness?: number;
  cheekDryness?: number;
  evidence: string;
}

export interface RegionalSignalSummary {
  region: string;
  coveragePct: number;
  dominantSignal: string;
  dominantKey: string;
  dominantLevel: string;
  dominantScore: number;
  signals: Record<string, number>;
}

export interface FeatureAvailabilityMap {
  face_detection: boolean;
  skin_segmentation: boolean;
  texture_analysis: boolean;
  regional_analysis: boolean;
  ml_skin_type_model: boolean;
  ml_concern_model: boolean;
}

export interface ModelInfo {
  name: string;
  version: string;
  architecture: string;
  modelAvailable?: boolean;
  modelStatus?: "available" | "unavailable";
  isDemoMode: boolean;
  analysisMethod?: "ML_MODEL" | "CV_BASELINE" | "USER_INPUT_ONLY" | "NONE";
  statusLabel: string;
  fallbackReason?: string | null;
  inferenceDevice: string;
}

export interface ExplainabilityData {
  method: string;
  heatmapDataUrl?: string;
  label: string;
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

export interface AnalysisFeedbackRecord {
  is_accurate: boolean;
  adjusted_skin_type?: string | null;
  adjusted_concerns?: string[];
  adjusted_sensitivity?: string | null;
  adjusted_goal?: string | null;
  notes?: string | null;
  submitted_at?: string;
}

export interface SkinAnalysisRecord {
  id: string;
  userId: string;
  imageId: string;
  imageThumbnailUrl?: string;
  processedImageUrl?: string;
  status: "processing" | "completed" | "failed" | "insufficient_quality";
  analysisStatus: "SUCCESS" | "PARTIAL" | "LOW_CONFIDENCE" | "MODEL_UNAVAILABLE" | "INVALID_IMAGE";
  analysisMethod: "ML_MODEL" | "CV_BASELINE" | "USER_INPUT_ONLY" | "NONE";
  analysisVersion: string;
  modelStatus?: string;
  faceDetected?: boolean;
  skinMaskValid?: boolean;
  skinCoverage?: number;
  gradcamStatus?: string;
  fallbackCode?: string | null;
  fallbackReason?: string | null;
  debugVisuals?: Record<string, string> | null;
  modelInfo: ModelInfo;
  imageQuality?: any;
  featureAvailability?: FeatureAvailabilityMap;
  skinTypeResult?: SkinTypeClassification;
  scores: SkinCharacteristicsScores;
  characteristicDetails: CharacteristicDetail[];
  strongFindings: CharacteristicDetail[];
  regionalAnalysis?: Record<string, RegionalSignalSummary>;
  rawFeatures?: Record<string, number>;
  overallConfidence?: number;
  summary: string;
  explainability: ExplainabilityData;
  questionnaireContext?: QuestionnaireCorrelation;
  userFeedback?: AnalysisFeedbackRecord | null;
  createdAt: string;
  updatedAt: string;
}

export interface StartAnalysisRequest {
  image_id: string;
  user_id?: string;
}

export interface StartAnalysisResponse {
  analysis_id: string;
  status: string;
  analysis_status?: string;
  analysis_method?: string;
  analysis_version?: string;
  message?: string;
  record?: any;
}
