"""
SkinSense AI - Phase 10 AI-Powered Routine Optimization & Adaptive Personalization Test Suite
=============================================================================================
Tests:
1. Data Sufficiency Evaluation (none, low, moderate, strong)
2. Adherence Behavior Analysis (overall, AM vs PM disparity gap)
3. User Preference Learning (non-sensitive: complexity, texture, budget)
4. Routine Optimization Opportunity Score (0-100, factors breakdown)
5. Suggestion Generation Engine (simplification, adherence, conflicts, duplicates, budget, trends)
6. Suggestion Application with Routine Versioning (V1 -> V2, parent_routine_id, non-destructive)
7. Suggestion Dismissal Workflow
8. Action Undo Workflow (reverts to previous active routine version)
9. Optimization History Audit Log
10. FastAPI REST Endpoints, Multi-User Isolation & Non-Medical Safety Disclaimers
"""

import sys
import os
from pathlib import Path
from datetime import date, timedelta, datetime

# Fix Windows console encoding for test checkmarks
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# Ensure backend directory is in path
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from fastapi.testclient import TestClient
from main import app
from services.routine_builder_service import (
    generate_routine,
    USER_ROUTINES_DB,
    get_user_routines,
    get_routine_by_id,
)
from services.skin_progress_service import (
    record_step_log,
    ROUTINE_STEP_LOGS_DB,
)
from services.adaptive_personalization_service import (
    evaluate_data_sufficiency,
    analyze_routine_adherence_behavior,
    analyze_frequently_skipped_steps,
    learn_user_preferences,
    calculate_optimization_score,
    generate_optimization_suggestions,
    get_suggestion_by_id,
    apply_optimization_suggestion,
    dismiss_optimization_suggestion,
    undo_optimization_action,
    get_optimization_history,
    ROUTINE_OPTIMIZATION_SUGGESTIONS_DB,
    ROUTINE_OPTIMIZATION_ACTIONS_DB,
    USER_PREFERENCE_SIGNALS_DB,
    OPTIMIZATION_CACHE,
)

client = TestClient(app)


def test_data_sufficiency_evaluation():
    print("[1/10] Testing Data Sufficiency Evaluation...")
    
    # User with no routine
    user_no_routine = "test_user_no_routine"
    res_none = evaluate_data_sufficiency(user_no_routine)
    assert res_none["level"] == "none", f"Expected 'none', got {res_none['level']}"
    assert res_none["can_optimize"] is False

    # User with routine but 0 tracking days
    user_low = "test_user_low_data"
    generate_routine(user_id=user_low, routine_type="balanced")
    res_low = evaluate_data_sufficiency(user_low)
    assert res_low["level"] == "low"
    assert res_low["days_tracked"] == 0
    assert res_low["can_optimize"] is True
    assert res_low["threshold_next"] == 7

    # User with 10 tracking days (moderate: 7-29)
    user_mod = "test_user_mod_data"
    generate_routine(user_id=user_mod, routine_type="balanced")
    for i in range(10):
        d = (date.today() - timedelta(days=i)).isoformat()
        ROUTINE_STEP_LOGS_DB[f"{user_mod}_{d}_step_am_1"] = {
            "id": f"log_{user_mod}_{i}",
            "user_id": user_mod,
            "routine_id": "rt_1",
            "routine_step_id": "am_step_1",
            "date": d,
            "period": "morning",
            "completed": True,
        }
    res_mod = evaluate_data_sufficiency(user_mod)
    assert res_mod["level"] == "moderate"
    assert res_mod["days_tracked"] == 10
    assert res_mod["threshold_next"] == 20

    # User with 35 tracking days (strong: 30+)
    user_strong = "test_user_strong_data"
    generate_routine(user_id=user_strong, routine_type="balanced")
    for i in range(35):
        d = (date.today() - timedelta(days=i)).isoformat()
        ROUTINE_STEP_LOGS_DB[f"{user_strong}_{d}_step_am_1"] = {
            "id": f"log_{user_strong}_{i}",
            "user_id": user_strong,
            "routine_id": "rt_1",
            "routine_step_id": "am_step_1",
            "date": d,
            "period": "morning",
            "completed": True,
        }
    res_strong = evaluate_data_sufficiency(user_strong)
    assert res_strong["level"] == "strong"
    assert res_strong["days_tracked"] == 35
    assert res_strong["threshold_next"] == 0

    print("  ✓ Data sufficiency evaluation correctly categorizes none, low, moderate, strong tiers.")


def test_adherence_behavior_analysis():
    print("[2/10] Testing Adherence Behavior Analysis...")
    user_id = "test_user_adherence_behavior"
    generate_routine(user_id=user_id, routine_type="balanced")

    # Log 5 days of AM completed (100%), PM skipped (0%)
    for i in range(5):
        d = (date.today() - timedelta(days=i)).isoformat()
        ROUTINE_STEP_LOGS_DB[f"{user_id}_{d}_am_1"] = {
            "user_id": user_id,
            "routine_step_id": "step_am_cleanser",
            "date": d,
            "period": "morning",
            "completed": True,
        }
        ROUTINE_STEP_LOGS_DB[f"{user_id}_{d}_pm_1"] = {
            "user_id": user_id,
            "routine_step_id": "step_pm_moisturizer",
            "date": d,
            "period": "evening",
            "completed": False,
        }

    behavior = analyze_routine_adherence_behavior(user_id)
    assert "overall_percentage" in behavior
    assert "am_percentage" in behavior
    assert "pm_percentage" in behavior
    assert "adherence_gap" in behavior
    assert behavior["am_percentage"] > behavior["pm_percentage"]
    assert behavior["is_am_much_higher"] is True, "AM (100%) vs PM (0%) gap must trigger is_am_much_higher"

    print("  ✓ Routine adherence behavior correctly flags AM vs PM disparity gaps.")


def test_user_preference_learning():
    print("[3/10] Testing User Preference Learning...")
    user_id = "test_user_pref_learn"
    generate_routine(user_id=user_id, routine_type="focused", overrides={"skin_type": "oily"})

    prefs = learn_user_preferences(user_id)
    assert len(prefs) >= 2
    pref_types = [p["preference_type"] for p in prefs]
    assert "routine_complexity" in pref_types
    assert "texture" in pref_types
    assert "budget_preference" in pref_types

    # For oily skin, texture preference should recommend lightweight gel / fluid
    texture_pref = next(p for p in prefs if p["preference_type"] == "texture")
    assert "lightweight gel" in texture_pref["preference_value"]

    print("  ✓ Learned user non-sensitive preferences (complexity, texture, budget) successfully extracted.")


def test_optimization_opportunity_score():
    print("[4/10] Testing Routine Optimization Opportunity Score (0-100)...")
    user_id = "test_user_opt_score"
    generate_routine(user_id=user_id, routine_type="balanced")

    score_data = calculate_optimization_score(user_id)
    assert "optimization_opportunity_score" in score_data
    assert 0 <= score_data["optimization_opportunity_score"] <= 100
    assert "score_breakdown" in score_data
    assert "data_sufficiency" in score_data
    assert "disclaimer" in score_data

    print(f"  ✓ Calculated opportunity score: {score_data['optimization_opportunity_score']}/100 with explainable factor breakdown.")


def test_suggestion_generation_engine():
    print("[5/10] Testing Suggestion Generation Engine...")
    user_id = "test_user_gen_sugg"
    routine = generate_routine(user_id=user_id, routine_type="balanced")

    # Generate suggestions
    result = generate_optimization_suggestions(user_id=user_id, force_refresh=True)
    assert "suggestions" in result
    assert "optimization_opportunity_score" in result
    assert "total_suggestions" in result
    assert "data_sufficiency" in result
    assert "disclaimer" in result

    # Check suggestion schema fields
    if result["suggestions"]:
        sugg = result["suggestions"][0]
        assert "id" in sugg
        assert "what" in sugg
        assert "why" in sugg
        assert "based_on" in sugg
        assert "what_happens_if_applied" in sugg
        assert sugg["status"] in ["pending", "applied", "dismissed"]

    print(f"  ✓ Generated {len(result['suggestions'])} explainable optimization suggestion(s).")


def test_suggestion_apply_with_routine_versioning():
    print("[6/10] Testing Suggestion Application & Routine Versioning (V1 -> V2)...")
    user_id = "test_user_apply_versioning"
    
    # 1. Establish Version 1 Routine
    v1_routine = generate_routine(user_id=user_id, routine_type="balanced")
    v1_id = v1_routine["id"]
    assert v1_routine.get("version_number", 1) == 1

    # 2. Synthesize a simplification suggestion for this routine
    sugg_id = f"opt_test_{user_id}"
    ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg_id] = {
        "id": sugg_id,
        "user_id": user_id,
        "routine_id": v1_id,
        "suggestion_type": "SIMPLIFY_ROUTINE",
        "title": "Streamline Evening Skincare Regimen",
        "status": "pending",
        "what": "Streamline PM steps",
        "why": "Adherence optimization",
        "based_on": "Adherence data",
        "what_changes": "Reduce steps from 5 to 3",
        "what_happens_if_applied": "Creates Version 2",
        "created_at": datetime.now().isoformat(),
    }

    # Verify confirmation requirement
    try:
        apply_optimization_suggestion(user_id=user_id, suggestion_id=sugg_id, confirm=False)
        assert False, "Should fail without explicit user confirmation"
    except ValueError as e:
        assert "confirmation required" in str(e).lower()

    # Apply with explicit user confirmation
    apply_result = apply_optimization_suggestion(user_id=user_id, suggestion_id=sugg_id, confirm=True)
    assert apply_result["success"] is True
    assert apply_result["old_routine_id"] == v1_id
    v2_id = apply_result["new_routine_id"]
    assert v2_id != v1_id
    assert apply_result["new_version_number"] == 2

    # Verify that V1 routine still exists completely intact in database
    assert v1_id in USER_ROUTINES_DB, "V1 historical routine must NOT be deleted or overwritten"
    stored_v1 = USER_ROUTINES_DB[v1_id]
    assert stored_v1.get("version_number", 1) == 1

    # Verify that V2 routine has proper lineage pointers
    stored_v2 = USER_ROUTINES_DB[v2_id]
    assert stored_v2["parent_routine_id"] == v1_id
    assert stored_v2["version_number"] == 2
    assert stored_v2["created_from_optimization_id"] == sugg_id

    # Verify suggestion marked applied
    sugg = ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg_id]
    assert sugg["status"] == "applied"
    assert sugg["new_routine_id"] == v2_id

    print("  ✓ Routine versioning verified: V1 preserved, V2 generated with parent_routine_id and audit lineage.")


def test_suggestion_dismissal():
    print("[7/10] Testing Suggestion Dismissal...")
    user_id = "test_user_dismiss"
    routine = generate_routine(user_id=user_id, routine_type="balanced")

    sugg_id = f"opt_dismiss_{user_id}"
    ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg_id] = {
        "id": sugg_id,
        "user_id": user_id,
        "routine_id": routine["id"],
        "suggestion_type": "BUDGET_OPTIMIZATION",
        "title": "Cost-effective cleanser option",
        "status": "pending",
        "created_at": datetime.now().isoformat(),
    }

    dismiss_res = dismiss_optimization_suggestion(user_id=user_id, suggestion_id=sugg_id)
    assert dismiss_res["success"] is True
    assert dismiss_res["status"] == "dismissed"

    # Check suggestion state
    assert ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg_id]["status"] == "dismissed"

    # Check action logged
    user_actions = [a for a in ROUTINE_OPTIMIZATION_ACTIONS_DB if a["user_id"] == user_id]
    assert len(user_actions) >= 1
    assert user_actions[0]["action"] == "dismissed"

    print("  ✓ Suggestion dismissal properly updates status and appends audit action log.")


def test_action_undo_workflow():
    print("[8/10] Testing Action Undo Workflow (Reverting to V1)...")
    user_id = "test_user_undo"
    v1_routine = generate_routine(user_id=user_id, routine_type="balanced")
    v1_id = v1_routine["id"]

    # Create and apply a suggestion
    sugg_id = f"opt_undo_sugg_{user_id}"
    ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg_id] = {
        "id": sugg_id,
        "user_id": user_id,
        "routine_id": v1_id,
        "suggestion_type": "SIMPLIFY_ROUTINE",
        "title": "Simplify PM routine",
        "status": "pending",
        "created_at": datetime.now().isoformat(),
    }

    apply_res = apply_optimization_suggestion(user_id=user_id, suggestion_id=sugg_id, confirm=True)
    action_id = apply_res["action_id"]
    v2_id = apply_res["new_routine_id"]

    # Execute Undo
    undo_res = undo_optimization_action(user_id=user_id, action_id=action_id)
    assert undo_res["success"] is True
    assert undo_res["reverted_to_routine_id"] == v1_id
    assert "Version 1" in undo_res["message"]

    # Verify latest routine for user is now V1
    latest_routines = get_user_routines(user_id)
    assert latest_routines[0]["id"] == v1_id

    print("  ✓ Undo workflow successfully restores previous routine version (V1).")


def test_optimization_history():
    print("[9/10] Testing Optimization History Audit Log...")
    user_id = "test_user_history"
    routine = generate_routine(user_id=user_id)

    # Perform an apply and a dismiss
    sugg1_id = f"sugg_hist_1_{user_id}"
    sugg2_id = f"sugg_hist_2_{user_id}"

    ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg1_id] = {
        "id": sugg1_id,
        "user_id": user_id,
        "routine_id": routine["id"],
        "suggestion_type": "ADHERENCE_OPTIMIZATION",
        "title": "Evening Habit Alignment",
        "status": "pending",
        "created_at": datetime.now().isoformat(),
    }
    ROUTINE_OPTIMIZATION_SUGGESTIONS_DB[sugg2_id] = {
        "id": sugg2_id,
        "user_id": user_id,
        "routine_id": routine["id"],
        "suggestion_type": "BUDGET_OPTIMIZATION",
        "title": "Budget Alternative Cleanser",
        "status": "pending",
        "created_at": datetime.now().isoformat(),
    }

    apply_optimization_suggestion(user_id=user_id, suggestion_id=sugg1_id, confirm=True)
    dismiss_optimization_suggestion(user_id=user_id, suggestion_id=sugg2_id)

    history = get_optimization_history(user_id)
    assert len(history) >= 2
    actions = [h["action"] for h in history]
    assert "applied" in actions
    assert "dismissed" in actions

    print(f"  ✓ Optimization history audit log tracks all actions ({len(history)} entries recorded).")


def test_fastapi_endpoints_and_isolation():
    print("[10/10] Testing FastAPI REST Endpoints, Isolation & Non-Medical Safety...")
    user_a = "user_api_a"
    user_b = "user_api_b"

    # Setup routines for user_a and user_b
    generate_routine(user_id=user_a, routine_type="balanced")
    generate_routine(user_id=user_b, routine_type="focused")

    # 1. GET /api/v1/optimization/score
    res = client.get(f"/api/v1/optimization/score?user_id={user_a}")
    assert res.status_code == 200
    data = res.json()
    assert "optimization_opportunity_score" in data
    assert "disclaimer" in data
    assert "medical diagnosis" in data["disclaimer"].lower() or "dermatologist" in data["disclaimer"].lower()

    # 2. POST /api/v1/optimization/analyze
    res = client.post("/api/v1/optimization/analyze", json={"user_id": user_a, "force_refresh": True})
    assert res.status_code == 200
    data = res.json()
    assert "suggestions" in data
    assert "total_suggestions" in data

    # 3. GET /api/v1/optimization/suggestions
    res = client.get(f"/api/v1/optimization/suggestions?user_id={user_a}")
    assert res.status_code == 200
    suggs_a = res.json()
    assert "suggestions" in suggs_a

    # 4. User Isolation Security Test: User B cannot see User A's suggestions
    res_b = client.get(f"/api/v1/optimization/suggestions?user_id={user_b}")
    assert res_b.status_code == 200
    suggs_b = res_b.json()
    for s in suggs_b.get("suggestions", []):
        assert s["user_id"] == user_b, "User B must never receive User A's suggestions!"

    # 5. GET /api/v1/optimization/preferences
    res = client.get(f"/api/v1/optimization/preferences?user_id={user_a}")
    assert res.status_code == 200
    pref_data = res.json()
    assert "preferences" in pref_data
    assert pref_data["user_id"] == user_a

    # 6. GET /api/v1/optimization/history
    res = client.get(f"/api/v1/optimization/history?user_id={user_a}")
    assert res.status_code == 200
    hist_data = res.json()
    assert "history" in hist_data

    # 7. Apply endpoint test with user_id query parameter
    if suggs_a["suggestions"]:
        target_sugg_id = suggs_a["suggestions"][0]["id"]
        res_apply = client.post(
            f"/api/v1/optimization/suggestions/{target_sugg_id}/apply?user_id={user_a}",
            json={"confirm": True},
        )
        assert res_apply.status_code == 200
        apply_json = res_apply.json()
        assert apply_json["success"] is True
        assert apply_json["new_version_number"] >= 2

    print("  ✓ All Phase 10 REST endpoints, multi-user isolation, and non-medical disclaimers verified.")


def run_all_phase10_tests():
    print("=" * 70)
    print("SkinSense AI - Phase 10 Routine Optimization & Adaptive Personalization")
    print("=" * 70)

    test_data_sufficiency_evaluation()
    test_adherence_behavior_analysis()
    test_user_preference_learning()
    test_optimization_opportunity_score()
    test_suggestion_generation_engine()
    test_suggestion_apply_with_routine_versioning()
    test_suggestion_dismissal()
    test_action_undo_workflow()
    test_optimization_history()
    test_fastapi_endpoints_and_isolation()

    print("=" * 70)
    print("ALL PHASE 10 TESTS PASSED SUCCESSFULLY! (10/10)")
    print("=" * 70)


if __name__ == "__main__":
    run_all_phase10_tests()
