import { Product } from "./product";

export type RoutinePeriod = "AM" | "PM";

export type RoutineComplexity = "minimal" | "balanced" | "advanced";

export interface RoutineStep {
  step_id: string;
  step_order: number;
  routine_period: RoutinePeriod;
  category: string;
  timing_order: string;
  time_estimate: string;
  product_id: string;
  product: Product;
  match_score: number;
  reason: string;
  is_user_modified: boolean;
}

export interface RoutineWarning {
  id: string;
  warning_type: string;
  severity: "moderate" | "caution" | "info";
  routine_period?: string;
  involved_products: string[];
  title: string;
  message: string;
  suggested_adjustment?: string;
}

export interface DuplicateActiveOptimization {
  id: string;
  active_name: string;
  involved_products: string[];
  severity: string;
  title: string;
  message: string;
  suggested_adjustment?: string;
}

export interface RoutinePresetOption {
  label: string;
  routine_type: string;
  routine_score: number;
  cost_formatted: string;
  total_products: number;
}

export interface AdherencePreparation {
  completed_today: boolean;
  last_used_at?: string | null;
  adherence_streak_days: number;
}

export interface UserRoutine {
  id: string;
  routine_id: string;
  user_id: string;
  routine_name: string;
  routine_type: RoutineComplexity;
  routine_score: number;
  skin_type: string;
  sensitivity: string;
  primary_goals: string[];
  am_routine: RoutineStep[];
  pm_routine: RoutineStep[];
  all_steps: RoutineStep[];
  total_steps_count: number;
  estimated_cost: number;
  cost_formatted: string;
  currency: string;
  unique_products_count: number;
  conflicts: RoutineWarning[];
  duplicate_optimizations: DuplicateActiveOptimization[];
  options_presets?: Record<string, RoutinePresetOption>;
  adherence_preparation?: AdherencePreparation;
  disclaimer: string;
  created_at: string;
  updated_at: string;
}

export interface RoutineValidationResult {
  valid: boolean;
  warnings: string[];
  conflicts: RoutineWarning[];
  duplicates: DuplicateActiveOptimization[];
  routine_score: number;
}

export interface StepAlternativesResponse {
  step_id: string;
  category: string;
  current_product: Product;
  alternatives: (Product & { match_score: number; match_tier?: string; match_label?: string; badge_color?: string })[];
  count: number;
}

export type RoutineFeedbackType =
  | "looks_good"
  | "too_many_products"
  | "too_expensive"
  | "too_many_actives"
  | "not_matching_goals";

export interface RoutineFeedbackItem {
  id: string;
  routine_id: string;
  user_id: string;
  feedback_type: RoutineFeedbackType;
  feedback_text?: string;
  created_at: string;
}
