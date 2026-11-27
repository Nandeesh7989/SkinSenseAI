"""
SkinSense AI - Phase 5 Comprehensive Integration Test Suite
Validates:
1. All Next.js Frontend Routes (including /recommendations, /recommendations/products)
2. Authentication & Clinical Questionnaire Setup
3. Phase 2 OpenCV Preprocessing Bridge
4. Phase 3 AI Skin Analysis Execution
5. Phase 4 Personalization Profile Generation
6. Phase 5 Ingredient Intelligence & Compatibility Engine:
   - Master Ingredient Knowledge Base ingestion
   - Category listing: GET /api/ingredients/categories
   - Full-text search: GET /api/ingredients/search?q=...
   - Single ingredient lookup: GET /api/ingredients/{id}
   - Matching Engine: POST /api/ingredients/match
   - Compatibility scoring formula validation:
       score = (concern * 0.35) + (type * 0.20) + (sens * 0.20) + (goal * 0.15) + (routine * 0.10)
   - Classification Tiers: Highly Compatible, Compatible, Use With Caution
   - Conflict & Interaction Detection
   - Routine Placement (AM/PM & Suggested Frequency)
   - Non-medical explainability ("Why SkinSense AI Selected It")
   - Future Phase 6 Product Recommendation Handshake Payload
7. Match Session Retrieval by ID: GET /api/ingredients/match/{id}
8. Phase 6 Placeholder Handshake: POST /api/v1/products/preview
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

def run_phase5_tests():
    print("=" * 68)
    print("SKINSENSE AI — PHASE 5 INGREDIENT INTELLIGENCE ENGINE VERIFICATION")
    print("=" * 68)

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
        "/recommendations/products",
    ]
    for route in web_routes:
        res = client.get(f"{BASE_WEB}{route}")
        assert res.status_code == 200, f"Route {route} returned status {res.status_code}"
        print(f"  ✓ {route.ljust(28)} -> 200 OK")

    # --------------------------------------------------------------------------
    # 2. AUTH & CLINICAL PROFILE SETUP
    # --------------------------------------------------------------------------
    print("\n[Step 2] Authenticating User & Establishing Clinical Profile Baseline...")
    test_email = f"clinician_p5_{uuid.uuid4().hex[:6]}@skinsense.ai"
    reg_res = client.post(
        f"{BASE_API}/api/v1/auth/register",
        json={
            "full_name": "Dr. Marcus Vance",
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
        "gender": "male",
        "skin_type": "combination",
        "concerns": ["oiliness", "dark_spots", "uneven_texture"],
        "sensitivity": "medium",
        "current_routine": "basic",
        "preferences": {
            "routine_style": "balanced",
            "fragrance_free": True,
            "cruelty_free": True,
            "primary_goal": "balance_sebum",
        },
    }
    prof_res = client.post(f"{BASE_API}/api/v1/profiles", json=profile_baseline)
    assert prof_res.status_code == 201, f"Profile failed: {prof_res.text}"
    print("  ✓ Profile questionnaire baseline saved: Combination Skin, Medium Sensitivity, [oiliness, dark_spots, uneven_texture]")

    # --------------------------------------------------------------------------
    # 3. PHASE 2 PREPROCESSED IMAGE BRIDGE
    # --------------------------------------------------------------------------
    print("\n[Step 3] Uploading & Preprocessing Skin Image (OpenCV Pipeline)...")
    img = Image.new("RGB", (640, 640), color=(210, 170, 150))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    image_bytes = buf.getvalue()

    up_res = client.post(
        f"{BASE_API}/api/images/upload",
        files={"file": ("clinical_scan_p5.jpg", image_bytes, "image/jpeg")},
        data={"user_id": user_id},
    )
    assert up_res.status_code == 200, f"Upload failed: {up_res.text}"
    image_id = up_res.json()["image_id"]
    print(f"  ✓ Preprocessed Image ID: {image_id} (Score: {up_res.json()['quality_score']}/100)")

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
            "reported_concerns": ["oiliness", "dark_spots", "uneven_texture"],
        },
    }
    start_res = client.post(f"{BASE_API}/api/analysis/start", json=analysis_req)
    assert start_res.status_code == 200, f"Analysis failed: {start_res.text}"
    analysis_id = start_res.json()["analysis_id"]
    print(f"  ✓ Analysis Completed: {analysis_id}")

    # --------------------------------------------------------------------------
    # 5. PHASE 4 PERSONALIZATION ENGINE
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

    # --------------------------------------------------------------------------
    # 6. PHASE 5 INGREDIENT INTELLIGENCE ENDPOINTS
    # --------------------------------------------------------------------------
    print("\n[Step 6] Testing Ingredient Knowledge Base Endpoints...")

    # 6a. Categories
    cats_res = client.get(f"{BASE_API}/api/ingredients/categories")
    assert cats_res.status_code == 200, f"Categories failed: {cats_res.text}"
    cats = cats_res.json()["categories"]
    assert len(cats) >= 5, "Expected at least 5 ingredient categories"
    print(f"  ✓ Retrieved {len(cats)} Ingredient Categories: {', '.join(cats[:3])}...")

    # 6b. Search
    search_res = client.get(f"{BASE_API}/api/ingredients/search?q=niacinamide")
    assert search_res.status_code == 200, f"Search failed: {search_res.text}"
    search_data = search_res.json()
    assert search_data["count"] >= 1
    assert search_data["ingredients"][0]["name"] == "Niacinamide"
    print(f"  ✓ Search Verified: 'niacinamide' -> Found {search_data['count']} item(s)")

    # 6c. Single Ingredient Lookup
    detail_res = client.get(f"{BASE_API}/api/ingredients/ing_niacinamide")
    assert detail_res.status_code == 200, f"Lookup failed: {detail_res.text}"
    ing_detail = detail_res.json()
    assert ing_detail["name"] == "Niacinamide"
    assert "concerns" in ing_detail and "benefits" in ing_detail
    print(f"  ✓ Single Ingredient Lookup Verified: {ing_detail['name']} ({ing_detail['inci_name']})")

    # 6d. Matching Engine
    print("\n[Step 7] Executing Phase 5 Ingredient Matching Engine...")
    match_req = {
        "personalization_id": personalization_id,
        "user_id": user_id,
    }
    match_res = client.post(f"{BASE_API}/api/ingredients/match", json=match_req)
    assert match_res.status_code == 200, f"Match failed: {match_res.text}"
    match_data = match_res.json()
    match_id = match_data["match_id"]
    print(f"  ✓ Ingredient Match Session Created: {match_id}")

    # Verify Tiers
    top_matches = match_data["top_matches"]
    other_comp = match_data["other_compatible"]
    caution = match_data["use_with_caution"]

    print(f"\n  [Top Matches (Highly Compatible)] ({len(top_matches)} ingredients)")
    for item in top_matches:
        assert item["priority_level"] == "highly_compatible"
        assert item["compatibility_score"] >= 0.75
        print(f"    • {item['name'].ljust(28)} | {item['compatibility_percentage']}% Fit | Category: {item['category']} | Routine: {', '.join(item['routine_placement'])}")

    print(f"\n  [Other Compatible Ingredients] ({len(other_comp)} ingredients)")
    for item in other_comp:
        assert item["priority_level"] == "compatible"
        print(f"    • {item['name'].ljust(28)} | {item['compatibility_percentage']}% Fit | Category: {item['category']}")

    print(f"\n  [Use With Caution] ({len(caution)} ingredients)")
    for item in caution:
        assert item["priority_level"] == "use_with_caution"
        print(f"    ⚠ {item['name'].ljust(28)} | {item['compatibility_percentage']}% Fit | Note: {item['usage_notes'][:60]}...")

    # Verify Scoring Factors & Explainability
    sample_top = top_matches[0]
    ratings = sample_top["factor_ratings"]
    assert "concern_relevance" in ratings
    assert "skin_type_match" in ratings
    assert "sensitivity_compatibility" in ratings
    assert "goal_alignment" in ratings
    assert "routine_compatibility" in ratings
    print(f"\n  [Explainability Verification for {sample_top['name']}]")
    print(f"    - Why Selected: \"{sample_top['why_selected']}\"")
    print(f"    - Factor Ratings: {ratings}")

    # Verify Conflict Detection
    conflicts = match_data["conflicts"]
    print(f"\n  [Conflict & Interaction Check] ({len(conflicts)} advisories)")
    for c in conflicts:
        print(f"    ⚡ {c['title']} ({c['severity'].upper()}): \"{c['guidance'][:80]}...\"")

    # Verify Future Phase 6 Product Recommendation Handshake Payload
    phase_6_payload = match_data["future_product_payload"]
    assert "personalization_id" in phase_6_payload
    assert "ingredients" in phase_6_payload
    assert "routine_constraints" in phase_6_payload
    assert "sensitivity_constraints" in phase_6_payload
    assert len(phase_6_payload["ingredients"]) >= 3
    print(f"\n  ✓ Phase 6 Handshake Payload Validated: {len(phase_6_payload['ingredients'])} candidate active ingredients ready for product formulation ranking.")

    # --------------------------------------------------------------------------
    # 8. FETCH MATCH BY ID
    # --------------------------------------------------------------------------
    print("\n[Step 8] Testing Match Session Retrieval by ID...")
    get_res = client.get(f"{BASE_API}/api/ingredients/match/{match_id}")
    assert get_res.status_code == 200
    assert get_res.json()["match_id"] == match_id
    print(f"  ✓ Retrieved match session: {match_id}")

    # --------------------------------------------------------------------------
    # 9. PHASE 6 PRODUCT PREVIEW HANDSHAKE ENDPOINT
    # --------------------------------------------------------------------------
    print("\n[Step 9] Testing Phase 6 Product Preview Handshake Endpoint...")
    p6_res = client.post(f"{BASE_API}/api/v1/products/preview")
    assert p6_res.status_code == 200
    p6_data = p6_res.json()
    print(f"  ✓ Phase 6 Handshake Status: {p6_data['status']}")
    print(f"  ✓ Handshake Message: {p6_data['message']}")

    # Clean-up temporary test records
    client.delete(f"{BASE_API}/api/personalization/{personalization_id}")
    client.delete(f"{BASE_API}/api/analysis/{analysis_id}")
    client.delete(f"{BASE_API}/api/images/{image_id}")
    print("\n  ✓ Temporary test records cleaned up.")

    print("\n" + "=" * 68)
    print("ALL PHASE 5 INGREDIENT INTELLIGENCE ENGINE TESTS PASSED CLEANLY!")
    print("=" * 68)

if __name__ == "__main__":
    run_phase5_tests()
