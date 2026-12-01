"""
SkinSense AI - Phase 4 Personalization & Concern Identification Service
Synthesizes:
1. User Profile & Preferences
2. Clinical Questionnaire Baseline
3. Phase 3 AI Skin Analysis Results
Produces:
- Structured Personalized Skin Profile
- Prioritized Concerns (High / Medium / Low)
- Skincare Goals (Non-medical language)
- Ingredient Requirement Categories (No specific brands)
- Personalized AM/PM Routine Architecture
- Transparent Decision Explainability ("Why this profile?")
- Conflict & Safety Guardrails
- Future Phase 5/6 Recommendation Engine Bridge Payload
"""

import uuid
from datetime import datetime
from typing import Dict, Any, List, Optional

from services.personalization_rules import (
    PRIORITIZATION_WEIGHTS,
    THRESHOLD_HIGH_PRIORITY,
    THRESHOLD_MEDIUM_PRIORITY,
    NORMALIZED_SKIN_TYPES,
    NORMALIZED_SENSITIVITIES,
    CONCERN_ALIASES,
    CANONICAL_CONCERN_METADATA,
    SKIN_TYPE_RELEVANCE,
    SKINCARE_GOALS,
    INGREDIENT_CATEGORY_MAP,
    generate_routine_structure,
    detect_compatibility_conflicts,
)

# In-memory storage for personalized skin profiles
PERSONALIZED_PROFILES_DB: Dict[str, Dict[str, Any]] = {}

PROFILE_VERSION = "1.0"
NON_MEDICAL_DISCLAIMER = (
    "SkinSense AI provides AI-assisted skincare guidance based on user-provided information "
    "and image analysis. It does not provide a medical diagnosis or replace professional medical advice."
)

# ==============================================================================
# DATA NORMALIZATION HELPERS
# ==============================================================================

def normalize_skin_type(raw_type: Optional[str]) -> str:
    """Normalizes variations in skin type casing and wording."""
    if not raw_type:
        return "combination"
    cleaned = raw_type.strip().lower().replace("_", " ")
    return NORMALIZED_SKIN_TYPES.get(cleaned, NORMALIZED_SKIN_TYPES.get(raw_type.strip().lower(), "combination"))


def normalize_sensitivity(raw_sensitivity: Optional[str]) -> str:
    """Normalizes sensitivity levels."""
    if not raw_sensitivity:
        return "medium"
    cleaned = raw_sensitivity.strip().lower()
    return NORMALIZED_SENSITIVITIES.get(cleaned, "medium")


def normalize_concerns(raw_concerns: Optional[List[str]]) -> List[str]:
    """
    Normalizes arbitrary concern strings, preventing duplicates and mapping
    to the 7 canonical skin characteristics.
    """
    if not raw_concerns:
        return []

    normalized_set = set()
    for item in raw_concerns:
        if not item or not isinstance(item, str):
            continue
        cleaned = item.strip().lower().replace("-", "_")
        canonical = CONCERN_ALIASES.get(cleaned) or CONCERN_ALIASES.get(cleaned.replace(" ", "_"))
        if canonical:
            normalized_set.add(canonical)

    return list(normalized_set)


# ==============================================================================
# TRANSPARENT SCORING & EXPLAINABILITY ENGINE
# ==============================================================================

def score_and_correlate_concern(
    concern_key: str,
    ai_signal: float,
    user_reported: bool,
    skin_type: str,
    weights: Dict[str, float] = PRIORITIZATION_WEIGHTS,
) -> Dict[str, Any]:
    """
    Computes transparent personalization priority score using the formula:
    priority_score = (AI_signal * w_ai) + (user_concern * w_user) + (skin_type_relevance * w_st)
    """
    meta = CANONICAL_CONCERN_METADATA.get(concern_key, {
        "key": concern_key,
        "display_name": concern_key.replace("_", " ").title(),
        "short_name": concern_key.replace("_", " ").title(),
    })

    user_val = 1.0 if user_reported else 0.0
    st_relevance_map = SKIN_TYPE_RELEVANCE.get(skin_type, SKIN_TYPE_RELEVANCE["combination"])
    st_relevance = st_relevance_map.get(concern_key, 0.50)

    # Core scoring formula
    raw_score = (
        (ai_signal * weights["ai_signal"])
        + (user_val * weights["user_concern"])
        + (st_relevance * weights["skin_type_relevance"])
    )
    score = round(min(max(raw_score, 0.05), 0.98), 3)

    # Determine Priority Classification
    if score >= THRESHOLD_HIGH_PRIORITY:
        priority = "high"
        priority_label = "High Priority"
    elif score >= THRESHOLD_MEDIUM_PRIORITY:
        priority = "medium"
        priority_label = "Medium Priority"
    else:
        priority = "low"
        priority_label = "Low Priority"

    # Correlation Status Description
    if user_reported and ai_signal >= 0.50:
        alignment_status = "Strong Alignment"
        alignment_note = "User-reported concern validated by elevated AI visual signal."
    elif user_reported and ai_signal < 0.50:
        alignment_status = "User-Reported Priority"
        alignment_note = "Reported by user; visual scan shows mild or localized manifestation."
    elif not user_reported and ai_signal >= 0.50:
        alignment_status = "AI Visual Finding"
        alignment_note = "Elevated visual signal detected in image scan despite not being initially reported."
    else:
        alignment_status = "Low Signal"
        alignment_note = "Minimal visual signal and unselected in questionnaire."

    # Explainability text (User Input + AI Signal = Personalization Decision)
    if user_reported and ai_signal >= 0.50:
        explanation_text = (
            f"You selected {meta['short_name'].lower()} as a concern, and the AI image analysis detected "
            f"a prominent signal ({int(ai_signal * 100)}%). Both inputs strongly align, making {meta['short_name']} "
            f"a primary personalization focus."
        )
    elif user_reported and ai_signal < 0.50:
        explanation_text = (
            f"You indicated {meta['short_name'].lower()} in your questionnaire, while the AI visual scan measured "
            f"a milder surface signal ({int(ai_signal * 100)}%). We respect your firsthand experience by designating "
            f"it as {priority_label}."
        )
    elif not user_reported and ai_signal >= 0.50:
        explanation_text = (
            f"While not selected in your questionnaire, the AI analysis detected an elevated visual signal "
            f"({int(ai_signal * 100)}%) for {meta['short_name'].lower()}. Cross-referenced with your {skin_type} "
            f"skin type, it is incorporated at {priority_label}."
        )
    else:
        explanation_text = (
            f"Both your questionnaire responses and the AI skin scan indicate {meta['short_name'].lower()} is currently "
            f"at a resting or low-level signal ({int(ai_signal * 100)}%), placed at {priority_label}."
        )

    return {
        "concern": concern_key,
        "name": meta["display_name"],
        "short_name": meta["short_name"],
        "priority": priority,
        "priority_label": priority_label,
        "priority_score": score,
        "ai_signal": round(ai_signal, 3),
        "ai_signal_percentage": int(round(ai_signal * 100)),
        "user_reported": user_reported,
        "skin_type_relevance": round(st_relevance, 2),
        "alignment_status": alignment_status,
        "alignment_note": alignment_note,
        "reasoning": explanation_text,
    }


# ==============================================================================
# MAIN PERSONALIZATION GENERATOR
# ==============================================================================

def generate_personalized_profile(
    user_id: str,
    analysis_record: Optional[Dict[str, Any]] = None,
    user_profile: Optional[Dict[str, Any]] = None,
    overrides: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Main Orchestration:
    1. Ingests User Profile, Questionnaire Baseline, and Phase 3 AI Analysis.
    2. Normalizes all inputs into canonical keys.
    3. Runs Concern Correlation & Scoring Engine.
    4. Categorizes into Primary (High), Secondary (Medium), and Low Priority concerns.
    5. Maps to Skincare Goals (strictly non-medical).
    6. Identifies Ingredient Requirement Categories.
    7. Synthesizes AM/PM Routine Architecture.
    8. Performs Compatibility Conflict Detection.
    9. Compiles "Why This Profile?" Explainability.
    10. Generates Phase 5/6 recommendation handshake payload.
    """
    overrides = overrides or {}

    # Extract Skin Type & Sensitivity (prefer user feedback adjustment -> questionnaire -> CV-detected skin type)
    fb = (analysis_record.get("user_feedback") or {}) if analysis_record else {}
    cv_skin_type = None
    if analysis_record and analysis_record.get("analysis_status") != "INVALID_IMAGE":
        st_res = analysis_record.get("skin_type_result") or {}
        if st_res.get("key") and st_res.get("key") != "insufficient_evidence":
            cv_skin_type = st_res.get("key")

    raw_skin_type = (
        overrides.get("skin_type")
        or fb.get("adjusted_skin_type")
        or (user_profile.get("skin_type") if user_profile else None)
        or cv_skin_type
        or (analysis_record.get("questionnaire_context", {}).get("skin_type") if analysis_record else None)
        or "combination"
    )
    skin_type = normalize_skin_type(raw_skin_type)

    raw_sensitivity = (
        overrides.get("sensitivity")
        or fb.get("adjusted_sensitivity")
        or (user_profile.get("sensitivity") if user_profile else None)
        or (analysis_record.get("questionnaire_context", {}).get("sensitivity") if analysis_record else None)
        or "medium"
    )
    sensitivity = normalize_sensitivity(raw_sensitivity)

    # Extract Questionnaire Concerns + Feedback Concerns
    raw_concerns = (
        overrides.get("concerns")
        or (fb.get("adjusted_concerns") if fb.get("adjusted_concerns") else None)
        or (user_profile.get("concerns") if user_profile else None)
        or (analysis_record.get("questionnaire_context", {}).get("reported_concerns") if analysis_record else None)
        or []
    )
    user_reported_concerns = normalize_concerns(raw_concerns)

    # Extract Preferences & Routine Style
    user_preferences = (user_profile.get("preferences") if user_profile else {}) or {}
    routine_style = user_preferences.get("routine_style") or user_preferences.get("routineStyle") or "balanced"

    # Extract AI Characteristics Scores from Phase 3 Record (never fabricate scores if scan invalid/missing)
    ai_scores: Dict[str, float] = {}
    has_reliable_image_analysis = False
    if overrides.get("ai_scores"):
        ai_scores = overrides["ai_scores"]
        has_reliable_image_analysis = True
    elif (
        analysis_record
        and analysis_record.get("analysis_status") != "INVALID_IMAGE"
        and analysis_record.get("analysis_method") not in ["NONE", "USER_INPUT_ONLY"]
        and analysis_record.get("scores")
    ):
        ai_scores = analysis_record["scores"]
        has_reliable_image_analysis = True
    elif analysis_record and analysis_record.get("results") and analysis_record.get("analysis_status") != "INVALID_IMAGE":
        ai_scores = analysis_record["results"]
        has_reliable_image_analysis = True
    else:
        # Neutral 0.0 image signal when no valid visual scan exists (rely on user questionnaire)
        ai_scores = {
            "acne_like": 0.0,
            "pigmentation": 0.0,
            "dark_spots": 0.0,
            "redness": 0.0,
            "dryness": 0.0,
            "oiliness": 0.0,
            "uneven_texture": 0.0,
        }

    # Evaluate all 7 canonical concerns
    evaluated_concerns: List[Dict[str, Any]] = []
    canonical_keys = [
        "pigmentation",
        "dark_spots",
        "oiliness",
        "acne_like",
        "uneven_texture",
        "redness",
        "dryness",
    ]

    for key in canonical_keys:
        signal = float(ai_scores.get(key, 0.20))
        is_reported = key in user_reported_concerns
        item = score_and_correlate_concern(
            concern_key=key,
            ai_signal=signal,
            user_reported=is_reported,
            skin_type=skin_type,
        )
        evaluated_concerns.append(item)

    # Sort concerns by priority_score descending
    evaluated_concerns.sort(key=lambda x: x["priority_score"], reverse=True)

    # Partition into Priority Tiers
    primary_concerns = [c for c in evaluated_concerns if c["priority"] == "high"]
    secondary_concerns = [c for c in evaluated_concerns if c["priority"] == "medium"]
    low_priority_concerns = [c for c in evaluated_concerns if c["priority"] == "low"]

    # Guarantee at least 1 primary concern if top score is medium
    if not primary_concerns and evaluated_concerns:
        top = evaluated_concerns[0]
        top["priority"] = "high"
        top["priority_label"] = "High Priority"
        primary_concerns.append(top)
        secondary_concerns = [c for c in secondary_concerns if c["concern"] != top["concern"]]

    # Map to Skincare Goals
    skin_goals: List[Dict[str, Any]] = []
    active_concerns_for_goals = (primary_concerns + secondary_concerns)[:5]
    for c in active_concerns_for_goals:
        goal_def = SKINCARE_GOALS.get(c["concern"])
        if goal_def:
            skin_goals.append({
                "id": f"goal_{c['concern']}",
                "title": goal_def["title"],
                "target_concern": c["name"],
                "description": goal_def["description"],
                "priority_level": c["priority"],
            })

    # Map to Ingredient Requirement Categories (No specific brand products)
    ingredient_categories: List[Dict[str, Any]] = []
    seen_cat_ids = set()

    for c in primary_concerns + secondary_concerns:
        cat_data = INGREDIENT_CATEGORY_MAP.get(c["concern"])
        if cat_data and cat_data["id"] not in seen_cat_ids:
            seen_cat_ids.add(cat_data["id"])
            # If user has high sensitivity, verify/adjust guidance
            cat_copy = dict(cat_data)
            if sensitivity == "high" and not cat_copy.get("is_gentle_for_sensitive", True):
                cat_copy["usage_guidance"] = (
                    "Use with caution due to high sensitivity. Patch test first or choose milder botanical alternatives."
                )
            ingredient_categories.append(cat_copy)

    # Add foundational soothing or hydration category if missing
    if "cat_barrier_hydration" not in seen_cat_ids:
        ingredient_categories.append(INGREDIENT_CATEGORY_MAP["dryness"])
    if sensitivity in ["high", "medium"] and "cat_soothing_barrier" not in seen_cat_ids:
        ingredient_categories.append(INGREDIENT_CATEGORY_MAP["redness"])

    # Determine Routine Structure
    primary_concern_keys = [c["concern"] for c in primary_concerns]
    routine_structure = generate_routine_structure(
        skin_type=skin_type,
        sensitivity=sensitivity,
        routine_style=routine_style,
        primary_concerns=primary_concern_keys,
    )

    # Detect Compatibility Conflicts
    conflict_notices = detect_compatibility_conflicts(
        skin_type=skin_type,
        sensitivity=sensitivity,
        primary_concerns=primary_concern_keys,
        user_concerns=user_reported_concerns,
        ai_scores=ai_scores,
    )

    # Build Explainability Synthesis
    top_primary_names = [c["short_name"] for c in primary_concerns]
    primary_text = ", ".join(top_primary_names) if top_primary_names else "Barrier Maintenance"

    synthesis_summary = (
        f"Based on your {skin_type.title()} skin type with {sensitivity.title()} sensitivity, "
        f"cross-referencing your questionnaire selections with CNN computer vision analysis, "
        f"your personalized profile designates {primary_text} as your primary focal areas. "
        f"Routine steps emphasize evidence-based ingredient categories tailored to protect barrier comfort "
        f"while actively targeting visible tone, oil equilibrium, and surface smoothness."
    )

    concern_decisions = [
        {
            "concern": c["concern"],
            "name": c["name"],
            "priority": c["priority"],
            "priority_score": c["priority_score"],
            "ai_signal_pct": c["ai_signal_percentage"],
            "user_reported": c["user_reported"],
            "alignment_status": c["alignment_status"],
            "explanation": c["reasoning"],
        }
        for c in evaluated_concerns
    ]

    explanation = {
        "synthesis_summary": synthesis_summary,
        "concern_decisions": concern_decisions,
        "sensitivity_guidance": (
            "Formulations selected prioritize barrier-friendly pH (5.0-5.8) and gentle lipid restoration."
            if sensitivity in ["high", "medium"]
            else "Balanced active tolerances permit standard multi-active layering."
        ),
        "formula_weights": PRIORITIZATION_WEIGHTS,
        "disclaimer": NON_MEDICAL_DISCLAIMER,
    }

    # Structured Payload for Future Phase 5 / Phase 6 Recommendation Engine
    future_recommendation_payload = {
        "skin_profile": {
            "skin_type": skin_type,
            "sensitivity": sensitivity,
            "routine_style": routine_style,
            "has_reliable_image_analysis": has_reliable_image_analysis,
            "analysis_method": (analysis_record or {}).get("analysis_method", "USER_INPUT_ONLY" if not has_reliable_image_analysis else "CV_BASELINE"),
            "analysis_status": (analysis_record or {}).get("analysis_status", "NONE" if not has_reliable_image_analysis else "PARTIAL"),
            "ai_scores": ai_scores,
            "regional_analysis": (analysis_record or {}).get("regional_analysis", {}),
            "preferences": user_preferences,
        },
        "priorities": [
            {
                "concern": c["concern"],
                "priority": c["priority"],
                "ai_signal": c["ai_signal"],
                "user_reported": c["user_reported"],
                "priority_score": c["priority_score"],
            }
            for c in evaluated_concerns
        ],
        "goals": [g["title"] for g in skin_goals],
        "ingredient_categories": [cat["category_name"] for cat in ingredient_categories],
        "routine_structure": {
            "morning": [step["step_name"] for step in routine_structure["morning"]],
            "night": [step["step_name"] for step in routine_structure["night"]],
        },
    }

    personalization_id = str(uuid.uuid4())
    now_iso = datetime.utcnow().isoformat()
    analysis_id = analysis_record.get("id") or analysis_record.get("analysis_id") if analysis_record else None

    profile_record = {
        "id": personalization_id,
        "personalization_id": personalization_id,
        "user_id": user_id,
        "analysis_id": analysis_id,
        "skin_type": skin_type,
        "sensitivity": sensitivity,
        "primary_concerns": primary_concerns,
        "secondary_concerns": secondary_concerns,
        "low_priority_concerns": low_priority_concerns,
        "all_evaluated_concerns": evaluated_concerns,
        "skin_goals": skin_goals,
        "ingredient_categories": ingredient_categories,
        "routine_structure": routine_structure,
        "conflict_notices": conflict_notices,
        "explanation": explanation,
        "future_recommendation_payload": future_recommendation_payload,
        "version": PROFILE_VERSION,
        "disclaimer": NON_MEDICAL_DISCLAIMER,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    PERSONALIZED_PROFILES_DB[personalization_id] = profile_record
    return profile_record


def get_personalized_profile_by_id(profile_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves single profile by ID."""
    return PERSONALIZED_PROFILES_DB.get(profile_id)


def get_user_personalized_profiles(user_id: str) -> List[Dict[str, Any]]:
    """Retrieves all personalization profiles for user sorted by date descending."""
    user_records = [
        r for r in PERSONALIZED_PROFILES_DB.values()
        if r.get("user_id") == user_id or user_id == "all"
    ]
    user_records.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return user_records


def delete_personalized_profile_by_id(profile_id: str) -> bool:
    """Deletes a personalized profile."""
    if profile_id in PERSONALIZED_PROFILES_DB:
        del PERSONALIZED_PROFILES_DB[profile_id]
        return True
    return False

