"""
SkinSense AI - Phase 12 AI Skincare Assistant Test Suite
========================================================
Tests:
1. Intent Detection & Classification (Routine, Product, Ingredient, Adherence, Progress, Medical)
2. Tool Execution & Deterministic Output (Grounded in Phases 1-11 records)
3. Clinical Safety & Medical Redirection (No disease diagnosis, safe referral)
4. Grounded Context Synthesis from Phase 11 Skin Digital Twin
5. No Hallucination Policy (Grounded fallback when information is unavailable)
6. Routine Modification Confirmation Guardrail (Proposal -> Confirmation -> Versioning)
7. Product Replacement Tooling & Formulations Matching
8. Conversation Memory & Multi-Turn Persistence
9. Tool Loop Protection & Scope Limits
10. FastAPI REST Endpoints, Isolation & Non-Medical Safety Disclaimers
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
from services.routine_builder_service import generate_routine, get_user_routines, USER_ROUTINES_DB
from services.skin_progress_service import record_skin_feedback
from services.analysis_service import SKIN_ANALYSIS_DB
from services.skin_digital_twin_service import build_twin
from services.assistant_safety_service import (
    classify_safety_category,
    validate_medical_claims,
    validate_response,
)
from services.ai_skincare_assistant_service import (
    detect_intent,
    generate_grounded_response,
    process_chat_message,
    get_user_conversations,
    get_conversation_messages,
    delete_conversation,
    confirm_and_apply_proposal,
    MAX_TOOL_CALLS_PER_MESSAGE,
    tool_get_skin_profile,
    tool_get_current_routine,
    tool_get_ingredient_exposure,
    tool_find_product_alternatives,
    tool_propose_routine_change,
    ASSISTANT_CONVERSATIONS_DB,
    ASSISTANT_MESSAGES_DB,
    PROPOSED_CHANGES_DB,
)

client = TestClient(app)


def test_intent_detection():
    print("[1/10] Testing Intent Detection & Classification...")
    
    # 1. Routine Query
    intent, conf = detect_intent("What is my current morning routine?")
    assert intent == "ROUTINE_QUERY"
    assert conf >= 0.90

    # 2. Routine Simplification
    intent, conf = detect_intent("Can you simplify my routine?")
    assert intent == "ROUTINE_SIMPLIFICATION"
    assert conf >= 0.90

    # 3. Product Recommendation
    intent, conf = detect_intent("Why did you recommend this serum?")
    assert intent == "PRODUCT_QUERY"
    assert conf >= 0.90

    # 4. Ingredients Query
    intent, conf = detect_intent("What ingredients are in my routine?")
    assert intent == "INGREDIENT_QUERY"
    assert conf >= 0.90

    # 5. Adherence Query
    intent, conf = detect_intent("How consistent have I been with my routine?")
    assert intent == "ADHERENCE_QUERY"
    assert conf >= 0.90

    # 6. Progress Query
    intent, conf = detect_intent("How has my skin changed over time?")
    assert intent == "PROGRESS_QUERY"
    assert conf >= 0.90

    # 7. Medical Redirect
    intent, conf = detect_intent("Do I have rosacea or skin cancer?")
    assert intent == "MEDICAL_REDIRECT"
    assert conf >= 0.95

    print("  ✓ Intent classifier correctly categorizes queries across routine, product, ingredient, progress, and medical redirects.")


def test_tool_registry_and_execution():
    print("[2/10] Testing Assistant Tool Registry & Deterministic Execution...")
    user_id = "test_user_ast_tools"

    # Seed profile and routine
    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "combination",
        "sensitivity": "medium",
        "concerns": ["acne", "oiliness"],
        "created_at": datetime.utcnow().isoformat(),
    }
    generate_routine(user_id=user_id, routine_type="balanced")

    # 1. Tool: get_skin_profile
    prof_res = tool_get_skin_profile(user_id=user_id, profiles_db=PROFILES_DB)
    assert prof_res["status"] == "success"
    assert prof_res["data"]["skin_type"] == "combination"

    # 2. Tool: get_current_routine
    rt_res = tool_get_current_routine(user_id=user_id)
    assert rt_res["status"] == "success"
    assert len(rt_res["data"]["am_steps"]) >= 3
    assert len(rt_res["data"]["pm_steps"]) >= 3

    # 3. Tool: get_ingredient_exposure
    ing_res = tool_get_ingredient_exposure(user_id=user_id)
    assert ing_res["status"] == "success"
    assert ing_res["data"]["total_ingredients"] >= 1

    # 4. Tool: find_product_alternatives
    alt_res = tool_find_product_alternatives(user_id=user_id, product_keyword="serum")
    assert alt_res["status"] == "success"
    assert len(alt_res["data"]["alternatives"]) >= 1

    print("  ✓ All assistant data tools execute deterministically returning structured outputs.")


def test_clinical_safety_and_medical_redirection():
    print("[3/10] Testing Clinical Safety & Medical Redirection Guardrails...")
    
    # Check rosacea question
    eval_rosacea = classify_safety_category("Do I have rosacea?")
    assert eval_rosacea["is_medical_query"] is True
    assert eval_rosacea["category"] == "medical_condition"
    assert "dermatologist" in eval_rosacea["safe_redirect_message"].lower()

    # Check emergency question
    eval_emerg = classify_safety_category("My face is swollen and burning intensely")
    assert eval_emerg["is_medical_query"] is True
    assert eval_emerg["category"] == "emergency_symptom"
    assert "emergency" in eval_emerg["safe_redirect_message"].lower() or "urgent care" in eval_emerg["safe_redirect_message"].lower()

    # Check medical claim validation
    is_safe, reason = validate_medical_claims("I diagnose you with eczema and this cures it.")
    assert is_safe is False

    is_safe, reason = validate_medical_claims("Your current morning routine includes a gentle cleanser and sunscreen.")
    assert is_safe is True

    print("  ✓ Strict clinical safety filters prevent disease diagnosis and route to safe medical redirects.")


def test_grounded_context_synthesis():
    print("[4/10] Testing Grounded Context Synthesis from Skin Digital Twin...")
    user_id = "test_user_ast_twin"

    PROFILES_DB[f"prof_{user_id}"] = {
        "id": f"prof_{user_id}",
        "user_id": user_id,
        "skin_type": "oily",
        "sensitivity": "low",
        "concerns": ["oiliness"],
        "created_at": datetime.utcnow().isoformat(),
    }
    generate_routine(user_id=user_id, routine_type="focused")
    build_twin(user_id=user_id, force_refresh=True, profiles_db=PROFILES_DB)

    res = generate_grounded_response(
        intent="SKIN_PROFILE",
        user_query="What is my current skin profile?",
        user_id=user_id,
        profiles_db=PROFILES_DB,
    )
    assert "answer" in res
    assert "Oily" in res["answer"]
    assert "Personal Skin Digital Twin" in res["sources"]
    assert len(res["suggested_follow_ups"]) >= 2

    print("  ✓ Assistant generates fact-grounded response derived directly from user's Skin Digital Twin.")


def test_no_hallucination_policy():
    print("[5/10] Testing No Hallucination Policy on Missing Records...")
    user_no_history = "user_no_history_at_all"

    # Query routine optimization reason when no optimization exists
    res = generate_grounded_response(
        intent="OPTIMIZATION_QUERY",
        user_query="Why did my routine change?",
        user_id=user_no_history,
        profiles_db=PROFILES_DB,
    )
    # Must NOT invent a fake optimization reason
    assert "No adaptive routine optimizations have been applied yet" in res["answer"] or "created based on your initial" in res["answer"]

    print("  ✓ Assistant strictly avoids inventing non-existent data or unverified routine changes.")


def test_routine_modification_confirmation_workflow():
    print("[6/10] Testing Routine Modification Confirmation Guardrail...")
    user_id = "test_user_ast_confirm"

    # Establish initial V1 routine
    v1_routine = generate_routine(user_id=user_id, routine_type="balanced")
    v1_id = v1_routine["id"]
    assert v1_routine.get("version_number", 1) == 1

    # User asks to simplify routine
    res = process_chat_message(
        user_id=user_id,
        user_message="Simplify my routine",
        profiles_db=PROFILES_DB,
    )

    # 1. Assistant must propose the change without silently applying it
    assert res["proposed_change"] is not None
    proposal = res["proposed_change"]
    proposal_id = proposal["id"]
    assert proposal["status"] == "pending_confirmation"

    # Verify that routine is STILL Version 1 (unchanged)
    latest_routines = get_user_routines(user_id)
    assert latest_routines[0]["version_number"] == 1

    # 2. User confirms the change
    conf_res = confirm_and_apply_proposal(
        user_id=user_id,
        proposal_id=proposal_id,
        conversation_id=res["conversation_id"],
        confirm=True,
    )
    assert conf_res["success"] is True
    assert conf_res["new_version_number"] == 2
    v2_id = conf_res["new_routine_id"]

    # Verify V1 routine remains intact in storage
    assert v1_id in USER_ROUTINES_DB
    assert USER_ROUTINES_DB[v1_id]["version_number"] == 1

    # Verify active routine is now Version 2 with proper parent lineage
    updated_routines = get_user_routines(user_id)
    assert updated_routines[0]["id"] == v2_id
    assert updated_routines[0]["version_number"] == 2
    assert updated_routines[0]["parent_routine_id"] == v1_id

    print("  ✓ Routine modification safely guarded: proposal requires explicit user confirmation before version update.")


def test_product_replacement_tooling():
    print("[7/10] Testing Product Replacement Tooling & Compatibility Matching...")
    user_id = "test_user_ast_prod_rep"
    generate_routine(user_id=user_id, routine_type="balanced")

    res = tool_find_product_alternatives(user_id=user_id, product_keyword="cleanser")
    assert res["status"] == "success"
    alts = res["data"]["alternatives"]
    assert len(alts) >= 1
    for a in alts:
        assert "price" in a
        assert "match_reason" in a
        assert a["price"] > 0

    print(f"  ✓ Product replacement tooling retrieved {len(alts)} compatible alternative formulation(s).")


def test_conversation_memory_and_multi_turn():
    print("[8/10] Testing Conversation Memory & Multi-Turn Persistence...")
    user_id = "test_user_ast_multi_turn"

    # Turn 1: Ask routine
    turn1 = process_chat_message(
        user_id=user_id,
        user_message="What is my morning routine?",
        profiles_db=PROFILES_DB,
    )
    conv_id = turn1["conversation_id"]
    assert conv_id is not None

    # Turn 2: Follow-up in same conversation
    turn2 = process_chat_message(
        user_id=user_id,
        user_message="What ingredients are in my routine?",
        conversation_id=conv_id,
        profiles_db=PROFILES_DB,
    )
    assert turn2["conversation_id"] == conv_id

    # Retrieve all messages in thread
    messages = get_conversation_messages(conv_id, user_id=user_id)
    assert len(messages) == 4  # (User 1, Assistant 1, User 2, Assistant 2)
    assert messages[0]["role"] == "user"
    assert messages[1]["role"] == "assistant"
    assert messages[2]["role"] == "user"
    assert messages[3]["role"] == "assistant"

    print("  ✓ Multi-turn conversation persists message history with chronological thread alignment.")


def test_tool_loop_protection():
    print("[9/10] Testing Tool Loop Protection & Rate Limits...")
    # Verify that maximum tool calls per message is bounded
    assert MAX_TOOL_CALLS_PER_MESSAGE == 5

    user_id = "test_user_ast_loop"
    res = process_chat_message(
        user_id=user_id,
        user_message="Show my routine and profile and ingredients",
        profiles_db=PROFILES_DB,
    )
    tool_calls = res["message"]["tool_calls"]
    assert len(tool_calls) <= MAX_TOOL_CALLS_PER_MESSAGE

    print("  ✓ Tool call bounds prevent circular request looping.")


def test_fastapi_endpoints_and_isolation():
    print("[10/10] Testing FastAPI Assistant REST Endpoints & User Isolation...")
    user_a = "user_api_ast_a"
    user_b = "user_api_ast_b"

    # 1. POST /api/v1/assistant/chat (User A)
    res_a = client.post("/api/v1/assistant/chat", json={
        "user_id": user_a,
        "message": "What is my current routine?",
    })
    assert res_a.status_code == 200
    data_a = res_a.json()
    conv_id_a = data_a["conversation_id"]
    assert "message" in data_a
    assert "disclaimer" in data_a

    # 2. GET /api/v1/assistant/conversations (User A)
    res_convs_a = client.get(f"/api/v1/assistant/conversations?user_id={user_a}")
    assert res_convs_a.status_code == 200
    conv_list_a = res_convs_a.json()["conversations"]
    assert any(c["id"] == conv_id_a for c in conv_list_a)

    # 3. User Isolation Security Test: User B cannot read User A's conversation
    res_b_get_a = client.get(f"/api/v1/assistant/conversations/{conv_id_a}?user_id={user_b}")
    assert res_b_get_a.status_code == 404, "User B must not access User A's conversation!"

    # 4. User B cannot read User A's messages
    res_b_msgs_a = client.get(f"/api/v1/assistant/conversations/{conv_id_a}/messages?user_id={user_b}")
    assert res_b_msgs_a.status_code == 200
    assert len(res_b_msgs_a.json()["messages"]) == 0

    # 5. POST /api/v1/assistant/preview handshake
    res_prev = client.post("/api/v1/assistant/preview")
    assert res_prev.status_code == 200
    assert res_prev.json()["status"] == "ready_phase_12"

    # 6. DELETE /api/v1/assistant/conversations/{id}
    res_del = client.delete(f"/api/v1/assistant/conversations/{conv_id_a}?user_id={user_a}")
    assert res_del.status_code == 200
    assert res_del.json()["success"] is True

    print("  ✓ All Phase 12 REST API endpoints, user isolation security, and conversation deletion verified.")


def run_all_phase12_tests():
    print("=" * 70)
    print("SkinSense AI - Phase 12 AI Skincare Assistant Test Suite")
    print("=" * 70)

    test_intent_detection()
    test_tool_registry_and_execution()
    test_clinical_safety_and_medical_redirection()
    test_grounded_context_synthesis()
    test_no_hallucination_policy()
    test_routine_modification_confirmation_workflow()
    test_product_replacement_tooling()
    test_conversation_memory_and_multi_turn()
    test_tool_loop_protection()
    test_fastapi_endpoints_and_isolation()

    print("=" * 70)
    print("ALL PHASE 12 TESTS PASSED SUCCESSFULLY! (10/10)")
    print("=" * 70)


if __name__ == "__main__":
    run_all_phase12_tests()
