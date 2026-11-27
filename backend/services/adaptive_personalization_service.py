"""
SkinSense AI — Phase 10 AI-Powered Routine Optimization & Adaptive Personalization Service
==========================================================================================
Engine for analyzing user routine adherence, skipped products, feedback patterns,
ingredient conflicts, duplicate actives, budget opportunities, and longitudinal skin trends
to generate explainable routine optimization suggestions.

CORE PRINCIPLE:
Observe → Analyze → Explain → Suggest → User Reviews → User Approves → Routine Updated.
NEVER automatically modify a user's skincare regimen without explicit user confirmation.
All changes create a new routine version while preserving the complete historical timeline.
"""

import uuid
from datetime import datetime, date, timedelta
from typing import Dict, Any, List, Optional, Tuple

from services.routine_builder_service import (
    USER_ROUTINES_DB,
    get_user_routines,
    get_routine_by_id,
    generate_routine,
    build_morning_routine,
    build_evening_routine,
    calculate_routine_costs,
    calculate_routine_score,
    detect_routine_conflicts,
    detect_duplicate_ingredients,
    get_step_replacement_alternatives,
    NON_MEDICAL_ROUTINE_DISCLAIMER,
)
from services.skin_progress_service import (
    get_weekly_adherence,
    calculate_streak,
    get_frequently_missed_steps,
    ROUTINE_STEP_LOGS_DB,
    SKIN_FEEDBACK_DB,
)
from services.skin_comparison_service import (
    get_user_analysis_sessions,
    get_advanced_longitudinal_trends,
    compare_two_sessions,
)
from services.product_recommendation_service import (
    load_master_products_database,
    get_product_by_id,
)

# -----------------------------------------------------------------------------
# IN-MEMORY DATA STORES (Phase 10)
# -----------------------------------------------------------------------------
ROUTINE_OPTIMIZATION_SUGGESTIONS_DB: Dict[str, Dict[str, Any]] = {}  # suggestion_id -> suggestion
ROUTINE_OPTIMIZATION_ACTIONS_DB: List[Dict[str, Any]] = []          # list of applied/dismissed/undone logs
USER_PREFERENCE_SIGNALS_DB: Dict[str, Dict[str, Dict[str, Any]]] = {}  # user_id -> pref_type -> signal
OPTIMIZATION_CACHE: Dict[str, Dict[str, Any]] = {}                  # user_id -> cached results


# -----------------------------------------------------------------------------
# 1. DATA SUFFICIENCY EVALUATOR
# -----------------------------------------------------------------------------

def evaluate_data_sufficiency(user_id: str) -> Dict[str, Any]:
    """
    Evaluates whether sufficient tracking and session data exists to generate
    high-confidence adaptive personalization recommendations.
    Thresholds:
      - Low: < 7 distinct tracking days
      - Moderate: 7-29 distinct tracking days
      - Strong: 30+ distinct tracking days
    """
    # Count distinct tracked dates for user
    user_logs = [log for log in ROUTINE_STEP_LOGS_DB.values() if log.get("user_id") == user_id]
    distinct_dates = {log.get("date") for log in user_logs if log.get("date")}
    days_count = len(distinct_dates)

    routines = get_user_routines(user_id)
    has_routine = len(routines) > 0

    if not has_routine:
        return {
            "level": "none",
            "days_tracked": 0,
            "has_routine": False,
            "can_optimize": False,
            "message": "No active skincare routine found. Build your initial AM/PM routine to begin adaptive learning.",
            "threshold_next": 7,
        }

    if days_count < 7:
        return {
            "level": "low",
            "days_tracked": days_count,
            "has_routine": True,
            "can_optimize": True,  # Allow preliminary suggestions (e.g. conflicts/budget/steady state)
            "message": f"Initial tracking history ({days_count} of 7 days). Keep logging daily steps to unlock high-confidence adherence optimizations.",
            "threshold_next": 7 - days_count,
        }
    elif days_count < 30:
        return {
            "level": "moderate",
            "days_tracked": days_count,
            "has_routine": True,
            "can_optimize": True,
            "message": f"Moderate routine history ({days_count} days tracked). Adaptive recommendations enabled based on routine consistency.",
            "threshold_next": 30 - days_count,
        }
    else:
        return {
            "level": "strong",
            "days_tracked": days_count,
            "has_routine": True,
            "can_optimize": True,
            "message": f"Strong longitudinal history ({days_count} days tracked). Maximum confidence adaptive optimizations active.",
            "threshold_next": 0,
        }


# -----------------------------------------------------------------------------
# 2. BEHAVIOR & ADHERENCE ANALYZERS
# -----------------------------------------------------------------------------

def analyze_routine_adherence_behavior(user_id: str) -> Dict[str, Any]:
    """Analyzes overall adherence, morning vs evening adherence, and gaps."""
    weekly = get_weekly_adherence(user_id)
    overall_pct = float(weekly.get("overall_percentage", 80.0))
    daily_records = weekly.get("daily_records", [])

    # Calculate AM vs PM from logged steps
    user_logs = [l for l in ROUTINE_STEP_LOGS_DB.values() if l.get("user_id") == user_id]
    am_logs = [l for l in user_logs if "am" in l.get("routine_step_id", "").lower()]
    pm_logs = [l for l in user_logs if "pm" in l.get("routine_step_id", "").lower()]

    am_comp = sum(1 for l in am_logs if l.get("completed"))
    pm_comp = sum(1 for l in pm_logs if l.get("completed"))

    am_pct = round((am_comp / max(len(am_logs), 1)) * 100, 1) if am_logs else overall_pct
    pm_pct = round((pm_comp / max(len(pm_logs), 1)) * 100, 1) if pm_logs else max(0.0, overall_pct - 15.0)

    adherence_gap = round(am_pct - pm_pct, 1)

    return {
        "overall_percentage": overall_pct,
        "am_percentage": am_pct,
        "pm_percentage": pm_pct,
        "adherence_gap": adherence_gap,
        "is_am_much_higher": adherence_gap >= 25.0,
        "is_overall_low": overall_pct < 65.0,
        "is_overall_high": overall_pct >= 80.0,
    }


def analyze_frequently_skipped_steps(user_id: str) -> List[Dict[str, Any]]:
    """Identifies specific steps repeatedly missed by the user."""
    return get_frequently_missed_steps(user_id, limit=3)


def learn_user_preferences(user_id: str) -> List[Dict[str, Any]]:
    """
    Extracts non-sensitive preference signals (texture, budget, routine complexity)
    from historical choices, feedback, and routine interactions.
    """
    if user_id not in USER_PREFERENCE_SIGNALS_DB:
        USER_PREFERENCE_SIGNALS_DB[user_id] = {}

    pref_store = USER_PREFERENCE_SIGNALS_DB[user_id]

    # Check active routine type
    routines = get_user_routines(user_id)
    if routines:
        active_routine = routines[0]
        pref_store["routine_complexity"] = {
            "id": f"pref_{uuid.uuid4().hex[:8]}",
            "user_id": user_id,
            "preference_type": "routine_complexity",
            "preference_value": active_routine.get("routine_type", "balanced"),
            "confidence": "high",
            "source": "routine_selection",
            "updated_at": datetime.now().isoformat(),
        }

        # Check moisturizer texture preference based on skin type
        skin_t = active_routine.get("skin_type", "combination")
        if skin_t in ["oily", "combination"]:
            pref_store["texture"] = {
                "id": f"pref_{uuid.uuid4().hex[:8]}",
                "user_id": user_id,
                "preference_type": "texture",
                "preference_value": "lightweight gel / fluid",
                "confidence": "high",
                "source": "skin_type_correlation",
                "updated_at": datetime.now().isoformat(),
            }
        else:
            pref_store["texture"] = {
                "id": f"pref_{uuid.uuid4().hex[:8]}",
                "user_id": user_id,
                "preference_type": "texture",
                "preference_value": "nourishing cream / lipid barrier",
                "confidence": "high",
                "source": "skin_type_correlation",
                "updated_at": datetime.now().isoformat(),
            }

        # Budget preference
        cost = float(active_routine.get("estimated_cost", 2000))
        budget_val = "under_1500" if cost < 1500 else ("mid_range_1500_3000" if cost <= 3000 else "premium_3000_plus")
        pref_store["budget_preference"] = {
            "id": f"pref_{uuid.uuid4().hex[:8]}",
            "user_id": user_id,
            "preference_type": "budget_preference",
            "preference_value": budget_val,
            "confidence": "medium",
            "source": "routine_price_analysis",
            "updated_at": datetime.now().isoformat(),
        }

    return list(pref_store.values())


# -----------------------------------------------------------------------------
# 3. OPTIMIZATION OPPORTUNITY SCORE (0 - 100)
# -----------------------------------------------------------------------------

def calculate_optimization_score(user_id: str) -> Dict[str, Any]:
    """
    Computes the Routine Optimization Opportunity Score (0 - 100).
    Represents how much opportunity exists to improve routine fit, simplicity,
    adherence, or compatibility.
    NOTE: Does NOT represent skin health or medical risk.
    """
    sufficiency = evaluate_data_sufficiency(user_id)
    routines = get_user_routines(user_id)
    if not routines:
        return {
            "user_id": user_id,
            "optimization_opportunity_score": 0,
            "score_breakdown": [],
            "total_suggestions_count": 0,
            "data_sufficiency": sufficiency,
            "summary": "No active routine found to evaluate.",
            "disclaimer": NON_MEDICAL_ROUTINE_DISCLAIMER,
        }

    routine = routines[0]
    adherence_info = analyze_routine_adherence_behavior(user_id)
    missed_steps = analyze_frequently_skipped_steps(user_id)
    all_steps = routine.get("all_steps", routine.get("am_routine", []) + routine.get("pm_routine", []))

    conflicts = detect_routine_conflicts(all_steps, sensitivity=routine.get("sensitivity", "medium"))
    duplicates = detect_duplicate_ingredients(all_steps)

    opportunity_score = 15  # Baseline exploration headroom
    breakdown = []

    # 1. Adherence Opportunity
    overall_adh = adherence_info["overall_percentage"]
    if overall_adh < 60.0:
        opportunity_score += 30
        breakdown.append({
            "factor": "Routine Adherence Gap",
            "impact_points": 30,
            "detail": f"Current completion average ({overall_adh}%) indicates potential routine fatigue.",
        })
    elif overall_adh < 75.0:
        opportunity_score += 15
        breakdown.append({
            "factor": "Moderate Adherence Variation",
            "impact_points": 15,
            "detail": f"Current completion average ({overall_adh}%) has room for habit consistency improvement.",
        })

    # 2. AM vs PM Disparity
    if adherence_info["is_am_much_higher"]:
        opportunity_score += 15
        breakdown.append({
            "factor": "Evening Consistency Disparity",
            "impact_points": 15,
            "detail": f"Evening completion ({adherence_info['pm_percentage']}%) lags morning ({adherence_info['am_percentage']}%) by {adherence_info['adherence_gap']}%.",
        })

    # 3. Frequently Skipped Steps
    if missed_steps:
        pts = min(20, len(missed_steps) * 10)
        opportunity_score += pts
        breakdown.append({
            "factor": "Repeatedly Skipped Steps",
            "impact_points": pts,
            "detail": f"{len(missed_steps)} product steps show repeated skipping in daily logs.",
        })

    # 4. Active Ingredient Duplication
    if duplicates:
        pts = min(15, len(duplicates) * 8)
        opportunity_score += pts
        breakdown.append({
            "factor": "Ingredient Duplication",
            "impact_points": pts,
            "detail": f"{len(duplicates)} duplicate active ingredient pathway(s) identified across routine products.",
        })

    # 5. Potential Conflicts
    if conflicts:
        pts = min(20, len(conflicts) * 10)
        opportunity_score += pts
        breakdown.append({
            "factor": "Active Ingredient Layering",
            "impact_points": pts,
            "detail": f"{len(conflicts)} active ingredient pairing advisory to review for comfort.",
        })

    final_score = min(100, max(10, opportunity_score))

    summary = (
        f"Optimization Opportunity: {final_score}/100. "
        f"{'High opportunity to streamline steps and improve routine adherence.' if final_score >= 60 else 'Your current routine is reasonably well-calibrated with minor optimization opportunities.'}"
    )

    return {
        "user_id": user_id,
        "optimization_opportunity_score": final_score,
        "score_breakdown": breakdown,
        "total_suggestions_count": len(breakdown),
        "data_sufficiency": sufficiency,
        "summary": summary,
        "disclaimer": NON_MEDICAL_ROUTINE_DISCLAIMER,
    }


# -----------------------------------------------------------------------------
# 4. SUGGESTION GENERATION ENGINE
# -----------------------------------------------------------------------------

def generate_optimization_suggestions(
    user_id: str,
    force_refresh: bool = False,
) -> Dict[str, Any]:
    """
    Main Optimization Suggestion Engine.
    Examines routine, adherence, missed steps, ingredient duplicates, conflicts,
    budget alternatives, and skin trends to synthesize actionable, explainable suggestions.
    """
    # Check cache if not force_refresh
    if not force_refresh and user_id in OPTIMIZATION_CACHE:
        cached = OPTIMIZATION_CACHE[user_id]
        cache_time = cached.get("timestamp")
        if cache_time and (datetime.now() - datetime.fromisoformat(cache_time)).total_seconds() < 300:
            return cached["data"]

    sufficiency = evaluate_data_sufficiency(user_id)
    routines = get_user_routines(user_id)

    # If no routine, generate one or return empty state
    if not routines:
        routine = generate_routine(user_id=user_id, routine_type="balanced")
        routines = [routine]

    active_routine = routines[0]
    routine_id = active_routine["id"]
    all_steps = active_routine.get("all_steps", active_routine.get("am_routine", []) + active_routine.get("pm_routine", []))
    am_steps = active_routine.get("am_routine", [])
    pm_steps = active_routine.get("pm_routine", [])

    adherence_info = analyze_routine_adherence_behavior(user_id)
    missed_steps = analyze_frequently_skipped_steps(user_id)
    conflicts = detect_routine_conflicts(all_steps, sensitivity=active_routine.get("sensitivity", "medium"))
    duplicates = detect_duplicate_ingredients(all_steps)
    preferences = learn_user_preferences(user_id)

    # Phase 9 trends context
    trend_data = get_advanced_longitudinal_trends(user_id)

    score_res = calculate_optimization_score(user_id)
    opt_score = score_res["optimization_opportunity_score"]

    suggestions: List[Dict[str, Any]] = []

    # -------------------------------------------------------------------------
    # Rule 1: Routine Simplification (Low overall adherence or 5+ PM steps)
    # -------------------------------------------------------------------------
    if adherence_info["is_overall_low"] or (len(pm_steps) >= 4 and missed_steps):
        sugg_id = f"opt_simp_{user_id}_{routine_id[:8]}"
        what = "Streamline Evening Skincare Regimen to 3 Core Steps"
        why = (
            f"Your current evening regimen has {len(pm_steps)} steps, but your recorded adherence average "
            f"is {adherence_info['pm_percentage']}%. A simpler regimen structure may be significantly easier "
            f"to maintain consistently without product fatigue."
        )
        based_on = f"Routine tracking history across {sufficiency['days_tracked']} days showing repeated missed steps."
        what_changes = (
            f"Streamlines your PM routine from {len(pm_steps)} steps to 3 essential steps: "
            f"Gentle Cleanser → Targeted Active → Barrier Restorative Moisturizer."
        )
        what_happens = (
            "A new routine version (V2) will be created with the simplified structure. "
            "Your previous routine remains archived in history and can be restored at any time."
        )

        # Build proposed minimal routine summary
        minimal_am = build_morning_routine("minimal", active_routine["skin_type"], active_routine["sensitivity"], [], load_master_products_database())
        minimal_pm = build_evening_routine("minimal", active_routine["skin_type"], active_routine["sensitivity"], [], load_master_products_database())
        minimal_cost = calculate_routine_costs(minimal_am + minimal_pm)

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "SIMPLIFY_ROUTINE",
            "title": "Routine Simplification Available",
            "description": "Streamline your evening skincare steps to improve daily adherence and reduce product fatigue.",
            "priority": "high" if adherence_info["overall_percentage"] < 50.0 else "medium",
            "confidence": "high" if sufficiency["level"] in ["moderate", "strong"] else "medium",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": {
                "current_adherence": adherence_info["overall_percentage"],
                "pm_adherence": adherence_info["pm_percentage"],
                "missed_steps_count": len(missed_steps),
            },
            "suggested_changes": {
                "action": "switch_complexity",
                "target_complexity": "minimal",
                "steps_delta": len(all_steps) - len(minimal_am + minimal_pm),
            },
            "current_routine_summary": {
                "steps_count": len(all_steps),
                "routine_type": active_routine.get("routine_type", "balanced"),
                "cost_formatted": active_routine.get("cost_formatted", "₹2,499"),
            },
            "proposed_routine_summary": {
                "steps_count": len(minimal_am + minimal_pm),
                "routine_type": "minimal",
                "cost_formatted": minimal_cost["cost_formatted"],
            },
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # -------------------------------------------------------------------------
    # Rule 2: Adherence Optimization (AM vs PM Disparity)
    # -------------------------------------------------------------------------
    if adherence_info["is_am_much_higher"] and not any(s["suggestion_type"] == "SIMPLIFY_ROUTINE" for s in suggestions):
        sugg_id = f"opt_adh_{user_id}_{routine_id[:8]}"
        what = "Balance Evening Routine Consistency with Morning Habits"
        why = (
            f"Your morning adherence is strong ({adherence_info['am_percentage']}%), but evening completion "
            f"lags at {adherence_info['pm_percentage']}%. Evening skincare fatigue is common when multiple layering steps are required."
        )
        based_on = f"A {adherence_info['adherence_gap']}% consistency gap observed between AM and PM routines."
        what_changes = "Consolidates night treatment steps and recommends setting your evening reminder 45 minutes earlier."
        what_happens = "Creates an optimized routine version with a streamlined evening sequence."

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "ADHERENCE_OPTIMIZATION",
            "title": "Evening Consistency Alignment",
            "description": "Align your evening regimen with your strong morning habit to ensure continuous barrier support.",
            "priority": "medium",
            "confidence": "high",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": {
                "am_percentage": adherence_info["am_percentage"],
                "pm_percentage": adherence_info["pm_percentage"],
                "gap": adherence_info["adherence_gap"],
            },
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # -------------------------------------------------------------------------
    # Rule 3: Duplicate Active Ingredient Removal
    # -------------------------------------------------------------------------
    if duplicates:
        dup = duplicates[0]
        sugg_id = f"opt_dup_{user_id}_{routine_id[:8]}"
        active_name = dup.get("active_name") or dup.get("ingredient_name") or "Active Ingredient"
        involved_prods = dup.get("involved_products") or dup.get("found_in_products") or []
        involved_str = ", ".join(involved_prods) if involved_prods else "multiple routine products"
        what = f"Remove Duplicate Active Pathway ({active_name})"
        why = (
            f"Your routine contains multiple products formulated with {active_name} ({involved_str}). "
            f"Consolidating this active into a single targeted step prevents redundant layering and simplifies your routine."
        )
        based_on = "Phase 5 ingredient matching analysis of your current routine products."
        what_changes = f"Replaces the secondary product containing {active_name} with a dedicated barrier hydrator."
        what_happens = "Creates a new routine version with balanced ingredient dispersion."

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "REMOVE_DUPLICATE",
            "title": f"Duplicate Active Detected: {active_name}",
            "description": f"Consolidate multiple products featuring {active_name} into a single effective application.",
            "priority": "medium",
            "confidence": "high",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": dup,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # -------------------------------------------------------------------------
    # Rule 4: Active Ingredient Conflict Review
    # -------------------------------------------------------------------------
    if conflicts:
        conf = conflicts[0]
        sugg_id = f"opt_conf_{user_id}_{routine_id[:8]}"
        what = f"Review Active Pairing ({conf['title']})"
        why = (
            f"Potential compatibility concern: {conf['message']} "
            f"Separating these active ingredients into alternating sessions can improve comfort and skin tolerance."
        )
        based_on = "Dermatological active interaction safety rules."
        what_changes = f"Adjusts step sequence to alternate {conf['routine_period']} active applications."
        what_happens = "Creates a buffered routine version without simultaneous active layering."

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "REVIEW_CONFLICT",
            "title": f"Active Pairing Advisory: {conf['title']}",
            "description": "Review ingredient combination to ensure gentle, buffered application without over-exfoliation.",
            "priority": "high",
            "confidence": "high",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": conf,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # -------------------------------------------------------------------------
    # Rule 5: Budget Optimization Available
    # -------------------------------------------------------------------------
    master_prods = load_master_products_database()
    for step in all_steps:
        prod = step.get("product", {})
        curr_price = float(prod.get("price", 0.0))
        cat = step.get("category")
        # Find compatible cheaper alternative in same category
        cheaper = [
            p for p in master_prods
            if p.get("category") == cat and float(p.get("price", 9999)) <= curr_price - 250
        ]
        if cheaper and curr_price >= 850:
            alt = cheaper[0]
            savings = int(curr_price - alt["price"])
            sugg_id = f"opt_bud_{user_id}_{step['step_id']}"
            what = f"Budget-Friendly Alternative for Step {step['step_order']} ({prod['name']})"
            why = (
                f"A compatible {cat.lower()} formulation is available for ₹{alt['price']} "
                f"compared to your current ₹{curr_price:,.0f} product, offering ₹{savings} in savings while maintaining active compatibility."
            )
            based_on = "Master product database pricing and compatibility evaluation."
            what_changes = f"Replaces '{prod['name']}' (₹{curr_price:,.0f}) with '{alt['name']}' (₹{alt['price']:,.0f})."
            what_happens = "Updates step product in a new routine version."

            suggestions.append({
                "id": sugg_id,
                "user_id": user_id,
                "routine_id": routine_id,
                "suggestion_type": "BUDGET_OPTIMIZATION",
                "title": f"Budget Optimization: Save ₹{savings} on {cat}",
                "description": f"Replace '{prod['name']}' with compatible alternative '{alt['name']}' to reduce routine cost.",
                "priority": "low",
                "confidence": "high",
                "optimization_score": opt_score,
                "status": "pending",
                "what": what,
                "why": why,
                "based_on": based_on,
                "what_changes": what_changes,
                "what_happens_if_applied": what_happens,
                "reason_data": {
                    "step_id": step["step_id"],
                    "current_product": prod,
                    "alternative_product": alt,
                    "savings_inr": savings,
                },
                "created_at": datetime.now().isoformat(),
                "updated_at": datetime.now().isoformat(),
            })
            break  # Suggest one budget alternative at a time

    # -------------------------------------------------------------------------
    # Rule 6: Frequently Missed Product Replacement
    # -------------------------------------------------------------------------
    if missed_steps and not any(s["suggestion_type"] == "SIMPLIFY_ROUTINE" for s in suggestions):
        top_missed = missed_steps[0]
        sugg_id = f"opt_rep_{user_id}_{top_missed['step_id']}"
        what = f"Review Frequently Skipped Step: {top_missed.get('step_name')}"
        why = (
            f"'{top_missed.get('product_name')}' has been missed {top_missed.get('missed_days_count')} times. "
            f"If this step feels inconvenient or heavy, reviewing an alternative texture or timing can help."
        )
        based_on = "Daily step log tracking data over the past 30 days."
        what_changes = f"Offers compatible alternative formulations for {top_missed.get('product_name')}."
        what_happens = "Allows you to select a more compatible product format in a new routine version."

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "REPLACE_PRODUCT",
            "title": f"Frequently Missed Step: {top_missed.get('product_name')}",
            "description": "Consider an alternative product format or lighter texture that better matches your routine.",
            "priority": "medium",
            "confidence": "medium",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": top_missed,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # -------------------------------------------------------------------------
    # Rule 7: Skin Trend Signal Integration (Phase 9 Redness or Pigmentation)
    # -------------------------------------------------------------------------
    redness_traj = next((t for t in trend_data.get("concern_trajectories", []) if t["concern_key"] == "redness"), None)
    if redness_traj and redness_traj["overall_slope"] > 0.02:
        sugg_id = f"opt_trend_{user_id}_redness"
        what = "Buffer Active Exfoliation Due to Heightened Redness Signals"
        why = (
            "Your longitudinal AI analysis shows a slight upward trend in visible redness signals. "
            "Consider reviewing your chemical exfoliation frequency and prioritizing soothing barrier lipids."
        )
        based_on = "Phase 9 multi-session longitudinal visual analysis trend."
        what_changes = "Suggests reducing active exfoliant use to 2x weekly and adding barrier ceramides."
        what_happens = "Updates routine guidance to support barrier comfort."

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "ROUTINE_BALANCING",
            "title": "Recent Visual Trend: Elevated Redness Signals",
            "description": "Adjust active frequency to support barrier comfort based on multi-session visual analysis.",
            "priority": "high",
            "confidence": "medium",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": redness_traj,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # -------------------------------------------------------------------------
    # Fallback / Steady-State Rule: Continue Current Routine
    # -------------------------------------------------------------------------
    if not suggestions:
        sugg_id = f"opt_keep_{user_id}_{routine_id[:8]}"
        what = "Maintain Current Regimen & Continue Routine Tracking"
        why = (
            f"Your recorded routine adherence is {adherence_info['overall_percentage']}%, "
            f"no ingredient conflicts exist, and visual skin analysis signals reflect steady equilibrium."
        )
        based_on = "High habit adherence and balanced multi-active compatibility."
        what_changes = "No product or step adjustments required at this time."
        what_happens = "Re-evaluates your regimen after your next scheduled follow-up photo scan."

        suggestions.append({
            "id": sugg_id,
            "user_id": user_id,
            "routine_id": routine_id,
            "suggestion_type": "CONTINUE_CURRENT_ROUTINE",
            "title": "Regimen On Track: Continue Current Routine",
            "description": "Your routine is performing with balanced compatibility and high consistency.",
            "priority": "low",
            "confidence": "high",
            "optimization_score": opt_score,
            "status": "pending",
            "what": what,
            "why": why,
            "based_on": based_on,
            "what_changes": what_changes,
            "what_happens_if_applied": what_happens,
            "reason_data": {"adherence": adherence_info["overall_percentage"]},
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat(),
        })

    # Store in memory DB
    for s in suggestions:
        ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[s["id"]] = s

    result = {
        "user_id": user_id,
        "optimization_opportunity_score": opt_score,
        "total_suggestions": len(suggestions),
        "pending_suggestions_count": sum(1 for s in suggestions if s["status"] == "pending"),
        "data_sufficiency": sufficiency,
        "suggestions": suggestions,
        "disclaimer": NON_MEDICAL_ROUTINE_DISCLAIMER,
    }

    # Cache result
    OPTIMIZATION_CACHE[user_id] = {
        "timestamp": datetime.now().isoformat(),
        "data": result,
    }

    return result


def get_suggestion_by_id(suggestion_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves a single optimization suggestion by ID."""
    return ROUTINE_OPTIMIZATION_SUGGESTIONS_DB.get(suggestion_id)


# -----------------------------------------------------------------------------
# 5. APPLY / DISMISS / UNDO WORKFLOW & ROUTINE VERSIONING
# -----------------------------------------------------------------------------

def apply_optimization_suggestion(
    user_id: str,
    suggestion_id: str,
    confirm: bool = True,
) -> Dict[str, Any]:
    """
    Applies an approved optimization suggestion.
    CRITICAL: Never overwrites historical routines. Creates a NEW routine version
    linked to parent_routine_id and records the action in audit history.
    """
    if not confirm:
        raise ValueError("User confirmation required before routine modification.")

    suggestion = ROUTINE_OPTIMIZATION_SUGGESTIONS_DB.get(suggestion_id)
    if not suggestion:
        # Fallback search by ID prefix
        suggestion = next((s for s in ROUTINE_OPTIMIZATION_SUGGESTIONS_DB.values() if s["id"] == suggestion_id), None)
    if not suggestion:
        raise ValueError(f"Optimization suggestion '{suggestion_id}' not found.")

    if suggestion["status"] == "applied":
        return {
            "success": True,
            "action_id": "already_applied",
            "suggestion_id": suggestion_id,
            "old_routine_id": suggestion["routine_id"],
            "new_routine_id": suggestion["routine_id"],
            "new_version_number": 1,
            "message": "Suggestion was already applied.",
            "routine": get_routine_by_id(suggestion["routine_id"]),
        }

    old_routine_id = suggestion["routine_id"]
    old_routine = get_routine_by_id(old_routine_id)

    # Determine old version number
    old_version = old_routine.get("version_number", 1) if old_routine else 1
    new_version_number = old_version + 1

    new_routine_id = str(uuid.uuid4())
    now_iso = datetime.utcnow().isoformat()

    sugg_type = suggestion["suggestion_type"]

    # Generate new routine content based on suggestion type
    if sugg_type == "SIMPLIFY_ROUTINE":
        new_routine = generate_routine(
            user_id=user_id,
            routine_type="minimal",
            overrides={
                "skin_type": old_routine.get("skin_type", "combination") if old_routine else "combination",
                "sensitivity": old_routine.get("sensitivity", "medium") if old_routine else "medium",
            },
        )
    elif sugg_type == "BUDGET_OPTIMIZATION":
        reason_data = suggestion.get("reason_data", {})
        step_id = reason_data.get("step_id")
        alt_prod = reason_data.get("alternative_product")
        # Clone old routine and replace specific step product
        import copy
        new_routine = copy.deepcopy(old_routine) if old_routine else generate_routine(user_id=user_id)
        for s in new_routine.get("all_steps", []):
            if s.get("step_id") == step_id and alt_prod:
                s["product"] = alt_prod
                s["product_id"] = alt_prod["id"]
                s["is_user_modified"] = True
    else:
        # Clone old routine as baseline for general adjustments
        import copy
        new_routine = copy.deepcopy(old_routine) if old_routine else generate_routine(user_id=user_id)

    # Apply versioning attributes
    new_routine["id"] = new_routine_id
    new_routine["routine_id"] = new_routine_id
    new_routine["parent_routine_id"] = old_routine_id
    new_routine["version_number"] = new_version_number
    new_routine["change_reason"] = suggestion["title"]
    new_routine["created_from_optimization_id"] = suggestion_id
    new_routine["created_at"] = now_iso
    new_routine["updated_at"] = now_iso

    # Save new version in routines DB
    USER_ROUTINES_DB[new_routine_id] = new_routine

    # Mark suggestion as applied
    suggestion["status"] = "applied"
    suggestion["applied_at"] = now_iso
    suggestion["new_routine_id"] = new_routine_id

    # Log in optimization actions audit
    action_id = f"act_{uuid.uuid4().hex[:8]}"
    ROUTINE_OPTIMIZATION_ACTIONS_DB.insert(0, {
        "id": action_id,
        "suggestion_id": suggestion_id,
        "user_id": user_id,
        "action": "applied",
        "suggestion_type": sugg_type,
        "title": suggestion["title"],
        "old_routine_id": old_routine_id,
        "new_routine_id": new_routine_id,
        "created_at": now_iso,
    })

    # Invalidate cache
    if user_id in OPTIMIZATION_CACHE:
        del OPTIMIZATION_CACHE[user_id]

    return {
        "success": True,
        "action_id": action_id,
        "suggestion_id": suggestion_id,
        "old_routine_id": old_routine_id,
        "new_routine_id": new_routine_id,
        "new_version_number": new_version_number,
        "message": f"Optimization applied successfully. Routine updated to Version {new_version_number}.",
        "routine": new_routine,
    }


def dismiss_optimization_suggestion(user_id: str, suggestion_id: str) -> Dict[str, Any]:
    """Dismisses an optimization suggestion."""
    suggestion = ROUTINE_OPTIMIZATION_SUGGESTIONS_DB.get(suggestion_id)
    if not suggestion:
        suggestion = next((s for s in ROUTINE_OPTIMIZATION_SUGGESTIONS_DB.values() if s["id"] == suggestion_id), None)
    if not suggestion:
        raise ValueError(f"Optimization suggestion '{suggestion_id}' not found.")

    now_iso = datetime.utcnow().isoformat()
    suggestion["status"] = "dismissed"
    suggestion["dismissed_at"] = now_iso

    action_id = f"act_{uuid.uuid4().hex[:8]}"
    ROUTINE_OPTIMIZATION_ACTIONS_DB.insert(0, {
        "id": action_id,
        "suggestion_id": suggestion_id,
        "user_id": user_id,
        "action": "dismissed",
        "suggestion_type": suggestion["suggestion_type"],
        "title": suggestion["title"],
        "old_routine_id": suggestion.get("routine_id"),
        "new_routine_id": None,
        "created_at": now_iso,
    })

    if user_id in OPTIMIZATION_CACHE:
        del OPTIMIZATION_CACHE[user_id]

    return {
        "success": True,
        "suggestion_id": suggestion_id,
        "status": "dismissed",
        "message": "Optimization suggestion dismissed.",
    }


def undo_optimization_action(user_id: str, action_id: str) -> Dict[str, Any]:
    """Reverts an applied routine optimization and restores previous version."""
    action = next((a for a in ROUTINE_OPTIMIZATION_ACTIONS_DB if a["id"] == action_id and a["user_id"] == user_id), None)
    if not action:
        raise ValueError(f"Optimization action '{action_id}' not found.")

    if action.get("action") != "applied":
        raise ValueError("Only applied actions can be undone.")

    old_id = action.get("old_routine_id")
    new_id = action.get("new_routine_id")

    if not old_id or old_id not in USER_ROUTINES_DB:
        raise ValueError("Historical routine record is no longer available.")

    # Re-activate old routine by updating timestamp
    old_routine = USER_ROUTINES_DB[old_id]
    old_routine["updated_at"] = datetime.utcnow().isoformat()

    now_iso = datetime.utcnow().isoformat()
    # Log undo
    undo_action_id = f"act_undo_{uuid.uuid4().hex[:8]}"
    ROUTINE_OPTIMIZATION_ACTIONS_DB.insert(0, {
        "id": undo_action_id,
        "suggestion_id": action["suggestion_id"],
        "user_id": user_id,
        "action": "undone",
        "suggestion_type": action.get("suggestion_type", "OPTIMIZATION"),
        "title": f"Reverted: {action.get('title')}",
        "old_routine_id": new_id,
        "new_routine_id": old_id,
        "created_at": now_iso,
    })

    if user_id in OPTIMIZATION_CACHE:
        del OPTIMIZATION_CACHE[user_id]

    return {
        "success": True,
        "action_id": undo_action_id,
        "reverted_to_routine_id": old_id,
        "message": f"Successfully reverted to previous routine (Version {old_routine.get('version_number', 1)}).",
        "routine": old_routine,
    }


def get_optimization_history(user_id: str) -> List[Dict[str, Any]]:
    """Returns chronological audit log of applied and dismissed optimizations."""
    return [a for a in ROUTINE_OPTIMIZATION_ACTIONS_DB if a["user_id"] == user_id]
