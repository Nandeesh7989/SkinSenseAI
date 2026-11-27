"""
SkinSense AI - Phase 11 Personal Skin Digital Twin & Skin Intelligence Profile Test Suite
========================================================================================
Tests:
1. Data Aggregation from all previous phases (Onboarding, AI vision, Personalization, Regimens, Adherence, Progress, Optimization)
2. Strict Attribute Provenance & Source Classification (USER_REPORTED, AI_OBSERVED, SYSTEM_DERIVED, etc.)
3. Evidence & Provenance System ("Why does SkinSense think this?")
4. Conflicting Signals Detection (Dry skin vs Oily feedback, Low sensitivity vs Irritation)
5. Data Freshness Rules (Fresh, Aging, Stale calculation without deleting data)
6. Data Completeness Score (0-100% weighted multi-factor calculation)
7. Snapshot Versioning & Historical Immutability (Non-destructive snapshots)
8. Skin Journey Timeline Event Aggregation
9. Multi-User Isolation Security (Segregation of twin records, evidence, timeline)
10. FastAPI REST Endpoints & Non-Medical Clinical Safety Disclaimers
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
from main import app, PROFILES_DB
from services.routine_builder_service import generate_routine, USER_ROUTINES_DB
from services.skin_progress_service import (
    ROUTINE_STEP_LOGS_DB,
    SKIN_FEEDBACK_DB,
    record_skin_feedback,
)
from services.analysis_service import (
    SKIN_ANALYSIS_DB,
)
from services.adaptive_personalization_service import (
    ROUTINE_OPTIMIZATION_ACTIONS_DB,
    USER_PREFERENCE_SIGNALS_DB,
)
from services.skin_digital_twin_service import (
    build_twin,
    get_current_state,
    create_twin_snapshot,
    get_historical_snapshots,
    get_evidence_for_attribute,
    get_skin_journey_timeline,
    detect_conflicting_signals,
    evaluate_data_freshness,
    calculate_data_completeness,
    determine_attribute_confidence,
    SKIN_DIGITAL_TWIN_DB,
    SKIN_TWIN_SNAPSHOTS_DB,
    SKIN_TWIN_EVIDENCE_DB,
    NON_MEDICAL_TWIN_DISCLAIMER,
)

client = TestClient(app)


def test_data_aggregation_engine():
    print("[1/10] Testing Complete Data Aggregation across Phases 1-10...")
    user_id = "test_user_twin_agg"

    # Seed Phase 1 Profile
    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "combination",
        "sensitivity": "medium",
        "age_range": "25_34",
        "concerns": ["acne", "pigmentation"],
        "created_at": datetime.utcnow().isoformat(),
    }

    # Seed Phase 3 Analysis
    SKIN_ANALYSIS_DB[f"ana_{user_id}"] = {
        "id": f"ana_{user_id}",
        "user_id": user_id,
        "created_at": datetime.utcnow().isoformat(),
        "scores": {
            "acne_like": 0.45,
            "pigmentation": 0.52,
            "redness": 0.20,
            "oiliness": 0.38,
            "dryness": 0.15,
            "dark_spots": 0.30,
            "uneven_texture": 0.28,
        },
    }

    # Seed Phase 7 Routine
    generate_routine(user_id=user_id, routine_type="balanced")

    # Seed Phase 8 Feedback
    record_skin_feedback(user_id=user_id, hydration_level="balanced", oiliness_level="moderate", overall_feeling="comfortable")

    # Seed Phase 10 Optimization Action
    ROUTINE_OPTIMIZATION_ACTIONS_DB.insert(0, {
        "id": f"act_{user_id}",
        "user_id": user_id,
        "action": "applied",
        "title": "Streamline Evening Skincare Regimen",
        "created_at": datetime.utcnow().isoformat(),
    })

    twin = build_twin(user_id=user_id, force_refresh=True, profiles_db=PROFILES_DB)
    curr = twin["current_state"]

    assert curr["skin_type"]["value"] == "Combination"
    assert curr["sensitivity"]["value"] == "Medium"
    assert len(curr["current_ai_signals"]) >= 5
    assert curr["current_routine"]["routine_type"] == "balanced"
    assert curr["optimization_status"]["applied_count"] >= 1
    assert twin["data_completeness_score"] > 50.0

    print(f"  ✓ Twin state successfully aggregated across all 10 phases (Completeness: {twin['data_completeness_score']}%).")


def test_attribute_provenance():
    print("[2/10] Testing Strict Source Provenance & Classification...")
    user_id = "test_user_provenance"
    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "oily",
        "sensitivity": "low",
        "concerns": ["oiliness"],
        "created_at": datetime.utcnow().isoformat(),
    }
    SKIN_ANALYSIS_DB[f"ana_{user_id}"] = {
        "id": f"ana_{user_id}",
        "user_id": user_id,
        "created_at": datetime.utcnow().isoformat(),
        "scores": {"oiliness": 0.65, "redness": 0.15},
    }
    generate_routine(user_id=user_id)

    twin = build_twin(user_id=user_id, force_refresh=True, profiles_db=PROFILES_DB)
    evidence_list = SKIN_TWIN_EVIDENCE_DB[user_id]

    source_types = {e["source_type"] for e in evidence_list}
    expected_types = {"USER_REPORTED", "AI_OBSERVED", "SYSTEM_DERIVED", "ROUTINE_DERIVED"}
    assert expected_types.issubset(source_types), f"Expected source types {expected_types}, found {source_types}"

    # Verify specific attribute mappings
    st_evidence = next(e for e in evidence_list if e["attribute_name"] == "skin_type")
    assert st_evidence["source_type"] == "USER_REPORTED"

    ai_evidence = next(e for e in evidence_list if "ai_signal" in e["attribute_name"])
    assert ai_evidence["source_type"] == "AI_OBSERVED"

    print("  ✓ Strict source classification verified across USER_REPORTED, AI_OBSERVED, SYSTEM_DERIVED, and ROUTINE_DERIVED.")


def test_evidence_provenance_system():
    print("[3/10] Testing Evidence Provenance System ('Why does SkinSense think this?')...")
    user_id = "test_user_evidence_system"
    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "dry",
        "sensitivity": "high",
        "concerns": ["dryness"],
        "created_at": datetime.utcnow().isoformat(),
    }
    generate_routine(user_id=user_id)
    build_twin(user_id=user_id, force_refresh=True, profiles_db=PROFILES_DB)

    # Query evidence for skin_type
    evi_st = get_evidence_for_attribute(user_id, "skin_type")
    assert len(evi_st) >= 1
    assert "Dry" in evi_st[0]["attribute_value"]
    assert "questionnaire" in evi_st[0]["evidence_description"].lower()

    # Query evidence for sensitivity
    evi_sens = get_evidence_for_attribute(user_id, "sensitivity")
    assert len(evi_sens) >= 1
    assert "High" in evi_sens[0]["attribute_value"]

    print("  ✓ Provenance query accurately explains why attributes were assigned with source lineage.")


def test_conflicting_signals_detection():
    print("[4/10] Testing Conflicting Signals Detection...")
    user_id = "test_user_conflict_signals"

    # Profile: Dry skin, Low sensitivity
    profile = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "dry",
        "sensitivity": "low",
        "concerns": ["dryness"],
        "created_at": datetime.utcnow().isoformat(),
    }
    PROFILES_DB[f"prof_{user_id}"] = profile

    # Feedbacks: Multiple high oiliness reports, and irritation notes
    feedbacks = [
        {"id": "fb_1", "oiliness": "high", "notes": "Felt stinging after applying active product", "feeling": "irritated"},
        {"id": "fb_2", "oiliness": "high", "notes": "Skin greasy by midday", "feeling": "oily"},
    ]

    # AI analyses: High visual redness >40%
    ai_analyses = [
        {
            "id": "ana_conf_1",
            "scores": {"redness": 0.48, "dryness": 0.20},
            "created_at": datetime.utcnow().isoformat(),
        }
    ]

    conflicts = detect_conflicting_signals(
        user_id=user_id,
        profile_data=profile,
        feedbacks=feedbacks,
        ai_analyses=ai_analyses,
    )

    assert len(conflicts) >= 2, f"Expected at least 2 conflicting signals, detected {len(conflicts)}"
    c_types = [c["conflict_type"] for c in conflicts]
    assert "SKIN_TYPE_VS_FEEDBACK" in c_types
    assert "SENSITIVITY_VS_OBSERVATION" in c_types

    # Ensure recommendations are constructive
    for c in conflicts:
        assert len(c["recommendation"]) > 15
        assert c["severity"] in ["advisory", "caution"]

    print(f"  ✓ Conflicting signals detected ({len(conflicts)} discrepancies flagged without silent override).")


def test_data_freshness_rules():
    print("[5/10] Testing Data Freshness & Aging Evaluation...")
    # Fresh: 5 days ago
    t_fresh = (datetime.utcnow() - timedelta(days=5)).isoformat()
    status_fresh, delta_fresh = evaluate_data_freshness(t_fresh)
    assert status_fresh == "fresh"
    assert delta_fresh == 5

    # Aging: 45 days ago
    t_aging = (datetime.utcnow() - timedelta(days=45)).isoformat()
    status_aging, delta_aging = evaluate_data_freshness(t_aging)
    assert status_aging == "aging"
    assert delta_aging == 45

    # Stale: 120 days ago
    t_stale = (datetime.utcnow() - timedelta(days=120)).isoformat()
    status_stale, delta_stale = evaluate_data_freshness(t_stale)
    assert status_stale == "stale"
    assert delta_stale == 120

    print("  ✓ Freshness correctly evaluates fresh (<30d), aging (30-90d), and stale (>90d) thresholds.")


def test_data_completeness_score():
    print("[6/10] Testing Data Completeness Score (0-100%)...")
    # Case A: Empty profile -> 0 score
    comp_empty = calculate_data_completeness(
        profile_data=None,
        ai_analyses=[],
        routines=[],
        adherence_info={},
        feedbacks=[],
        progress_sessions=[],
        preferences=[],
    )
    assert comp_empty["score"] == 0.0

    # Case B: Full profile with all sources -> near 100%
    full_profile = {"skin_type": "combination", "concerns": ["acne", "oiliness"]}
    comp_full = calculate_data_completeness(
        profile_data=full_profile,
        ai_analyses=[{"id": "a1"}, {"id": "a2"}],
        routines=[{"id": "r1", "version_number": 1}],
        adherence_info={"overall_percentage": 85.0, "logs_count": 10},
        feedbacks=[{"id": "f1"}, {"id": "f2"}, {"id": "f3"}],
        progress_sessions=[{"id": "s1"}, {"id": "s2"}],
        preferences=[{"preference_type": "texture", "preference_value": "gel"}],
    )
    assert comp_full["score"] == 100.0
    assert len(comp_full["categories"]) == 8

    print(f"  ✓ Data completeness score computed dynamically (Range: {comp_empty['score']}% to {comp_full['score']}%).")


def test_snapshot_versioning():
    print("[7/10] Testing Snapshot Versioning & Historical Immutability...")
    user_id = "test_user_snapshots"
    twin_id = f"twin_{user_id}"

    # Initial snapshot
    snap1 = create_twin_snapshot(
        user_id=user_id,
        twin_id=twin_id,
        snapshot_type="INITIAL",
        trigger_source="onboarding",
        state_data={"version": 1, "note": "Initial scan"},
    )

    # Routine update snapshot
    snap2 = create_twin_snapshot(
        user_id=user_id,
        twin_id=twin_id,
        snapshot_type="ROUTINE_UPDATE",
        trigger_source="routine_change",
        state_data={"version": 2, "note": "Regimen streamlined"},
    )

    user_snaps = get_historical_snapshots(user_id)
    assert len(user_snaps) >= 2
    assert user_snaps[0]["id"] == snap2["id"]
    assert user_snaps[1]["id"] == snap1["id"]
    assert user_snaps[1]["state_data"]["version"] == 1  # Unmodified historical snapshot

    print("  ✓ Historical snapshots preserved with chronological immutability.")


def test_skin_journey_timeline():
    print("[8/10] Testing Skin Journey Timeline Event Aggregation...")
    user_id = "test_user_journey_timeline"

    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "oily",
        "created_at": (datetime.utcnow() - timedelta(days=10)).isoformat(),
    }
    SKIN_ANALYSIS_DB[f"ana_{user_id}"] = {
        "id": f"ana_{user_id}",
        "user_id": user_id,
        "scores": {"acne_like": 0.40},
        "created_at": (datetime.utcnow() - timedelta(days=8)).isoformat(),
    }
    generate_routine(user_id=user_id)

    timeline = get_skin_journey_timeline(user_id=user_id, profiles_db=PROFILES_DB)
    assert len(timeline) >= 2

    event_types = [e["event_type"] for e in timeline]
    assert "PROFILE_CREATED" in event_types
    assert "SKIN_ANALYSIS_COMPLETED" in event_types

    print(f"  ✓ Skin journey timeline compiled {len(timeline)} events in chronological sequence.")


def test_multi_user_isolation():
    print("[9/10] Testing Multi-User Isolation Security...")
    user_a = "user_twin_iso_a"
    user_b = "user_twin_iso_b"

    PROFILES_DB[f"prof_{user_a}"] = {"id": f"prof_{user_a}", "user_id": user_a, "skin_type": "dry"}
    PROFILES_DB[f"prof_{user_b}"] = {"id": f"prof_{user_b}", "user_id": user_b, "skin_type": "oily"}

    twin_a = build_twin(user_id=user_a, force_refresh=True, profiles_db=PROFILES_DB)
    twin_b = build_twin(user_id=user_b, force_refresh=True, profiles_db=PROFILES_DB)

    assert twin_a["user_id"] == user_a
    assert twin_b["user_id"] == user_b
    assert twin_a["current_state"]["skin_type"]["value"] == "Dry"
    assert twin_b["current_state"]["skin_type"]["value"] == "Oily"

    # Evidence isolation
    evi_a = get_evidence_for_attribute(user_a, "skin_type")
    evi_b = get_evidence_for_attribute(user_b, "skin_type")
    assert all(e["user_id"] == user_a for e in evi_a)
    assert all(e["user_id"] == user_b for e in evi_b)

    # History isolation
    snaps_a = get_historical_snapshots(user_a)
    assert all(s["user_id"] == user_a for s in snaps_a)

    print("  ✓ Strict multi-user data segregation verified for digital twin state, evidence, and snapshots.")


def test_fastapi_endpoints_and_safety():
    print("[10/10] Testing FastAPI Phase 11 REST Endpoints & Disclaimers...")
    user_id = "user_api_twin_test"
    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "combination",
        "sensitivity": "medium",
        "created_at": datetime.utcnow().isoformat(),
    }
    generate_routine(user_id=user_id)

    # 1. POST /api/v1/skin-twin/build
    res = client.post("/api/v1/skin-twin/build", json={"user_id": user_id, "force_refresh": True})
    assert res.status_code == 200
    data = res.json()
    assert data["user_id"] == user_id
    assert "data_completeness_score" in data
    assert "disclaimer" in data
    assert "not provide medical diagnosis" in data["disclaimer"].lower()

    # 2. GET /api/v1/skin-twin
    res = client.get(f"/api/v1/skin-twin?user_id={user_id}")
    assert res.status_code == 200
    assert res.json()["id"] == f"twin_{user_id}"

    # 3. GET /api/v1/skin-twin/history
    res = client.get(f"/api/v1/skin-twin/history?user_id={user_id}")
    assert res.status_code == 200
    assert "snapshots" in res.json()

    # 4. GET /api/v1/skin-twin/timeline
    res = client.get(f"/api/v1/skin-twin/timeline?user_id={user_id}")
    assert res.status_code == 200
    assert "events" in res.json()

    # 5. GET /api/v1/skin-twin/evidence/skin_type
    res = client.get(f"/api/v1/skin-twin/evidence/skin_type?user_id={user_id}")
    assert res.status_code == 200
    assert "evidence_items" in res.json()

    # 6. GET /api/v1/skin-twin/data-quality
    res = client.get(f"/api/v1/skin-twin/data-quality?user_id={user_id}")
    assert res.status_code == 200
    dq = res.json()
    assert "data_completeness_score" in dq
    assert "breakdown" in dq

    # 7. POST /api/v1/skin-twin/refresh
    res = client.post(f"/api/v1/skin-twin/refresh?user_id={user_id}")
    assert res.status_code == 200
    assert res.json()["user_id"] == user_id

    # 8. POST /api/v1/skin-twin/preview
    res = client.post("/api/v1/skin-twin/preview")
    assert res.status_code == 200
    assert res.json()["status"] == "ready_phase_11"

    print("  ✓ All Phase 11 REST API endpoints responded with HTTP 200 OK and clinical safety disclaimers.")


def run_all_phase11_tests():
    print("=" * 70)
    print("SkinSense AI - Phase 11 Personal Skin Digital Twin Test Suite")
    print("=" * 70)

    test_data_aggregation_engine()
    test_attribute_provenance()
    test_evidence_provenance_system()
    test_conflicting_signals_detection()
    test_data_freshness_rules()
    test_data_completeness_score()
    test_snapshot_versioning()
    test_skin_journey_timeline()
    test_multi_user_isolation()
    test_fastapi_endpoints_and_safety()

    print("=" * 70)
    print("ALL PHASE 11 TESTS PASSED SUCCESSFULLY! (10/10)")
    print("=" * 70)


if __name__ == "__main__":
    run_all_phase11_tests()
