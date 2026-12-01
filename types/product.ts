export type ProductMatchTier =
  | "excellent"
  | "strong"
  | "good"
  | "moderate"
  | "low";

export interface ProductFactorScores {
  ingredient_match: number;
  concern_match: number;
  skin_type_match: number;
  image_signal_match?: number;
  ingredient_compatibility?: number;
  sensitivity_match?: number;
  preference_match: number;
  product_quality?: number;
  rating_quality?: number;
  review_quality?: number;
}

export interface ProductExplanation {
  summary: string;
  bullets: string[];
  matching_actives: string[];
  matched_signals?: string[];
  caution_note?: string | null;
  patch_test_recommended: boolean;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: string;
  routine_step: string;
  routine_time: string[];
  description: string;
  image_url?: string;
  product_url?: string;
  price: number;
  currency: string;
  rating: number;
  review_count: number;
  availability: string;
  skin_types: string[];
  concerns: string[];
  ingredients: string[];
  ingredient_ids?: string[];
  ingredient_categories?: string[];
  sensitivity_level: string;
  fragrance_free: boolean;
  non_comedogenic: boolean;
  cruelty_free: boolean;
  product_tags: string[];
  source?: string;
  data_source_type?: "verified" | "demo";
}

export interface RecommendedProduct extends Product {
  match_score: number;
  match_percentage: number;
  match_tier: ProductMatchTier;
  match_label: string;
  badge_color: string;
  factor_scores: ProductFactorScores;
  explanation: ProductExplanation;
  key_actives_matched: string[];
  caution_actives: string[];
}

export interface FutureRoutinePayload {
  user_id: string;
  skin_type: string;
  sensitivity: string;
  selected_products: Record<
    string,
    {
      product_id: string;
      name: string;
      brand: string;
      category: string;
      match_score: number;
      price: number;
      routine_time: string[];
    }
  >;
  ingredient_safeguards: string[];
}

export interface ProductRecommendationSession {
  id: string;
  recommendation_id: string;
  user_id: string;
  personalization_id?: string | null;
  ingredient_match_id?: string | null;
  skin_type: string;
  sensitivity: string;
  recommendation_mode?: "image_personalized" | "general_preference_fallback" | string;
  fallback_notice?: string | null;
  traceability?: {
    recommendation_mode: string;
    is_image_backed: boolean;
    fallback_notice?: string | null;
    detected_visual_signals?: Array<{ signal: string; score: number }>;
    detected_skin_type?: string;
    prioritized_concerns?: string[];
    ingredient_categories?: string[];
    hard_filters_applied?: string[];
    filtered_out_count?: number;
  };
  top_recommendations: RecommendedProduct[];
  grouped_by_category: {
    cleansers?: RecommendedProduct[];
    serums?: RecommendedProduct[];
    moisturizers?: RecommendedProduct[];
    sunscreens?: RecommendedProduct[];
    toners?: RecommendedProduct[];
    oils?: RecommendedProduct[];
    [key: string]: RecommendedProduct[] | undefined;
  };
  all_products_ranked: RecommendedProduct[];
  routine_core_picks: {
    am_cleanser?: RecommendedProduct | null;
    am_serum?: RecommendedProduct | null;
    am_moisturizer?: RecommendedProduct | null;
    am_sunscreen?: RecommendedProduct | null;
    pm_cleanser?: RecommendedProduct | null;
    pm_treatment?: RecommendedProduct | null;
    pm_moisturizer?: RecommendedProduct | null;
    [key: string]: RecommendedProduct | null | undefined;
  };
  future_routine_payload: FutureRoutinePayload;
  scoring_weights: Record<string, number>;
  total_products_evaluated: number;
  total_products_matched: number;
  disclaimer: string;
  created_at: string;
  updated_at: string;
}

export interface ProductComparisonItem {
  id: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  currency: string;
  rating: number;
  review_count: number;
  skin_types: string[];
  concerns: string[];
  ingredients: string[];
  fragrance_free: boolean;
  cruelty_free: boolean;
  non_comedogenic: boolean;
  routine_time: string[];
  image_url?: string;
  data_source_type?: "verified" | "demo";
}

export interface ProductComparisonResponse {
  products: ProductComparisonItem[];
  shared_ingredients: string[];
  all_distinct_ingredients_count: number;
  comparison_count: number;
  disclaimer: string;
}

export interface SavedProductItem {
  id: string;
  user_id: string;
  product_id: string;
  product: Product;
  created_at: string;
}

export interface ProductFilterOptions {
  category?: string;
  routine_time?: string;
  max_price?: number;
  min_rating?: number;
  fragrance_free?: boolean;
  cruelty_free?: boolean;
  non_comedogenic?: boolean;
  search_query?: string;
}
