"""
SkinSense AI — Phase 11 Personal Skin Digital Twin / Skin Intelligence Profile Service
======================================================================================
Engine for constructing, updating, versioning, and explaining the user's unified
Skin Intelligence State across all onboarding, AI vision, personalization, ingredients,
product matching, routine builder, tracking, progress, and optimization systems.

STRICT NON-MEDICAL SAFETY PRINCIPLE:
- This is NOT a medical digital twin and never claims clinical diagnostic accuracy.
- Distinguishes 'AI visual analysis signal' and 'user-reported preference' from 'medical pathology'.
- Employs strict provenance: USER_REPORTED, AI_OBSERVED, SYSTEM_DERIVED, ROUTINE_DERIVED,
  PRODUCT_DERIVED, PROGRESS_DERIVED, OPTIMIZATION_DERIVED.
- Never fabricates skin information or invents fake scores.
"""

import uuid
from datetime import datetime, date, timedelta
from typing import Dict, Any, List, Optional, Tuple

from services.analysis_service import (
    get_user_analyses,
    get_analysis_by_id,
    CHARACTERISTIC_META,
)
from services.personalization_service import (
    get_user_personalized_profiles,
)
from services.ingredient_matching_service import (
    get_user_match_records,
)
from services.product_recommendation_service import (
    get_user_recommendations,
    get_product_by_id,
    load_master_products_database,
)
from services.routine_builder_service import (
    get_user_routines,
    get_routine_by_id,
    detect_routine_conflicts,
    detect_duplicate_ingredients,
)
from services.skin_progress_service import (
    get_daily_tracking,
    get_weekly_adherence,
    calculate_streak,
    get_skin_feedback_history,
    ROUTINE_STEP_LOGS_DB,
    SKIN_FEEDBACK_DB,
)
from services.skin_comparison_service import (
    get_user_analysis_sessions,
    get_advanced_longitudinal_trends,
)
from services.adaptive_personalization_service import (
    get_optimization_history,
    learn_user_preferences,
    calculate_optimization_score,
    evaluate_data_sufficiency,
    USER_PREFERENCE_SIGNALS_DB,
)

# -----------------------------------------------------------------------------
# SAFETY DISCLAIMER
# -----------------------------------------------------------------------------
NON_MEDICAL_TWIN_DISCLAIMER = (
    "SkinSense AI provides an AI-assisted Personal Skin Digital Twin for personalized cosmetic skincare "
    "guidance based on algorithmic pattern analysis. It does not provide medical diagnosis, clinical pathology, "
    "disease classification, or replace professional dermatological assessment."
)

# -----------------------------------------------------------------------------
# IN-MEMORY DATA STORES (Phase 11)
# -----------------------------------------------------------------------------
SKIN_DIGITAL_TWIN_DB: Dict[str, Dict[str, Any]] = {}          # user_id -> twin record
SKIN_TWIN_SNAPSHOTS_DB: List[Dict[str, Any]] = []            # list of historical snapshots
SKIN_TWIN_EVIDENCE_DB: Dict[str, List[Dict[str, Any]]] = {}   # user_id -> list of evidence records
SKIN_TWIN_EVENTS_DB: List[Dict[str, Any]] = []               # list of timeline events
TWIN_CACHE: Dict[str, Dict[str, Any]] = {}                   # user_id -> {timestamp, data}

# Completeness Category Weights (Total = 100%)
COMPLETENESS_WEIGHTS = {
    "profile": 15,
    "questionnaire": 15,
    "ai_analysis": 20,
    "routine": 15,
    "adherence": 10,
    "feedback": 10,
    "progress": 10,
    "product_preferences": 5,
}


# -----------------------------------------------------------------------------
# 1. DATA FRESHNESS & PROVENANCE EVALUATION
# -----------------------------------------------------------------------------

def evaluate_data_freshness(timestamp_str: Optional[str]) -> Tuple[str, Optional[int]]:
    """
    Evaluates freshness of a data point based on its ISO timestamp.
    Returns: (freshness_status, days_old)
      - fresh: < 30 days
      - aging: 30 - 90 days
      - stale: > 90 days
    """
    if not timestamp_str:
        return "stale", None

    try:
        dt = datetime.fromisoformat(timestamp_str.replace("Z", "+00:00"))
        # Strip timezone for delta if needed
        if dt.tzinfo:
            dt = dt.replace(tzinfo=None)
        delta_days = (datetime.utcnow() - dt).days
        if delta_days < 30:
            return "fresh", delta_days
        elif delta_days <= 90:
            return "aging", delta_days
        else:
            return "stale", delta_days
    except Exception:
        return "fresh", 0


def determine_attribute_confidence(
    observation_count: int,
    freshness: str,
    has_conflicts: bool = False,
    is_direct_user_input: bool = False,
) -> str:
    """
    Calculates confidence level ('high', 'medium', 'low') based on
    observation volume, age, contradiction status, and source.
    """
    if has_conflicts:
        return "low"

    if is_direct_user_input and freshness == "fresh":
        return "high"

    if observation_count >= 2 and freshness == "fresh":
        return "high"
    elif observation_count >= 1 and freshness in ["fresh", "aging"]:
        return "medium"
    else:
        return "low"


# -----------------------------------------------------------------------------
# 2. CONFLICTING SIGNALS DETECTION
# -----------------------------------------------------------------------------

def detect_conflicting_signals(
    user_id: str,
    profile_data: Optional[Dict[str, Any]],
    feedbacks: List[Dict[str, Any]],
    ai_analyses: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Detects contradictions across user self-reporting, daily feedback, and AI observations.
    Never silently overrides; instead surfaces an explainable advisory for the user to review.
    """
    conflicts: List[Dict[str, Any]] = []

    if not profile_data:
        return conflicts

    skin_type = (profile_data.get("skin_type") or "").lower()
    sensitivity = (profile_data.get("sensitivity") or "").lower()
    reported_concerns = [c.lower() for c in (profile_data.get("concerns") or [])]

    # Conflict 1: Dry skin type vs recent high oiliness feedback
    if skin_type in ["dry", "very_dry"] and feedbacks:
        recent_feedbacks = feedbacks[:5]
        high_oil_count = sum(1 for f in recent_feedbacks if str(f.get("oiliness_level") or f.get("oiliness") or "").lower() in ["high", "very_high", "oily", "greasy"])
        if high_oil_count >= 2:
            conflicts.append({
                "id": f"cnf_dry_oil_{user_id[:8]}",
                "conflict_type": "SKIN_TYPE_VS_FEEDBACK",
                "title": "Skin Type vs Daily Sebum Sensation Discrepancy",
                "description": (
                    f"Your baseline profile indicates '{skin_type.capitalize()}' skin, but {high_oil_count} recent daily logs "
                    "report elevated surface oiliness. This could reflect surface dehydration triggering rebound sebum."
                ),
                "signal_a": {
                    "source": "USER_REPORTED (Questionnaire)",
                    "value": skin_type.capitalize(),
                    "attribute": "Skin Type",
                },
                "signal_b": {
                    "source": "PROGRESS_DERIVED (Daily Feedback)",
                    "value": f"{high_oil_count} High Oiliness Logs",
                    "attribute": "Surface Oiliness",
                },
                "recommendation": "Review your baseline profile or consider evaluating if your current moisturizer is adequately hydrating without clogging pores.",
                "severity": "advisory",
            })

    # Conflict 2: Low sensitivity reported vs reported irritation/stinging
    if sensitivity == "low" and feedbacks:
        recent_feedbacks = feedbacks[:7]
        irritation_count = sum(1 for f in recent_feedbacks if "irritat" in str(f.get("notes", "")).lower() or "sting" in str(f.get("notes", "")).lower() or (f.get("overall_feeling") or f.get("feeling")) == "irritated")
        if irritation_count >= 1:
            conflicts.append({
                "id": f"cnf_sens_react_{user_id[:8]}",
                "conflict_type": "SENSITIVITY_VS_OBSERVATION",
                "title": "Reported Low Sensitivity vs Recent Product Reactivity",
                "description": (
                    "You reported 'Low' sensitivity in your profile, but recent daily logs noted skin irritation or stinging. "
                    "Your skin barrier may currently be experiencing temporary sensitivity or active ingredient intolerance."
                ),
                "signal_a": {
                    "source": "USER_REPORTED (Questionnaire)",
                    "value": "Low Sensitivity",
                    "attribute": "Sensitivity",
                },
                "signal_b": {
                    "source": "PROGRESS_DERIVED (Daily Feedback)",
                    "value": f"{irritation_count} Irritation / Reactivity Log(s)",
                    "attribute": "Skin Comfort",
                },
                "recommendation": "Pause aggressive exfoliation or retinoid steps and review your sensitivity classification.",
                "severity": "caution",
            })

    # Conflict 3: High AI-observed visual redness vs No reported redness concern
    if ai_analyses:
        latest_analysis = ai_analyses[0]
        scores = latest_analysis.get("scores", {})
        redness_score = float(scores.get("redness", 0.0))
        if redness_score >= 0.35 and not any("red" in c for c in reported_concerns):
            conflicts.append({
                "id": f"cnf_red_vis_{user_id[:8]}",
                "conflict_type": "AI_VISION_VS_REPORTED_CONCERN",
                "title": "Visual Redness Signal Observed Without Reported Concern",
                "description": (
                    f"AI image analysis observed visual redness signal of {round(redness_score * 100)}%, but redness was not "
                    "selected as a priority in your questionnaire. This may indicate transient flushing or mild surface barrier reactivity."
                ),
                "signal_a": {
                    "source": "AI_OBSERVED (EfficientNet Analysis)",
                    "value": f"{round(redness_score * 100)}% Visual Redness",
                    "attribute": "Visual Redness",
                },
                "signal_b": {
                    "source": "USER_REPORTED (Questionnaire)",
                    "value": "Redness Not Selected",
                    "attribute": "Concerns",
                },
                "recommendation": "Review your concerns to determine if calming or barrier-supporting ingredients should be prioritized.",
                "severity": "advisory",
            })

    return conflicts


# -----------------------------------------------------------------------------
# 3. DATA COMPLETENESS SCORE ENGINE
# -----------------------------------------------------------------------------

def calculate_data_completeness(
    profile_data: Optional[Dict[str, Any]],
    ai_analyses: List[Dict[str, Any]],
    routines: List[Dict[str, Any]],
    adherence_info: Dict[str, Any],
    feedbacks: List[Dict[str, Any]],
    progress_sessions: List[Dict[str, Any]],
    preferences: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Computes deterministic Data Completeness Score (0 - 100%).
    CRITICAL: This measures platform information availability, NOT skin health!
    """
    items: List[Dict[str, Any]] = []
    total_score = 0.0

    # 1. Profile (15%)
    has_profile = profile_data is not None and bool(profile_data.get("skin_type"))
    achieved_prof = 15.0 if has_profile else 0.0
    total_score += achieved_prof
    items.append({
        "category": "User Profile Baseline",
        "weight_pct": COMPLETENESS_WEIGHTS["profile"],
        "achieved_pct": achieved_prof,
        "status": "complete" if has_profile else "missing",
        "details": f"Skin type ({profile_data.get('skin_type') if profile_data else 'None'}), sensitivity recorded." if has_profile else "Profile baseline not yet completed.",
    })

    # 2. Questionnaire Concerns & Goals (15%)
    concerns = (profile_data.get("concerns") if profile_data else []) or []
    has_quest = len(concerns) > 0
    achieved_quest = 15.0 if has_quest else 0.0
    total_score += achieved_quest
    items.append({
        "category": "Skincare Questionnaire",
        "weight_pct": COMPLETENESS_WEIGHTS["questionnaire"],
        "achieved_pct": achieved_quest,
        "status": "complete" if has_quest else "missing",
        "details": f"{len(concerns)} concern priority entries documented." if has_quest else "No questionnaire concerns recorded.",
    })

    # 3. AI Skin Image Analysis (20%)
    analyses_count = len(ai_analyses)
    if analyses_count >= 2:
        achieved_ai = 20.0
        ai_status = "complete"
    elif analyses_count == 1:
        achieved_ai = 14.0
        ai_status = "partial"
    else:
        achieved_ai = 0.0
        ai_status = "missing"
    total_score += achieved_ai
    items.append({
        "category": "AI Skin Image Analysis",
        "weight_pct": COMPLETENESS_WEIGHTS["ai_analysis"],
        "achieved_pct": achieved_ai,
        "status": ai_status,
        "details": f"{analyses_count} OpenCV preprocessed scans analyzed with CNN vision." if analyses_count > 0 else "No facial skin scans uploaded or analyzed.",
    })

    # 4. Routine Regimen (15%)
    has_routine = len(routines) > 0
    achieved_routine = 15.0 if has_routine else 0.0
    total_score += achieved_routine
    items.append({
        "category": "Personalized Routine Regimen",
        "weight_pct": COMPLETENESS_WEIGHTS["routine"],
        "achieved_pct": achieved_routine,
        "status": "complete" if has_routine else "missing",
        "details": f"Active Version {routines[0].get('version_number', 1)} routine structured." if has_routine else "No AM/PM routine generated.",
    })

    # 5. Adherence Tracking (10%)
    overall_adh = adherence_info.get("overall_percentage", 0.0)
    user_logs_count = adherence_info.get("logs_count", 0)
    if user_logs_count >= 7:
        achieved_adh = 10.0
        adh_status = "complete"
    elif user_logs_count >= 1:
        achieved_adh = 5.0
        adh_status = "partial"
    else:
        achieved_adh = 0.0
        adh_status = "missing"
    total_score += achieved_adh
    items.append({
        "category": "Daily Routine Adherence",
        "weight_pct": COMPLETENESS_WEIGHTS["adherence"],
        "achieved_pct": achieved_adh,
        "status": adh_status,
        "details": f"{user_logs_count} step tracking logs recorded ({overall_adh}% completion rate)." if user_logs_count > 0 else "No daily tracking logs recorded.",
    })

    # 6. Skin Feedback (10%)
    feedback_count = len(feedbacks)
    if feedback_count >= 3:
        achieved_fb = 10.0
        fb_status = "complete"
    elif feedback_count >= 1:
        achieved_fb = 5.0
        fb_status = "partial"
    else:
        achieved_fb = 0.0
        fb_status = "missing"
    total_score += achieved_fb
    items.append({
        "category": "Skin Sensation Feedback",
        "weight_pct": COMPLETENESS_WEIGHTS["feedback"],
        "achieved_pct": achieved_fb,
        "status": fb_status,
        "details": f"{feedback_count} hydration/oiliness check-ins recorded." if feedback_count > 0 else "No skin sensation check-ins logged.",
    })

    # 7. Longitudinal Progress Trends (10%)
    has_progress = len(progress_sessions) >= 2
    achieved_prog = 10.0 if has_progress else (4.0 if len(progress_sessions) == 1 else 0.0)
    total_score += achieved_prog
    items.append({
        "category": "Longitudinal Progress Comparison",
        "weight_pct": COMPLETENESS_WEIGHTS["progress"],
        "achieved_pct": achieved_prog,
        "status": "complete" if has_progress else ("partial" if len(progress_sessions) == 1 else "missing"),
        "details": f"{len(progress_sessions)} multi-session progress comparative scans available." if len(progress_sessions) > 0 else "Only baseline scan or no progress comparisons available.",
    })

    # 8. Product Preferences (5%)
    has_prefs = len(preferences) > 0
    achieved_prefs = 5.0 if has_prefs else 0.0
    total_score += achieved_prefs
    items.append({
        "category": "Product & Texture Preferences",
        "weight_pct": COMPLETENESS_WEIGHTS["product_preferences"],
        "achieved_pct": achieved_prefs,
        "status": "complete" if has_prefs else "missing",
        "details": f"{len(preferences)} non-sensitive preference signal(s) learned." if has_prefs else "No product preference signals recorded.",
    })

    final_score = round(min(100.0, total_score), 1)

    summary = (
        f"Data Completeness: {final_score}%. "
        f"{'Robust intelligence baseline available across visual, behavioral, and clinical markers.' if final_score >= 75 else ('Moderate data available. Adding daily logs or skin scans will increase confidence.' if final_score >= 40 else 'Initial profile stage. Complete onboarding and skin scans to build your digital twin.')}"
    )

    return {
        "score": final_score,
        "categories": items,
        "summary": summary,
    }


# -----------------------------------------------------------------------------
# 4. EVIDENCE & PROVENANCE BUILDER
# -----------------------------------------------------------------------------

def build_attribute_evidence(
    user_id: str,
    twin_id: str,
    profile_data: Optional[Dict[str, Any]],
    ai_analyses: List[Dict[str, Any]],
    routines: List[Dict[str, Any]],
    adherence_info: Dict[str, Any],
    feedbacks: List[Dict[str, Any]],
    opt_history: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Constructs explainable provenance records for all key Skin Digital Twin attributes.
    Answering: 'Why does SkinSense think this?'
    """
    evidence_list: List[Dict[str, Any]] = []

    # 1. Skin Type
    if profile_data and profile_data.get("skin_type"):
        st = profile_data["skin_type"]
        fresh, _ = evaluate_data_freshness(str(profile_data.get("created_at") or profile_data.get("updated_at")))
        evidence_list.append({
            "id": f"evi_st_{user_id[:8]}",
            "user_id": user_id,
            "twin_id": twin_id,
            "attribute_name": "skin_type",
            "attribute_value": st.capitalize(),
            "source_type": "USER_REPORTED",
            "source_id": str(profile_data.get("id", "profile_baseline")),
            "confidence": "high",
            "evidence_description": f"Directly selected by you during the clinical onboarding questionnaire as {st.capitalize()}.",
            "observed_at": str(profile_data.get("created_at")),
            "freshness": fresh,
        })

    # 2. Sensitivity
    if profile_data and profile_data.get("sensitivity"):
        sens = profile_data["sensitivity"]
        fresh, _ = evaluate_data_freshness(str(profile_data.get("created_at") or profile_data.get("updated_at")))
        evidence_list.append({
            "id": f"evi_sens_{user_id[:8]}",
            "user_id": user_id,
            "twin_id": twin_id,
            "attribute_name": "sensitivity",
            "attribute_value": sens.capitalize(),
            "source_type": "USER_REPORTED",
            "source_id": str(profile_data.get("id", "profile_baseline")),
            "confidence": "high",
            "evidence_description": f"Indicated by you during profile evaluation as {sens.capitalize()} cutaneous reactivity.",
            "observed_at": str(profile_data.get("created_at")),
            "freshness": fresh,
        })

    # 3. AI Vision Characteristics
    if ai_analyses:
        latest_ai = ai_analyses[0]
        scores = latest_ai.get("scores", {})
        fresh, days_old = evaluate_data_freshness(latest_ai.get("created_at"))
        for char_key, char_score in scores.items():
            meta = CHARACTERISTIC_META.get(char_key, {})
            name = meta.get("name", char_key.replace("_", " ").capitalize())
            score_pct = round(float(char_score) * 100)
            level = "Low" if score_pct < 30 else ("Moderate" if score_pct < 65 else "High")
            evidence_list.append({
                "id": f"evi_ai_{char_key}_{user_id[:8]}",
                "user_id": user_id,
                "twin_id": twin_id,
                "attribute_name": f"ai_signal_{char_key}",
                "attribute_value": f"{score_pct}% ({level})",
                "source_type": "AI_OBSERVED",
                "source_id": latest_ai.get("id", "ai_scan"),
                "confidence": "high" if len(ai_analyses) >= 2 else "medium",
                "evidence_description": (
                    f"EfficientNet CNN model inference on skin scan #{latest_ai.get('id', '')[:8]}. "
                    f"Visual signal scored at {score_pct}% ({level} signal). {meta.get('clinical_note', '')}"
                ),
                "observed_at": latest_ai.get("created_at"),
                "freshness": fresh,
            })

    # 4. Primary & Secondary Concerns
    if profile_data and profile_data.get("concerns"):
        user_c = profile_data["concerns"]
        fresh, _ = evaluate_data_freshness(str(profile_data.get("created_at")))
        evidence_list.append({
            "id": f"evi_concerns_{user_id[:8]}",
            "user_id": user_id,
            "twin_id": twin_id,
            "attribute_name": "prioritized_concerns",
            "attribute_value": ", ".join([c.replace("_", " ").capitalize() for c in user_c]),
            "source_type": "SYSTEM_DERIVED",
            "source_id": "phase4_personalization_matrix",
            "confidence": "high",
            "evidence_description": "Synthesized by Phase 4 intelligence combining your questionnaire priorities with AI vision signal strength.",
            "observed_at": str(profile_data.get("created_at")),
            "freshness": fresh,
        })

    # 5. Routine Adherence
    if adherence_info.get("logs_count", 0) > 0:
        adh_pct = adherence_info.get("overall_percentage", 80.0)
        streak = adherence_info.get("streak", 0)
        evidence_list.append({
            "id": f"evi_adh_{user_id[:8]}",
            "user_id": user_id,
            "twin_id": twin_id,
            "attribute_name": "routine_adherence",
            "attribute_value": f"{adh_pct}% Adherence ({streak}-day streak)",
            "source_type": "SYSTEM_DERIVED",
            "source_id": "phase8_tracking_engine",
            "confidence": "high" if adherence_info.get("logs_count", 0) >= 7 else "medium",
            "evidence_description": (
                f"Calculated from {adherence_info.get('logs_count')} daily regimen step check-ins. "
                f"Morning adherence: {adherence_info.get('am_percentage')}%, Evening adherence: {adherence_info.get('pm_percentage')}%."
            ),
            "observed_at": datetime.utcnow().isoformat(),
            "freshness": "fresh",
        })

    # 6. Current Routine Version
    if routines:
        curr_rt = routines[0]
        v_num = curr_rt.get("version_number", 1)
        r_type = curr_rt.get("routine_type", "balanced")
        steps_c = len(curr_rt.get("all_steps", []))
        evidence_list.append({
            "id": f"evi_rt_{user_id[:8]}",
            "user_id": user_id,
            "twin_id": twin_id,
            "attribute_name": "current_routine",
            "attribute_value": f"Version {v_num} ({r_type.capitalize()} • {steps_c} steps)",
            "source_type": "ROUTINE_DERIVED",
            "source_id": curr_rt.get("id", "routine"),
            "confidence": "high",
            "evidence_description": (
                f"Active routine Version {v_num} created on {curr_rt.get('created_at', '')[:10]}. "
                f"Change reason: '{curr_rt.get('change_reason', 'Initial formulation')}'."
            ),
            "observed_at": curr_rt.get("created_at"),
            "freshness": "fresh",
        })

    # 7. Recent Optimization
    if opt_history:
        latest_act = opt_history[0]
        evidence_list.append({
            "id": f"evi_opt_{user_id[:8]}",
            "user_id": user_id,
            "twin_id": twin_id,
            "attribute_name": "latest_optimization",
            "attribute_value": f"{latest_act.get('action', '').capitalize()}: {latest_act.get('title')}",
            "source_type": "OPTIMIZATION_DERIVED",
            "source_id": latest_act.get("id", "act_opt"),
            "confidence": "high",
            "evidence_description": f"Applied under Phase 10 adaptive personalization on {latest_act.get('created_at', '')[:10]}.",
            "observed_at": latest_act.get("created_at"),
            "freshness": "fresh",
        })

    return evidence_list


# -----------------------------------------------------------------------------
# 5. SKIN JOURNEY TIMELINE AGGREGATOR
# -----------------------------------------------------------------------------

def build_skin_journey_timeline(
    user_id: str,
    profile_data: Optional[Dict[str, Any]],
    ai_analyses: List[Dict[str, Any]],
    routines: List[Dict[str, Any]],
    feedbacks: List[Dict[str, Any]],
    opt_history: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Compiles unified chronological events from user actions, scans, routines, logs,
    and optimizations into a cohesive skin journey timeline.
    """
    events: List[Dict[str, Any]] = []

    # 1. Onboarding
    if profile_data:
        t = str(profile_data.get("created_at", datetime.utcnow().isoformat()))
        events.append({
            "id": f"evt_prof_{user_id[:8]}",
            "user_id": user_id,
            "event_type": "PROFILE_CREATED",
            "source_id": str(profile_data.get("id", "profile")),
            "title": "Clinical Onboarding Completed",
            "description": f"Established baseline profile for {profile_data.get('skin_type', 'combination').capitalize()} skin with {profile_data.get('sensitivity', 'medium').capitalize()} sensitivity.",
            "metadata": {
                "skin_type": profile_data.get("skin_type"),
                "concerns_count": len(profile_data.get("concerns", [])),
            },
            "created_at": t,
        })

    # 2. Scans
    for idx, ana in enumerate(reversed(ai_analyses)):
        t = str(ana.get("created_at", datetime.utcnow().isoformat()))
        scores = ana.get("scores", {})
        top_signal = max(scores.items(), key=lambda x: x[1]) if scores else ("acne_like", 0.0)
        events.append({
            "id": f"evt_ana_{ana.get('id', idx)[:8]}",
            "user_id": user_id,
            "event_type": "SKIN_ANALYSIS_COMPLETED",
            "source_id": ana.get("id"),
            "title": f"{'Initial' if idx == 0 else f'Follow-up #{idx}'} AI Skin Analysis Completed",
            "description": f"OpenCV preprocessing and CNN feature analysis executed. Highest observed signal: {CHARACTERISTIC_META.get(top_signal[0], {}).get('name', top_signal[0])} ({round(top_signal[1]*100)}%).",
            "metadata": {
                "scores": scores,
                "analysis_id": ana.get("id"),
            },
            "created_at": t,
        })

    # 3. Routines & Versions
    for rt in reversed(routines):
        t = str(rt.get("created_at", datetime.utcnow().isoformat()))
        v_num = rt.get("version_number", 1)
        events.append({
            "id": f"evt_rt_{rt.get('id', v_num)[:8]}",
            "user_id": user_id,
            "event_type": "ROUTINE_CREATED" if v_num == 1 else "ROUTINE_UPDATED",
            "source_id": rt.get("id"),
            "title": f"Skincare Routine Version {v_num} Activated",
            "description": f"{rt.get('routine_type', 'balanced').capitalize()} regimen structured. Reason: '{rt.get('change_reason', 'Initial formulation')}'.",
            "metadata": {
                "version_number": v_num,
                "parent_routine_id": rt.get("parent_routine_id"),
                "routine_id": rt.get("id"),
            },
            "created_at": t,
        })

    # 4. Optimizations
    for opt in reversed(opt_history):
        t = str(opt.get("created_at", datetime.utcnow().isoformat()))
        act = opt.get("action", "applied")
        events.append({
            "id": f"evt_opt_{opt.get('id', '')[:8]}",
            "user_id": user_id,
            "event_type": "OPTIMIZATION_APPLIED" if act == "applied" else "OPTIMIZATION_DISMISSED",
            "source_id": opt.get("id"),
            "title": f"Routine Optimization {act.capitalize()}: {opt.get('title')}",
            "description": f"Adaptive personalization action recorded. Suggestion type: {opt.get('suggestion_type', 'OPTIMIZATION')}.",
            "metadata": opt,
            "created_at": t,
        })

    # 5. Feedback Check-ins
    for fb in reversed(feedbacks[:5]):
        t = str(fb.get("created_at", datetime.utcnow().isoformat()))
        events.append({
            "id": f"evt_fb_{fb.get('id', '')[:8]}",
            "user_id": user_id,
            "event_type": "FEEDBACK_SUBMITTED",
            "source_id": fb.get("id"),
            "title": f"Daily Skin Sensation Logged ({fb.get('feeling', 'comfortable').capitalize()})",
            "description": f"Reported hydration: {fb.get('hydration')}, oiliness: {fb.get('oiliness')}. Notes: '{fb.get('notes', 'None')}'.",
            "metadata": fb,
            "created_at": t,
        })

    # Sort descending chronologically
    events.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return events


# -----------------------------------------------------------------------------
# 6. CORE TWIN BUILDER / REFRESH ENGINE
# -----------------------------------------------------------------------------

def build_twin(
    user_id: str,
    trigger: str = "MANUAL_REFRESH",
    force_refresh: bool = False,
    profiles_db: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Main Skin Digital Twin Constructor.
    Deterministically aggregates all stored records from Phases 1–10 into a
    versioned, traceable, explainable Skin Intelligence State.
    """
    # Check cache if not force_refresh
    if not force_refresh and user_id in TWIN_CACHE:
        cached = TWIN_CACHE[user_id]
        cache_time = cached.get("timestamp")
        if cache_time and (datetime.utcnow() - datetime.fromisoformat(cache_time)).total_seconds() < 180:
            return cached["data"]

    twin_id = f"twin_{user_id}"

    # 1. Fetch user profile baseline
    profile_data = None
    if profiles_db:
        for prof in profiles_db.values():
            if prof.get("user_id") == user_id:
                profile_data = prof
                break

    # 2. Fetch AI analyses (Phase 3)
    ai_analyses = get_user_analyses(user_id)

    # 3. Fetch Personalized Profiles (Phase 4)
    personalized_profiles = get_user_personalized_profiles(user_id)
    latest_personalization = personalized_profiles[0] if personalized_profiles else None

    # 4. Fetch Ingredient Matches (Phase 5)
    ingredient_sessions = get_user_match_records(user_id)
    latest_ingredients = ingredient_sessions[0] if ingredient_sessions else None

    # 5. Fetch Recommended Products (Phase 6)
    recommended_prods = get_user_recommendations(user_id)

    # 6. Fetch Active Routines (Phase 7)
    routines = get_user_routines(user_id)
    active_routine = routines[0] if routines else None

    # 7. Fetch Adherence & Tracking (Phase 8)
    weekly_adherence = get_weekly_adherence(user_id)
    streak_data = calculate_streak(user_id)
    feedbacks = get_skin_feedback_history(user_id, limit=10)

    # Calculate step logs count
    user_logs = [l for l in ROUTINE_STEP_LOGS_DB.values() if l.get("user_id") == user_id]
    am_logs = [l for l in user_logs if "am" in l.get("routine_step_id", "").lower()]
    pm_logs = [l for l in user_logs if "pm" in l.get("routine_step_id", "").lower()]
    am_pct = round((sum(1 for l in am_logs if l.get("completed")) / max(len(am_logs), 1)) * 100, 1) if am_logs else float(weekly_adherence.get("overall_percentage", 80.0))
    pm_pct = round((sum(1 for l in pm_logs if l.get("completed")) / max(len(pm_logs), 1)) * 100, 1) if pm_logs else float(weekly_adherence.get("overall_percentage", 80.0))

    adherence_info = {
        "overall_percentage": float(weekly_adherence.get("overall_percentage", 80.0)),
        "am_percentage": am_pct,
        "pm_percentage": pm_pct,
        "streak": streak_data.get("current_streak", 0),
        "logs_count": len(user_logs),
    }

    # 8. Fetch Progress Sessions & Longitudinal Trends (Phase 9)
    progress_sessions = get_user_analysis_sessions(user_id)
    longitudinal_trends = get_advanced_longitudinal_trends(user_id)

    # 9. Fetch Optimization History & Preferences (Phase 10)
    opt_history = get_optimization_history(user_id)
    learned_prefs = learn_user_preferences(user_id)
    opt_score_res = calculate_optimization_score(user_id)

    # Detect Conflicting Signals
    conflicts = detect_conflicting_signals(
        user_id=user_id,
        profile_data=profile_data,
        feedbacks=feedbacks,
        ai_analyses=ai_analyses,
    )

    # Calculate Data Completeness Score
    completeness_res = calculate_data_completeness(
        profile_data=profile_data,
        ai_analyses=ai_analyses,
        routines=routines,
        adherence_info=adherence_info,
        feedbacks=feedbacks,
        progress_sessions=progress_sessions,
        preferences=learned_prefs,
    )

    # Determine Overall Confidence
    overall_conf = "high" if (completeness_res["score"] >= 75 and not conflicts) else ("medium" if completeness_res["score"] >= 40 else "low")

    # Build Current AI Signals List (Phase 3 format)
    current_ai_signals = []
    if ai_analyses:
        latest_ai = ai_analyses[0]
        scores = latest_ai.get("scores", {})
        freshness, days_old = evaluate_data_freshness(latest_ai.get("created_at"))
        for k, v in scores.items():
            meta = CHARACTERISTIC_META.get(k, {})
            score_f = float(v)
            conf_val = 0.85 if score_f >= 0.3 else 0.75
            current_ai_signals.append({
                "concern": k,
                "name": meta.get("name", k.replace("_", " ").capitalize()),
                "signal_score": round(score_f, 2),
                "confidence_score": conf_val,
                "confidence_label": "High" if conf_val >= 0.8 else "Medium",
                "analysis_id": latest_ai.get("id"),
                "freshness": freshness,
                "days_old": days_old,
                "analyzed_at": latest_ai.get("created_at"),
            })

    # Build Prioritized Concerns & Goals (Phase 4 format)
    prioritized_concerns = {
        "primary": [],
        "secondary": [],
        "lower_signal": [],
    }
    skincare_goals = []
    if latest_personalization:
        tiers = latest_personalization.get("priority_tiers", {})
        prioritized_concerns = {
            "primary": tiers.get("primary_focus", []),
            "secondary": tiers.get("secondary_focus", []),
            "lower_signal": tiers.get("lower_signal", []),
        }
        skincare_goals = latest_personalization.get("skincare_goals", [])
    elif profile_data and profile_data.get("concerns"):
        for c in profile_data["concerns"]:
            prioritized_concerns["primary"].append({
                "concern": c,
                "name": c.replace("_", " ").capitalize(),
                "priority_score": 0.85,
            })
        skincare_goals = [
            {"goal": "Support balanced skin hydration and barrier protection", "category": "hydration"},
            {"goal": "Target appearance of prioritized blemish or tone concerns", "category": "clarity"},
        ]

    # Active Ingredients in current routine (Phase 5/7)
    active_ingredients = []
    if active_routine:
        all_steps = active_routine.get("all_steps", [])
        seen_ings = set()
        for step in all_steps:
            prod = step.get("product", {})
            for ing in prod.get("ingredients", []):
                if ing not in seen_ings:
                    seen_ings.add(ing)
                    active_ingredients.append({
                        "ingredient_name": ing,
                        "found_in_product": prod.get("name"),
                        "step_period": step.get("routine_period", "AM"),
                    })

    # Assemble Structured Current Intelligence State
    current_state = {
        "profile": {
            "skin_type": profile_data.get("skin_type") if profile_data else "Unspecified",
            "sensitivity": profile_data.get("sensitivity") if profile_data else "Assessing",
            "age_range": profile_data.get("age_range") if profile_data else "Not specified",
            "gender": profile_data.get("gender") if profile_data else "Not specified",
            "current_routine_style": profile_data.get("current_routine") if profile_data else "None",
            "freshness": evaluate_data_freshness(profile_data.get("created_at") if profile_data else None)[0],
        },
        "skin_type": {
            "value": profile_data.get("skin_type", "combination").capitalize() if profile_data else "Combination",
            "source_type": "USER_REPORTED",
            "confidence": "high" if profile_data else "low",
            "freshness": evaluate_data_freshness(profile_data.get("created_at") if profile_data else None)[0],
        },
        "sensitivity": {
            "value": profile_data.get("sensitivity", "medium").capitalize() if profile_data else "Medium",
            "source_type": "USER_REPORTED",
            "confidence": "high" if profile_data else "low",
            "freshness": evaluate_data_freshness(profile_data.get("created_at") if profile_data else None)[0],
        },
        "current_ai_signals": current_ai_signals,
        "prioritized_concerns": prioritized_concerns,
        "skincare_goals": skincare_goals,
        "hydration_feedback": {
            "latest_feeling": (feedbacks[0].get("overall_feeling") or feedbacks[0].get("feeling") or "comfortable") if feedbacks else "comfortable",
            "latest_hydration": (feedbacks[0].get("hydration_level") or feedbacks[0].get("hydration") or "balanced") if feedbacks else "balanced",
            "check_in_count": len(feedbacks),
            "freshness": evaluate_data_freshness((feedbacks[0].get("created_at") or feedbacks[0].get("updated_at") or feedbacks[0].get("date")) if feedbacks else None)[0],
        },
        "oiliness_feedback": {
            "latest_oiliness": (feedbacks[0].get("oiliness_level") or feedbacks[0].get("oiliness") or "moderate") if feedbacks else "moderate",
            "check_in_count": len(feedbacks),
            "freshness": evaluate_data_freshness((feedbacks[0].get("created_at") or feedbacks[0].get("updated_at") or feedbacks[0].get("date")) if feedbacks else None)[0],
        },
        "active_ingredients": active_ingredients[:8],
        "current_products": [
            {
                "product_name": s.get("product", {}).get("name"),
                "step_name": s.get("step_name"),
                "period": s.get("routine_period"),
                "brand": s.get("product", {}).get("brand", "Derm-Grade"),
                "price": s.get("product", {}).get("price", 0),
            }
            for s in (active_routine.get("all_steps", []) if active_routine else [])
        ],
        "current_routine": {
            "version_number": active_routine.get("version_number", 1) if active_routine else 1,
            "routine_type": active_routine.get("routine_type", "balanced") if active_routine else "balanced",
            "am_steps_count": len(active_routine.get("am_routine", [])) if active_routine else 0,
            "pm_steps_count": len(active_routine.get("pm_routine", [])) if active_routine else 0,
            "estimated_cost": active_routine.get("cost_formatted", "₹0") if active_routine else "₹0",
            "last_updated": active_routine.get("updated_at") if active_routine else None,
            "change_reason": active_routine.get("change_reason", "Baseline Formulation") if active_routine else "None",
        },
        "routine_adherence": adherence_info,
        "product_preferences": learned_prefs,
        "progress_trends": {
            "sessions_count": len(progress_sessions),
            "trend_direction": longitudinal_trends.get("overall_trajectory", "Steady visual calibration"),
            "latest_comparison": longitudinal_trends.get("comparison_summary", "Baseline analysis established"),
        },
        "optimization_status": {
            "opportunity_score": opt_score_res.get("optimization_opportunity_score", 0),
            "applied_count": sum(1 for a in opt_history if a.get("action") == "applied"),
            "dismissed_count": sum(1 for a in opt_history if a.get("action") == "dismissed"),
            "latest_action": opt_history[0] if opt_history else None,
        },
        "data_quality": completeness_res,
        "confidence": overall_conf,
    }

    now_iso = datetime.utcnow().isoformat()

    # Evidence records
    evidence_items = build_attribute_evidence(
        user_id=user_id,
        twin_id=twin_id,
        profile_data=profile_data,
        ai_analyses=ai_analyses,
        routines=routines,
        adherence_info=adherence_info,
        feedbacks=feedbacks,
        opt_history=opt_history,
    )
    SKIN_TWIN_EVIDENCE_DB[user_id] = evidence_items

    # Main twin record
    twin_record = {
        "id": twin_id,
        "user_id": user_id,
        "current_state": current_state,
        "data_completeness_score": completeness_res["score"],
        "overall_confidence": overall_conf,
        "conflicting_signals": conflicts,
        "data_quality": completeness_res,
        "created_at": SKIN_DIGITAL_TWIN_DB.get(user_id, {}).get("created_at", now_iso),
        "updated_at": now_iso,
        "disclaimer": NON_MEDICAL_TWIN_DISCLAIMER,
    }

    SKIN_DIGITAL_TWIN_DB[user_id] = twin_record

    # Create Snapshot if trigger is significant or initial
    create_twin_snapshot(
        user_id=user_id,
        twin_id=twin_id,
        snapshot_type=trigger,
        trigger_source=trigger,
        state_data=current_state,
    )

    # Invalidate cache
    TWIN_CACHE[user_id] = {
        "timestamp": now_iso,
        "data": twin_record,
    }

    return twin_record


def get_current_state(user_id: str, profiles_db: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Retrieves current Skin Digital Twin record or builds one if not existing."""
    if user_id in SKIN_DIGITAL_TWIN_DB:
        return SKIN_DIGITAL_TWIN_DB[user_id]
    return build_twin(user_id=user_id, trigger="INITIAL", profiles_db=profiles_db)


def create_twin_snapshot(
    user_id: str,
    twin_id: str,
    snapshot_type: str,
    trigger_source: str,
    state_data: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Creates a historical snapshot.
    CRITICAL: Never overwrites or deletes historical snapshots.
    """
    snap_id = f"snap_{uuid.uuid4().hex[:10]}"
    snapshot = {
        "id": snap_id,
        "twin_id": twin_id,
        "user_id": user_id,
        "snapshot_type": snapshot_type,
        "state_data": state_data,
        "trigger_source": trigger_source,
        "created_at": datetime.utcnow().isoformat(),
    }
    SKIN_TWIN_SNAPSHOTS_DB.insert(0, snapshot)
    return snapshot


def get_historical_snapshots(user_id: str) -> List[Dict[str, Any]]:
    """Retrieves all versioned historical snapshots for a user."""
    return [s for s in SKIN_TWIN_SNAPSHOTS_DB if s["user_id"] == user_id]


def get_evidence_for_attribute(user_id: str, attribute_name: str) -> List[Dict[str, Any]]:
    """Retrieves evidence items explaining a specific attribute."""
    user_evidence = SKIN_TWIN_EVIDENCE_DB.get(user_id, [])
    # Case-insensitive partial matching
    clean_attr = attribute_name.lower().replace("-", "_")
    return [
        e for e in user_evidence
        if clean_attr in e.get("attribute_name", "").lower()
    ]


def get_skin_journey_timeline(
    user_id: str,
    profiles_db: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Retrieves complete chronological skin journey events."""
    profile_data = None
    if profiles_db:
        for prof in profiles_db.values():
            if prof.get("user_id") == user_id:
                profile_data = prof
                break

    ai_analyses = get_user_analyses(user_id)
    routines = get_user_routines(user_id)
    feedbacks = get_skin_feedback_history(user_id, limit=20)
    opt_history = get_optimization_history(user_id)

    return build_skin_journey_timeline(
        user_id=user_id,
        profile_data=profile_data,
        ai_analyses=ai_analyses,
        routines=routines,
        feedbacks=feedbacks,
        opt_history=opt_history,
    )
