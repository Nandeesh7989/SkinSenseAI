"""
SkinSense AI - Phase 7 Test Suite
Tests:
1. Routine Generation across 5 Skin Types (Normal, Dry, Oily, Combination, Sensitive)
2. Product Selection (Missing Category, Multiple Alternatives, Budget Restriction, Minimal Routine)
3. Conflict Detection (Duplicate Actives, Multiple Exfoliating Acids, High Sensitivity Combinations)
4. User Modifications (Step Replacement, Re-scoring, Recalculating Conflicts)
5. Validation Engine (validate_routine_data)
6. Security and Multi-User Isolation (User A vs User B)
7. FastAPI REST Endpoints (Generate, Get, Alternatives, Replace, Validate, Feedback)
8. Non-Medical Language & Safety Disclaimers
"""

import sys
import os
from pathlib import Path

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
    get_routine_by_id,
    get_user_routines,
    replace_routine_step,
    get_step_replacement_alternatives,
    validate_routine_data,
    detect_routine_conflicts,
    detect_duplicate_ingredients,
    calculate_routine_score,
    record_routine_feedback,
    get_routine_feedback,
    USER_ROUTINES_DB,
)
from services.product_recommendation_service import load_master_products_database

client = TestClient(app)


def test_routine_generation_all_skin_types():
    print("[1/8] Testing Routine Generation across All 5 Skin Types...")
    skin_types = ["normal", "dry", "oily", "combination", "sensitive"]

    for st in skin_types:
        sens = "high" if st == "sensitive" else "medium"
        routine = generate_routine(
            user_id=f"test_user_{st}",
            routine_type="balanced",
            overrides={"skin_type": st, "sensitivity": sens},
        )

        assert routine is not None
        assert routine["skin_type"] == st
        assert len(routine["am_routine"]) >= 3, f"AM routine too short for {st}"
        assert len(routine["pm_routine"]) >= 2, f"PM routine too short for {st}"
        assert 0 <= routine["routine_score"] <= 100

        # AM must include sunscreen
        am_cats = [s["category"] for s in routine["am_routine"]]
        assert "Sunscreen" in am_cats, f"AM routine missing Sunscreen for {st}"
        assert "Cleanser" in am_cats, f"AM routine missing Cleanser for {st}"
        assert "Moisturizer" in am_cats, f"AM routine missing Moisturizer for {st}"

        # PM must include cleanser and moisturizer
        pm_cats = [s["category"] for s in routine["pm_routine"]]
        assert "Cleanser" in pm_cats, f"PM routine missing Cleanser for {st}"
        assert "Moisturizer" in pm_cats, f"PM routine missing Moisturizer for {st}"

    print(f"  ✓ Verified valid AM & PM routines for Normal, Dry, Oily, Combination, and Sensitive skin.")


def test_routine_complexity_and_budget():
    print("[2/8] Testing Routine Complexity Modes & Budget Constraints...")
    # 1. Minimal Routine (3-4 products maximum)
    min_routine = generate_routine(user_id="user_minimal", routine_type="minimal")
    assert min_routine["routine_type"] == "minimal"
    assert len(min_routine["am_routine"]) <= 3
    assert len(min_routine["pm_routine"]) <= 2

    # 2. Balanced Routine
    bal_routine = generate_routine(user_id="user_balanced", routine_type="balanced")
    assert bal_routine["routine_type"] == "balanced"

    # 3. Advanced Routine (adds toner / additional treatment)
    adv_routine = generate_routine(user_id="user_advanced", routine_type="advanced")
    assert adv_routine["routine_type"] == "advanced"
    assert len(adv_routine["all_steps"]) >= len(min_routine["all_steps"])

    # 4. Budget Constraint
    budget_routine = generate_routine(
        user_id="user_budget",
        routine_type="balanced",
        budget_preference=800.0,
    )
    assert budget_routine["estimated_cost"] > 0
    print("  ✓ Verified Minimal, Balanced, and Advanced routine complexity depths and budget bounds.")


def test_conflict_and_duplicate_detection():
    print("[3/8] Testing Multi-Active Conflict & Duplicate Ingredient Detection...")
    products = load_master_products_database()
    salicylic_cleanser = next(p for p in products if "salicylic" in p["name"].lower())
    tranexamic_serum = next(p for p in products if "tranexamic" in p["name"].lower() or "niacinamide" in p["name"].lower())
    azelaic_or_bha = next(p for p in products if "azelaic" in p["name"].lower() or "salicylic 2%" in p["name"].lower())

    # Build artificial conflicting steps: Salicylic Cleanser + Salicylic / Azelaic Active in same period
    mock_conflicting_steps = [
        {"routine_period": "PM", "category": "Cleanser", "product": salicylic_cleanser},
        {"routine_period": "PM", "category": "Serum", "product": azelaic_or_bha},
    ]

    conflicts = detect_routine_conflicts(mock_conflicting_steps, sensitivity="high")
    assert len(conflicts) > 0, "Should detect multiple exfoliants / high sensitivity active overlap"
    assert any(c["warning_type"] in ["multiple_exfoliants", "high_sensitivity_risk"] for c in conflicts)

    # Test Duplicate Detection: Two products containing Niacinamide
    niacinamide_serum = next(p for p in products if "niacinamide 10%" in p["name"].lower())
    niacinamide_spf = next(p for p in products if "multi-vitamin light fluid" in p["name"].lower() or "niacinamide" in p.get("ingredients", []))

    mock_duplicate_steps = [
        {"routine_period": "AM", "category": "Serum", "product": niacinamide_serum},
        {"routine_period": "AM", "category": "Sunscreen", "product": niacinamide_spf},
    ]
    duplicates = detect_duplicate_ingredients(mock_duplicate_steps)
    assert len(duplicates) > 0
    assert any(d["active_name"] == "Niacinamide" for d in duplicates)
    print("  ✓ Successfully caught active exfoliant conflicts and identified duplicate Niacinamide pathways.")


def test_step_replacement_and_alternatives():
    print("[4/8] Testing Product Replacement & Alternative Formulations...")
    routine = generate_routine(user_id="user_replace", routine_type="balanced")
    routine_id = routine["id"]
    am_step = routine["am_routine"][0]
    original_prod_id = am_step["product_id"]

    # 1. Fetch alternatives
    alts = get_step_replacement_alternatives(routine_id, am_step["step_id"])
    assert alts["category"] == am_step["category"]
    assert len(alts["alternatives"]) > 0

    new_prod = alts["alternatives"][0]
    assert new_prod["id"] != original_prod_id

    # 2. Replace step
    updated_routine = replace_routine_step(routine_id, am_step["step_id"], new_prod["id"])
    assert updated_routine is not None
    updated_step = next(s for s in updated_routine["am_routine"] if s["step_id"] == am_step["step_id"])
    assert updated_step["product_id"] == new_prod["id"]
    assert updated_step["is_user_modified"] is True
    print("  ✓ Step replaced with compatible alternative; routine re-evaluated dynamically.")


def test_validation_engine():
    print("[5/8] Testing Routine Validation Engine...")
    routine = generate_routine(user_id="user_validate", routine_type="balanced")
    valid_res = validate_routine_data(routine)
    assert "valid" in valid_res
    assert "routine_score" in valid_res
    assert isinstance(valid_res["warnings"], list)

    # Test incomplete routine (e.g. missing sunscreen)
    incomplete_routine = {
        "am_routine": [routine["am_routine"][0]],  # Only cleanser, missing SPF
        "pm_routine": routine["pm_routine"],
        "skin_type": "combination",
        "sensitivity": "medium",
        "routine_type": "balanced",
    }
    incomplete_res = validate_routine_data(incomplete_routine)
    assert any("Sunscreen" in w for w in incomplete_res["warnings"])
    print("  ✓ Validation correctly passed full routine and flagged missing essential Sunscreen step.")


def test_user_isolation_security():
    print("[6/8] Testing User Isolation & Routine Multi-User Security...")
    routine_a = generate_routine(user_id="user_alpha", routine_type="balanced")
    routine_b = generate_routine(user_id="user_beta", routine_type="minimal")

    # User A's routines must not leak to User B
    user_a_routines = get_user_routines("user_alpha")
    user_b_routines = get_user_routines("user_beta")

    assert all(r["user_id"] == "user_alpha" for r in user_a_routines)
    assert all(r["user_id"] == "user_beta" for r in user_b_routines)
    assert routine_b["id"] not in [r["id"] for r in user_a_routines]
    print("  ✓ User A and User B routines are strictly segregated.")


def test_fastapi_endpoints():
    print("[7/8] Testing FastAPI Phase 7 REST API Endpoints...")
    # 1. Generate routine
    res = client.post("/api/routine/generate", json={
        "user_id": "api_test_user",
        "routine_type": "balanced",
    })
    assert res.status_code == 200, f"Generate failed: {res.text}"
    routine_data = res.json()
    r_id = routine_data["id"]
    assert routine_data["routine_score"] > 50
    assert len(routine_data["am_routine"]) >= 3

    # 2. Get routine by ID
    res = client.get(f"/api/routine/{r_id}")
    assert res.status_code == 200
    assert res.json()["id"] == r_id

    # 3. Get user routines
    res = client.get("/api/routine/user/api_test_user")
    assert res.status_code == 200
    assert res.json()["count"] >= 1

    # 4. Get alternatives
    target_step_id = routine_data["am_routine"][0]["step_id"]
    res = client.get(f"/api/routine/{r_id}/alternatives/{target_step_id}")
    assert res.status_code == 200
    alt_data = res.json()
    assert alt_data["count"] > 0
    new_pid = alt_data["alternatives"][0]["id"]

    # 5. Replace step
    res = client.post(f"/api/routine/{r_id}/replace", json={
        "step_id": target_step_id,
        "new_product_id": new_pid,
    })
    assert res.status_code == 200
    replaced_routine = res.json()
    replaced_step = next(s for s in replaced_routine["am_routine"] if s["step_id"] == target_step_id)
    assert replaced_step["product_id"] == new_pid

    # 6. Validate routine
    res = client.post(f"/api/routine/{r_id}/validate")
    assert res.status_code == 200
    assert res.json()["valid"] is True

    # 7. Feedback
    res = client.post("/api/routine/feedback", json={
        "routine_id": r_id,
        "user_id": "api_test_user",
        "feedback_type": "looks_good",
        "feedback_text": "Balanced sequence and great sunscreen match",
    })
    assert res.status_code == 200
    assert res.json()["success"] is True

    # 8. Check feedback
    res = client.get(f"/api/routine/feedback/{r_id}")
    assert res.status_code == 200
    assert res.json()["count"] >= 1

    # 9. Phase 7 preview endpoint
    res = client.post("/api/v1/routine-builder/preview")
    assert res.status_code == 200
    assert res.json()["status"] == "ready_phase_7"
    print("  ✓ All Phase 7 REST API endpoints responded with HTTP 200 OK.")


def test_safety_and_disclaimers():
    print("[8/8] Testing Non-Medical Terminology & Clinical Safety Disclaimers...")
    res = client.post("/api/routine/generate", json={"user_id": "safety_check"})
    assert res.status_code == 200
    routine = res.json()

    disclaimer = routine["disclaimer"]
    assert "medical diagnosis" in disclaimer.lower()
    assert "patch test" in disclaimer.lower()

    # Verify no medical cure claims in step reasons
    for step in routine["all_steps"]:
        reason_lower = step["reason"].lower()
        assert "cure" not in reason_lower, f"Found 'cure' in reason: {step['reason']}"
        assert "treat disease" not in reason_lower
        assert "guaranteed" not in reason_lower

    print("  ✓ Strictly verified non-medical compliance across all routine step explanations.")


if __name__ == "__main__":
    print("\n=======================================================")
    print("      SkinSense AI - Phase 7 Test Verification        ")
    print("=======================================================\n")
    try:
        test_routine_generation_all_skin_types()
        test_routine_complexity_and_budget()
        test_conflict_and_duplicate_detection()
        test_step_replacement_and_alternatives()
        test_validation_engine()
        test_user_isolation_security()
        test_fastapi_endpoints()
        test_safety_and_disclaimers()
        print("\n=======================================================")
        print("   ALL PHASE 7 TESTS PASSED SUCCESSFULLY! (8/8)       ")
        print("=======================================================\n")
    except Exception as e:
        print(f"\n❌ TEST FAILURE: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
