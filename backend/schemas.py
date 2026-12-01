from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List, Dict, Any
from datetime import datetime

class UserRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8)

class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class PreferencesSchema(BaseModel):
    routine_style: str
    fragrance_free: bool = False
    cruelty_free: bool = False
    primary_goal: str
    custom_notes: Optional[str] = None

class ProfileCreateRequest(BaseModel):
    user_id: Optional[str] = None
    age_range: str
    gender: Optional[str] = None
    skin_type: str
    concerns: List[str]
    custom_concern_text: Optional[str] = None
    sensitivity: str
    current_routine: str
    preferences: PreferencesSchema

class SkinConcernResponse(BaseModel):
    id: str
    profile_id: str
    concern: str
    severity: str = "moderate"
    notes: Optional[str] = None

class ProfileResponse(BaseModel):
    id: str
    user_id: str
    age_range: str
    gender: Optional[str]
    skin_type: str
    sensitivity: str
    current_routine: str
    preferences: Dict[str, Any]
    concerns: List[str]
    created_at: datetime
    updated_at: datetime

# Phase 2 Image Models
class ImageQualityBreakdownSchema(BaseModel):
    resolution: str
    brightness: str
    sharpness: str
    exposure: str
    face_visibility: Optional[str] = None
    average_luminance: Optional[float] = None
    contrast_std: Optional[float] = None
    laplacian_variance: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None

class ImageValidateResponse(BaseModel):
    success: bool
    is_valid: bool
    quality_score: int
    quality_status: str
    quality_breakdown: ImageQualityBreakdownSchema
    messages: List[str]
    warnings: List[str]
    errors: List[str]

class SkinImageResponse(BaseModel):
    id: str
    user_id: str
    file_name: str
    file_type: str
    file_size: int
    width: int
    height: int
    quality_score: int
    quality_breakdown: Dict[str, Any]
    original_image_url: str
    processed_image_url: str
    status: str = "ready_for_analysis"
    created_at: datetime
    updated_at: datetime

# Phase 3 AI Analysis Schemas
class SkinCharacteristicsSchema(BaseModel):
    acne_like: float
    pigmentation: float
    dark_spots: float
    redness: float
    dryness: float
    oiliness: float
    uneven_texture: float

class StartAnalysisRequest(BaseModel):
    image_id: str
    user_id: Optional[str] = "demo_user"
    questionnaire_baseline: Optional[Dict[str, Any]] = None
    debug: Optional[bool] = False

class StartAnalysisResponse(BaseModel):
    analysis_id: str
    status: str = "completed"
    analysis_status: Optional[str] = None
    analysis_method: Optional[str] = None
    model_status: Optional[str] = None
    model_version: Optional[str] = None
    analysis_version: Optional[str] = None
    image_quality: Optional[Any] = None
    face_detected: Optional[bool] = None
    skin_mask_valid: Optional[bool] = None
    skin_coverage: Optional[float] = None
    skin_type: Optional[Dict[str, Any]] = None
    skin_type_confidence: Optional[float] = None
    concerns: Optional[List[Dict[str, Any]]] = None
    regional_analysis: Optional[Dict[str, Any]] = None
    gradcam: Optional[Dict[str, Any]] = None
    gradcam_status: Optional[str] = None
    fallback_code: Optional[str] = None
    fallback_reason: Optional[str] = None
    timestamp: Optional[str] = None
    debug_visuals: Optional[Dict[str, str]] = None
    results: Optional[Dict[str, float]] = None
    record: Optional[Dict[str, Any]] = None

class AnalysisFeedbackRequest(BaseModel):
    user_id: Optional[str] = "demo_user"
    is_accurate: bool
    adjusted_skin_type: Optional[str] = None
    adjusted_concerns: Optional[List[str]] = None
    adjusted_sensitivity: Optional[str] = None
    adjusted_goal: Optional[str] = None
    notes: Optional[str] = None

class AnalysisExplainResponse(BaseModel):
    analysis_id: str
    heatmap_url: str
    method: str = "Grad-CAM"
    label: str = "Model Attention Visualization"

# Phase 4 Personalization Engine Schemas
class PersonalizedConcernItem(BaseModel):
    concern: str
    name: str
    short_name: str
    priority: str
    priority_label: str
    priority_score: float
    ai_signal: float
    ai_signal_percentage: int
    user_reported: bool
    skin_type_relevance: float
    alignment_status: str
    alignment_note: str
    reasoning: str

class SkinGoalItem(BaseModel):
    id: str
    title: str
    target_concern: str
    description: str
    priority_level: str

class IngredientCategoryItem(BaseModel):
    id: str
    category_name: str
    target_concerns: List[str]
    primary_functions: List[str]
    example_classes: List[str]
    is_gentle_for_sensitive: bool
    usage_guidance: str

class RoutineStepItem(BaseModel):
    step_number: int
    step_name: str
    category: str
    guidance: str
    is_optional: bool = False

class RoutineStructureSchema(BaseModel):
    morning: List[RoutineStepItem]
    night: List[RoutineStepItem]
    routine_style: str
    skin_type: str
    sensitivity: str

class PersonalizationExplanationSchema(BaseModel):
    synthesis_summary: str
    concern_decisions: List[Dict[str, Any]]
    sensitivity_guidance: str
    formula_weights: Dict[str, float]
    disclaimer: str

class GeneratePersonalizationRequest(BaseModel):
    analysis_id: Optional[str] = None
    user_id: Optional[str] = "demo_user"
    overrides: Optional[Dict[str, Any]] = None

class PersonalizedProfileResponse(BaseModel):
    id: str
    personalization_id: str
    user_id: str
    analysis_id: Optional[str] = None
    skin_type: str
    sensitivity: str
    primary_concerns: List[PersonalizedConcernItem]
    secondary_concerns: List[PersonalizedConcernItem]
    low_priority_concerns: List[PersonalizedConcernItem]
    all_evaluated_concerns: Optional[List[PersonalizedConcernItem]] = None
    skin_goals: List[SkinGoalItem]
    ingredient_categories: List[IngredientCategoryItem]
    routine_structure: RoutineStructureSchema
    conflict_notices: List[str] = []
    explanation: PersonalizationExplanationSchema
    future_recommendation_payload: Dict[str, Any]
    version: str = "1.0"
    disclaimer: str
    created_at: str
    updated_at: str

class PersonalizationHistoryResponse(BaseModel):
    profiles: List[PersonalizedProfileResponse]
    count: int

# ==============================================================================
# Phase 5 Ingredient Intelligence & Compatibility Schemas
# ==============================================================================

class IngredientFactorRatingsSchema(BaseModel):
    concern_relevance: str
    skin_type_match: str
    sensitivity_compatibility: str
    goal_alignment: str
    routine_compatibility: str

class MatchedIngredientSchema(BaseModel):
    ingredient_id: str
    name: str
    inci_name: str
    category: str
    description: str
    benefits: List[str]
    concerns: List[str]
    skin_types: List[str]
    compatibility_score: float
    compatibility_percentage: int
    priority_level: str
    priority_label: str
    factor_ratings: IngredientFactorRatingsSchema
    raw_factor_scores: Optional[Dict[str, float]] = None
    routine_placement: List[str]
    suggested_frequency: str
    usage_notes: str
    why_selected: str
    conflicts: List[Dict[str, Any]] = []
    compatibility_tags: List[str] = []

class IngredientConflictNoticeSchema(BaseModel):
    type: str
    title: str
    involved_ingredients: List[str]
    severity: str
    why_it_matters: Optional[str] = None
    how_to_use_safely: List[str] = []
    guidance: str

class MatchIngredientsRequest(BaseModel):
    personalization_id: Optional[str] = None
    user_id: Optional[str] = "demo_user"
    profile_override: Optional[Dict[str, Any]] = None

class IngredientMatchResponse(BaseModel):
    id: str
    match_id: str
    user_id: str
    personalization_id: Optional[str] = None
    skin_type: str
    sensitivity: str
    top_matches: List[MatchedIngredientSchema]
    other_compatible: List[MatchedIngredientSchema]
    use_with_caution: List[MatchedIngredientSchema]
    low_compatibility: Optional[List[MatchedIngredientSchema]] = None
    all_matched_ingredients: Optional[List[MatchedIngredientSchema]] = None
    conflicts: List[IngredientConflictNoticeSchema] = []
    future_product_payload: Dict[str, Any]
    weights: Dict[str, float]
    disclaimer: str
    created_at: str
    updated_at: str

class IngredientSearchResponse(BaseModel):
    query: str
    count: int
    ingredients: List[Dict[str, Any]]

class IngredientCategoriesResponse(BaseModel):
    categories: List[str]


# ==============================================================================
# Phase 6 Personalized Product Recommendation Schemas
# ==============================================================================

class ProductFactorScoresSchema(BaseModel):
    ingredient_match: float
    concern_match: float
    skin_type_match: float
    image_signal_match: Optional[float] = None
    ingredient_compatibility: Optional[float] = None
    sensitivity_match: Optional[float] = None
    preference_match: float
    product_quality: Optional[float] = None
    rating_quality: Optional[float] = None
    review_quality: Optional[float] = None

class ProductExplanationSchema(BaseModel):
    summary: str
    bullets: List[str]
    matching_actives: List[str]
    matched_signals: Optional[List[str]] = []
    caution_note: Optional[str] = None
    patch_test_recommended: bool = True

class RecommendedProductSchema(BaseModel):
    id: str
    name: str
    brand: str
    category: str
    routine_step: str
    routine_time: List[str]
    description: str
    image_url: Optional[str] = None
    product_url: Optional[str] = None
    price: float
    currency: str = "INR"
    rating: float
    review_count: int
    availability: str = "In Stock"
    skin_types: List[str]
    concerns: List[str]
    ingredients: List[str]
    ingredient_ids: Optional[List[str]] = None
    ingredient_categories: Optional[List[str]] = None
    sensitivity_level: str = "low"
    fragrance_free: bool = False
    non_comedogenic: bool = False
    cruelty_free: bool = False
    product_tags: List[str] = []
    source: Optional[str] = "Verified Skincare Database"
    data_source_type: Optional[str] = "verified"
    match_score: int
    match_percentage: float
    match_tier: str
    match_label: str
    badge_color: str
    factor_scores: ProductFactorScoresSchema
    explanation: ProductExplanationSchema
    key_actives_matched: List[str] = []
    caution_actives: List[str] = []

class GenerateRecommendationsRequest(BaseModel):
    user_id: Optional[str] = "demo_user"
    personalization_id: Optional[str] = None
    ingredient_match_id: Optional[str] = None
    filters: Optional[Dict[str, Any]] = None

class ProductRecommendationResponse(BaseModel):
    id: str
    recommendation_id: str
    user_id: str
    personalization_id: Optional[str] = None
    ingredient_match_id: Optional[str] = None
    skin_type: str
    sensitivity: str
    recommendation_mode: Optional[str] = "image_personalized"
    fallback_notice: Optional[str] = None
    traceability: Optional[Dict[str, Any]] = None
    top_recommendations: List[RecommendedProductSchema]
    grouped_by_category: Dict[str, List[RecommendedProductSchema]]
    all_products_ranked: List[RecommendedProductSchema]
    routine_core_picks: Dict[str, Optional[RecommendedProductSchema]]
    future_routine_payload: Dict[str, Any]
    scoring_weights: Dict[str, float]
    total_products_evaluated: int
    total_products_matched: int
    disclaimer: str
    created_at: str
    updated_at: str

class ProductComparisonRequest(BaseModel):
    product_ids: List[str] = Field(..., min_items=2, max_items=3)

class ProductComparisonItemSchema(BaseModel):
    id: str
    name: str
    brand: str
    category: str
    price: float
    currency: str = "INR"
    rating: float
    review_count: int
    skin_types: List[str]
    concerns: List[str]
    ingredients: List[str]
    fragrance_free: bool
    cruelty_free: bool
    non_comedogenic: bool
    routine_time: List[str]
    image_url: Optional[str] = None
    data_source_type: Optional[str] = "verified"

class ProductComparisonResponse(BaseModel):
    products: List[ProductComparisonItemSchema]
    shared_ingredients: List[str]
    all_distinct_ingredients_count: int
    comparison_count: int
    disclaimer: str

class ProductFeedbackRequest(BaseModel):
    product_id: str
    user_id: Optional[str] = "demo_user"
    feedback_type: str
    comment: Optional[str] = None

class SaveProductRequest(BaseModel):
    product_id: str
    user_id: Optional[str] = "demo_user"


# ==============================================================================
# Phase 7 Personalized Skincare Routine Builder Schemas
# ==============================================================================

class RoutineStepSchema(BaseModel):
    step_id: str
    step_order: int
    routine_period: str  # 'AM' or 'PM'
    category: str
    timing_order: str
    time_estimate: str
    product_id: str
    product: Dict[str, Any]
    match_score: int
    reason: str
    is_user_modified: bool = False

class RoutineWarningSchema(BaseModel):
    id: str
    warning_type: str
    severity: str
    routine_period: Optional[str] = None
    involved_products: List[str] = []
    title: str
    message: str
    suggested_adjustment: Optional[str] = None

class DuplicateActiveOptimizationSchema(BaseModel):
    id: str
    active_name: str
    involved_products: List[str]
    severity: str = "info"
    title: str
    message: str
    suggested_adjustment: Optional[str] = None

class AdherencePreparationSchema(BaseModel):
    completed_today: bool = False
    last_used_at: Optional[str] = None
    adherence_streak_days: int = 0

class GenerateRoutineRequest(BaseModel):
    user_id: Optional[str] = "demo_user"
    routine_type: Optional[str] = "balanced"  # 'minimal', 'balanced', 'advanced'
    budget_preference: Optional[float] = None
    personalization_id: Optional[str] = None
    ingredient_match_id: Optional[str] = None
    overrides: Optional[Dict[str, Any]] = None

class UserRoutineResponse(BaseModel):
    id: str
    routine_id: str
    user_id: str
    routine_name: str
    routine_type: str
    routine_score: int
    skin_type: str
    sensitivity: str
    primary_goals: List[str]
    am_routine: List[RoutineStepSchema]
    pm_routine: List[RoutineStepSchema]
    all_steps: List[RoutineStepSchema]
    total_steps_count: int
    estimated_cost: float
    cost_formatted: str
    currency: str = "INR"
    unique_products_count: int
    conflicts: List[RoutineWarningSchema]
    duplicate_optimizations: List[DuplicateActiveOptimizationSchema]
    options_presets: Optional[Dict[str, Any]] = None
    adherence_preparation: Optional[AdherencePreparationSchema] = None
    disclaimer: str
    created_at: str
    updated_at: str

class ReplaceRoutineStepRequest(BaseModel):
    step_id: str
    new_product_id: str

class ValidateRoutineRequest(BaseModel):
    routine_id: Optional[str] = None
    routine_data: Optional[Dict[str, Any]] = None

class ValidateRoutineResponse(BaseModel):
    valid: bool
    warnings: List[str]
    conflicts: List[Dict[str, Any]]
    duplicates: List[Dict[str, Any]]
    routine_score: int

class RoutineFeedbackRequest(BaseModel):
    routine_id: str
    user_id: Optional[str] = "demo_user"
    feedback_type: str
    feedback_text: Optional[str] = None


# ==============================================================================
# Phase 8 Routine Tracking, Adherence & Skin Progress Monitoring Schemas
# ==============================================================================

class StepLogRequest(BaseModel):
    routine_id: str
    routine_step_id: str
    date: Optional[str] = None
    completed: bool = True
    notes: Optional[str] = None

class StepLogResponse(BaseModel):
    id: str
    user_id: str
    routine_id: str
    routine_step_id: str
    date: str
    completed: bool
    completed_at: Optional[str] = None
    notes: Optional[str] = None
    created_at: str

class DailyAdherenceResponse(BaseModel):
    date: str
    has_routine: bool
    routine_id: Optional[str] = None
    routine_name: str
    total_expected_steps: int
    completed_steps: int
    daily_completion_percentage: float
    am_expected: int
    am_completed: int
    am_percentage: float
    pm_expected: int
    pm_completed: int
    pm_percentage: float
    steps: List[Dict[str, Any]]
    streak_info: Dict[str, Any]

class WeeklyAdherenceResponse(BaseModel):
    week_start: str
    week_end: str
    overall_percentage: float
    daily_records: List[Dict[str, Any]]
    best_day: Optional[str] = None
    most_consistent_period: Optional[str] = None
    missed_most_often: Optional[str] = None

class MonthlyAdherenceResponse(BaseModel):
    year: int
    month: int
    month_formatted: str
    monthly_adherence_percentage: float
    days_tracked: int
    fully_completed_days: int
    partially_completed_days: int
    missed_days: int
    daily_completion_map: Dict[str, Dict[str, Any]]

class StreakResponse(BaseModel):
    current_streak: int
    longest_streak: int
    threshold_percentage: float
    last_completed_date: Optional[str] = None

class SkinFeedbackRequest(BaseModel):
    date: Optional[str] = None
    hydration_level: str
    oiliness_level: str
    overall_feeling: str
    notes: Optional[str] = None

class SkinFeedbackResponse(BaseModel):
    id: str
    user_id: str
    date: str
    hydration_level: str
    oiliness_level: str
    overall_feeling: str
    notes: Optional[str] = None
    created_at: str

class AnalysisComparisonResponse(BaseModel):
    initial_analysis_id: str
    latest_analysis_id: str
    initial_date: str
    latest_date: str
    elapsed_days: int
    initial_thumbnail: Optional[str] = None
    latest_thumbnail: Optional[str] = None
    concern_comparisons: List[Dict[str, Any]]
    disclaimer: str

class ProgressTrendsResponse(BaseModel):
    time_range: str
    adherence_trend: List[Dict[str, Any]]
    analysis_trend: List[Dict[str, Any]]
    concerns_available: List[str]
    characteristic_meta: Dict[str, Any]
    disclaimer: str

class ProgressSummaryResponse(BaseModel):
    summary_narrative: str
    average_adherence_percentage: float
    days_tracked: int
    detected_changes: List[str]
    routine_consistency_insight: str
    frequently_missed_steps: List[Dict[str, Any]]
    suggest_simplification: bool
    disclaimer: str

class ReminderSettingsRequest(BaseModel):
    morning_reminder_enabled: bool = False
    morning_reminder_time: str = "08:00"
    evening_reminder_enabled: bool = False
    evening_reminder_time: str = "21:00"

class ReminderSettingsResponse(BaseModel):
    user_id: str
    morning_reminder_enabled: bool
    morning_reminder_time: str
    evening_reminder_enabled: bool
    evening_reminder_time: str
    updated_at: Optional[str] = None


# =============================================================================
# PHASE 9 SCHEMAS: ADVANCED SKIN PROGRESS ANALYSIS & AI IMAGE COMPARISON
# =============================================================================

class AnalysisSignalItem(BaseModel):
    id: str
    analysis_id: str
    user_id: str
    concern: str
    signal_score: float
    confidence: float
    created_at: str

class AnalysisSessionItem(BaseModel):
    id: str
    session_number: int
    date: str
    date_formatted: str
    analysis_type: str  # 'initial', 'follow_up', 'manual_reanalysis'
    image_id: Optional[str] = None
    image_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    quality_score: Optional[int] = None
    scores: Dict[str, float]
    dominant_signals: List[str]
    notes: Optional[str] = None
    tags: List[str] = []

class SessionListResponse(BaseModel):
    user_id: str
    total_sessions: int
    sessions: List[AnalysisSessionItem]

class ConcernComparisonDetail(BaseModel):
    concern_key: str
    name: str
    session_a_score: float
    session_a_percentage: int
    session_b_score: float
    session_b_percentage: int
    delta_score: float
    delta_percentage: float
    direction: str  # 'decreased', 'stable', 'increased'
    confidence: float
    status_label: str
    explanation: str
    routine_correlation: Optional[str] = None

class VisualAlignmentMetrics(BaseModel):
    resolution_match: bool
    lighting_difference_score: float
    alignment_quality: str  # 'high', 'moderate', 'lighting_variance'
    alignment_notice: Optional[str] = None

class SessionComparisonResponse(BaseModel):
    session_a: AnalysisSessionItem
    session_b: AnalysisSessionItem
    elapsed_days: int
    alignment_metrics: VisualAlignmentMetrics
    concern_comparisons: List[ConcernComparisonDetail]
    dominant_change_summary: str
    data_sufficiency: Dict[str, Any]
    disclaimer: str

class TrajectoryPoint(BaseModel):
    session_id: str
    session_number: int
    date: str
    date_formatted: str
    score: float
    percentage: int
    delta_from_previous: Optional[float] = None

class ConcernTrajectory(BaseModel):
    concern_key: str
    name: str
    points: List[TrajectoryPoint]
    overall_slope: float
    trajectory_type: str  # 'consistent_decrease', 'stable', 'consistent_increase', 'fluctuating'
    plain_text_summary: str

class AdvancedTrendsResponse(BaseModel):
    user_id: str
    total_sessions: int
    sessions_evaluated: int
    data_sufficiency_level: str  # 'baseline_only', 'preliminary', 'robust'
    data_sufficiency_message: str
    concern_trajectories: List[ConcernTrajectory]
    disclaimer: str

class RoutineOptimizationSignal(BaseModel):
    signal_id: str
    concern_key: str
    concern_name: str
    observed_visual_trend: str
    routine_adherence_context: str
    recommendation_title: str
    recommendation_action: str
    suggested_routine_adjustment: Optional[str] = None
    urgency: str  # 'info', 'advisory', 'action_suggested'

class OptimizationSignalsResponse(BaseModel):
    user_id: str
    signals_count: int
    signals: List[RoutineOptimizationSignal]
    overall_routine_consistency: str
    disclaimer: str

class SessionTagRequest(BaseModel):
    notes: Optional[str] = None
    tags: List[str] = []


# =============================================================================
# PHASE 10 SCHEMAS: AI-POWERED ROUTINE OPTIMIZATION & ADAPTIVE PERSONALIZATION
# =============================================================================

class OptimizationSuggestionSchema(BaseModel):
    id: str
    user_id: str
    routine_id: str
    suggestion_type: str
    title: str
    description: str
    priority: str  # 'high', 'medium', 'low'
    confidence: str  # 'high', 'medium', 'low'
    optimization_score: int
    status: str  # 'pending', 'viewed', 'applied', 'dismissed', 'expired'
    what: str
    why: str
    based_on: str
    what_changes: str
    what_happens_if_applied: str
    reason_data: Dict[str, Any] = {}
    suggested_changes: Optional[Dict[str, Any]] = None
    current_routine_summary: Optional[Dict[str, Any]] = None
    proposed_routine_summary: Optional[Dict[str, Any]] = None
    created_at: str
    updated_at: str

class SuggestionsListResponse(BaseModel):
    user_id: str
    optimization_opportunity_score: Optional[int] = None
    total_suggestions: int
    pending_suggestions_count: int
    data_sufficiency: Dict[str, Any]
    suggestions: List[OptimizationSuggestionSchema]
    disclaimer: str

class OptimizationScoreResponse(BaseModel):
    user_id: str
    optimization_opportunity_score: int
    score_breakdown: List[Dict[str, Any]]
    total_suggestions_count: int
    data_sufficiency: Dict[str, Any]
    summary: str
    disclaimer: str

class ApplyOptimizationRequest(BaseModel):
    confirm: bool = True

class ApplyOptimizationResponse(BaseModel):
    success: bool
    action_id: str
    suggestion_id: str
    old_routine_id: str
    new_routine_id: str
    new_version_number: int
    message: str
    routine: Optional[Dict[str, Any]] = None

class DismissOptimizationResponse(BaseModel):
    success: bool
    suggestion_id: str
    status: str
    message: str

class OptimizationHistoryItem(BaseModel):
    id: str
    suggestion_id: str
    user_id: str
    action: str
    suggestion_type: str
    title: str
    old_routine_id: Optional[str] = None
    new_routine_id: Optional[str] = None
    created_at: str

class OptimizationHistoryResponse(BaseModel):
    user_id: str
    total_actions: int
    history: List[OptimizationHistoryItem]

class LearnedPreferenceSignal(BaseModel):
    id: str
    user_id: str
    preference_type: str
    preference_value: str
    confidence: str
    source: str
    updated_at: str

class LearnedPreferencesResponse(BaseModel):
    user_id: str
    preferences: List[LearnedPreferenceSignal]

class AnalyzeRoutineRequest(BaseModel):
    user_id: Optional[str] = None
    force_refresh: bool = False


# =============================================================================
# PHASE 11 SCHEMAS: PERSONAL SKIN DIGITAL TWIN / SKIN INTELLIGENCE PROFILE
# =============================================================================

class SkinTwinAttributeEvidenceSchema(BaseModel):
    id: str
    attribute_name: str
    attribute_value: str
    source_type: str  # USER_REPORTED, AI_OBSERVED, SYSTEM_DERIVED, ROUTINE_DERIVED, etc.
    source_id: str
    confidence: str   # high, medium, low
    evidence_description: str
    observed_at: Optional[str] = None
    freshness: str = "fresh"  # fresh, aging, stale

class ConflictingSignalSchema(BaseModel):
    id: str
    conflict_type: str
    title: str
    description: str
    signal_a: Dict[str, Any]
    signal_b: Dict[str, Any]
    recommendation: str
    severity: str = "advisory"

class DataCompletenessItemSchema(BaseModel):
    category: str
    weight_pct: int
    achieved_pct: float
    status: str
    details: str

class SkinTwinEventSchema(BaseModel):
    id: str
    user_id: str
    event_type: str
    source_id: Optional[str] = None
    title: str
    description: str
    metadata: Dict[str, Any] = {}
    created_at: str

class SkinTwinSnapshotSchema(BaseModel):
    id: str
    twin_id: str
    user_id: str
    snapshot_type: str
    state_data: Dict[str, Any]
    trigger_source: str
    created_at: str

class SkinDigitalTwinResponse(BaseModel):
    id: str
    user_id: str
    current_state: Dict[str, Any]
    data_completeness_score: float
    overall_confidence: str
    conflicting_signals: List[ConflictingSignalSchema] = []
    data_quality: Dict[str, Any] = {}
    created_at: str
    updated_at: str
    disclaimer: str

class TwinHistoryResponse(BaseModel):
    user_id: str
    total_snapshots: int
    snapshots: List[SkinTwinSnapshotSchema]

class TwinTimelineResponse(BaseModel):
    user_id: str
    total_events: int
    events: List[SkinTwinEventSchema]

class TwinEvidenceResponse(BaseModel):
    user_id: str
    attribute_name: str
    evidence_items: List[SkinTwinAttributeEvidenceSchema]
    disclaimer: str

class TwinDataQualityResponse(BaseModel):
    user_id: str
    data_completeness_score: float
    overall_confidence: str
    breakdown: List[DataCompletenessItemSchema]
    conflicting_signals: List[ConflictingSignalSchema]
    freshness_summary: Dict[str, Any]

class BuildTwinRequest(BaseModel):
    user_id: Optional[str] = None
    trigger: str = "MANUAL_REFRESH"
    force_refresh: bool = False


# =============================================================================
# PHASE 12 SCHEMAS: AI SKINCARE ASSISTANT
# =============================================================================

class ProposedRoutineChangeSchema(BaseModel):
    id: str
    change_type: str  # 'simplify_routine', 'replace_product', 'adjust_frequency'
    title: str
    description: str
    affected_steps: List[Dict[str, Any]] = []
    proposed_steps: List[Dict[str, Any]] = []
    status: str = "pending_confirmation"  # 'pending_confirmation', 'confirmed', 'cancelled'

class AssistantToolCallSchema(BaseModel):
    tool_name: str
    arguments: Dict[str, Any] = {}
    result_status: str = "success"
    summary: Optional[str] = None

class AssistantMessageSchema(BaseModel):
    id: str
    conversation_id: str
    user_id: str
    role: str  # 'user', 'assistant', 'system', 'tool'
    content: str
    intent: Optional[str] = None
    tool_calls: List[AssistantToolCallSchema] = []
    metadata: Dict[str, Any] = {}
    created_at: str

class AssistantConversationSchema(BaseModel):
    id: str
    user_id: str
    title: str
    created_at: str
    updated_at: str
    message_count: int = 0

class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[str] = None
    user_id: Optional[str] = None
    response_style: Optional[str] = "balanced"  # 'concise', 'balanced', 'detailed'

class ChatResponse(BaseModel):
    conversation_id: str
    message: AssistantMessageSchema
    intent: str
    confidence: str  # 'high', 'medium', 'low'
    sources: List[str] = []
    suggested_follow_ups: List[str] = []
    proposed_change: Optional[ProposedRoutineChangeSchema] = None
    disclaimer: str

class ConfirmActionRequest(BaseModel):
    proposal_id: str
    conversation_id: str
    user_id: Optional[str] = None
    confirm: bool = True

class ConfirmActionResponse(BaseModel):
    success: bool
    action_type: str
    new_routine_id: Optional[str] = None
    new_version_number: Optional[int] = None
    message: str

class ConversationListResponse(BaseModel):
    user_id: str
    conversations: List[AssistantConversationSchema]

class ConversationDetailResponse(BaseModel):
    conversation: AssistantConversationSchema
    messages: List[AssistantMessageSchema]

class CreateConversationRequest(BaseModel):
    user_id: Optional[str] = None
    title: Optional[str] = "New Conversation"





