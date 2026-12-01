"""
SkinSense AI - Phase 6 Personalized Product Recommendation Engine (cv_v2 Upgraded)

Implements:
1. Hard Pre-Filters BEFORE ranking (availability, budget, sensitivity safety, skin-type suitability,
   user fragrance-free/cruelty-free/non-comedogenic requirements, and negative feedback exclusions)
2. Dynamic Multi-Factor Scoring:
   - Ingredient Match         (30%)
   - Concern Match            (25%)
   - Skin Type Match          (15%)
   - Image-Derived Signal     (10%)
   - Ingredient Compatibility (10%)
   - User Preference/Feedback ( 5%)
   - Product Quality/Rating   ( 5%)
3. Diversity Penalty across brands/categories so recommendations are genuinely tailored
4. Image-to-Recommendation Traceability & Explicit Explanations grounded in actual regional signals
5. Conservative Fallback when visual skin analysis is unavailable/invalid
"""

import json
import math
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

PRODUCT_RECOMMENDATIONS_DB: Dict[str, Dict[str, Any]] = {}
SAVED_PRODUCTS_DB: Dict[str, List[Dict[str, Any]]] = {}
PRODUCT_FEEDBACK_DB: Dict[str, List[Dict[str, Any]]] = {}

RECOMMENDATION_WEIGHTS = {
    "ingredient_match": 0.30,
    "concern_match": 0.25,
    "skin_type_match": 0.15,
    "image_signal_match": 0.10,
    "ingredient_compatibility": 0.10,
    "preference_match": 0.05,
    "product_quality": 0.05,
}

FALLBACK_CONSERVATIVE_WEIGHTS = {
    "ingredient_match": 0.25,
    "concern_match": 0.25,
    "skin_type_match": 0.20,
    "image_signal_match": 0.00,
    "ingredient_compatibility": 0.15,
    "preference_match": 0.10,
    "product_quality": 0.05,
}

MATCH_TIERS = [
    {"min": 88, "max": 100, "level": "excellent", "label": "Excellent Match", "badge_color": "emerald"},
    {"min": 76, "max": 87, "level": "strong", "label": "Strong Match", "badge_color": "teal"},
    {"min": 64, "max": 75, "level": "good", "label": "Good Match", "badge_color": "sky"},
    {"min": 50, "max": 63, "level": "moderate", "label": "Moderate Match", "badge_color": "amber"},
    {"min": 0, "max": 49, "level": "low", "label": "Low Match", "badge_color": "slate"},
]

NON_MEDICAL_PRODUCT_DISCLAIMER = (
    "Product recommendations are curated for cosmetic skincare guidance and educational purposes only. "
    "SkinSense AI does not offer medical diagnoses, dermatology consultations, or pharmaceutical prescriptions. "
    "Always perform a 24-48 hour patch test before introducing any new formulation into your regimen."
)

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "products.json"


def load_master_products_database() -> List[Dict[str, Any]]:
    if DATA_PATH.exists():
        try:
            with open(DATA_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[Warning] Failed to load products.json: {e}")
    return []


def get_product_by_id(product_id: str) -> Optional[Dict[str, Any]]:
    for prod in load_master_products_database():
        if prod.get("id") == product_id:
            return prod
    return None


def search_products(query: str, category: Optional[str] = None) -> List[Dict[str, Any]]:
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
        if (
            q in p.get("name", "").lower()
            or q in p.get("brand", "").lower()
            or q in p.get("category", "").lower()
            or any(q in ing.lower() for ing in p.get("ingredients", []))
            or any(q in c.lower() for c in p.get("concerns", []))
        ):
            results.append(p)
    return results


def _get_user_feedback_map(user_id: str) -> Dict[str, str]:
    """Maps product_id -> latest feedback ('helpful' | 'not_relevant' | 'irritating')."""
    fb_map: Dict[str, str] = {}
    for pid, records in PRODUCT_FEEDBACK_DB.items():
        for rec in records:
            if rec.get("user_id") == user_id or user_id == "all":
                fb_map[pid] = rec.get("feedback_type", "")
    return fb_map


def apply_hard_filters(
    products: List[Dict[str, Any]],
    skin_type: str,
    sensitivity: str,
    filters: Dict[str, Any],
    user_feedback_map: Dict[str, str],
    is_image_backed: bool,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Removes unsuitable products BEFORE ranking based on skin type, sensitivity,
    ingredient safety, preferences, budget, availability, and negative user feedback.
    """
    applied_rules: List[str] = []
    eligible: List[Dict[str, Any]] = []

    max_price = filters.get("max_price")
    req_fragrance_free = bool(filters.get("fragrance_free", False))
    req_cruelty_free = bool(filters.get("cruelty_free", False))
    req_non_comedogenic = bool(filters.get("non_comedogenic", False))
    selected_cat = (filters.get("category") or "all").lower()
    selected_time = (filters.get("routine_time") or "all").lower()

    if max_price:
        applied_rules.append(f"Budget <= INR {int(max_price)}")
    if req_fragrance_free or sensitivity == "high":
        applied_rules.append("Fragrance-free & low-irritation filter")
    if req_cruelty_free:
        applied_rules.append("Cruelty-free required")
    if skin_type in ["oily", "dry", "sensitive"]:
        applied_rules.append(f"Formulation compatibility check for {skin_type} skin")
    if not is_image_backed:
        applied_rules.append("Conservative safety filter (no reliable visual analysis)")

    for prod in products:
        # 1. Availability & data validity
        if str(prod.get("availability", "In Stock")).lower() == "out of stock":
            continue
        if not prod.get("name") or prod.get("price") is None:
            continue

        # 2. Category & routine time filters
        if selected_cat != "all" and prod.get("category", "").lower() != selected_cat:
            continue
        if selected_time != "all":
            prod_times = [t.upper() for t in prod.get("routine_time", [])]
            if selected_time.upper() not in prod_times:
                continue

        # 3. Budget hard filter
        if max_price and float(prod.get("price", 0.0)) > float(max_price):
            continue

        # 4. Preference hard filters
        if req_fragrance_free and not prod.get("fragrance_free", False):
            continue
        if req_cruelty_free and not prod.get("cruelty_free", False):
            continue
        if req_non_comedogenic and not prod.get("non_comedogenic", False):
            continue

        # 5. Sensitivity & safety hard filters
        prod_sens = prod.get("sensitivity_level", "low").lower()
        if sensitivity == "high" and prod_sens == "high":
            continue
        if sensitivity == "high" and not prod.get("fragrance_free", False):
            continue
        if not is_image_backed and prod_sens == "high":
            # In fallback mode without visual confirmation, avoid potent acids/high-risk actives
            continue

        # 6. Skin type biological hard exclusions
        prod_sts = [st.lower() for st in prod.get("skin_types", [])]
        if skin_type == "oily" and prod.get("category") == "Facial Oil" and "oily" not in prod_sts:
            continue
        if skin_type == "dry" and "oily" in prod_sts and "dry" not in prod_sts and "combination" not in prod_sts:
            continue
        if skin_type == "dry" and sensitivity == "high" and "bha" in prod.get("product_tags", []):
            continue

        # 7. User negative feedback exclusion
        fb = user_feedback_map.get(prod.get("id", ""), "")
        if fb in ["not_relevant", "irritating", "dislike"]:
            continue

        eligible.append(prod)

    return eligible, applied_rules


def _compute_image_signal_match(
    product: Dict[str, Any],
    ai_scores: Dict[str, float],
    is_image_backed: bool,
) -> Tuple[float, List[str]]:
    """
    Directly ties product tags & concerns to measured CV image signals (oiliness,
    dryness, redness, pigmentation, dark_spots, acne_like, uneven_texture).
    """
    if not is_image_backed or not ai_scores:
        return 0.50, []

    tags = set(t.lower() for t in product.get("product_tags", []))
    prod_concerns = set(c.lower() for c in product.get("concerns", []))
    matched_signals: List[str] = []

    signal_tag_map = {
        "oiliness": {"oil_control", "sebum_control", "matte_finish", "lightweight", "oil_free", "pore_refining"},
        "dryness": {"hydrating", "barrier_repair", "rich_cream", "emollient", "rich_moisture"},
        "redness": {"calming", "soothing", "anti_redness", "cica", "rosacea_safe", "gentle"},
        "pigmentation": {"brightening", "tone_evening", "spot_corrector", "tone_protection"},
        "dark_spots": {"spot_corrector", "brightening", "tone_evening"},
        "acne_like": {"bha", "pore_clearing", "blemish_support", "oil_control", "calming"},
        "uneven_texture": {"texture_refining", "pha", "exfoliating", "pore_refining"},
        "visible_pores": {"pore_refining", "pore_clearing", "sebum_control"},
        "dullness": {"brightening", "tone_evening", "pha"},
    }

    weighted_hits = 0.0
    total_active_signal = 0.0

    # Sort signals by intensity so dominant detected image cues drive ranking
    for sig_key, sig_val in sorted(ai_scores.items(), key=lambda kv: kv[1], reverse=True):
        if sig_val < 0.34:
            continue
        total_active_signal += sig_val
        expected_tags = signal_tag_map.get(sig_key, set())
        tag_hits = len(tags.intersection(expected_tags))
        concern_hit = 1 if sig_key in prod_concerns else 0

        if tag_hits > 0 or concern_hit > 0:
            contribution = sig_val * min(1.0, 0.45 * concern_hit + 0.32 * tag_hits)
            weighted_hits += contribution
            matched_signals.append(sig_key)

    if total_active_signal <= 0.01:
        return 0.60, []

    score = min(1.0, max(0.15, (weighted_hits / total_active_signal) * 1.35))
    return round(score, 3), matched_signals


def calculate_factor_scores(
    product: Dict[str, Any],
    skin_type: str,
    sensitivity: str,
    prioritized_concerns: List[Dict[str, Any]],
    matched_ingredient_ids: List[str],
    caution_ingredient_ids: List[str],
    ai_scores: Optional[Dict[str, float]] = None,
    is_image_backed: bool = False,
    user_budget_inr: Optional[float] = None,
    fragrance_free_pref: bool = False,
    cruelty_free_pref: bool = False,
    feedback_status: str = "",
) -> Tuple[Dict[str, float], List[str]]:
    """Calculates normalized factor scores across all 7 dimensions."""
    ai_scores = ai_scores or {}
    # 1. Ingredient Match (30%)
    product_ing_ids = set(product.get("ingredient_ids", []))
    matched_set = set(matched_ingredient_ids)
    caution_set = set(caution_ingredient_ids)
    overlap = product_ing_ids.intersection(matched_set)
    caution_overlap = product_ing_ids.intersection(caution_set)

    if not product_ing_ids:
        ingredient_score = 0.40
    else:
        ingredient_score = 0.25 + min(len(overlap) * 0.28, 0.75)
        if caution_overlap:
            ingredient_score = max(0.10, ingredient_score - (len(caution_overlap) * 0.30))

    # 2. Concern Match (25%)
    product_concerns = set(c.lower() for c in product.get("concerns", []))
    concern_score = 0.25
    if prioritized_concerns:
        weighted_c_sum = 0.0
        max_possible = 0.0
        for idx, c in enumerate(prioritized_concerns[:4]):
            ckey = c.get("concern", "").lower()
            tier_w = 1.0 if c.get("priority") == "high" else (0.65 if c.get("priority") == "medium" else 0.30)
            max_possible += tier_w
            if ckey in product_concerns:
                weighted_c_sum += tier_w
        if max_possible > 0:
            concern_score = 0.20 + 0.80 * (weighted_c_sum / max_possible)

    # 3. Skin Type Match (15%)
    prod_sts = [st.lower() for st in product.get("skin_types", [])]
    target_st = skin_type.lower()
    if target_st in prod_sts:
        skin_type_score = 1.0
    elif "all" in prod_sts:
        skin_type_score = 0.88
    elif target_st == "combination" and ("oily" in prod_sts or "dry" in prod_sts):
        skin_type_score = 0.80
    elif "combination" in prod_sts:
        skin_type_score = 0.72
    else:
        skin_type_score = 0.25

    # 4. Image-Derived Signal Match (10%)
    image_signal_score, matched_image_signals = _compute_image_signal_match(
        product=product,
        ai_scores=ai_scores,
        is_image_backed=is_image_backed,
    )

    # 5. Ingredient Compatibility / Sensitivity (10%)
    prod_sens = product.get("sensitivity_level", "low").lower()
    is_ff = bool(product.get("fragrance_free", False))
    if sensitivity == "high":
        compat_score = 1.0 if (prod_sens == "low" and is_ff) else (0.75 if prod_sens == "low" else 0.35)
    elif sensitivity == "medium":
        compat_score = 0.96 if prod_sens == "low" else (0.85 if prod_sens == "medium" else 0.50)
    else:
        compat_score = 0.95
    if caution_overlap:
        compat_score = max(0.20, compat_score - 0.25 * len(caution_overlap))

    # 6. User Preference & Feedback Match (5%)
    pref_score = 0.85
    price_inr = float(product.get("price", 0.0))
    if user_budget_inr and user_budget_inr > 0:
        if price_inr <= user_budget_inr * 0.85:
            pref_score = 1.0
        elif price_inr <= user_budget_inr:
            pref_score = 0.90
        else:
            pref_score = 0.35
    if cruelty_free_pref and not product.get("cruelty_free", False):
        pref_score = max(0.20, pref_score - 0.25)
    if fragrance_free_pref and not is_ff:
        pref_score = max(0.20, pref_score - 0.25)
    if feedback_status == "helpful":
        pref_score = min(1.0, pref_score + 0.15)

    # 7. Product Quality (5%)
    rating = float(product.get("rating", 4.0))
    reviews = int(product.get("review_count", 100))
    quality_score = (min(rating / 5.0, 1.0) * 0.65) + (min(math.log10(max(reviews, 1)) / 4.0, 1.0) * 0.35)

    return {
        "ingredient_match": round(min(max(ingredient_score, 0.0), 1.0), 3),
        "concern_match": round(min(max(concern_score, 0.0), 1.0), 3),
        "skin_type_match": round(min(max(skin_type_score, 0.0), 1.0), 3),
        "image_signal_match": round(image_signal_score, 3),
        "ingredient_compatibility": round(min(max(compat_score, 0.0), 1.0), 3),
        "preference_match": round(min(max(pref_score, 0.0), 1.0), 3),
        "product_quality": round(min(max(quality_score, 0.0), 1.0), 3),
    }, matched_image_signals


def compute_match_tier(score: float) -> Dict[str, Any]:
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
    matched_image_signals: List[str],
    regional_analysis: Dict[str, Any],
    is_image_backed: bool,
    weights: Dict[str, float],
) -> Dict[str, Any]:
    """Generates bespoke recommendation rationale anchored to real stored analysis signals."""
    bullets: List[str] = []

    if is_image_backed and matched_image_signals:
        top_sig = matched_image_signals[0]
        # Locate which facial region exhibited this signal most strongly
        peak_region = None
        peak_val = 0.0
        for rinfo in (regional_analysis or {}).values():
            r_sigs = rinfo.get("signals") or {}
            if r_sigs.get(top_sig, 0.0) > peak_val:
                peak_val = r_sigs[top_sig]
                peak_region = rinfo.get("region")
        sig_label = top_sig.replace("_", " ")
        if peak_region:
            bullets.append(
                f"Matches your observed {sig_label} signal in the {peak_region} region ({int(peak_val * 100)}% intensity)."
            )
        else:
            bullets.append(f"Selected to address your observed {sig_label} visual signal.")
    elif not is_image_backed:
        bullets.append("Matched conservatively to your stated skincare preferences (no visual scan signal applied).")

    if overlap_actives:
        bullets.append(
            f"Contains compatible actives ({', '.join(overlap_actives[:3])}) aligned with your prioritized goals."
        )

    if factor_scores["skin_type_match"] >= 0.80:
        bullets.append(f"Formulation weight and base suit your {skin_type} skin profile.")

    if sensitivity.lower() == "high" and product.get("fragrance_free"):
        bullets.append("Fragrance-free formulation respects your high skin sensitivity.")
    elif product.get("non_comedogenic"):
        bullets.append("Non-comedogenic formulation designed not to congest pores.")

    caution_note = None
    if caution_actives:
        caution_note = (
            f"Notice: Contains {', '.join(caution_actives)} — introduce gradually and patch test first."
        )

    score_pct = int(round(sum(factor_scores[k] * weights[k] for k in weights) * 100))
    if is_image_backed and matched_image_signals:
        sig_str = " and ".join(s.replace("_", " ") for s in matched_image_signals[:2])
        summary = (
            f"Recommended because your analysis detected elevated {sig_str} cues, and this "
            f"{product.get('category', 'product').lower()} pairs {', '.join(overlap_actives[:2]) or 'barrier-safe ingredients'} "
            f"suited for {skin_type} skin ({score_pct}% match)."
        )
    else:
        summary = (
            f"Conservative preference-based match ({score_pct}%) for {skin_type} skin "
            f"featuring {', '.join(overlap_actives[:2]) or 'gentle barrier ingredients'}."
        )

    return {
        "summary": summary,
        "bullets": bullets,
        "matching_actives": overlap_actives,
        "matched_signals": matched_image_signals,
        "caution_note": caution_note,
        "patch_test_recommended": True,
    }


def _apply_diversity_rerank(scored: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Balances top recommendations across categories and brands when scores are close,
    preventing identical brand/product monotony across disparate users.
    """
    if len(scored) <= 3:
        return scored

    remaining = list(scored)
    reranked: List[Dict[str, Any]] = []
    brand_counts: Dict[str, int] = {}
    cat_counts: Dict[str, int] = {}

    while remaining:
        best_idx = 0
        best_adj = -1.0
        for idx, item in enumerate(remaining):
            base = item["match_percentage"] / 100.0
            b = item.get("brand", "")
            c = item.get("category", "")
            # Mild diversity penalty only inside top slots to ensure variety across cleansers/serums/SPF/moisturizers
            penalty = 0.0
            if len(reranked) < 8:
                penalty += brand_counts.get(b, 0) * 0.025
                penalty += cat_counts.get(c, 0) * 0.04
            adj = base - penalty
            if adj > best_adj:
                best_adj = adj
                best_idx = idx

        chosen = remaining.pop(best_idx)
        reranked.append(chosen)
        b = chosen.get("brand", "")
        c = chosen.get("category", "")
        brand_counts[b] = brand_counts.get(b, 0) + 1
        cat_counts[c] = cat_counts.get(c, 0) + 1

    return reranked


def execute_product_recommendation(
    user_id: str = "demo_user",
    personalization_profile: Optional[Dict[str, Any]] = None,
    ingredient_match_session: Optional[Dict[str, Any]] = None,
    filters: Optional[Dict[str, Any]] = None,
    analysis_record: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Executes filtered, image-linked, diverse product recommendations with full traceability
    and safe fallback when visual skin analysis is unavailable.
    """
    filters = filters or {}
    products = load_master_products_database()

    future_payload = (personalization_profile or {}).get("future_recommendation_payload", {})
    skin_profile = future_payload.get("skin_profile", {})
    skin_type = skin_profile.get("skin_type") or (personalization_profile or {}).get("skin_type") or "combination"
    sensitivity = skin_profile.get("sensitivity") or (personalization_profile or {}).get("sensitivity") or "medium"
    prioritized_concerns = (
        future_payload.get("priorities")
        or (personalization_profile or {}).get("primary_concerns", []) + (personalization_profile or {}).get("secondary_concerns", [])
    )

    ai_scores: Dict[str, float] = {}
    regional_analysis: Dict[str, Any] = {}
    is_image_backed = False

    if analysis_record and analysis_record.get("analysis_status") != "INVALID_IMAGE" and analysis_record.get("scores"):
        ai_scores = analysis_record["scores"]
        regional_analysis = analysis_record.get("regional_analysis", {})
        is_image_backed = True
    elif skin_profile.get("has_reliable_image_analysis") and skin_profile.get("ai_scores"):
        ai_scores = skin_profile["ai_scores"]
        regional_analysis = skin_profile.get("regional_analysis", {})
        is_image_backed = True

    weights = RECOMMENDATION_WEIGHTS if is_image_backed else FALLBACK_CONSERVATIVE_WEIGHTS
    recommendation_mode = "image_personalized" if is_image_backed else "general_preference_fallback"
    fallback_notice = (
        None
        if is_image_backed
        else "Personalized image-based recommendations are temporarily unavailable because reliable visual skin analysis has not been completed. Showing conservative formulations aligned with your stated preferences."
    )

    # Extract preferences & budget
    prefs = skin_profile.get("preferences") or {}
    user_budget = filters.get("max_price")
    if not user_budget and prefs.get("budget"):
        budget_map = {"budget": 500, "moderate": 750, "premium": 1500}
        user_budget = budget_map.get(str(prefs.get("budget")).lower())

    merged_filters = {
        **filters,
        "max_price": user_budget,
        "fragrance_free": filters.get("fragrance_free", prefs.get("fragranceFree", False)),
        "cruelty_free": filters.get("cruelty_free", prefs.get("crueltyFree", False)),
    }

    top_matches = (ingredient_match_session or {}).get("top_matches", [])
    compatible_matches = (ingredient_match_session or {}).get("other_compatible", [])
    caution_matches = (ingredient_match_session or {}).get("use_with_caution", [])

    matched_ingredient_ids = [m.get("ingredient_id") for m in (top_matches + compatible_matches) if m.get("ingredient_id")]
    caution_ingredient_ids = [c.get("ingredient_id") for c in caution_matches if c.get("ingredient_id")]

    user_feedback_map = _get_user_feedback_map(user_id)

    # Step 1: Hard Pre-Filters
    eligible_products, hard_filters_applied = apply_hard_filters(
        products=products,
        skin_type=skin_type,
        sensitivity=sensitivity,
        filters=merged_filters,
        user_feedback_map=user_feedback_map,
        is_image_backed=is_image_backed,
    )

    # If strict filters eliminated everything, relax budget only while preserving safety filters
    if not eligible_products and user_budget:
        relaxed = {**merged_filters, "max_price": None}
        eligible_products, hard_filters_applied = apply_hard_filters(
            products=products,
            skin_type=skin_type,
            sensitivity=sensitivity,
            filters=relaxed,
            user_feedback_map=user_feedback_map,
            is_image_backed=is_image_backed,
        )
        hard_filters_applied.append("Budget filter relaxed to ensure routine coverage")

    # Step 2: Score each eligible product dynamically
    scored_products: List[Dict[str, Any]] = []
    for product in eligible_products:
        factors, matched_sigs = calculate_factor_scores(
            product=product,
            skin_type=skin_type,
            sensitivity=sensitivity,
            prioritized_concerns=prioritized_concerns,
            matched_ingredient_ids=matched_ingredient_ids,
            caution_ingredient_ids=caution_ingredient_ids,
            ai_scores=ai_scores,
            is_image_backed=is_image_backed,
            user_budget_inr=user_budget,
            fragrance_free_pref=bool(merged_filters.get("fragrance_free")),
            cruelty_free_pref=bool(merged_filters.get("cruelty_free")),
            feedback_status=user_feedback_map.get(product.get("id", ""), ""),
        )

        total_score_raw = sum(factors[k] * weights[k] for k in weights)
        match_score_pct = round(total_score_raw * 100, 1)
        tier = compute_match_tier(match_score_pct)

        overlap_actives = [
            ing
            for ing, i_id in zip(product.get("ingredients", []), product.get("ingredient_ids", []))
            if i_id in matched_ingredient_ids
        ] or product.get("ingredients", [])[:2]

        caution_actives = [
            ing
            for ing, i_id in zip(product.get("ingredients", []), product.get("ingredient_ids", []))
            if i_id in caution_ingredient_ids
        ]

        explanations = generate_recommendation_reasons(
            product=product,
            factor_scores=factors,
            skin_type=skin_type,
            sensitivity=sensitivity,
            overlap_actives=overlap_actives,
            caution_actives=caution_actives,
            matched_image_signals=matched_sigs,
            regional_analysis=regional_analysis,
            is_image_backed=is_image_backed,
            weights=weights,
        )

        scored_products.append({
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
        })

    scored_products.sort(key=lambda p: (p["match_percentage"], p.get("rating", 0.0)), reverse=True)
    reranked_top = _apply_diversity_rerank(scored_products)

    grouped_by_category = {
        "cleansers": [p for p in scored_products if p.get("category") == "Cleanser"],
        "serums": [p for p in scored_products if p.get("category") == "Serum"],
        "moisturizers": [p for p in scored_products if p.get("category") == "Moisturizer"],
        "sunscreens": [p for p in scored_products if p.get("category") == "Sunscreen"],
        "toners": [p for p in scored_products if p.get("category") == "Toner"],
        "oils": [p for p in scored_products if p.get("category") == "Facial Oil"],
    }

    top_recommendations = reranked_top[:6]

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

    # Image-to-Recommendation Traceability Chain
    top_detected_signals = [
        {"signal": k, "score": v}
        for k, v in sorted(ai_scores.items(), key=lambda kv: kv[1], reverse=True)
        if v >= 0.34
    ][:4]

    traceability = {
        "recommendation_mode": recommendation_mode,
        "is_image_backed": is_image_backed,
        "fallback_notice": fallback_notice,
        "detected_visual_signals": top_detected_signals,
        "detected_skin_type": skin_type,
        "prioritized_concerns": [c.get("concern") for c in prioritized_concerns[:4]],
        "ingredient_categories": future_payload.get("ingredient_categories", []),
        "hard_filters_applied": hard_filters_applied,
        "filtered_out_count": len(products) - len(eligible_products),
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
        "recommendation_mode": recommendation_mode,
        "fallback_notice": fallback_notice,
        "traceability": traceability,
        "top_recommendations": top_recommendations,
        "grouped_by_category": grouped_by_category,
        "all_products_ranked": scored_products,
        "routine_core_picks": routine_core_picks,
        "future_routine_payload": future_routine_payload,
        "scoring_weights": weights,
        "total_products_evaluated": len(products),
        "total_products_matched": len(scored_products),
        "disclaimer": NON_MEDICAL_PRODUCT_DISCLAIMER,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    PRODUCT_RECOMMENDATIONS_DB[recommendation_id] = result
    return result


def get_recommendation_by_id(rec_id: str) -> Optional[Dict[str, Any]]:
    return PRODUCT_RECOMMENDATIONS_DB.get(rec_id)


def get_user_recommendations(user_id: str) -> List[Dict[str, Any]]:
    return [rec for rec in PRODUCT_RECOMMENDATIONS_DB.values() if rec.get("user_id") == user_id]


def compare_products_service(product_ids: List[str]) -> Dict[str, Any]:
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
    product = get_product_by_id(product_id)
    if not product:
        raise ValueError(f"Product '{product_id}' not found.")
    if user_id not in SAVED_PRODUCTS_DB:
        SAVED_PRODUCTS_DB[user_id] = []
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
    return SAVED_PRODUCTS_DB.get(user_id, [])


def remove_user_saved_product(user_id: str, product_id: str) -> bool:
    if user_id not in SAVED_PRODUCTS_DB:
        return False
    initial_len = len(SAVED_PRODUCTS_DB[user_id])
    SAVED_PRODUCTS_DB[user_id] = [
        item for item in SAVED_PRODUCTS_DB[user_id]
        if item.get("product_id") != product_id and item.get("id") != product_id
    ]
    return len(SAVED_PRODUCTS_DB[user_id]) < initial_len
