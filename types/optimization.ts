export type OptimizationSuggestionType =
  | "SIMPLIFY_ROUTINE"
  | "REPLACE_PRODUCT"
  | "REMOVE_DUPLICATE"
  | "REVIEW_CONFLICT"
  | "BUDGET_OPTIMIZATION"
  | "ADHERENCE_OPTIMIZATION"
  | "ROUTINE_BALANCING"
  | "PRODUCT_PREFERENCE"
  | "CONTINUE_CURRENT_ROUTINE"
  | "MONITOR_PROGRESS";

export type OptimizationPriority = "high" | "medium" | "low";
export type OptimizationConfidence = "high" | "medium" | "low";
export type OptimizationStatus = "pending" | "viewed" | "applied" | "dismissed" | "expired";

export interface RoutineSummarySnippet {
  steps_count: number;
  routine_type: string;
  cost_formatted: string;
}

export interface OptimizationSuggestion {
  id: string;
  user_id: string;
  routine_id: string;
  suggestion_type: OptimizationSuggestionType;
  title: string;
  description: string;
  priority: OptimizationPriority;
  confidence: OptimizationConfidence;
  optimization_score: number;
  status: OptimizationStatus;
  what: string;
  why: string;
  based_on: string;
  what_changes: string;
  what_happens_if_applied: string;
  reason_data: Record<string, any>;
  suggested_changes?: Record<string, any>;
  current_routine_summary?: RoutineSummarySnippet;
  proposed_routine_summary?: RoutineSummarySnippet;
  created_at: string;
  updated_at: string;
}

export interface DataSufficiency {
  level: "none" | "low" | "moderate" | "strong";
  days_tracked: number;
  has_routine: boolean;
  can_optimize: boolean;
  message: string;
  threshold_next: number;
}

export interface ScoreBreakdownItem {
  factor: string;
  impact_points: number;
  detail: string;
}

export interface OptimizationScoreData {
  user_id: string;
  optimization_opportunity_score: number;
  score_breakdown: ScoreBreakdownItem[];
  total_suggestions_count: number;
  data_sufficiency: DataSufficiency;
  summary: string;
  disclaimer: string;
}

export interface SuggestionsListResponse {
  user_id: string;
  total_suggestions: number;
  pending_suggestions_count: number;
  data_sufficiency: DataSufficiency;
  suggestions: OptimizationSuggestion[];
  disclaimer: string;
}

export interface ApplyOptimizationResponse {
  success: boolean;
  action_id: string;
  suggestion_id: string;
  old_routine_id: string;
  new_routine_id: string;
  new_version_number: number;
  message: string;
  routine?: any;
}

export interface DismissOptimizationResponse {
  success: boolean;
  suggestion_id: string;
  status: string;
  message: string;
}

export interface OptimizationHistoryItem {
  id: string;
  suggestion_id: string;
  user_id: string;
  action: "applied" | "dismissed" | "undone";
  suggestion_type: string;
  title: string;
  old_routine_id?: string | null;
  new_routine_id?: string | null;
  created_at: string;
}

export interface OptimizationHistoryResponse {
  user_id: string;
  total_actions: number;
  history: OptimizationHistoryItem[];
}

export interface LearnedPreferenceSignal {
  id: string;
  user_id: string;
  preference_type: string;
  preference_value: string;
  confidence: "high" | "medium" | "low";
  source: string;
  updated_at: string;
}

export interface LearnedPreferencesResponse {
  user_id: string;
  preferences: LearnedPreferenceSignal[];
}
