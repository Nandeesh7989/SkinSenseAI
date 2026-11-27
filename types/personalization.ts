export type PriorityLevel = "high" | "medium" | "low";

export interface PersonalizedConcern {
  concern: string;
  name: string;
  short_name: string;
  priority: PriorityLevel;
  priority_label: string;
  priority_score: number;
  ai_signal: number;
  ai_signal_percentage: number;
  user_reported: boolean;
  skin_type_relevance: number;
  alignment_status: string;
  alignment_note: string;
  reasoning: string;
}

export interface SkinGoal {
  id: string;
  title: string;
  target_concern: string;
  description: string;
  priority_level: string;
}

export interface IngredientCategory {
  id: string;
  category_name: string;
  target_concerns: string[];
  primary_functions: string[];
  example_classes: string[];
  is_gentle_for_sensitive: boolean;
  usage_guidance: string;
}

export interface RoutineStep {
  step_number: number;
  step_name: string;
  category: string;
  guidance: string;
  is_optional?: boolean;
}

export interface RoutineStructure {
  morning: RoutineStep[];
  night: RoutineStep[];
  routine_style: string;
  skin_type: string;
  sensitivity: string;
}

export interface ConcernDecision {
  concern: string;
  name: string;
  priority: string;
  priority_score: number;
  ai_signal_pct: number;
  user_reported: boolean;
  alignment_status: string;
  explanation: string;
}

export interface PersonalizationExplanation {
  synthesis_summary: string;
  concern_decisions: ConcernDecision[];
  sensitivity_guidance: string;
  formula_weights: Record<string, number>;
  disclaimer: string;
}

export interface FutureRecommendationPayload {
  skin_profile: {
    skin_type: string;
    sensitivity: string;
    routine_style: string;
  };
  priorities: Array<{
    concern: string;
    priority: string;
    ai_signal: number;
    user_reported: boolean;
    priority_score: number;
  }>;
  goals: string[];
  ingredient_categories: string[];
  routine_structure: {
    morning: string[];
    night: string[];
  };
}

export interface PersonalizedSkinProfile {
  id: string;
  personalization_id: string;
  user_id: string;
  analysis_id?: string | null;
  skin_type: string;
  sensitivity: string;
  primary_concerns: PersonalizedConcern[];
  secondary_concerns: PersonalizedConcern[];
  low_priority_concerns: PersonalizedConcern[];
  all_evaluated_concerns?: PersonalizedConcern[];
  skin_goals: SkinGoal[];
  ingredient_categories: IngredientCategory[];
  routine_structure: RoutineStructure;
  conflict_notices: string[];
  explanation: PersonalizationExplanation;
  future_recommendation_payload: FutureRecommendationPayload;
  version: string;
  disclaimer: string;
  created_at: string;
  updated_at: string;
}

