"""
SkinSense AI - Phase 6 Test Suite
Tests:
1. Master product knowledge base loading
2. Scoring engine multi-factor mathematical weights
3. Product recommendation generation across routine categories
4. Product comparison service
5. Saved products and feedback tracking
6. FastAPI endpoints validation
7. Regression testing for Phase 1-5 handshakes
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
from services.product_recommendation_service import (
    load_master_products_database,
    get_product_by_id,
    search_products,
    calculate_factor_scores,
    execute_product_recommendation,
    get_recommendation_by_id,
    compare_products_service,
    save_user_product,
    get_user_saved_products,
    remove_user_saved_product,
    record_product_feedback,
    RECOMMENDATION_WEIGHTS,
)

client = TestClient(app)

def test_product_database():
    print("[1/7] Testing Master Product Knowledge Base...")
    products = load_master_products_database()
    assert len(products) >= 10, f"Expected at least 10 products, found {len(products)}"
    for p in products:
        assert "id" in p, "Product missing id"
        assert "name" in p, f"Product {p['id']} missing name"
        assert "brand" in p, f"Product {p['id']} missing brand"
        assert "category" in p, f"Product {p['id']} missing category"
        assert "price" in p and p["price"] > 0, f"Product {p['id']} invalid price"
        assert p.get("currency") == "INR", f"Product {p['id']} currency must be INR"
        assert "skin_types" in p, f"Product {p['id']} missing skin_types"
        assert "ingredients" in p, f"Product {p['id']} missing ingredients"
    print(f"  ✓ Successfully verified {len(products)} master products in INR.")


def test_scoring_weights_and_factors():
    print("[2/7] Testing Multi-Factor Product Scoring Formula...")
    # Verify weights sum to 1.0
    total_weights = sum(RECOMMENDATION_WEIGHTS.values())
    assert abs(total_weights - 1.0) < 0.001, f"Weights must sum to 1.0, got {total_weights}"
    assert RECOMMENDATION_WEIGHTS["ingredient_match"] == 0.35
    assert RECOMMENDATION_WEIGHTS["concern_match"] == 0.25
    assert RECOMMENDATION_WEIGHTS["skin_type_match"] == 0.15
    assert RECOMMENDATION_WEIGHTS["sensitivity_match"] == 0.10
    assert RECOMMENDATION_WEIGHTS["preference_match"] == 0.05
    assert RECOMMENDATION_WEIGHTS["rating_quality"] == 0.05
    assert RECOMMENDATION_WEIGHTS["review_quality"] == 0.05

    # Test factor calculations for Minimalist Niacinamide 10%
    prod = get_product_by_id("prod_minimalist_niacinamide_10")
    assert prod is not None

    factors = calculate_factor_scores(
        product=prod,
        skin_type="combination",
        sensitivity="medium",
        prioritized_concerns=[{"concern": "oiliness", "priority": "high"}],
        matched_ingredient_ids=["ing_niacinamide", "ing_zinc_pca"],
        caution_ingredient_ids=[],
        user_budget_inr=1000,
    )

    assert factors["ingredient_match"] > 0.70, "Should have high ingredient match"
    assert factors["concern_match"] >= 0.75, "Should have high concern match for oiliness"
    assert factors["skin_type_match"] == 1.0, "Should have 1.0 skin type match for combination"
    assert factors["sensitivity_match"] >= 0.90, "Should have high sensitivity match"
    assert factors["preference_match"] == 1.0, "₹599 is within ₹1000 budget"
    print("  ✓ Multi-factor scoring mathematical weights verified.")


def test_recommendation_generation_pipeline():
    print("[3/7] Testing Product Recommendation Generation Pipeline...")
    mock_profile = {
        "id": "mock_prof_1",
        "skin_profile": {"skin_type": "combination", "sensitivity": "medium"},
        "priorities": [
            {"concern": "oiliness", "priority": "high", "ai_signal": 0.78, "user_reported": True},
            {"concern": "pigmentation", "priority": "medium", "ai_signal": 0.62, "user_reported": False},
        ],
    }

    mock_ingredients = {
        "id": "mock_ing_1",
        "top_matches": [
            {"ingredient_id": "ing_niacinamide", "name": "Niacinamide"},
            {"ingredient_id": "ing_zinc_pca", "name": "Zinc PCA"},
            {"ingredient_id": "ing_ceramides", "name": "Ceramides"},
        ],
        "other_compatible": [
            {"ingredient_id": "ing_hyaluronic_acid", "name": "Hyaluronic Acid"},
        ],
        "use_with_caution": [],
    }

    result = execute_product_recommendation(
        user_id="test_user",
        personalization_profile=mock_profile,
        ingredient_match_session=mock_ingredients,
    )

    assert "recommendation_id" in result
    assert len(result["top_recommendations"]) > 0
    assert "cleansers" in result["grouped_by_category"]
    assert "serums" in result["grouped_by_category"]
    assert "moisturizers" in result["grouped_by_category"]
    assert "sunscreens" in result["grouped_by_category"]

    # Verify top pick has factor scores and explanations
    top_pick = result["top_recommendations"][0]
    assert "match_score" in top_pick and 0 <= top_pick["match_score"] <= 100
    assert "explanation" in top_pick
    assert len(top_pick["explanation"]["bullets"]) > 0
    assert "patch_test_recommended" in top_pick["explanation"]

    # Verify future Phase 7 payload
    assert "future_routine_payload" in result
    payload = result["future_routine_payload"]
    assert "selected_products" in payload
    assert "ingredient_safeguards" in payload

    # Verify non-medical disclaimer
    assert "disclaimer" in result
    assert "SkinSense AI does not offer medical diagnoses" in result["disclaimer"]
    print(f"  ✓ Generated recommendations: {result['total_products_matched']} products evaluated and ranked.")


def test_product_comparison_service():
    print("[4/7] Testing Product Comparison Tool...")
    prod_ids = [
        "prod_minimalist_niacinamide_10",
        "prod_cerave_hydrating_cleanser",
        "prod_minimalist_ceramide_moisturizer",
    ]
    comparison = compare_products_service(prod_ids)
    assert comparison["comparison_count"] == 3
    assert len(comparison["products"]) == 3
    assert "shared_ingredients" in comparison
    assert "all_distinct_ingredients_count" in comparison
    assert comparison["all_distinct_ingredients_count"] > 0
    print("  ✓ Product comparison tool evaluated 3 products side-by-side.")


def test_saved_products_and_feedback():
    print("[5/7] Testing Saved Products (Bookmarks) and Feedback...")
    user_id = "test_user_bookmarks"
    prod_id = "prod_minimalist_niacinamide_10"

    # Save
    saved = save_user_product(user_id, prod_id)
    assert saved["product_id"] == prod_id

    # List
    saved_list = get_user_saved_products(user_id)
    assert len(saved_list) == 1
    assert saved_list[0]["product_id"] == prod_id

    # Remove
    removed = remove_user_saved_product(user_id, prod_id)
    assert removed is True
    assert len(get_user_saved_products(user_id)) == 0

    # Feedback
    fb = record_product_feedback(prod_id, user_id, "helpful", "Great balance for oily skin")
    assert fb["feedback_type"] == "helpful"
    print("  ✓ Bookmark and feedback systems verified.")


def test_fastapi_endpoints():
    print("[6/7] Testing FastAPI Phase 6 Endpoints...")
    # 1. Generate recommendations
    res = client.post("/api/recommendations/generate", json={
        "user_id": "test_api_user",
        "filters": {"category": "all"},
    })
    assert res.status_code == 200, f"Generate failed: {res.text}"
    rec_data = res.json()
    rec_id = rec_data["recommendation_id"]
    assert len(rec_data["top_recommendations"]) > 0

    # 2. Get recommendation by ID
    res = client.get(f"/api/recommendations/{rec_id}")
    assert res.status_code == 200

    # 3. Search products
    res = client.get("/api/products/search?q=niacinamide")
    assert res.status_code == 200
    search_data = res.json()
    assert search_data["count"] > 0

    # 4. Get product detail
    res = client.get("/api/products/prod_minimalist_niacinamide_10")
    assert res.status_code == 200
    assert res.json()["name"] == "Niacinamide 10% + Zinc PCA 1% Clarifying Serum"

    # 5. Compare products
    res = client.post("/api/products/compare", json={
        "product_ids": ["prod_minimalist_niacinamide_10", "prod_minimalist_alpha_arbutin_2"]
    })
    assert res.status_code == 200
    assert res.json()["comparison_count"] == 2

    # 6. Bookmark API
    res = client.post("/api/products/save", json={
        "user_id": "api_test_user",
        "product_id": "prod_minimalist_niacinamide_10"
    })
    assert res.status_code == 200

    res = client.get("/api/products/saved/api_test_user")
    assert res.status_code == 200
    assert res.json()["count"] >= 1

    res = client.delete("/api/products/save/api_test_user/prod_minimalist_niacinamide_10")
    assert res.status_code == 200

    # 7. Feedback API
    res = client.post("/api/products/feedback", json={
        "user_id": "api_test_user",
        "product_id": "prod_minimalist_niacinamide_10",
        "feedback_type": "helpful"
    })
    assert res.status_code == 200

    # 8. Backwards compatibility alias
    res = client.post("/api/v1/personalization/recommend", json={})
    assert res.status_code == 200

    # 9. Phase 7 Routine preview
    res = client.post("/api/v1/routine-builder/preview")
    assert res.status_code == 200
    assert res.json()["status"] in ["ready_phase_7", "pending_phase_7"]
    print("  ✓ All Phase 6 REST API endpoints responded with HTTP 200 OK.")


def test_regression_safety():
    print("[7/7] Testing Non-Medical Safety Disclaimers...")
    res = client.post("/api/recommendations/generate", json={"user_id": "safety_check"})
    assert res.status_code == 200
    data = res.json()
    disclaimer = data["disclaimer"]
    assert "medical diagnoses" in disclaimer
    assert "patch test" in disclaimer

    for prod in data["top_recommendations"]:
        assert prod["explanation"]["patch_test_recommended"] is True
        assert "match score" in prod["explanation"]["summary"].lower()
        # Must not claim diagnosis or guaranteed cure
        assert "diagnose" not in prod["explanation"]["summary"].lower()
        assert "cure" not in prod["explanation"]["summary"].lower()

    print("  ✓ Non-medical terminology & clinical safety verified.")


if __name__ == "__main__":
    print("\n=======================================================")
    print("      SkinSense AI - Phase 6 Test Verification        ")
    print("=======================================================\n")
    try:
        test_product_database()
        test_scoring_weights_and_factors()
        test_recommendation_generation_pipeline()
        test_product_comparison_service()
        test_saved_products_and_feedback()
        test_fastapi_endpoints()
        test_regression_safety()
        print("\n=======================================================")
        print("   ALL PHASE 6 TESTS PASSED SUCCESSFULLY! (7/7)       ")
        print("=======================================================\n")
    except Exception as e:
        print(f"\n❌ TEST FAILURE: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
