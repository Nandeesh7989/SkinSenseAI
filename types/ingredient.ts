export type IngredientPriorityLevel =
  | "highly_compatible"
  | "compatible"
  | "use_with_caution"
  | "low_compatibility";

export interface FactorRatings {
  concern_relevance: string;
  skin_type_match: string;
  sensitivity_compatibility: string;
  goal_alignment: string;
  routine_compatibility: string;
}

export interface IngredientConflict {
  ingredient_id?: string;
  description: string;
}

export interface IngredientConflictNotice {
  type: string;
  title: string;
  involved_ingredients: string[];
  severity: "caution" | "moderate" | "informational";
  why_it_matters?: string;
  how_to_use_safely?: string[];
  guidance: string;
}

export interface MatchedIngredient {
  ingredient_id: string;
  name: string;
  inci_name: string;
  category: string;
  description: string;
  benefits: string[];
  concerns: string[];
  skin_types: string[];
  compatibility_score: number;
  compatibility_percentage: number;
  priority_level: IngredientPriorityLevel;
  priority_label: string;
  factor_ratings: FactorRatings;
  raw_factor_scores?: Record<string, number>;
  routine_placement: string[];
  suggested_frequency: string;
  usage_notes: string;
  why_selected: string;
  conflicts: IngredientConflict[];
  compatibility_tags: string[];
}

export interface FutureProductPayload {
  personalization_id: string;
  ingredients: Array<{
    ingredient_id: string;
    name: string;
    compatibility_score: number;
    priority: string;
    reasons: string[];
    routine: string[];
  }>;
  conflicts: IngredientConflictNotice[];
  routine_constraints: string[];
  sensitivity_constraints: string[];
}

export interface IngredientMatchSession {
  id: string;
  match_id: string;
  user_id: string;
  personalization_id?: string | null;
  skin_type: string;
  sensitivity: string;
  top_matches: MatchedIngredient[];
  other_compatible: MatchedIngredient[];
  use_with_caution: MatchedIngredient[];
  low_compatibility?: MatchedIngredient[];
  all_matched_ingredients?: MatchedIngredient[];
  conflicts: IngredientConflictNotice[];
  future_product_payload: FutureProductPayload;
  weights: Record<string, number>;
  disclaimer: string;
  created_at: string;
  updated_at: string;
}
