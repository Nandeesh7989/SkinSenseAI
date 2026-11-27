export type SourceClassification =
  | "USER_REPORTED"
  | "AI_OBSERVED"
  | "SYSTEM_DERIVED"
  | "ROUTINE_DERIVED"
  | "PRODUCT_DERIVED"
  | "PROGRESS_DERIVED"
  | "OPTIMIZATION_DERIVED";

export type ConfidenceLevel = "high" | "medium" | "low";
export type DataFreshness = "fresh" | "aging" | "stale";
export type SnapshotType =
  | "INITIAL"
  | "ANALYSIS_UPDATE"
  | "ROUTINE_UPDATE"
  | "FEEDBACK_UPDATE"
  | "OPTIMIZATION_UPDATE"
  | "MANUAL_REFRESH";

export interface SkinTwinAttributeEvidence {
  id: string;
  attribute_name: string;
  attribute_value: string;
  source_type: SourceClassification;
  source_id: string;
  confidence: ConfidenceLevel;
  evidence_description: string;
  observed_at?: string;
  freshness: DataFreshness;
}

export interface ConflictingSignal {
  id: string;
  conflict_type: string;
  title: string;
  description: string;
  signal_a: {
    source: string;
    value: string;
    attribute: string;
  };
  signal_b: {
    source: string;
    value: string;
    attribute: string;
  };
  recommendation: string;
  severity: "advisory" | "caution";
}

export interface DataCompletenessItem {
  category: string;
  weight_pct: number;
  achieved_pct: number;
  status: "complete" | "partial" | "missing";
  details: string;
}

export interface DataCompletenessBreakdown {
  score: number;
  categories: DataCompletenessItem[];
  summary: string;
}

export interface SkinTwinEvent {
  id: string;
  user_id: string;
  event_type: string;
  source_id?: string;
  title: string;
  description: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface SkinTwinSnapshot {
  id: string;
  twin_id: string;
  user_id: string;
  snapshot_type: SnapshotType;
  state_data: Record<string, any>;
  trigger_source: string;
  created_at: string;
}

export interface AISignalItem {
  concern: string;
  name: string;
  signal_score: number;
  confidence_score: number;
  confidence_label: string;
  analysis_id?: string;
  freshness: DataFreshness;
  days_old?: number;
  analyzed_at?: string;
}

export interface SkinIntelligenceCurrentState {
  profile?: {
    skin_type?: string;
    sensitivity?: string;
    age_range?: string;
    gender?: string;
    current_routine_style?: string;
    freshness?: DataFreshness;
  };
  skin_type?: {
    value: string;
    source_type: SourceClassification;
    confidence: ConfidenceLevel;
    freshness: DataFreshness;
  };
  sensitivity?: {
    value: string;
    source_type: SourceClassification;
    confidence: ConfidenceLevel;
    freshness: DataFreshness;
  };
  current_ai_signals: AISignalItem[];
  prioritized_concerns?: {
    primary: any[];
    secondary: any[];
    lower_signal: any[];
  };
  skincare_goals: any[];
  hydration_feedback?: {
    latest_feeling: string;
    latest_hydration: string;
    check_in_count: number;
    freshness: DataFreshness;
  };
  oiliness_feedback?: {
    latest_oiliness: string;
    check_in_count: number;
    freshness: DataFreshness;
  };
  active_ingredients: Array<{
    ingredient_name: string;
    found_in_product?: string;
    step_period?: string;
  }>;
  current_products: Array<{
    product_name: string;
    step_name: string;
    period: string;
    brand: string;
    price: number;
  }>;
  current_routine?: {
    version_number: number;
    routine_type: string;
    am_steps_count: number;
    pm_steps_count: number;
    estimated_cost: string;
    last_updated?: string;
    change_reason: string;
  };
  routine_adherence?: {
    overall_percentage: number;
    am_percentage: number;
    pm_percentage: number;
    streak: number;
    logs_count: number;
  };
  product_preferences: any[];
  progress_trends?: {
    sessions_count: number;
    trend_direction: string;
    latest_comparison: string;
  };
  optimization_status?: {
    opportunity_score: number;
    applied_count: number;
    dismissed_count: number;
    latest_action?: any;
  };
  data_quality?: DataCompletenessBreakdown;
  confidence: ConfidenceLevel;
}

export interface SkinDigitalTwin {
  id: string;
  user_id: string;
  current_state: SkinIntelligenceCurrentState;
  data_completeness_score: number;
  overall_confidence: ConfidenceLevel;
  conflicting_signals: ConflictingSignal[];
  data_quality: DataCompletenessBreakdown;
  created_at: string;
  updated_at: string;
  disclaimer: string;
}

export interface TwinHistoryResponse {
  user_id: string;
  total_snapshots: number;
  snapshots: SkinTwinSnapshot[];
}

export interface TwinTimelineResponse {
  user_id: string;
  total_events: number;
  events: SkinTwinEvent[];
}

export interface TwinEvidenceResponse {
  user_id: string;
  attribute_name: string;
  evidence_items: SkinTwinAttributeEvidence[];
  disclaimer: string;
}

export interface TwinDataQualityResponse {
  user_id: string;
  data_completeness_score: number;
  overall_confidence: ConfidenceLevel;
  breakdown: DataCompletenessItem[];
  conflicting_signals: ConflictingSignal[];
  freshness_summary: Record<string, string>;
}
