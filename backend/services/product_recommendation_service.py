"""
SkinSense AI - Phase 6 Personalized Product Recommendation Engine

Synthesizes:
1. User Profile (Skin Type, Sensitivity, Routine Preferences, Budget)
2. AI Skin Analysis Signals (Acne-like, Pigmentation, Dark Spots, Redness, Dryness, Oiliness, Uneven Texture)
3. Phase 4 Personalized Skin Profile (Prioritized Concerns, Skincare Goals, Routine Structure)
4. Phase 5 Ingredient Intelligence & Compatibility Engine (Top Matched Actives, Compatibility Scores, Caution Flags)
5. Master Product Database (Verified & Curated Formulations)

Calculates:
Product Match Score =
    (Ingredient Match * 0.35)
  + (Concern Match    * 0.25)
  + (Skin Type Match  * 0.15)
  + (Sensitivity Match* 0.10)
  + (User Pref Match  * 0.05)
  + (Rating Quality   * 0.05)
  + (Review Quality   * 0.05)

Produces:
- Ranked Product Recommendations across Routine Categories (Cleanser, Serum, Moisturizer, Sunscreen, Toner)
- Transparent "Why We Recommended This" Factor Explanations & Active Overlap
- Product Comparison Tool (up to 3 products)
- User Feedback & Saved Products Tracking
- Safety Advisories & Non-Medical Disclaimers
- Phase 7 Routine Builder Handshake Payload
"""

import json
import math
import uuid
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional

# In-memory storage for recommendations, saved products, and feedback
PRODUCT_RECOMMENDATIONS_DB: Dict[str, Dict[str, Any]] = {}
SAVED_PRODUCTS_DB: Dict[str, List[Dict[str, Any]]] = {}  # user_id -> list of saved products
PRODUCT_FEEDBACK_DB: Dict[str, List[Dict[str, Any]]] = {}  # product_id -> list of feedback records

# Configurable Phase 6 Multi-Factor Weights
RECOMMENDATION_WEIGHTS = {
    "ingredient_match": 0.35,
    "concern_match": 0.25,
    "skin_type_match": 0.15,
    "sensitivity_match": 0.10,
    "preference_match": 0.05,
    "rating_quality": 0.05,
    "review_quality": 0.05,
}

# Match Score Classification Thresholds
MATCH_TIERS = [
    {"min": 90, "max": 100, "level": "excellent", "label": "Excellent Match", "badge_color": "emerald"},
    {"min": 80, "max": 89, "level": "strong", "label": "Strong Match", "badge_color": "teal"},
    {"min": 70, "max": 79, "level": "good", "label": "Good Match", "badge_color": "sky"},
    {"min": 60, "max": 69, "level": "moderate", "label": "Moderate Match", "badge_color": "amber"},
    {"min": 0, "max": 59, "level": "low", "label": "Low Match", "badge_color": "slate"},
]

NON_MEDICAL_PRODUCT_DISCLAIMER = (
    "Product recommendations are curated for cosmetic skincare guidance and educational purposes only. "
    "SkinSense AI does not offer medical diagnoses, dermatology consultations, or pharmaceutical prescriptions. "
    "Always perform a 24-48 hour patch test before introducing any new formulation into your regimen."
)

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "products.json"


def load_master_products_database() -> List[Dict[str, Any]]:
    """Loads master product database from JSON repository."""
    if DATA_PATH.exists():
        try:
            with open(DATA_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[Warning] Failed to load products.json: {e}")
    return []


def get_product_by_id(product_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves an individual product by its ID."""
    products = load_master_products_database()
    for prod in products:
        if prod.get("id") == product_id:
            return prod
    return None


def search_products(query: str, category: Optional[str] = None) -> List[Dict[str, Any]]:
    """Searches products by name, brand, category, or key ingredients."""
    products = load_master_products_database()
    q = (query or "").lower().strip()
    results = []

    for p in products:
        if category and category.lower() != "all":
            if p.get("category", "").lower() != category.lower():
                continue

        if not q:
            results.append(p)
            continue

        name_match = q in p.get("name", "").lower()
        brand_match = q in p.get("brand", "").lower()
        cat_match = q in p.get("category", "").lower()
        ing_match = any(q in ing.lower() for ing in p.get("ingredients", []))
        concern_match = any(q in c.lower() for c in p.get("concerns", []))

        if name_match or brand_match or cat_match or ing_match or concern_match:
            results.append(p)

    return results


def calculate_factor_scores(
    product: Dict[str, Any],
    skin_type: str,
    sensitivity: str,
    prioritized_concerns: List[Dict[str, Any]],
    matched_ingredient_ids: List[str],
    caution_ingredient_ids: List[str],
    user_budget_inr: Optional[float] = None,
    fragrance_free_pref: bool = False,
    cruelty_free_pref: bool = False,
) -> Dict[str, float]:
    """
    Calculates normalized factor scores (0.0 to 1.0) for a product against user profile.
    """
    # 1. Ingredient Match (35%)
    product_ing_ids = set(product.get("ingredient_ids", []))
    matched_ids_set = set(matched_ingredient_ids)
    caution_ids_set = set(caution_ingredient_ids)

    overlap = product_ing_ids.intersection(matched_ids_set)
    caution_overlap = product_ing_ids.intersection(caution_ids_set)

    if not product_ing_ids:
        ingredient_score = 0.50
    else:
        # Base score starts at 0.40; each positive active adds +0.22 (up to 1.0)
        ingredient_score = 0.40 + min(len(overlap) * 0.22, 0.60)
        # Penalize if product contains an ingredient flagged for caution for this user
        if caution_overlap:
            ingredient_score = max(0.20, ingredient_score - (len(caution_overlap) * 0.25))

    ingredient_score = min(max(ingredient_score, 0.0), 1.0)

    # 2. Concern Match (25%)
    product_concerns = set(c.lower() for c in product.get("concerns", []))
    concern_score = 0.40

    if prioritized_concerns:
        primary_concerns = [c.get("concern", "").lower() for c in prioritized_concerns if c.get("priority") == "high"]
        secondary_concerns = [c.get("concern", "").lower() for c in prioritized_concerns if c.get("priority") == "medium"]

        matched_primary = sum(1 for c in primary_concerns if c in product_concerns)
        matched_secondary = sum(1 for c in secondary_concerns if c in product_concerns)

        if matched_primary > 0:
            concern_score = 0.75 + min(matched_primary * 0.15, 0.25)
        elif matched_secondary > 0:
            concern_score = 0.65 + min(matched_secondary * 0.10, 0.20)
        else:
            # Check any overlap
            any_overlap = sum(1 for c in prioritized_concerns if c.get("concern", "").lower() in product_concerns)
            concern_score = 0.50 + min(any_overlap * 0.10, 0.25)

    concern_score = min(max(concern_score, 0.0), 1.0)

    # 3. Skin Type Match (15%)
    product_skin_types = [st.lower() for st in product.get("skin_types", [])]
    target_st = skin_type.lower()

    if target_st in product_skin_types or "all" in product_skin_types:
        skin_type_score = 1.0
    elif target_st == "combination" and ("oily" in product_skin_types or "dry" in product_skin_types):
        skin_type_score = 0.85
    elif "combination" in product_skin_types:
        skin_type_score = 0.80
    else:
        skin_type_score = 0.35

    # 4. Sensitivity Match (10%)
    product_sens_level = product.get("sensitivity_level", "low").lower()
    target_sens = sensitivity.lower()
    is_fragrance_free = product.get("fragrance_free", False)

    if target_sens == "high":
        if product_sens_level == "low" and is_fragrance_free:
            sensitivity_score = 1.0
        elif product_sens_level == "low":
            sensitivity_score = 0.80
        elif product_sens_level == "medium":
            sensitivity_score = 0.50
        else:
            sensitivity_score = 0.25
    elif target_sens == "medium":
        if product_sens_level in ["low", "medium"]:
            sensitivity_score = 0.95
        else:
            sensitivity_score = 0.60
    else:
        # Low sensitivity
        sensitivity_score = 1.0

    # 5. User Preference Match (5%)
    pref_score = 0.70
    price_inr = float(product.get("price", 0.0))

    if user_budget_inr and user_budget_inr > 0:
        if price_inr <= user_budget_inr:
            pref_score = 1.0
        elif price_inr <= user_budget_inr * 1.25:
            pref_score = 0.75
        else:
            pref_score = 0.40
    else:
        pref_score = 0.90

    if cruelty_free_pref and not product.get("cruelty_free", False):
        pref_score = max(0.20, pref_score - 0.25)

    if fragrance_free_pref and not is_fragrance_free:
        pref_score = max(0.20, pref_score - 0.25)

    # 6. Rating Quality (5%)
    rating = float(product.get("rating", 4.0))
    rating_score = min(rating / 5.0, 1.0)

    # 7. Review Quality (5%)
    reviews = int(product.get("review_count", 100))
    # Normalized on log scale: 10,000+ reviews = 1.0, 1,000 reviews = 0.75, 100 reviews = 0.50
    review_score = min(math.log10(max(reviews, 1)) / 4.0, 1.0)

    return {
        "ingredient_match": round(ingredient_score, 3),
        "concern_match": round(concern_score, 3),
        "skin_type_match": round(skin_type_score, 3),
        "sensitivity_match": round(sensitivity_score, 3),
        "preference_match": round(pref_score, 3),
        "rating_quality": round(rating_score, 3),
        "review_quality": round(review_score, 3),
    }


def compute_match_tier(score: float) -> Dict[str, Any]:
    """Resolves score (0-100) to human-friendly match tier."""
    int_score = int(round(score))
    for tier in MATCH_TIERS:
        if tier["min"] <= int_score <= tier["max"]:
            return {
                "score": int_score,
                "level": tier["level"],
                "label": tier["label"],
                "badge_color": tier["badge_color"],
            }
    return {"score": int_score, "level": "low", "label": "Low Match", "badge_color": "slate"}


def generate_recommendation_reasons(
    product: Dict[str, Any],
    factor_scores: Dict[str, float],
    skin_type: str,
    sensitivity: str,
    overlap_actives: List[str],
    caution_actives: List[str],
) -> Dict[str, Any]:
    """Generates transparent, qualitative explainability reasons for recommendation."""
    bullets: List[str] = []

    # Ingredient explanation
    if overlap_actives:
        bullets.append(
            f"Contains key matched active{'s' if len(overlap_actives) > 1 else ''}: "
            f"{', '.join(overlap_actives[:3])} to support targeted barrier & tone goals."
        )
    else:
        bullets.append("Formulation provides gentle barrier protection and essential hydration.")

    # Skin type & sensitivity
    if factor_scores["skin_type_match"] >= 0.85:
        bullets.append(f"Specifically suited for your {skin_type.capitalize()} skin profile.")

    if sensitivity.lower() == "high" and product.get("fragrance_free"):
        bullets.append("Fragrance-free and hypoallergenic formulation respects high skin sensitivity.")
    elif product.get("non_comedogenic"):
        bullets.append("Non-comedogenic formulation engineered not to clog pores.")

    if product.get("rating", 0) >= 4.5:
        bullets.append(
            f"Highly rated ({product.get('rating')}/5.0 based on {product.get('review_count', 0):,} verified reviews)."
        )

    # Caution note if any
    caution_note = None
    if caution_actives:
        caution_note = (
            f"Notice: Contains {', '.join(caution_actives)} which requires gradual frequency "
            f"introduction or hydration buffering for your profile."
        )

    summary = (
        f"Recommended with a {int(round(sum(factor_scores[k] * RECOMMENDATION_WEIGHTS[k] for k in factor_scores) * 100))}% "
        f"match score based on {len(overlap_actives)} matching active ingredients and high compatibility with "
        f"your {skin_type} skin type."
    )

    return {
        "summary": summary,
        "bullets": bullets,
        "matching_actives": overlap_actives,
        "caution_note": caution_note,
        "patch_test_recommended": True,
    }


def execute_product_recommendation(
    user_id: str = "demo_user",
    personalization_profile: Optional[Dict[str, Any]] = None,
    ingredient_match_session: Optional[Dict[str, Any]] = None,
    filters: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Main Phase 6 Recommendation Execution Pipeline.
    Evaluates master product database against profile + ingredient intelligence.
    """
    filters = filters or {}
    products = load_master_products_database()

    # Extract user profile parameters
    skin_profile = (personalization_profile or {}).get("skin_profile", {})
    skin_type = skin_profile.get("skin_type", "combination")
    sensitivity = skin_profile.get("sensitivity", "medium")
    prioritized_concerns = (personalization_profile or {}).get("priorities", [])

    # Extract user budget and preferences
    user_budget = filters.get("max_price")
    fragrance_free_filter = filters.get("fragrance_free", False)
    cruelty_free_filter = filters.get("cruelty_free", False)
    selected_category = filters.get("category", "all")
    selected_routine_time = filters.get("routine_time", "all")

    # Extract matched active ingredients from Phase 5
    top_matches = (ingredient_match_session or {}).get("top_matches", [])
    compatible_matches = (ingredient_match_session or {}).get("other_compatible", [])
    caution_matches = (ingredient_match_session or {}).get("use_with_caution", [])

    matched_ingredient_ids = [m.get("ingredient_id") for m in (top_matches + compatible_matches) if m.get("ingredient_id")]
    caution_ingredient_ids = [c.get("ingredient_id") for c in caution_matches if c.get("ingredient_id")]

    # If no matched active IDs provided (e.g. direct call), populate reasonable defaults
    if not matched_ingredient_ids:
        matched_ingredient_ids = ["ing_niacinamide", "ing_ceramides", "ing_hyaluronic_acid", "ing_zinc_pca"]

    # Score each product
    scored_products: List[Dict[str, Any]] = []

    for product in products:
        # Pre-filtering by Category
        if selected_category and selected_category.lower() != "all":
            if product.get("category", "").lower() != selected_category.lower():
                continue

        # Pre-filtering by Routine Time (AM / PM)
        if selected_routine_time and selected_routine_time.lower() != "all":
            prod_times = [t.upper() for t in product.get("routine_time", [])]
            if selected_routine_time.upper() not in prod_times:
                continue

        # Pre-filtering by attributes if strict filter requested
        if fragrance_free_filter and not product.get("fragrance_free", False):
            continue
        if cruelty_free_filter and not product.get("cruelty_free", False):
            continue

        # Calculate factors
        factors = calculate_factor_scores(
            product=product,
            skin_type=skin_type,
            sensitivity=sensitivity,
            prioritized_concerns=prioritized_concerns,
            matched_ingredient_ids=matched_ingredient_ids,
            caution_ingredient_ids=caution_ingredient_ids,
            user_budget_inr=user_budget,
            fragrance_free_pref=fragrance_free_filter,
            cruelty_free_pref=cruelty_free_filter,
        )

        # Weighted calculation
        total_score_raw = sum(factors[k] * RECOMMENDATION_WEIGHTS[k] for k in factors)
        match_score_pct = round(total_score_raw * 100, 1)
        tier = compute_match_tier(match_score_pct)

        # Overlapping ingredients
        prod_ing_ids = set(product.get("ingredient_ids", []))
        overlap_actives = [
            ing for ing, i_id in zip(product.get("ingredients", []), product.get("ingredient_ids", []))
            if i_id in matched_ingredient_ids
        ]
        if not overlap_actives:
            # Fallback to key ingredients present
            overlap_actives = product.get("ingredients", [])[:2]

        caution_actives = [
            ing for ing, i_id in zip(product.get("ingredients", []), product.get("ingredient_ids", []))
            if i_id in caution_ingredient_ids
        ]

        explanations = generate_recommendation_reasons(
            product=product,
            factor_scores=factors,
            skin_type=skin_type,
            sensitivity=sensitivity,
            overlap_actives=overlap_actives,
            caution_actives=caution_actives,
        )

        item = {
            **product,
            "match_score": tier["score"],
            "match_percentage": match_score_pct,
            "match_tier": tier["level"],
            "match_label": tier["label"],
            "badge_color": tier["badge_color"],
            "factor_scores": factors,
            "explanation": explanations,
            "key_actives_matched": overlap_actives,
            "caution_actives": caution_actives,
        }
        scored_products.append(item)

    # Sort scored products by default: match_score descending, rating descending
    scored_products.sort(key=lambda p: (p["match_score"], p.get("rating", 0.0)), reverse=True)

    # Segment recommendations into Routine Categories
    grouped_by_category = {
        "cleansers": [p for p in scored_products if p.get("category") == "Cleanser"],
        "serums": [p for p in scored_products if p.get("category") == "Serum"],
        "moisturizers": [p for p in scored_products if p.get("category") == "Moisturizer"],
        "sunscreens": [p for p in scored_products if p.get("category") == "Sunscreen"],
        "toners": [p for p in scored_products if p.get("category") == "Toner"],
        "oils": [p for p in scored_products if p.get("category") == "Facial Oil"],
    }

    # Top recommendations across all categories (highest matches)
    top_recommendations = scored_products[:6]

    # Routine Best Picks: Select top-ranked product per core routine step
    routine_core_picks = {
        "am_cleanser": grouped_by_category["cleansers"][0] if grouped_by_category["cleansers"] else None,
        "am_serum": grouped_by_category["serums"][0] if grouped_by_category["serums"] else None,
        "am_moisturizer": grouped_by_category["moisturizers"][0] if grouped_by_category["moisturizers"] else None,
        "am_sunscreen": grouped_by_category["sunscreens"][0] if grouped_by_category["sunscreens"] else None,
        "pm_cleanser": (
            grouped_by_category["cleansers"][1]
            if len(grouped_by_category["cleansers"]) > 1
            else (grouped_by_category["cleansers"][0] if grouped_by_category["cleansers"] else None)
        ),
        "pm_treatment": (
            grouped_by_category["serums"][1]
            if len(grouped_by_category["serums"]) > 1
            else (grouped_by_category["serums"][0] if grouped_by_category["serums"] else None)
        ),
        "pm_moisturizer": grouped_by_category["moisturizers"][0] if grouped_by_category["moisturizers"] else None,
    }

    # Prepare Handshake for Future Phase 7: Routine Builder
    future_routine_payload = {
        "user_id": user_id,
        "skin_type": skin_type,
        "sensitivity": sensitivity,
        "selected_products": {
            step: {
                "product_id": prod["id"],
                "name": prod["name"],
                "brand": prod["brand"],
                "category": prod["category"],
                "match_score": prod["match_score"],
                "price": prod["price"],
                "routine_time": prod["routine_time"],
            }
            for step, prod in routine_core_picks.items()
            if prod is not None
        },
        "ingredient_safeguards": [
            "Maintain AM / PM separation for high potency actives",
            "Apply SPF 50 daily as final daytime step",
            "Perform 24-hr patch test prior to first full-face application",
        ],
    }

    recommendation_id = str(uuid.uuid4())
    now_iso = datetime.utcnow().isoformat()

    result = {
        "id": recommendation_id,
        "recommendation_id": recommendation_id,
        "user_id": user_id,
        "personalization_id": (personalization_profile or {}).get("id"),
        "ingredient_match_id": (ingredient_match_session or {}).get("id"),
        "skin_type": skin_type,
        "sensitivity": sensitivity,
        "top_recommendations": top_recommendations,
        "grouped_by_category": grouped_by_category,
        "all_products_ranked": scored_products,
        "routine_core_picks": routine_core_picks,
        "future_routine_payload": future_routine_payload,
        "scoring_weights": RECOMMENDATION_WEIGHTS,
        "total_products_evaluated": len(products),
        "total_products_matched": len(scored_products),
        "disclaimer": NON_MEDICAL_PRODUCT_DISCLAIMER,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    # Persist in in-memory session database
    PRODUCT_RECOMMENDATIONS_DB[recommendation_id] = result
    return result


def get_recommendation_by_id(rec_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves stored recommendation record."""
    return PRODUCT_RECOMMENDATIONS_DB.get(rec_id)


def get_user_recommendations(user_id: str) -> List[Dict[str, Any]]:
    """Retrieves all past recommendation records for a user."""
    return [rec for rec in PRODUCT_RECOMMENDATIONS_DB.values() if rec.get("user_id") == user_id]


def compare_products_service(product_ids: List[str]) -> Dict[str, Any]:
    """
    Performs side-by-side comparison for 2 to 3 products.
    """
    if len(product_ids) < 2 or len(product_ids) > 3:
        raise ValueError("Comparison requires between 2 and 3 products.")

    products = [get_product_by_id(pid) for pid in product_ids]
    if any(p is None for p in products):
        raise ValueError("One or more product IDs could not be found.")

    comparison_items = []
    all_ingredients = set()

    for p in products:
        assert p is not None
        all_ingredients.update(p.get("ingredients", []))
        comparison_items.append({
            "id": p["id"],
            "name": p["name"],
            "brand": p["brand"],
            "category": p["category"],
            "price": p["price"],
            "currency": p.get("currency", "INR"),
            "rating": p.get("rating", 4.0),
            "review_count": p.get("review_count", 0),
            "skin_types": p.get("skin_types", []),
            "concerns": p.get("concerns", []),
            "ingredients": p.get("ingredients", []),
            "fragrance_free": p.get("fragrance_free", False),
            "cruelty_free": p.get("cruelty_free", False),
            "non_comedogenic": p.get("non_comedogenic", False),
            "routine_time": p.get("routine_time", []),
            "image_url": p.get("image_url", ""),
            "data_source_type": p.get("data_source_type", "verified"),
        })

    # Find shared ingredients and unique ingredients
    shared_ingredients = list(
        set.intersection(*(set(p.get("ingredients", [])) for p in products if p))
    )

    return {
        "products": comparison_items,
        "shared_ingredients": shared_ingredients,
        "all_distinct_ingredients_count": len(all_ingredients),
        "comparison_count": len(products),
        "disclaimer": NON_MEDICAL_PRODUCT_DISCLAIMER,
    }


def record_product_feedback(
    product_id: str,
    user_id: str,
    feedback_type: str,
    comment: Optional[str] = None,
) -> Dict[str, Any]:
    """Records user feedback on a product recommendation."""
    if product_id not in PRODUCT_FEEDBACK_DB:
        PRODUCT_FEEDBACK_DB[product_id] = []

    record = {
        "id": str(uuid.uuid4()),
        "product_id": product_id,
        "user_id": user_id,
        "feedback_type": feedback_type,
        "comment": comment,
        "created_at": datetime.utcnow().isoformat(),
    }
    PRODUCT_FEEDBACK_DB[product_id].append(record)
    return record


def save_user_product(user_id: str, product_id: str) -> Dict[str, Any]:
    """Saves/bookmarks a product for a user."""
    product = get_product_by_id(product_id)
    if not product:
        raise ValueError(f"Product '{product_id}' not found.")

    if user_id not in SAVED_PRODUCTS_DB:
        SAVED_PRODUCTS_DB[user_id] = []

    # Check if already saved
    for item in SAVED_PRODUCTS_DB[user_id]:
        if item.get("product_id") == product_id:
            return item

    saved_record = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "product_id": product_id,
        "product": product,
        "created_at": datetime.utcnow().isoformat(),
    }
    SAVED_PRODUCTS_DB[user_id].append(saved_record)
    return saved_record


def get_user_saved_products(user_id: str) -> List[Dict[str, Any]]:
    """Retrieves all saved/bookmarked products for a user."""
    return SAVED_PRODUCTS_DB.get(user_id, [])


def remove_user_saved_product(user_id: str, product_id: str) -> bool:
    """Removes a saved/bookmarked product for a user."""
    if user_id not in SAVED_PRODUCTS_DB:
        return False

    initial_len = len(SAVED_PRODUCTS_DB[user_id])
    SAVED_PRODUCTS_DB[user_id] = [
        item for item in SAVED_PRODUCTS_DB[user_id]
        if item.get("product_id") != product_id and item.get("id") != product_id
    ]
    return len(SAVED_PRODUCTS_DB[user_id]) < initial_len
