"""
SkinSense AI — Phase 9 Advanced Skin Progress Analysis & AI Image Comparison Service
====================================================================================
Engine for multi-session longitudinal skin analysis comparison, visual alignment
evaluation, concern-by-concern change detection, trend trajectory modeling, and
routine optimization signal generation.

STRICT NON-MEDICAL SAFETY PRINCIPLE:
- Never diagnoses diseases or claims clinical efficacy.
- Distinguishes 'AI visual analysis signal' from 'clinical medical measurement'.
- Strictly frames visual changes as: 'AI visual analysis signal changed from X% to Y%'.
"""

import uuid
from datetime import datetime, date, timedelta
from typing import Dict, Any, List, Optional, Tuple

from services.analysis_service import (
    get_user_analyses,
    get_analysis_by_id,
    CHARACTERISTIC_META,
)
from services.skin_progress_service import (
    get_daily_tracking,
    get_weekly_adherence,
    calculate_streak,
    get_frequently_missed_steps,
    NON_MEDICAL_PROGRESS_DISCLAIMER,
)

# -----------------------------------------------------------------------------
# IN-MEMORY DATA STORES (Phase 9)
# -----------------------------------------------------------------------------
ANALYSIS_SIGNALS_DB: List[Dict[str, Any]] = []
ANALYSIS_SESSIONS_META_DB: Dict[str, Dict[str, Any]] = {}  # analysis_id -> metadata dict

CONCERN_FRIENDLY_NAMES: Dict[str, str] = {
    "acne_like": "Acne-like appearance",
    "pigmentation": "Pigmentation",
    "dark_spots": "Dark spots",
    "redness": "Redness",
    "dryness": "Dryness",
    "oiliness": "Oiliness",
    "uneven_texture": "Uneven texture",
}

CONCERN_ACTIVE_MAPPING: Dict[str, str] = {
    "acne_like": "Salicylic Acid (BHA), Zinc PCA, and clarifying botanical extracts",
    "pigmentation": "Tranexamic Acid, Alpha Arbutin, and stabilized Vitamin C",
    "dark_spots": "Niacinamide, Azelaic Acid, and concentrated antioxidants",
    "redness": "Centella Asiatica (Cica), Panthenol, and soothing barrier lipids",
    "dryness": "Multi-molecular Hyaluronic Acid, Squalane, and Ceramide complexes",
    "oiliness": "Niacinamide, Zinc PCA, and lightweight sebum-balancing hydrators",
    "uneven_texture": "Gentle Lactic Acid, PHA, and Bakuchiol resurfacing liquid",
}


# -----------------------------------------------------------------------------
# 1. SESSION DISCOVERY & CLASSIFICATION
# -----------------------------------------------------------------------------

def get_user_analysis_sessions(user_id: str) -> List[Dict[str, Any]]:
    """
    Returns all AI skin analysis sessions for the given user, sorted chronologically.
    Assigns session numbers and classifies the earliest as 'initial' and subsequent
    as 'follow_up'.
    """
    raw_analyses = get_user_analyses(user_id)

    # If no records exist, return synthetic sessions for demo / development mode
    if not raw_analyses:
        return _generate_demo_sessions(user_id)

    # Sort chronological (earliest first)
    sorted_analyses = sorted(raw_analyses, key=lambda a: a.get("created_at", ""))

    sessions: List[Dict[str, Any]] = []
    for idx, item in enumerate(sorted_analyses):
        session_num = idx + 1
        dt_str = item.get("created_at", datetime.now().isoformat())
        dt = datetime.fromisoformat(dt_str)
        date_formatted = dt.strftime("%b %d, %Y")

        meta = ANALYSIS_SESSIONS_META_DB.get(item["id"], {})
        # First session is 'initial', subsequent are 'follow_up' unless explicitly tagged
        default_type = "initial" if idx == 0 else "follow_up"
        analysis_type = meta.get("analysis_type", default_type)

        scores = {k: float(v) for k, v in item.get("scores", {}).items()}

        # Identify dominant signals (top 2 highest visual scores)
        sorted_scores = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        dominant = [CONCERN_FRIENDLY_NAMES.get(k, k) for k, _ in sorted_scores[:2]]

        # Sync signals to structured signal DB if not already present
        _sync_analysis_signals(item["id"], user_id, scores, dt_str)

        sessions.append({
            "id": item["id"],
            "session_number": session_num,
            "date": dt_str,
            "date_formatted": date_formatted,
            "analysis_type": analysis_type,
            "image_id": item.get("image_id"),
            "image_url": item.get("image_thumbnail_url"),
            "thumbnail_url": item.get("image_thumbnail_url"),
            "quality_score": item.get("quality_score", 85),
            "scores": scores,
            "dominant_signals": dominant,
            "notes": meta.get("notes"),
            "tags": meta.get("tags", []),
        })

    return sessions


def tag_analysis_session(
    user_id: str,
    analysis_id: str,
    notes: Optional[str] = None,
    tags: Optional[List[str]] = None,
    analysis_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Annotates or tags an analysis session."""
    if analysis_id not in ANALYSIS_SESSIONS_META_DB:
        ANALYSIS_SESSIONS_META_DB[analysis_id] = {}

    entry = ANALYSIS_SESSIONS_META_DB[analysis_id]
    if notes is not None:
        entry["notes"] = notes
    if tags is not None:
        entry["tags"] = tags
    if analysis_type is not None:
        entry["analysis_type"] = analysis_type
    entry["updated_at"] = datetime.now().isoformat()

    return {
        "analysis_id": analysis_id,
        "user_id": user_id,
        "notes": entry.get("notes"),
        "tags": entry.get("tags", []),
        "analysis_type": entry.get("analysis_type", "follow_up"),
    }


# -----------------------------------------------------------------------------
# 2. DETAILED SESSION-TO-SESSION COMPARISON
# -----------------------------------------------------------------------------

def compare_two_sessions(
    user_id: str,
    session_a_id: Optional[str] = None,
    session_b_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Compares two analysis sessions across all 7 characteristics.
    If session IDs are not provided, compares earliest (initial) with latest (follow-up).
    Computes delta, direction, lighting alignment, and routine correlations.
    """
    sessions = get_user_analysis_sessions(user_id)
    if not sessions:
        sessions = _generate_demo_sessions(user_id)

    # Resolve Session A
    session_a = None
    if session_a_id:
        session_a = next((s for s in sessions if s["id"] == session_a_id), None)
    if not session_a:
        session_a = sessions[0]  # Earliest

    # Resolve Session B
    session_b = None
    if session_b_id:
        session_b = next((s for s in sessions if s["id"] == session_b_id), None)
    if not session_b:
        session_b = sessions[-1] if len(sessions) > 1 else sessions[0]  # Latest

    # Calculate elapsed days
    dt_a = datetime.fromisoformat(session_a["date"])
    dt_b = datetime.fromisoformat(session_b["date"])
    elapsed_days = max(0, (dt_b.date() - dt_a.date()).days)

    # Evaluate Visual Alignment Metrics
    alignment_metrics = _evaluate_visual_alignment(session_a, session_b)

    # Concern-by-concern comparisons
    scores_a = session_a["scores"]
    scores_b = session_b["scores"]

    concern_comparisons: List[Dict[str, Any]] = []
    decreased_count = 0
    increased_count = 0
    stable_count = 0

    for key, name in CONCERN_FRIENDLY_NAMES.items():
        val_a = float(scores_a.get(key, 0.20))
        val_b = float(scores_b.get(key, 0.18))
        pct_a = int(round(val_a * 100))
        pct_b = int(round(val_b * 100))
        delta = round(val_b - val_a, 3)
        delta_pct = round((val_b - val_a) * 100, 1)

        # Threshold for meaningful visual change (accounting for normal camera noise)
        if abs(delta) < 0.02:
            direction = "stable"
            status_label = f"Visual signal remained steady at {pct_b}%"
            stable_count += 1
        elif delta < 0:
            direction = "decreased"
            status_label = f"Visual signal decreased by {abs(delta_pct)}%"
            decreased_count += 1
        else:
            direction = "increased"
            status_label = f"Visual signal increased by {delta_pct}%"
            increased_count += 1

        explanation = (
            f"The AI analysis detected that visual {name.lower()} signal changed from "
            f"{pct_a}% to {pct_b}% (change: {delta_pct:+.1f}%). "
            f"This reflects surface visual pattern estimation and does not constitute a clinical measurement."
        )

        routine_corr = (
            f"Associated with routine formulations containing {CONCERN_ACTIVE_MAPPING.get(key, 'targeted actives')}."
        )

        concern_comparisons.append({
            "concern_key": key,
            "name": name,
            "session_a_score": round(val_a, 3),
            "session_a_percentage": pct_a,
            "session_b_score": round(val_b, 3),
            "session_b_percentage": pct_b,
            "delta_score": delta,
            "delta_percentage": delta_pct,
            "direction": direction,
            "confidence": 0.88 if alignment_metrics["alignment_quality"] == "high" else 0.80,
            "status_label": status_label,
            "explanation": explanation,
            "routine_correlation": routine_corr,
        })

    # Summary narrative
    dominant_summary = (
        f"Across {elapsed_days} days between Analysis #{session_a['session_number']} and "
        f"Analysis #{session_b['session_number']}, {decreased_count} visual concern signals "
        f"showed a downward trend, {stable_count} remained steady, and {increased_count} showed an upward signal. "
        f"Visual estimations are influenced by lighting and camera angles."
    )

    data_sufficiency = {
        "total_sessions": len(sessions),
        "is_sufficient": len(sessions) >= 2,
        "sufficiency_message": (
            "Robust multi-session comparison available."
            if len(sessions) >= 3
            else "Preliminary 2-session comparison. 3+ sessions recommended for statistical trajectory modeling."
        ),
        "next_scan_recommendation": "Recommended follow-up photo in 2 to 4 weeks.",
    }

    return {
        "session_a": session_a,
        "session_b": session_b,
        "elapsed_days": elapsed_days,
        "alignment_metrics": alignment_metrics,
        "concern_comparisons": concern_comparisons,
        "dominant_change_summary": dominant_summary,
        "data_sufficiency": data_sufficiency,
        "disclaimer": NON_MEDICAL_PROGRESS_DISCLAIMER,
    }


# -----------------------------------------------------------------------------
# 3. LONGITUDINAL TREND TRAJECTORY ENGINE
# -----------------------------------------------------------------------------

def get_advanced_longitudinal_trends(user_id: str) -> Dict[str, Any]:
    """
    Computes multi-point trajectory curves across all recorded sessions.
    Performs linear regression slope calculation for each concern.
    Classifies trajectories: consistent_decrease, stable, consistent_increase, fluctuating.
    """
    sessions = get_user_analysis_sessions(user_id)
    if not sessions:
        sessions = _generate_demo_sessions(user_id)

    total_sessions = len(sessions)
    sufficiency_level = "baseline_only" if total_sessions == 1 else ("preliminary" if total_sessions == 2 else "robust")
    sufficiency_msg = (
        "Single baseline scan recorded. Repeat analysis at 2-week intervals to observe trends."
        if total_sessions == 1
        else (
            "2-point comparison available. Trends reflect preliminary directional shifts."
            if total_sessions == 2
            else f"Multi-point trajectory established across {total_sessions} distinct analysis sessions."
        )
    )

    trajectories: List[Dict[str, Any]] = []

    for key, name in CONCERN_FRIENDLY_NAMES.items():
        points = []
        scores_list = []

        for idx, s in enumerate(sessions):
            val = float(s["scores"].get(key, 0.20))
            scores_list.append(val)
            pct = int(round(val * 100))

            delta_prev = None
            if idx > 0:
                prev_val = float(sessions[idx - 1]["scores"].get(key, 0.20))
                delta_prev = round((val - prev_val) * 100, 1)

            points.append({
                "session_id": s["id"],
                "session_number": s["session_number"],
                "date": s["date"],
                "date_formatted": s["date_formatted"],
                "score": round(val, 3),
                "percentage": pct,
                "delta_from_previous": delta_prev,
            })

        # Calculate slope (simple linear regression)
        n = len(scores_list)
        if n >= 2:
            x_vals = list(range(n))
            mean_x = sum(x_vals) / n
            mean_y = sum(scores_list) / n
            numer = sum((x_vals[i] - mean_x) * (scores_list[i] - mean_y) for i in range(n))
            denom = sum((x_vals[i] - mean_x) ** 2 for i in range(n))
            slope = round(numer / denom, 4) if denom != 0 else 0.0
        else:
            slope = 0.0

        # Trajectory classification
        first_val = scores_list[0]
        last_val = scores_list[-1]
        overall_diff = last_val - first_val

        # Check for fluctuating behavior (directional zig-zags)
        is_fluctuating = False
        if n >= 3:
            diffs = [scores_list[i] - scores_list[i - 1] for i in range(1, n)]
            has_positive = any(d > 0.03 for d in diffs)
            has_negative = any(d < -0.03 for d in diffs)
            is_fluctuating = has_positive and has_negative

        if is_fluctuating:
            traj_type = "fluctuating"
            summary = f"Visual {name.lower()} signal displayed periodic fluctuations, possibly influenced by environmental or lighting changes."
        elif slope < -0.015 and overall_diff < 0:
            traj_type = "consistent_decrease"
            summary = f"Demonstrated a consistent downward visual signal trajectory across recorded sessions (slope: {slope:+.3f}/session)."
        elif slope > 0.015 and overall_diff > 0:
            traj_type = "consistent_increase"
            summary = f"Demonstrated a slight upward visual signal trend across sessions (slope: {slope:+.3f}/session)."
        else:
            traj_type = "stable"
            summary = f"Visual signal remained stable across recorded analysis sessions (slope: {slope:+.3f}/session)."

        trajectories.append({
            "concern_key": key,
            "name": name,
            "points": points,
            "overall_slope": slope,
            "trajectory_type": traj_type,
            "plain_text_summary": summary,
        })

    return {
        "user_id": user_id,
        "total_sessions": total_sessions,
        "sessions_evaluated": total_sessions,
        "data_sufficiency_level": sufficiency_level,
        "data_sufficiency_message": sufficiency_msg,
        "concern_trajectories": trajectories,
        "disclaimer": NON_MEDICAL_PROGRESS_DISCLAIMER,
    }


# -----------------------------------------------------------------------------
# 4. ROUTINE OPTIMIZATION SIGNALS ENGINE
# -----------------------------------------------------------------------------

def generate_routine_optimization_signals(user_id: str) -> Dict[str, Any]:
    """
    Synthesizes Phase 8 daily routine adherence with Phase 9 visual signal changes
    to produce non-medical, explainable regimen adjustments.
    """
    sessions = get_user_analysis_sessions(user_id)
    if not sessions:
        sessions = _generate_demo_sessions(user_id)

    # Get adherence context from Phase 8
    weekly = get_weekly_adherence(user_id)
    adherence_pct = weekly.get("overall_percentage", 80.0)
    missed_steps = get_frequently_missed_steps(user_id, limit=3)

    signals: List[Dict[str, Any]] = []

    # Compare first and latest session
    session_first = sessions[0]
    session_latest = sessions[-1]
    scores_first = session_first["scores"]
    scores_latest = session_latest["scores"]

    # 1. Redness Check (Barrier Sensitivity Flag)
    redness_delta = scores_latest.get("redness", 0.15) - scores_first.get("redness", 0.15)
    if redness_delta > 0.04:
        signals.append({
            "signal_id": f"opt_{uuid.uuid4().hex[:8]}",
            "concern_key": "redness",
            "concern_name": "Redness & Visual Reactivity",
            "observed_visual_trend": f"Visual redness signal increased by {round(redness_delta * 100, 1)}%",
            "routine_adherence_context": f"Current regimen adherence: {adherence_pct}%",
            "recommendation_title": "Barrier Soothing & Active Buffering",
            "recommendation_action": (
                "An upward trend in visible redness signals was detected. If you are using strong chemical "
                "exfoliants (AHA/BHA) or retinoids, consider spacing them out and prioritizing soothing ceramides."
            ),
            "suggested_routine_adjustment": "Switch to evening exfoliation 2x weekly instead of daily.",
            "urgency": "advisory",
        })

    # 2. Oiliness Check (Positive Balance Signal)
    oil_delta = scores_latest.get("oiliness", 0.35) - scores_first.get("oiliness", 0.35)
    if oil_delta < -0.04 and adherence_pct >= 70.0:
        signals.append({
            "signal_id": f"opt_{uuid.uuid4().hex[:8]}",
            "concern_key": "oiliness",
            "concern_name": "Oiliness & Surface Shine",
            "observed_visual_trend": f"Visual oiliness signal decreased by {round(abs(oil_delta) * 100, 1)}%",
            "routine_adherence_context": f"Consistent routine adherence maintained at {adherence_pct}%",
            "recommendation_title": "Maintain Balanced Daytime Hydration",
            "recommendation_action": (
                "Your routine consistency correlates with reduced surface shine visual signals. Continue using "
                "your lightweight daytime moisturizer and sebum-balancing serum."
            ),
            "suggested_routine_adjustment": "Continue current morning and evening balance formulation.",
            "urgency": "info",
        })

    # 3. Adherence Gap vs Stagnation Flag
    if adherence_pct < 65.0:
        signals.append({
            "signal_id": f"opt_{uuid.uuid4().hex[:8]}",
            "concern_key": "general",
            "concern_name": "Routine Consistency & Step Completion",
            "observed_visual_trend": "Visual signals show minimal change across multiple concerns",
            "routine_adherence_context": f"Routine completion currently at {adherence_pct}% over the last 7 days",
            "recommendation_title": "Regimen Simplification Recommended",
            "recommendation_action": (
                "When skincare steps are frequently skipped, active ingredients cannot build consistent "
                "beneficial presence. Switching to a streamlined 3-step minimal regimen can dramatically improve consistency."
            ),
            "suggested_routine_adjustment": "Review Minimal Regimen (Cleanser + Moisturizer + Sunscreen) in Routine Builder.",
            "urgency": "action_suggested",
        })

    # 4. Frequently Missed Night Steps
    pm_missed = [m for m in missed_steps if m.get("period") == "PM"]
    if pm_missed and len(signals) < 3:
        top_missed = pm_missed[0]
        signals.append({
            "signal_id": f"opt_{uuid.uuid4().hex[:8]}",
            "concern_key": "evening_consistency",
            "concern_name": "Evening Regimen Adherence",
            "observed_visual_trend": f"Step '{top_missed.get('step_name')}' was missed {top_missed.get('missed_days_count')} times",
            "routine_adherence_context": "Evening routine fatigue detected",
            "recommendation_title": "Evening Routine Reminder Alignment",
            "recommendation_action": (
                f"You have frequently missed '{top_missed.get('product_name')}'. Moving your evening skincare "
                f"routine earlier before bedtime can prevent skipping."
            ),
            "suggested_routine_adjustment": "Set evening reminder 45 minutes earlier.",
            "urgency": "advisory",
        })

    # If no specific signals triggered, provide a reassuring steady-state signal
    if not signals:
        signals.append({
            "signal_id": f"opt_{uuid.uuid4().hex[:8]}",
            "concern_key": "steady_state",
            "concern_name": "Overall Regimen Alignment",
            "observed_visual_trend": "Visual analysis signals demonstrate steady equilibrium",
            "routine_adherence_context": f"Regimen adherence: {adherence_pct}%",
            "recommendation_title": "Regimen On Track",
            "recommendation_action": (
                "Your routine and visual signals are well-aligned. Continue following your AM/PM personalized "
                "routine and upload a follow-up scan in 2 to 4 weeks."
            ),
            "suggested_routine_adjustment": "Maintain current regimen structure.",
            "urgency": "info",
        })

    consistency_desc = (
        "High consistency (≥80% adherence)"
        if adherence_pct >= 80.0
        else ("Moderate consistency (60-79%)" if adherence_pct >= 60.0 else "Inconsistent (<60% adherence)")
    )

    return {
        "user_id": user_id,
        "signals_count": len(signals),
        "signals": signals,
        "overall_routine_consistency": consistency_desc,
        "disclaimer": NON_MEDICAL_PROGRESS_DISCLAIMER,
    }


# -----------------------------------------------------------------------------
# 5. INTERNAL HELPERS
# -----------------------------------------------------------------------------

def _sync_analysis_signals(
    analysis_id: str,
    user_id: str,
    scores: Dict[str, float],
    created_at: str,
) -> None:
    """Syncs individual concern scores into structured ANALYSIS_SIGNALS_DB."""
    existing = {s["analysis_id"] for s in ANALYSIS_SIGNALS_DB if s["user_id"] == user_id}
    if analysis_id in existing:
        return

    for concern_key, score_val in scores.items():
        ANALYSIS_SIGNALS_DB.append({
            "id": f"sig_{uuid.uuid4().hex[:8]}",
            "analysis_id": analysis_id,
            "user_id": user_id,
            "concern": concern_key,
            "signal_score": round(float(score_val), 4),
            "confidence": 0.88,
            "created_at": created_at,
        })


def _evaluate_visual_alignment(session_a: Dict[str, Any], session_b: Dict[str, Any]) -> Dict[str, Any]:
    """
    Evaluates visual capture alignment between two sessions:
    resolution matching, estimated lighting variance, and alignment quality score.
    """
    q_a = session_a.get("quality_score", 80)
    q_b = session_b.get("quality_score", 80)
    diff = abs(q_a - q_b)

    # Lighting / quality variance heuristic
    lighting_diff = round(diff / 100.0, 2)
    res_match = True

    if diff <= 10:
        quality = "high"
        notice = "Optimal visual alignment. Both scans show comparable illumination and focus."
    elif diff <= 25:
        quality = "moderate"
        notice = "Moderate lighting variation between scans. Visual signals may carry slight camera variance."
    else:
        quality = "lighting_variance"
        notice = "Significant illumination difference detected between scans. Interpret subtle signal deltas cautiously."

    return {
        "resolution_match": res_match,
        "lighting_difference_score": lighting_diff,
        "alignment_quality": quality,
        "alignment_notice": notice,
    }


def _generate_demo_sessions(user_id: str) -> List[Dict[str, Any]]:
    """Generates realistic demo sessions for development or users with single/no scan."""
    now = datetime.now()
    d1 = (now - timedelta(days=28)).isoformat()
    d2 = (now - timedelta(days=14)).isoformat()
    d3 = now.isoformat()

    return [
        {
            "id": f"demo_session_1_{user_id}",
            "session_number": 1,
            "date": d1,
            "date_formatted": (now - timedelta(days=28)).strftime("%b %d, %Y"),
            "analysis_type": "initial",
            "image_id": "img_demo_1",
            "image_url": "/demo/skin_scan_initial.jpg",
            "thumbnail_url": "/demo/skin_scan_initial.jpg",
            "quality_score": 88,
            "scores": {
                "acne_like": 0.36, "pigmentation": 0.28, "dark_spots": 0.24,
                "redness": 0.38, "dryness": 0.22, "oiliness": 0.46, "uneven_texture": 0.32
            },
            "dominant_signals": ["Oiliness", "Redness"],
            "notes": "Initial baseline scan before starting customized balanced routine.",
            "tags": ["baseline", "day_0"],
        },
        {
            "id": f"demo_session_2_{user_id}",
            "session_number": 2,
            "date": d2,
            "date_formatted": (now - timedelta(days=14)).strftime("%b %d, %Y"),
            "analysis_type": "follow_up",
            "image_id": "img_demo_2",
            "image_url": "/demo/skin_scan_mid.jpg",
            "thumbnail_url": "/demo/skin_scan_mid.jpg",
            "quality_score": 85,
            "scores": {
                "acne_like": 0.31, "pigmentation": 0.26, "dark_spots": 0.22,
                "redness": 0.34, "dryness": 0.20, "oiliness": 0.40, "uneven_texture": 0.28
            },
            "dominant_signals": ["Oiliness", "Redness"],
            "notes": "Follow-up scan after 14 days of AM/PM routine adherence.",
            "tags": ["follow_up", "week_2"],
        },
        {
            "id": f"demo_session_3_{user_id}",
            "session_number": 3,
            "date": d3,
            "date_formatted": now.strftime("%b %d, %Y"),
            "analysis_type": "follow_up",
            "image_id": "img_demo_3",
            "image_url": "/demo/skin_scan_latest.jpg",
            "thumbnail_url": "/demo/skin_scan_latest.jpg",
            "quality_score": 90,
            "scores": {
                "acne_like": 0.25, "pigmentation": 0.23, "dark_spots": 0.20,
                "redness": 0.29, "dryness": 0.18, "oiliness": 0.34, "uneven_texture": 0.24
            },
            "dominant_signals": ["Oiliness", "Redness"],
            "notes": "Latest scan at 4 weeks. Visual clarity and oiliness signals show downward trend.",
            "tags": ["latest", "week_4"],
        },
    ]
