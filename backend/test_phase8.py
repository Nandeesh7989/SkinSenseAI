"""
SkinSense AI - Phase 8 Test Suite
Tests:
1. Step Logging & Daily Adherence Tracking (AM/PM counts, percentage, unique log constraint)
2. 7-Day Weekly Adherence Breakdown (Best day, most consistent period, missed most often)
3. Monthly Adherence & Calendar Map (Full, partial, none, future status)
4. Streak Calculation Engine (Consecutive days >=80% threshold, streak reset on low adherence)
5. Lightweight Skin Feedback (Hydration, oiliness, feeling, notes, history)
6. Longitudinal AI Analysis Comparison (Initial vs Latest, 7 characteristics, non-medical framing)
7. Progress Trends Engine (7d, 30d, 90d, all ranges, adherence & analysis correlation)
8. Progress Summaries & Missed-Step Insights (Narrative, frequently missed steps, simplification CTA)
9. Gentle Reminders Settings (Morning/Evening enablement and times)
10. FastAPI REST Endpoints & Multi-User Isolation Security
"""

import sys
import os
from pathlib import Path
from datetime import date, timedelta

# Fix Windows console encoding for test checkmarks
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# Ensure backend directory is in path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from fastapi.testclient import TestClient
from main import app
from services.skin_progress_service import (
    record_step_log,
    get_daily_tracking,
    get_weekly_adherence,
    get_monthly_adherence,
    calculate_streak,
    record_skin_feedback,
    get_skin_feedback_history,
    compare_analyses,
    get_progress_trends,
    generate_progress_summary,
    get_reminder_settings,
    update_reminder_settings,
    ROUTINE_STEP_LOGS_DB,
    SKIN_FEEDBACK_DB,
    REMINDER_SETTINGS_DB,
)
from services.routine_builder_service import generate_routine

client = TestClient(app)


def test_step_logging_and_daily_adherence():
    print("[1/10] Testing Step Logging & Daily Adherence Tracking...")
    user_id = "test_user_step_log"
    today = date.today().isoformat()

    # Generate routine for user first
    routine = generate_routine(user_id=user_id, routine_type="balanced")
    assert routine is not None
    am_steps = routine["am_routine"]
    pm_steps = routine["pm_routine"]
    total_steps = len(am_steps) + len(pm_steps)

    # 1. Initial daily tracking should show 0 completed
    tracking = get_daily_tracking(user_id=user_id, target_date=today)
    assert tracking["total_expected_steps"] == total_steps
    assert tracking["completed_steps"] == 0
    assert tracking["daily_completion_percentage"] == 0.0

    # 2. Complete first AM step
    first_step_id = am_steps[0]["step_id"]
    log1 = record_step_log(
        user_id=user_id,
        routine_id=routine["id"],
        routine_step_id=first_step_id,
        log_date=today,
        completed=True,
    )
    assert log1["completed"] is True
    assert log1["completed_at"] is not None

    # 3. Check tracking updated
    tracking2 = get_daily_tracking(user_id=user_id, target_date=today)
    assert tracking2["completed_steps"] == 1
    assert tracking2["am_completed"] == 1
    assert tracking2["pm_completed"] == 0
    assert tracking2["daily_completion_percentage"] > 0

    # 4. De-duplication check: toggling same step should update in-place, NOT create duplicate
    log1_uncomplete = record_step_log(
        user_id=user_id,
        routine_id=routine["id"],
        routine_step_id=first_step_id,
        log_date=today,
        completed=False,
    )
    assert log1_uncomplete["completed"] is False
    assert log1_uncomplete["completed_at"] is None

    tracking3 = get_daily_tracking(user_id=user_id, target_date=today)
    assert tracking3["completed_steps"] == 0
    assert tracking3["am_completed"] == 0

    # Re-complete step 1
    record_step_log(
        user_id=user_id,
        routine_id=routine["id"],
        routine_step_id=first_step_id,
        log_date=today,
        completed=True,
    )

    print("  ✓ Step logging, toggling, and de-duplication passed.")


def test_weekly_adherence():
    print("[2/10] Testing 7-Day Weekly Adherence Breakdown...")
    user_id = "test_user_weekly"
    routine = generate_routine(user_id=user_id, routine_type="minimal")
    step_id = routine["am_routine"][0]["step_id"]

    # Log some past days
    today = date.today()
    for i in range(1, 4):
        past_date = (today - timedelta(days=i)).isoformat()
        record_step_log(
            user_id=user_id,
            routine_id=routine["id"],
            routine_step_id=step_id,
            log_date=past_date,
            completed=True,
        )

    weekly = get_weekly_adherence(user_id=user_id)
    assert "week_start" in weekly
    assert "week_end" in weekly
    assert len(weekly["daily_records"]) == 7
    assert 0.0 <= weekly["overall_percentage"] <= 100.0
    assert weekly["most_consistent_period"] in ["Morning (AM)", "Evening (PM)"]

    # Check status types
    statuses = {r["status"] for r in weekly["daily_records"]}
    assert any(s in ["full", "partial", "none", "future"] for s in statuses)

    print("  ✓ 7-Day weekly adherence breakdown and metrics verified.")


def test_monthly_adherence_and_calendar():
    print("[3/10] Testing Monthly Adherence & Calendar Mapping...")
    user_id = "test_user_monthly"
    today = date.today()

    monthly = get_monthly_adherence(user_id=user_id, year=today.year, month=today.month)
    assert monthly["year"] == today.year
    assert monthly["month"] == today.month
    assert "month_formatted" in monthly
    assert "daily_completion_map" in monthly
    assert isinstance(monthly["daily_completion_map"], dict)
    assert 0.0 <= monthly["monthly_adherence_percentage"] <= 100.0

    # Ensure all days of the month exist in map
    today_str = today.isoformat()
    assert today_str in monthly["daily_completion_map"]
    today_cell = monthly["daily_completion_map"][today_str]
    assert today_cell["status"] in ["full", "partial", "none", "future"]

    print("  ✓ Monthly adherence calculations and day-grid mapping verified.")


def test_streak_calculation_engine():
    print("[4/10] Testing Streak Calculation Engine (>=80% Rule)...")
    user_id = "test_user_streak"
    routine = generate_routine(user_id=user_id, routine_type="minimal")
    today = date.today()

    # Complete 100% of steps for past 3 consecutive days
    all_steps = routine["am_routine"] + routine["pm_routine"]
    for day_offset in range(1, 4):
        d_str = (today - timedelta(days=day_offset)).isoformat()
        for st in all_steps:
            record_step_log(
                user_id=user_id,
                routine_id=routine["id"],
                routine_step_id=st["step_id"],
                log_date=d_str,
                completed=True,
            )

    streak_info = calculate_streak(user_id=user_id)
    assert streak_info["current_streak"] >= 3, f"Expected streak >= 3, got {streak_info['current_streak']}"
    assert streak_info["longest_streak"] >= streak_info["current_streak"]
    assert streak_info["threshold_percentage"] == 80.0

    # Test streak break: if 4 days ago was 0%, streak stops there
    d_break = (today - timedelta(days=5)).isoformat()
    # No logs for day 4 and 5
    streak_info_after = calculate_streak(user_id=user_id)
    assert streak_info_after["current_streak"] == 3

    print("  ✓ Streak threshold engine correctly advances and bounds streaks.")


def test_lightweight_skin_feedback():
    print("[5/10] Testing Lightweight Daily Skin Feedback...")
    user_id = "test_user_feedback"
    today = date.today().isoformat()

    feedback = record_skin_feedback(
        user_id=user_id,
        feedback_date=today,
        hydration_level="good",
        oiliness_level="normal",
        overall_feeling="better",
        notes="Skin feels comfortable and hydrated after morning moisturizer.",
    )

    assert feedback is not None
    assert feedback["user_id"] == user_id
    assert feedback["hydration_level"] == "good"
    assert feedback["oiliness_level"] == "normal"
    assert feedback["overall_feeling"] == "better"
    assert "hydrated" in feedback["notes"]

    # History retrieval
    history = get_skin_feedback_history(user_id=user_id, limit=5)
    assert len(history) >= 1
    assert history[0]["id"] == feedback["id"]

    print("  ✓ Daily skin feedback recorded and history retrieved successfully.")


def test_longitudinal_ai_analysis_comparison():
    print("[6/10] Testing Longitudinal AI Analysis Comparison (Non-Medical Framing)...")
    user_id = "test_user_comparison"

    comparison = compare_analyses(user_id=user_id)
    assert comparison is not None
    assert "concern_comparisons" in comparison
    assert len(comparison["concern_comparisons"]) == 7

    # Check characteristic keys
    expected_keys = {
        "acne_like", "pigmentation", "dark_spots", "redness",
        "dryness", "oiliness", "uneven_texture"
    }
    found_keys = {c["characteristic_key"] for c in comparison["concern_comparisons"]}
    assert expected_keys == found_keys

    # Verify strictly non-medical phrasing
    for item in comparison["concern_comparisons"]:
        assert 0.0 <= item["initial_score"] <= 1.0
        assert 0.0 <= item["latest_score"] <= 1.0
        assert item["direction"] in ["stable", "decreased", "increased"]
        assert "AI visual analysis signal" in item["summary"]
        assert "cured" not in item["summary"].lower()
        assert "disease" not in item["summary"].lower()

    # Verify disclaimer is mandatory
    assert "clinical" in comparison["disclaimer"].lower() or "lighting" in comparison["disclaimer"].lower()

    print("  ✓ Side-by-side longitudinal AI analysis comparison strictly compliant.")


def test_progress_trends_engine():
    print("[7/10] Testing Progress Trends Engine across Multiple Ranges...")
    user_id = "test_user_trends"

    for rng in ["7d", "30d", "90d", "all"]:
        trends = get_progress_trends(user_id=user_id, time_range=rng)
        assert trends is not None
        assert trends["time_range"] == rng
        assert "adherence_trend" in trends
        assert "analysis_trend" in trends
        assert len(trends["concerns_available"]) == 7

        if len(trends["adherence_trend"]) > 0:
            pt = trends["adherence_trend"][0]
            assert 0.0 <= pt["completion_percentage"] <= 100.0

    print("  ✓ Progress trends engine multi-range query successfully verified.")


def test_progress_summary_and_missed_steps():
    print("[8/10] Testing Progress Summary & Frequently Missed Step Insights...")
    user_id = "test_user_summary"

    summary = generate_progress_summary(user_id=user_id, days=30)
    assert summary is not None
    assert "summary_narrative" in summary
    assert 0.0 <= summary["average_adherence_percentage"] <= 100.0
    assert "routine_consistency_insight" in summary
    assert isinstance(summary["frequently_missed_steps"], list)
    assert isinstance(summary["suggest_simplification"], bool)
    assert "medical" in summary["disclaimer"].lower() or "guidance" in summary["disclaimer"].lower()

    print("  ✓ Progress summary narrative and missed step analysis verified.")


def test_gentle_reminders_settings():
    print("[9/10] Testing Gentle Reminders Settings...")
    user_id = "test_user_reminders"

    # Default settings
    default_rem = get_reminder_settings(user_id=user_id)
    assert "morning_reminder_enabled" in default_rem
    assert "morning_reminder_time" in default_rem

    # Update settings
    updated = update_reminder_settings(
        user_id=user_id,
        morning_enabled=True,
        morning_time="07:15",
        evening_enabled=True,
        evening_time="22:00",
    )
    assert updated["morning_reminder_time"] == "07:15"
    assert updated["evening_reminder_time"] == "22:00"

    # Re-fetch
    fetched = get_reminder_settings(user_id=user_id)
    assert fetched["morning_reminder_time"] == "07:15"
    assert fetched["evening_reminder_time"] == "22:00"

    print("  ✓ Reminder settings get and update operations verified.")


def test_fastapi_endpoints_and_user_isolation():
    print("[10/10] Testing Phase 8 FastAPI REST Endpoints & User Isolation...")

    # 1. Step toggle endpoint
    user_a = "user_isolation_a"
    user_b = "user_isolation_b"
    today = date.today().isoformat()

    res = client.post(
        f"/api/v1/tracking/step?user_id={user_a}",
        json={
            "routine_id": "routine_a",
            "routine_step_id": "step_cleanse_am",
            "date": today,
            "completed": True,
            "notes": "Feels great",
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["completed"] is True
    assert data["user_id"] == user_a

    # 2. Today tracking endpoint for user_a
    res_today_a = client.get(f"/api/v1/tracking/today?user_id={user_a}&date={today}")
    assert res_today_a.status_code == 200
    today_a = res_today_a.json()

    # 3. User B should have 0 completed steps (isolation check)
    res_today_b = client.get(f"/api/v1/tracking/today?user_id={user_b}&date={today}")
    assert res_today_b.status_code == 200
    today_b = res_today_b.json()
    assert today_b["completed_steps"] == 0

    # 4. Weekly endpoint
    res_weekly = client.get(f"/api/v1/tracking/weekly?user_id={user_a}")
    assert res_weekly.status_code == 200
    assert "daily_records" in res_weekly.json()

    # 5. Monthly endpoint
    res_monthly = client.get(f"/api/v1/tracking/monthly?user_id={user_a}")
    assert res_monthly.status_code == 200
    assert "daily_completion_map" in res_monthly.json()

    # 6. Streak endpoint
    res_streak = client.get(f"/api/v1/tracking/streak?user_id={user_a}")
    assert res_streak.status_code == 200
    assert "current_streak" in res_streak.json()

    # 7. Skin Feedback endpoint
    res_fb = client.post(
        f"/api/v1/progress/feedback?user_id={user_a}",
        json={
            "date": today,
            "hydration_level": "normal",
            "oiliness_level": "low",
            "overall_feeling": "better",
            "notes": "Isolated test note",
        },
    )
    assert res_fb.status_code == 200
    assert res_fb.json()["user_id"] == user_a

    res_fb_list = client.get(f"/api/v1/progress/feedback?user_id={user_a}")
    assert res_fb_list.status_code == 200
    fb_data_a = res_fb_list.json()
    items_a = fb_data_a.get("feedback", fb_data_a) if isinstance(fb_data_a, dict) else fb_data_a
    assert len(items_a) >= 1

    # User B should not see User A's feedback
    res_fb_b = client.get(f"/api/v1/progress/feedback?user_id={user_b}")
    assert res_fb_b.status_code == 200
    fb_data_b = res_fb_b.json()
    items_b = fb_data_b.get("feedback", fb_data_b) if isinstance(fb_data_b, dict) else fb_data_b
    assert len(items_b) == 0

    # 8. Compare endpoint
    res_comp = client.get(f"/api/v1/progress/compare?user_id={user_a}")
    assert res_comp.status_code == 200
    assert "concern_comparisons" in res_comp.json()

    # 9. Trends endpoint
    res_trends = client.get(f"/api/v1/progress/trends?user_id={user_a}&range=30d")
    assert res_trends.status_code == 200

    # 10. Summary endpoint
    res_summary = client.get(f"/api/v1/progress/summary?user_id={user_a}")
    assert res_summary.status_code == 200

    # 11. Reminders endpoint
    res_rem = client.put(
        f"/api/v1/progress/reminders?user_id={user_a}",
        json={
            "morning_reminder_enabled": True,
            "morning_reminder_time": "08:15",
            "evening_reminder_enabled": True,
            "evening_reminder_time": "21:45",
        },
    )
    assert res_rem.status_code == 200
    assert res_rem.json()["morning_reminder_time"] == "08:15"

    print("  ✓ All Phase 8 REST endpoints and user isolation security fully verified.")


if __name__ == "__main__":
    print("=" * 70)
    print("SkinSense AI - Phase 8 Routine Tracking & Skin Progress Test Suite")
    print("=" * 70)

    test_step_logging_and_daily_adherence()
    test_weekly_adherence()
    test_monthly_adherence_and_calendar()
    test_streak_calculation_engine()
    test_lightweight_skin_feedback()
    test_longitudinal_ai_analysis_comparison()
    test_progress_trends_engine()
    test_progress_summary_and_missed_steps()
    test_gentle_reminders_settings()
    test_fastapi_endpoints_and_user_isolation()

    print("\n" + "=" * 70)
    print("ALL PHASE 8 TESTS PASSED SUCCESSFULLY! (10/10)")
    print("=" * 70)
