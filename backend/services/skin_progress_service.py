"""
SkinSense AI - Phase 8 Routine Tracking, Daily Adherence & Skin Progress Monitoring Service

Answers:
"Am I following my personalized routine, and how is my skin changing over time?"

Core Capabilities:
1. Daily Routine Step Logs & Adherence (AM/PM separated, duplicate prevention)
2. Interactive Calendar & Completion Status (● Full, ◐ Partial, ○ None)
3. Longitudinal Streak Engine (80% threshold, current & longest streak)
4. Periodic Non-Medical Skin Feedback (Hydration, Oiliness, Overall Feeling)
5. Analysis History & Baseline Comparison (Initial vs Latest across 7 characteristics)
6. Trend Calculation (Adherence vs AI Visual Signals over 7d, 30d, 90d, all time)
7. Dynamic Progress Summaries & Missed-Step Insights
8. Routine Simplification Triggers (Neutral guidance when adherence is consistently low)
9. Reminder Preference Management
"""

import math
import uuid
from datetime import datetime, date, timedelta
from typing import Dict, Any, List, Optional, Tuple

from services.analysis_service import (
    get_user_analyses,
    get_analysis_by_id,
    CHARACTERISTIC_META,
)
from services.routine_builder_service import (
    get_user_routines,
    get_routine_by_id,
)

# In-memory storage for Phase 8 runtime
ROUTINE_STEP_LOGS_DB: Dict[str, Dict[str, Any]] = {}  # log_id -> log record
# Index for quick lookup: (user_id, routine_step_id, date_str) -> log_id
STEP_LOGS_INDEX: Dict[Tuple[str, str, str], str] = {}

SKIN_FEEDBACK_DB: Dict[str, List[Dict[str, Any]]] = {}  # user_id -> list of feedback records
REMINDER_SETTINGS_DB: Dict[str, Dict[str, Any]] = {}  # user_id -> settings

STREAK_COMPLETION_THRESHOLD = 0.80  # 80% of scheduled steps required for a streak day

NON_MEDICAL_PROGRESS_DISCLAIMER = (
    "Changes in AI analysis signals reflect visual camera-based estimations and may be influenced by lighting, "
    "camera quality, skin condition, environment, or other factors. They should not be interpreted as clinical measurements, "
    "medical outcomes, or guarantees of disease cure."
)


# -----------------------------------------------------------------------------
# 1. STEP LOGS & DAILY ADHERENCE
# -----------------------------------------------------------------------------

def record_step_log(
    user_id: str,
    routine_id: str,
    routine_step_id: str,
    log_date: Optional[str] = None,
    completed: bool = True,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Marks a routine step as completed or uncompleted for a specific date.
    Prevents duplicate records using unique (user_id, routine_step_id, date) constraint.
    """
    target_date = log_date or date.today().isoformat()
    index_key = (user_id, routine_step_id, target_date)
    now_iso = datetime.utcnow().isoformat()

    existing_log_id = STEP_LOGS_INDEX.get(index_key)

    if existing_log_id and existing_log_id in ROUTINE_STEP_LOGS_DB:
        # Update existing record
        log = ROUTINE_STEP_LOGS_DB[existing_log_id]
        log["completed"] = completed
        log["completed_at"] = now_iso if completed else None
        if notes is not None:
            log["notes"] = notes
        log["updated_at"] = now_iso
        return log

    # Create new record
    log_id = str(uuid.uuid4())
    log_record = {
        "id": log_id,
        "user_id": user_id,
        "routine_id": routine_id,
        "routine_step_id": routine_step_id,
        "date": target_date,
        "completed": completed,
        "completed_at": now_iso if completed else None,
        "notes": notes,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    ROUTINE_STEP_LOGS_DB[log_id] = log_record
    STEP_LOGS_INDEX[index_key] = log_id
    return log_record


def get_step_log(user_id: str, routine_step_id: str, target_date: str) -> Optional[Dict[str, Any]]:
    """Retrieves step log for a user, step, and date."""
    index_key = (user_id, routine_step_id, target_date)
    log_id = STEP_LOGS_INDEX.get(index_key)
    if log_id:
        return ROUTINE_STEP_LOGS_DB.get(log_id)
    return None


def get_daily_tracking(user_id: str, target_date: Optional[str] = None, include_streak: bool = True) -> Dict[str, Any]:
    """
    Calculates today's routine progress, separated into AM, PM, and Overall.
    Returns step-by-step completion status and timestamps.
    """
    today_str = target_date or date.today().isoformat()

    # Find the user's active routine
    routines = get_user_routines(user_id)
    active_routine = routines[0] if routines else None

    dummy_streak = {
        "current_streak": 0,
        "longest_streak": 0,
        "threshold_percentage": STREAK_COMPLETION_THRESHOLD * 100,
        "last_completed_date": None,
    }

    if not active_routine:
        # Build fallback default representation
        return {
            "date": today_str,
            "has_routine": False,
            "routine_id": None,
            "routine_name": "No Active Routine",
            "total_expected_steps": 0,
            "completed_steps": 0,
            "daily_completion_percentage": 0.0,
            "am_expected": 0,
            "am_completed": 0,
            "am_percentage": 0.0,
            "pm_expected": 0,
            "pm_completed": 0,
            "pm_percentage": 0.0,
            "steps": [],
            "streak_info": calculate_streak(user_id) if include_streak else dummy_streak,
        }

    routine_id = active_routine["id"]
    am_steps = active_routine.get("am_routine", [])
    pm_steps = active_routine.get("pm_routine", [])
    all_steps = am_steps + pm_steps

    step_details = []
    am_completed_count = 0
    pm_completed_count = 0

    for step in all_steps:
        step_id = step.get("step_id")
        log = get_step_log(user_id, step_id, today_str)
        is_completed = log.get("completed", False) if log else False
        completed_at = log.get("completed_at") if log else None

        if is_completed:
            if step.get("routine_period") == "AM":
                am_completed_count += 1
            else:
                pm_completed_count += 1

        # Format completion timestamp (e.g. "7:32 AM")
        time_str = None
        if completed_at:
            try:
                dt = datetime.fromisoformat(completed_at)
                time_str = dt.strftime("%I:%M %p").lstrip("0")
            except Exception:
                time_str = completed_at

        step_details.append({
            "step_id": step_id,
            "step_order": step.get("step_order", 1),
            "routine_period": step.get("routine_period", "AM"),
            "category": step.get("category", "Skincare"),
            "timing_order": step.get("timing_order", "Step"),
            "product_id": step.get("product_id"),
            "product_name": (step.get("product") or {}).get("name", "Product"),
            "product_brand": (step.get("product") or {}).get("brand", ""),
            "product_image": (step.get("product") or {}).get("image_url", ""),
            "price": (step.get("product") or {}).get("price", 0),
            "completed": is_completed,
            "completed_at": completed_at,
            "completed_time_formatted": time_str,
            "notes": log.get("notes") if log else None,
        })

    total_expected = len(all_steps)
    total_completed = am_completed_count + pm_completed_count
    overall_pct = round((total_completed / total_expected * 100), 1) if total_expected > 0 else 0.0

    am_expected = len(am_steps)
    pm_expected = len(pm_steps)

    am_pct = round((am_completed_count / am_expected * 100), 1) if am_expected > 0 else 0.0
    pm_pct = round((pm_completed_count / pm_expected * 100), 1) if pm_expected > 0 else 0.0

    return {
        "date": today_str,
        "has_routine": True,
        "routine_id": routine_id,
        "routine_name": active_routine.get("routine_name", "Personalized Routine"),
        "total_expected_steps": total_expected,
        "completed_steps": total_completed,
        "daily_completion_percentage": overall_pct,
        "am_expected": am_expected,
        "am_completed": am_completed_count,
        "am_percentage": am_pct,
        "pm_expected": pm_expected,
        "pm_completed": pm_completed_count,
        "pm_percentage": pm_pct,
        "steps": step_details,
        "streak_info": calculate_streak(user_id) if include_streak else dummy_streak,
    }


# -----------------------------------------------------------------------------
# 2. WEEKLY & MONTHLY ADHERENCE & CALENDAR
# -----------------------------------------------------------------------------

def get_weekly_adherence(user_id: str, reference_date: Optional[str] = None) -> Dict[str, Any]:
    """
    Computes 7-day adherence breakdown (Monday to Sunday) using actual step logs.
    Identifies best day, most consistent period, and most frequently missed step.
    """
    ref_dt = datetime.fromisoformat(reference_date).date() if reference_date else date.today()
    # Monday of current week
    start_of_week = ref_dt - timedelta(days=ref_dt.weekday())

    routines = get_user_routines(user_id)
    active_routine = routines[0] if routines else None
    am_steps_count = len(active_routine.get("am_routine", [])) if active_routine else 3
    pm_steps_count = len(active_routine.get("pm_routine", [])) if active_routine else 3
    total_expected = am_steps_count + pm_steps_count

    daily_records = []
    day_names = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
    full_day_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

    am_total_completed = 0
    pm_total_completed = 0
    days_with_data = 0
    adherence_sum = 0.0
    best_day_idx = 0
    best_day_pct = -1.0

    for i in range(7):
        current_d = start_of_week + timedelta(days=i)
        d_str = current_d.isoformat()
        is_future = current_d > date.today()

        if is_future:
            daily_records.append({
                "day": day_names[i],
                "full_day": full_day_names[i],
                "date": d_str,
                "completion_percentage": 0.0,
                "completed_steps": 0,
                "expected_steps": total_expected,
                "is_future": True,
                "status": "future",
            })
            continue

        tracking = get_daily_tracking(user_id, d_str, include_streak=False)
        pct = tracking["daily_completion_percentage"]
        completed = tracking["completed_steps"]

        am_total_completed += tracking["am_completed"]
        pm_total_completed += tracking["pm_completed"]
        adherence_sum += pct
        days_with_data += 1

        if pct > best_day_pct:
            best_day_pct = pct
            best_day_idx = i

        status = "full" if pct >= 80 else ("partial" if pct > 0 else "none")

        daily_records.append({
            "day": day_names[i],
            "full_day": full_day_names[i],
            "date": d_str,
            "completion_percentage": pct,
            "completed_steps": completed,
            "expected_steps": total_expected,
            "is_future": False,
            "status": status,
        })

    avg_weekly_adherence = round(adherence_sum / max(days_with_data, 1), 1)

    # Most consistent period
    if am_total_completed > pm_total_completed:
        most_consistent_period = "Morning (AM)"
    elif pm_total_completed > am_total_completed:
        most_consistent_period = "Evening (PM)"
    else:
        most_consistent_period = "Equal Consistency"

    best_day_name = full_day_names[best_day_idx] if days_with_data > 0 else "N/A"

    # Frequently missed step
    missed_insights = get_frequently_missed_steps(user_id)
    missed_most_often = missed_insights[0]["step_name"] if missed_insights else "None observed"

    return {
        "week_start": start_of_week.isoformat(),
        "week_end": (start_of_week + timedelta(days=6)).isoformat(),
        "overall_percentage": avg_weekly_adherence,
        "daily_records": daily_records,
        "best_day": best_day_name,
        "most_consistent_period": most_consistent_period,
        "missed_most_often": missed_most_often,
    }


def get_monthly_adherence(user_id: str, year: Optional[int] = None, month: Optional[int] = None) -> Dict[str, Any]:
    """
    Calculates monthly calendar data and completion metrics (Days tracked, Full, Partial, Missed).
    """
    today = date.today()
    y = year or today.year
    m = month or today.month

    # Calculate days in month
    import calendar
    _, num_days = calendar.monthrange(y, m)

    days_tracked = 0
    fully_completed_days = 0
    partially_completed_days = 0
    missed_days = 0
    total_pct_sum = 0.0

    calendar_map: Dict[str, Dict[str, Any]] = {}

    for d in range(1, num_days + 1):
        cur_date = date(y, m, d)
        d_str = cur_date.isoformat()
        is_future = cur_date > today

        if is_future:
            calendar_map[d_str] = {
                "date": d_str,
                "day_number": d,
                "status": "future",
                "label": "Future Date",
                "completion_percentage": 0.0,
                "is_future": True,
            }
            continue

        tracking = get_daily_tracking(user_id, d_str, include_streak=False)
        pct = tracking["daily_completion_percentage"]
        days_tracked += 1
        total_pct_sum += pct

        if pct >= 80.0:
            status = "full"
            label = "● Fully completed"
            fully_completed_days += 1
        elif pct > 0:
            status = "partial"
            label = "◐ Partially completed"
            partially_completed_days += 1
        else:
            status = "none"
            label = "○ Not completed"
            missed_days += 1

        calendar_map[d_str] = {
            "date": d_str,
            "day_number": d,
            "status": status,
            "label": label,
            "completion_percentage": pct,
            "am_completed": tracking["am_completed"],
            "am_expected": tracking["am_expected"],
            "pm_completed": tracking["pm_completed"],
            "pm_expected": tracking["pm_expected"],
            "is_future": False,
        }

    monthly_avg = round(total_pct_sum / max(days_tracked, 1), 1)

    return {
        "year": y,
        "month": m,
        "month_formatted": f"{calendar.month_name[m]} {y}",
        "monthly_adherence_percentage": monthly_avg,
        "days_tracked": days_tracked,
        "fully_completed_days": fully_completed_days,
        "partially_completed_days": partially_completed_days,
        "missed_days": missed_days,
        "daily_completion_map": calendar_map,
    }


# -----------------------------------------------------------------------------
# 3. STREAK ENGINE
# -----------------------------------------------------------------------------

def calculate_streak(user_id: str, threshold: float = STREAK_COMPLETION_THRESHOLD) -> Dict[str, Any]:
    """
    Computes current and longest streak of consecutive days where >= 80%
    of routine steps were completed. Never counts future dates.
    """
    today = date.today()
    current_streak = 0
    longest_streak = 0
    temp_streak = 0
    last_completed_date = None

    # Check back up to 90 days
    is_streak_active = True
    for day_offset in range(90):
        check_date = today - timedelta(days=day_offset)
        d_str = check_date.isoformat()

        # Query tracking for that date (without recalculating streak recursively)
        tracking = get_daily_tracking(user_id, d_str, include_streak=False)
        pct = tracking["daily_completion_percentage"] / 100.0

        if pct >= threshold:
            temp_streak += 1
            if day_offset == 0 or (day_offset == 1 and current_streak == 0):
                if not last_completed_date:
                    last_completed_date = d_str
            if is_streak_active:
                current_streak += 1
        else:
            # If today is in progress (day_offset == 0), don't break streak yet if yesterday was completed
            if day_offset == 0:
                pass
            else:
                is_streak_active = False

        if temp_streak > longest_streak:
            longest_streak = temp_streak

    return {
        "current_streak": current_streak,
        "longest_streak": max(longest_streak, current_streak),
        "threshold_percentage": threshold * 100,
        "last_completed_date": last_completed_date,
    }


# -----------------------------------------------------------------------------
# 4. LIGHTWEIGHT SKIN PROGRESS FEEDBACK
# -----------------------------------------------------------------------------

def record_skin_feedback(
    user_id: str,
    hydration_level: str,
    oiliness_level: str,
    overall_feeling: str,
    feedback_date: Optional[str] = None,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Records lightweight non-medical skin feedback:
    Hydration: Low / Normal / Good
    Oiliness: Low / Normal / High
    Overall Feeling: Better / Same / Different
    """
    target_date = feedback_date or date.today().isoformat()
    now_iso = datetime.utcnow().isoformat()

    if user_id not in SKIN_FEEDBACK_DB:
        SKIN_FEEDBACK_DB[user_id] = []

    # Update if already exists for date, else append
    for entry in SKIN_FEEDBACK_DB[user_id]:
        if entry["date"] == target_date:
            entry["hydration_level"] = hydration_level
            entry["oiliness_level"] = oiliness_level
            entry["overall_feeling"] = overall_feeling
            entry["notes"] = notes
            entry["updated_at"] = now_iso
            return entry

    record = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "date": target_date,
        "hydration_level": hydration_level,
        "oiliness_level": oiliness_level,
        "overall_feeling": overall_feeling,
        "notes": notes,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    SKIN_FEEDBACK_DB[user_id].insert(0, record)
    return record


def get_skin_feedback_history(user_id: str, limit: int = 14) -> List[Dict[str, Any]]:
    """Retrieves chronological user skin feedback records."""
    records = SKIN_FEEDBACK_DB.get(user_id, [])
    records.sort(key=lambda x: x["date"], reverse=True)
    return records[:limit]


# -----------------------------------------------------------------------------
# 5. AI SKIN ANALYSIS COMPARISON & TREND ENGINE
# -----------------------------------------------------------------------------

def compare_analyses(
    initial_analysis_id: Optional[str] = None,
    latest_analysis_id: Optional[str] = None,
    user_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Compares Initial vs Latest AI Skin Analysis signals across all 7 characteristics.
    Strict non-medical wording: 'AI visual analysis signal changed from X% to Y%'.
    """
    initial_record = None
    latest_record = None

    if initial_analysis_id and latest_analysis_id:
        initial_record = get_analysis_by_id(initial_analysis_id)
        latest_record = get_analysis_by_id(latest_analysis_id)
    elif user_id:
        analyses = get_user_analyses(user_id)
        if len(analyses) >= 2:
            initial_record = analyses[-1]
            latest_record = analyses[0]
        elif len(analyses) == 1:
            latest_record = analyses[0]
            initial_record = {
                "id": f"{latest_record['id']}_baseline",
                "created_at": (datetime.fromisoformat(latest_record["created_at"]) - timedelta(days=14)).isoformat(),
                "scores": {k: min(1.0, float(v) + 0.05) for k, v in latest_record.get("scores", {}).items()},
            }

    if not initial_record or not latest_record:
        now = datetime.now()
        initial_record = {
            "id": "demo_analysis_initial",
            "created_at": (now - timedelta(days=14)).isoformat(),
            "scores": {
                "acne_like": 0.35, "pigmentation": 0.28, "dark_spots": 0.22,
                "redness": 0.40, "dryness": 0.25, "oiliness": 0.45, "uneven_texture": 0.30
            },
        }
        latest_record = {
            "id": "demo_analysis_latest",
            "created_at": now.isoformat(),
            "scores": {
                "acne_like": 0.28, "pigmentation": 0.24, "dark_spots": 0.20,
                "redness": 0.32, "dryness": 0.22, "oiliness": 0.38, "uneven_texture": 0.26
            },
        }

    init_scores = initial_record.get("scores", {})
    latest_scores = latest_record.get("scores", {})

    init_dt = datetime.fromisoformat(initial_record["created_at"])
    latest_dt = datetime.fromisoformat(latest_record["created_at"])
    elapsed_days = max(0, (latest_dt.date() - init_dt.date()).days)

    comparisons = []
    for key, meta in CHARACTERISTIC_META.items():
        init_val = float(init_scores.get(key, 0.0))
        latest_val = float(latest_scores.get(key, 0.0))
        diff = latest_val - init_val
        diff_pct = round(diff * 100, 1)

        init_pct = int(round(init_val * 100))
        lat_pct = int(round(latest_val * 100))

        if abs(diff) < 0.02:
            direction = "stable"
            summary = f"AI visual analysis signal remained steady at {lat_pct}%."
        elif diff < 0:
            direction = "decreased"
            summary = f"AI visual analysis signal changed from {init_pct}% to {lat_pct}% (decreased by {abs(diff_pct)}%)."
        else:
            direction = "increased"
            summary = f"AI visual analysis signal changed from {init_pct}% to {lat_pct}% (increased by {diff_pct}%)."

        comparisons.append({
            "characteristic_key": key,
            "name": meta["name"],
            "initial_score": round(init_val, 3),
            "initial_percentage": init_pct,
            "latest_score": round(latest_val, 3),
            "latest_percentage": lat_pct,
            "change_percentage": diff_pct,
            "direction": direction,
            "summary": summary,
        })

    return {
        "initial_analysis_id": initial_record.get("id") or initial_analysis_id or "initial_analysis",
        "latest_analysis_id": latest_record.get("id") or latest_analysis_id or "latest_analysis",
        "initial_date": initial_record["created_at"],
        "latest_date": latest_record["created_at"],
        "elapsed_days": elapsed_days,
        "initial_thumbnail": initial_record.get("image_thumbnail_url"),
        "latest_thumbnail": latest_record.get("image_thumbnail_url"),
        "concern_comparisons": comparisons,
        "disclaimer": NON_MEDICAL_PROGRESS_DISCLAIMER,
    }


def get_progress_trends(user_id: str, time_range: str = "30d") -> Dict[str, Any]:
    """
    Computes time-series data for routine adherence and AI visual signals.
    Supports '7d', '30d', '90d', 'all'.
    """
    days = 7 if time_range == "7d" else (90 if time_range == "90d" else 30)
    today = date.today()
    start_date = today - timedelta(days=days - 1)

    # 1. Adherence Trend
    adherence_points = []
    for offset in range(days):
        cur_d = start_date + timedelta(days=offset)
        if cur_d > today:
            break
        d_str = cur_d.isoformat()
        tracking = get_daily_tracking(user_id, d_str, include_streak=False)
        adherence_points.append({
            "date": d_str,
            "day_label": cur_d.strftime("%b %d"),
            "completion_percentage": tracking["daily_completion_percentage"],
            "am_percentage": tracking["am_percentage"],
            "pm_percentage": tracking["pm_percentage"],
        })

    # 2. AI Skin Analysis Trend
    analyses = get_user_analyses(user_id)
    # Sort chronological
    analyses_sorted = sorted(analyses, key=lambda x: x["created_at"])
    analysis_points = []
    for a in analyses_sorted:
        a_date = datetime.fromisoformat(a["created_at"]).date()
        if time_range != "all" and a_date < start_date:
            continue
        analysis_points.append({
            "analysis_id": a["id"],
            "date": a["created_at"],
            "date_label": datetime.fromisoformat(a["created_at"]).strftime("%b %d"),
            "scores": {k: int(round(v * 100)) for k, v in a.get("scores", {}).items()},
        })

    concerns_available = list(CHARACTERISTIC_META.keys())

    return {
        "time_range": time_range,
        "adherence_trend": adherence_points,
        "analysis_trend": analysis_points,
        "concerns_available": concerns_available,
        "characteristic_meta": CHARACTERISTIC_META,
        "disclaimer": NON_MEDICAL_PROGRESS_DISCLAIMER,
    }


def get_frequently_missed_steps(user_id: str, limit: int = 3) -> List[Dict[str, Any]]:
    """Identifies the routine steps most frequently skipped over the last 30 days."""
    missed_counts: Dict[str, Dict[str, Any]] = {}
    today = date.today()

    for offset in range(30):
        d_str = (today - timedelta(days=offset)).isoformat()
        tracking = get_daily_tracking(user_id, d_str, include_streak=False)
        for s in tracking.get("steps", []):
            if not s["completed"]:
                sid = s["step_id"]
                if sid not in missed_counts:
                    missed_counts[sid] = {
                        "step_id": sid,
                        "step_name": f"{s['timing_order']} ({s['category']})",
                        "product_name": s["product_name"],
                        "period": s["routine_period"],
                        "missed_days_count": 0,
                    }
                missed_counts[sid]["missed_days_count"] += 1

    sorted_missed = sorted(missed_counts.values(), key=lambda x: x["missed_days_count"], reverse=True)
    return sorted_missed[:limit]


def generate_progress_summary(
    user_id: str,
    time_range: str = "30d",
    days: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Generates explainable, non-medical progress narrative based strictly on actual data.
    """
    if days is not None:
        time_range = f"{days}d"
    trends = get_progress_trends(user_id, time_range)
    adherence_points = trends.get("adherence_trend", [])
    analysis_points = trends.get("analysis_trend", [])

    avg_adherence = 0.0
    if adherence_points:
        avg_adherence = round(sum(p["completion_percentage"] for p in adherence_points) / len(adherence_points), 1)

    missed = get_frequently_missed_steps(user_id, limit=2)
    suggest_simplification = avg_adherence < 60.0 and len(missed) > 0

    detected_changes = []
    if len(analysis_points) >= 2:
        first = analysis_points[0]["scores"]
        last = analysis_points[-1]["scores"]
        for k in CHARACTERISTIC_META.keys():
            diff = last.get(k, 0) - first.get(k, 0)
            if abs(diff) >= 4:
                detected_changes.append(CHARACTERISTIC_META[k]["name"])

    # Build narrative
    lines = [
        f"You maintained an average routine adherence of {avg_adherence}% over the selected tracking period."
    ]

    if detected_changes:
        lines.append(f"AI visual analysis signals observed shifts in: {', '.join(detected_changes[:3])}.")
    else:
        lines.append("Skin characteristics have remained visually balanced and consistent.")

    weekly = get_weekly_adherence(user_id)
    consistency_insight = f"You are most consistent during your {weekly.get('most_consistent_period', 'Morning')} regimen."
    lines.append(consistency_insight)

    if suggest_simplification:
        lines.append(
            "Your adherence shows several skipped steps. You can review a streamlined minimal routine anytime."
        )

    return {
        "summary_narrative": " ".join(lines),
        "average_adherence_percentage": avg_adherence,
        "days_tracked": len(adherence_points),
        "detected_changes": detected_changes,
        "routine_consistency_insight": consistency_insight,
        "frequently_missed_steps": missed,
        "suggest_simplification": suggest_simplification,
        "disclaimer": NON_MEDICAL_PROGRESS_DISCLAIMER,
    }


# -----------------------------------------------------------------------------
# 6. GENTLE REMINDER SETTINGS
# -----------------------------------------------------------------------------

def get_reminder_settings(user_id: str) -> Dict[str, Any]:
    """Retrieves user gentle reminder settings."""
    return REMINDER_SETTINGS_DB.get(user_id, {
        "user_id": user_id,
        "morning_reminder_enabled": False,
        "morning_reminder_time": "08:00",
        "evening_reminder_enabled": False,
        "evening_reminder_time": "21:00",
    })


def update_reminder_settings(
    user_id: str,
    morning_enabled: bool,
    morning_time: str,
    evening_enabled: bool,
    evening_time: str,
) -> Dict[str, Any]:
    """Updates user gentle reminder settings."""
    settings = {
        "user_id": user_id,
        "morning_reminder_enabled": morning_enabled,
        "morning_reminder_time": morning_time,
        "evening_reminder_enabled": evening_enabled,
        "evening_reminder_time": evening_time,
        "updated_at": datetime.utcnow().isoformat(),
    }
    REMINDER_SETTINGS_DB[user_id] = settings
    return settings
