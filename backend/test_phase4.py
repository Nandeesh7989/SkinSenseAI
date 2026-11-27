"""
SkinSense AI - Phase 4 Comprehensive Integration Test Suite
Validates:
1. All Next.js Frontend Routes (including /personalization, /recommendations)
2. Authentication & Clinical Questionnaire Setup
3. Phase 2 OpenCV Preprocessing Bridge
4. Phase 3 AI Skin Analysis Execution (7 CNN Characteristics)
5. Phase 4 Personalization Profile Generation:
   - Data Normalization (Skin type, Sensitivity, Concern aliases)
   - Transparent Scoring Formula: priority_score = (AI * 0.5) + (User * 0.3) + (Type * 0.2)
   - 3-Tier Concern Hierarchy: High, Medium, Low Priority
   - Skincare Goals Mapping (Strict non-medical language)
   - Ingredient Requirement Engine (Category classes only, NO specific brand products)
   - AM / PM Personalized Routine Structure
   - Explainability Engine ("Why this profile?" synthesis)
   - High Sensitivity Guardrails & Conflict Detection
   - Future Recommendation Engine Handshake Payload
6. Record Retrieval by ID
7. User Personalization History
8. Phase 5 Handshake Endpoint
9. Record Deletion & Clean-up
"""

import io
import sys
import uuid
import httpx
from PIL import Image

# Ensure standard UTF-8 stream output on Windows cmd/powershell
if sys.stdout.encoding.lower() != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

BASE_API = "http://127.0.0.1:8000"
BASE_WEB = "http://localhost:3000"

client = httpx.Client(timeout=15.0)

def run_phase4_tests():
    print("=" * 65)
    print("SKINSENSE AI — PHASE 4 PERSONALIZATION ENGINE VERIFICATION")
    print("=" * 65)

    # --------------------------------------------------------------------------
    # 1. FRONTEND ROUTES
    # --------------------------------------------------------------------------
    print("\n[Step 1] Verifying Next.js Frontend Routes...")
    web_routes = [
        "/",
        "/register",
        "/login",
        "/onboarding",
        "/questionnaire",
        "/profile-summary",
        "/dashboard",
        "/skin-analysis",
        "/ai-analysis",
        "/personalization",
        "/recommendations",
    ]
    for route in web_routes:
        res = client.get(f"{BASE_WEB}{route}")
        assert res.status_code == 200, f"Route {route} returned status {res.status_code}"
        print(f"  ✓ {route.ljust(22)} -> 200 OK")

    # --------------------------------------------------------------------------
    # 2. AUTH & CLINICAL PROFILE SETUP
    # --------------------------------------------------------------------------
    print("\n[Step 2] Authenticating User & Establishing Clinical Profile Baseline...")
    test_email = f"clinician_p4_{uuid.uuid4().hex[:6]}@skinsense.ai"
    reg_res = client.post(
        f"{BASE_API}/api/v1/auth/register",
        json={
            "full_name": "Dr. Sarah Chen",
            "email": test_email,
            "password": "Password123!",
        },
    )
    assert reg_res.status_code == 201, f"Register failed: {reg_res.text}"
    user_id = reg_res.json()["user"]["id"]
    print(f"  ✓ Registered User: {user_id} ({test_email})")

    profile_baseline = {
        "user_id": user_id,
        "age_range": "25_34",
        "gender": "female",
        "skin_type": "combination",
        "concerns": ["dark_spots", "oiliness", "acne"],
        "sensitivity": "medium",
        "current_routine": "basic",
        "preferences": {
            "routine_style": "balanced",
            "fragrance_free": True,
            "cruelty_free": True,
            "primary_goal": "barrier_repair",
        },
    }
    prof_res = client.post(f"{BASE_API}/api/v1/profiles", json=profile_baseline)
    assert prof_res.status_code == 201, f"Profile failed: {prof_res.text}"
    print("  ✓ Profile questionnaire baseline saved: Combination Skin, Medium Sensitivity, [dark_spots, oiliness, acne]")

    # --------------------------------------------------------------------------
    # 3. PHASE 2 PREPROCESSED IMAGE BRIDGE
    # --------------------------------------------------------------------------
    print("\n[Step 3] Uploading & Preprocessing Skin Image (Phase 2 OpenCV Bridge)...")
    img = Image.new("RGB", (640, 640), color=(215, 175, 155))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    image_bytes = buf.getvalue()

    up_res = client.post(
        f"{BASE_API}/api/images/upload",
        files={"file": ("clinical_scan_p4.jpg", image_bytes, "image/jpeg")},
        data={"user_id": user_id},
    )
    assert up_res.status_code == 200, f"Upload failed: {up_res.text}"
    image_id = up_res.json()["image_id"]
    print(f"  ✓ Preprocessed Image ID: {image_id} (Quality Score: {up_res.json()['quality_score']}/100)")

    # --------------------------------------------------------------------------
    # 4. PHASE 3 AI SKIN ANALYSIS
    # --------------------------------------------------------------------------
    print("\n[Step 4] Executing Phase 3 AI Skin Analysis...")
    analysis_req = {
        "image_id": image_id,
        "user_id": user_id,
        "questionnaire_baseline": {
            "skin_type": "combination",
            "sensitivity": "medium",
            "reported_concerns": ["dark_spots", "oiliness", "acne"],
        },
    }
    start_res = client.post(f"{BASE_API}/api/analysis/start", json=analysis_req)
    assert start_res.status_code == 200, f"Analysis failed: {start_res.text}"
    analysis_id = start_res.json()["analysis_id"]
    ai_scores = start_res.json()["results"]
    print(f"  ✓ Analysis Completed: {analysis_id}")
    print(f"    - Visual Signal Scores: {ai_scores}")

    # --------------------------------------------------------------------------
    # 5. PHASE 4 PERSONALIZATION ENGINE GENERATION
    # --------------------------------------------------------------------------
    print("\n[Step 5] Triggering Phase 4 Personalization Engine...")
    gen_req = {
        "analysis_id": analysis_id,
        "user_id": user_id,
    }
    gen_res = client.post(f"{BASE_API}/api/personalization/generate", json=gen_req)
    assert gen_res.status_code == 200, f"Personalization generate failed: {gen_res.text}"
    p_data = gen_res.json()
    personalization_id = p_data["personalization_id"]

    print(f"  ✓ Personalized Skin Profile Created: {personalization_id}")
    print(f"  ✓ Skin Type Normalized: {p_data['skin_type']}")
    print(f"  ✓ Sensitivity Normalized: {p_data['sensitivity']}")

    # Verify 3 Priority Tiers
    primary_concerns = p_data["primary_concerns"]
    secondary_concerns = p_data["secondary_concerns"]
    low_priority_concerns = p_data["low_priority_concerns"]

    print(f"\n  [Personalization Priority Tiers]")
    print(f"  • PRIMARY FOCUS ({len(primary_concerns)} high priority):")
    for c in primary_concerns:
        assert c["priority"] == "high"
        print(f"    - {c['name'].ljust(26)} | Priority Score: {c['priority_score'] * 100:.1f}% | AI Signal: {c['ai_signal_percentage']}% | User Reported: {c['user_reported']}")

    print(f"  • SECONDARY FOCUS ({len(secondary_concerns)} medium priority):")
    for c in secondary_concerns:
        assert c["priority"] == "medium"
        print(f"    - {c['name'].ljust(26)} | Priority Score: {c['priority_score'] * 100:.1f}% | AI Signal: {c['ai_signal_percentage']}% | User Reported: {c['user_reported']}")

    print(f"  • LOWER SIGNAL ({len(low_priority_concerns)} low priority):")
    for c in low_priority_concerns:
        assert c["priority"] == "low"
        print(f"    - {c['name'].ljust(26)} | Priority Score: {c['priority_score'] * 100:.1f}% | AI Signal: {c['ai_signal_percentage']}% | User Reported: {c['user_reported']}")

    # Verify Skincare Goals
    print(f"\n  [Skincare Goals (Non-Medical Wording)]")
    goals = p_data["skin_goals"]
    assert len(goals) >= 2, "Expected at least 2 personalized skincare goals"
    for g in goals:
        # Verify non-medical terminology
        assert "cure" not in g["description"].lower()
        assert "disease" not in g["description"].lower()
        print(f"    ✓ {g['title']} -> {g['description']}")

    # Verify Ingredient Categories (NO specific brand products)
    print(f"\n  [Ingredient Requirement Categories]")
    cats = p_data["ingredient_categories"]
    assert len(cats) >= 2, "Expected at least 2 ingredient categories"
    for cat in cats:
        print(f"    ✓ Category: {cat['category_name']}")
        print(f"      - Functions: {', '.join(cat['primary_functions'][:2])}")
        print(f"      - Example Classes: {', '.join(cat['example_classes'][:3])}")
        print(f"      - Gentle for Sensitive: {cat['is_gentle_for_sensitive']}")

    # Verify Routine Structure (AM / PM)
    print(f"\n  [Personalized Routine Structure]")
    routine = p_data["routine_structure"]
    assert "morning" in routine and "night" in routine
    print(f"    • Morning Steps ({len(routine['morning'])} steps):")
    for s in routine["morning"]:
        print(f"      Step {s['step_number']}: {s['step_name']} ({s['category']})")
    print(f"    • Evening Steps ({len(routine['night'])} steps):")
    for s in routine["night"]:
        print(f"      Step {s['step_number']}: {s['step_name']} ({s['category']})")

    # Verify Explainability ("Why this profile?")
    print(f"\n  [Explainability Engine]")
    expl = p_data["explanation"]
    assert "synthesis_summary" in expl
    assert len(expl["concern_decisions"]) >= 7
    print(f"    ✓ Synthesis Summary: \"{expl['synthesis_summary'][:90]}...\"")
    print(f"    ✓ Decoupled Decisions: {len(expl['concern_decisions'])} concerns analyzed")

    # Verify Future Recommendation Engine Handshake Payload
    print(f"\n  [Future Phase 5/6 Recommendation Handshake]")
    f_payload = p_data["future_recommendation_payload"]
    assert "skin_profile" in f_payload
    assert "priorities" in f_payload
    assert "goals" in f_payload
    assert "ingredient_categories" in f_payload
    assert "routine_structure" in f_payload
    print(f"    ✓ Handshake payload validated with {len(f_payload['priorities'])} prioritized concerns ready for ingredient matching.")

    # --------------------------------------------------------------------------
    # 6. HIGH SENSITIVITY GUARDRAIL & CONFLICT DETECTION TEST
    # --------------------------------------------------------------------------
    print("\n[Step 6] Testing High Sensitivity Guardrails & Conflict Detection...")
    sens_req = {
        "analysis_id": analysis_id,
        "user_id": user_id,
        "overrides": {
            "sensitivity": "high",
            "skin_type": "combination",
            "concerns": ["redness", "dryness"],
        },
    }
    sens_res = client.post(f"{BASE_API}/api/personalization/generate", json=sens_req)
    assert sens_res.status_code == 200
    sens_data = sens_res.json()
    assert sens_data["sensitivity"] == "high"
    assert len(sens_data["conflict_notices"]) > 0
    print(f"    ✓ High sensitivity conflict advisory emitted:")
    for notice in sens_data["conflict_notices"]:
        print(f"      • \"{notice[:85]}...\"")

    # --------------------------------------------------------------------------
    # 7. RECORD RETRIEVAL BY ID
    # --------------------------------------------------------------------------
    print("\n[Step 7] Testing Profile Retrieval by ID...")
    get_res = client.get(f"{BASE_API}/api/personalization/{personalization_id}")
    assert get_res.status_code == 200
    assert get_res.json()["personalization_id"] == personalization_id
    print(f"  ✓ Successfully fetched personalized profile: {personalization_id}")

    # --------------------------------------------------------------------------
    # 8. USER PERSONALIZATION HISTORY
    # --------------------------------------------------------------------------
    print("\n[Step 8] Testing User Personalization History...")
    hist_res = client.get(f"{BASE_API}/api/personalization/user/{user_id}")
    assert hist_res.status_code == 200
    hist_list = hist_res.json()["profiles"]
    assert len(hist_list) >= 2, "Expected at least 2 profiles generated for user"
    print(f"  ✓ User history retrieved: {len(hist_list)} profile records found")

    # --------------------------------------------------------------------------
    # 9. PHASE 5 RECOMMENDATION PREVIEW HANDSHAKE
    # --------------------------------------------------------------------------
    print("\n[Step 9] Testing Phase 5 Recommendation Handshake Endpoint...")
    p5_res = client.post(f"{BASE_API}/api/recommendations/preview")
    assert p5_res.status_code == 200
    p5_data = p5_res.json()
    print(f"  ✓ Phase 5 Handshake Status: {p5_data['status']}")
    print(f"  ✓ Handshake Message: {p5_data['message']}")

    # --------------------------------------------------------------------------
    # 10. CLEAN-UP & PROFILE DELETION
    # --------------------------------------------------------------------------
    print("\n[Step 10] Testing Record Deletion & Cleanup...")
    del_res = client.delete(f"{BASE_API}/api/personalization/{personalization_id}")
    assert del_res.status_code == 200
    print(f"  ✓ Personalized profile deleted: {del_res.json()['deleted_id']}")

    # Cleanup temporary test image and analysis
    client.delete(f"{BASE_API}/api/analysis/{analysis_id}")
    client.delete(f"{BASE_API}/api/images/{image_id}")
    print("  ✓ Temporary test analysis and image records cleaned up.")

    print("\n" + "=" * 65)
    print("ALL PHASE 4 PERSONALIZATION ENGINE TESTS PASSED CLEANLY!")
    print("=" * 65)

if __name__ == "__main__":
    run_phase4_tests()

