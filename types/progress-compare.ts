export type AnalysisType = "initial" | "follow_up" | "manual_reanalysis";
export type SignalDirection = "decreased" | "stable" | "increased";
export type AlignmentQuality = "high" | "moderate" | "lighting_variance";
export type TrajectoryType = "consistent_decrease" | "stable" | "consistent_increase" | "fluctuating";
export type DataSufficiencyLevel = "baseline_only" | "preliminary" | "robust";
export type SignalUrgency = "info" | "advisory" | "action_suggested";

export interface AnalysisSessionItem {
  id: string;
  session_number: number;
  date: string;
  date_formatted: string;
  analysis_type: AnalysisType;
  image_id?: string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  quality_score?: number | null;
  scores: Record<string, number>;
  dominant_signals: string[];
  notes?: string | null;
  tags: string[];
}

export interface SessionListResponse {
  user_id: string;
  total_sessions: number;
  sessions: AnalysisSessionItem[];
}

export interface ConcernComparisonDetail {
  concern_key: string;
  name: string;
  session_a_score: number;
  session_a_percentage: number;
  session_b_score: number;
  session_b_percentage: number;
  delta_score: number;
  delta_percentage: number;
  direction: SignalDirection;
  confidence: number;
  status_label: string;
  explanation: string;
  routine_correlation?: string | null;
}

export interface VisualAlignmentMetrics {
  resolution_match: boolean;
  lighting_difference_score: number;
  alignment_quality: AlignmentQuality;
  alignment_notice?: string | null;
}

export interface DataSufficiencyInfo {
  total_sessions: number;
  is_sufficient: boolean;
  sufficiency_message: string;
  next_scan_recommendation: string;
}

export interface SessionComparison {
  session_a: AnalysisSessionItem;
  session_b: AnalysisSessionItem;
  elapsed_days: number;
  alignment_metrics: VisualAlignmentMetrics;
  concern_comparisons: ConcernComparisonDetail[];
  dominant_change_summary: string;
  data_sufficiency: DataSufficiencyInfo;
  disclaimer: string;
}

export interface TrajectoryPoint {
  session_id: string;
  session_number: number;
  date: string;
  date_formatted: string;
  score: number;
  percentage: number;
  delta_from_previous?: number | null;
}

export interface ConcernTrajectory {
  concern_key: string;
  name: string;
  points: TrajectoryPoint[];
  overall_slope: number;
  trajectory_type: TrajectoryType;
  plain_text_summary: string;
}

export interface AdvancedTrends {
  user_id: string;
  total_sessions: number;
  sessions_evaluated: number;
  data_sufficiency_level: DataSufficiencyLevel;
  data_sufficiency_message: string;
  concern_trajectories: ConcernTrajectory[];
  disclaimer: string;
}

export interface RoutineOptimizationSignal {
  signal_id: string;
  concern_key: string;
  concern_name: string;
  observed_visual_trend: string;
  routine_adherence_context: string;
  recommendation_title: string;
  recommendation_action: string;
  suggested_routine_adjustment?: string | null;
  urgency: SignalUrgency;
}

export interface OptimizationSignals {
  user_id: string;
  signals_count: number;
  signals: RoutineOptimizationSignal[];
  overall_routine_consistency: string;
  disclaimer: string;
}
