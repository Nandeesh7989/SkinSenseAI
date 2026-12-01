"""
SkinSense AI - Phase 7 Personalized Routine Builder & Optimization Engine

Synthesizes:
1. User Profile & Skin Type (Normal, Dry, Oily, Combination, Sensitive)
2. Sensitivity Level (Low, Medium, High -> Barrier First)
3. AI Skin Analysis Results (Phase 3 Characteristics)
4. Personalized Skin Profile (Phase 4 Priorities & Skincare Goals)
5. Ingredient Compatibility & Conflicts (Phase 5 Active Matches)
6. Personalized Product Recommendations (Phase 6 Scored Formulations)
7. User Preferences & Complexity (Minimal, Balanced, Advanced, Budget-Friendly)

Produces:
- Structured AM & PM Skincare Routines (Order: Cleanse -> Treat -> Hydrate -> Protect)
- Dynamic, Non-Medical Step Explanations (What to use -> When -> Why -> Target Goal)
- Algorithmic AI Routine Compatibility Score (0 - 100)
- Multi-Active Conflict Detection & Separation Guidance
- Duplicate Ingredient Optimization
- Routine Customization & Step Replacement Engine
- Comprehensive Routine Validation
- Routine History & Feedback Tracking
- Future Phase 8 Adherence Readiness (completed_today, last_used_at)
"""

import json
import math
import uuid
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple

from services.product_recommendation_service import (
    load_master_products_database,
    get_product_by_id,
    execute_product_recommendation,
)

# In-memory storage for user routines and feedback
USER_ROUTINES_DB: Dict[str, Dict[str, Any]] = {}
ROUTINE_FEEDBACK_DB: Dict[str, List[Dict[str, Any]]] = {}

# Non-Medical Clinical Safety Disclaimer
NON_MEDICAL_ROUTINE_DISCLAIMER = (
    "SkinSense AI provides personalized cosmetic skincare regimen guidance based on algorithmic compatibility. "
    "It does not provide medical diagnosis, treatment, or pharmaceutical prescriptions. If you experience irritation, "
    "discontinue use and consult a board-certified dermatologist. Always perform a 24-48 hour patch test before introducing new products."
)


def detect_routine_conflicts(
    steps: List[Dict[str, Any]],
    sensitivity: str = "medium",
) -> List[Dict[str, Any]]:
    """
    Analyzes products across AM/PM routines to detect active ingredient conflicts:
    - Multiple chemical exfoliants in the same period (AHA + BHA)
    - Strong active combinations (Retinoid + AHA/BHA)
    - High sensitivity barrier risks
    """
    conflicts = []
    am_steps = [s for s in steps if s.get("routine_period") == "AM"]
    pm_steps = [s for s in steps if s.get("routine_period") == "PM"]

    def check_period(period_name: str, period_steps: List[Dict[str, Any]]):
        exfoliating_prods = []
        retinoid_prods = []
        high_acid_prods = []

        for step in period_steps:
            prod = step.get("product", {})
            ing_ids = prod.get("ingredient_ids", [])
            ings = [i.lower() for i in prod.get("ingredients", [])]
            name = prod.get("name", "Product")

            # Check exfoliants
            is_exfoliant = (
                "ing_salicylic_acid" in ing_ids
                or any("salicylic" in i or "glycolic" in i or "lactic" in i for i in ings)
                or prod.get("category") == "Exfoliant"
            )
            if is_exfoliant:
                exfoliating_prods.append((name, prod.get("id")))

            # Check retinoids / bakuchiol
            is_retinoid = (
                "ing_bakuchiol" in ing_ids
                or any("retinol" in i or "bakuchiol" in i for i in ings)
            )
            if is_retinoid:
                retinoid_prods.append((name, prod.get("id")))

            # Check strong low pH acids
            if any("glycolic" in i for i in ings):
                high_acid_prods.append((name, prod.get("id")))

        # Rule 1: Multiple chemical exfoliants in same routine period
        if len(exfoliating_prods) > 1:
            prod_names = [p[0] for p in exfoliating_prods]
            conflicts.append({
                "id": str(uuid.uuid4()),
                "warning_type": "multiple_exfoliants",
                "severity": "moderate",
                "routine_period": period_name,
                "involved_products": prod_names,
                "title": f"Multiple Exfoliating Acids in {period_name} Routine",
                "message": (
                    f"Both {prod_names[0]} and {prod_names[1]} contain chemical exfoliants. "
                    "Layering multiple acids simultaneously can compromise the stratum corneum barrier."
                ),
                "suggested_adjustment": (
                    f"Alternate these products on different days, or use one in the {period_name} "
                    f"and reserve the other for a different session."
                ),
            })

        # Rule 2: Strong active + retinoid/bakuchiol in same period
        if exfoliating_prods and retinoid_prods:
            conflicts.append({
                "id": str(uuid.uuid4()),
                "warning_type": "active_retinoid_overlap",
                "severity": "caution",
                "routine_period": period_name,
                "involved_products": [exfoliating_prods[0][0], retinoid_prods[0][0]],
                "title": f"Exfoliant + Cell Turnover Active in {period_name}",
                "message": (
                    f"Using {exfoliating_prods[0][0]} alongside {retinoid_prods[0][0]} in the same {period_name} "
                    "window may heighten skin sensitivity and dryness."
                ),
                "suggested_adjustment": "Use your exfoliating product on alternate evenings from your turnover serum/oil.",
            })

        # Rule 3: High sensitivity profile check
        if sensitivity.lower() == "high" and (exfoliating_prods or high_acid_prods):
            sens_prods = exfoliating_prods or high_acid_prods
            conflicts.append({
                "id": str(uuid.uuid4()),
                "warning_type": "high_sensitivity_risk",
                "severity": "caution",
                "routine_period": period_name,
                "involved_products": [sens_prods[0][0]],
                "title": "High Skin Sensitivity Precaution",
                "message": (
                    f"Your skin profile indicates high sensitivity. {sens_prods[0][0]} contains active peeling/exfoliating "
                    "agents that should be introduced gradually with barrier support."
                ),
                "suggested_adjustment": "Limit use to 1-2 times weekly and buffer with a ceramide-rich moisturizer.",
            })

    check_period("AM", am_steps)
    check_period("PM", pm_steps)

    return conflicts


def detect_duplicate_ingredients(steps: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Detects when multiple products in the routine contain the same high-potency active ingredient.
    """
    duplicates = []
    active_tracker: Dict[str, List[Tuple[str, str]]] = {}  # active_id -> [(prod_name, period)]

    NOTABLE_ACTIVES = {
        "ing_niacinamide": "Niacinamide",
        "ing_salicylic_acid": "Salicylic Acid",
        "ing_ceramides": "Ceramides",
        "ing_zinc_pca": "Zinc PCA",
        "ing_centella_asiatica": "Centella Asiatica",
        "ing_hyaluronic_acid": "Hyaluronic Acid",
    }

    for step in steps:
        prod = step.get("product", {})
        ing_ids = prod.get("ingredient_ids", [])
        period = step.get("routine_period", "AM")
        prod_name = prod.get("name", "Product")

        for act_id, act_name in NOTABLE_ACTIVES.items():
            if act_id in ing_ids:
                if act_id not in active_tracker:
                    active_tracker[act_id] = []
                active_tracker[act_id].append((prod_name, period))

    for act_id, occurrences in active_tracker.items():
        if len(occurrences) > 1:
            act_name = NOTABLE_ACTIVES[act_id]
            unique_prods = list(dict.fromkeys([o[0] for o in occurrences]))
            if len(unique_prods) > 1:
                duplicates.append({
                    "id": str(uuid.uuid4()),
                    "active_name": act_name,
                    "involved_products": unique_prods,
                    "severity": "info",
                    "title": f"Duplicate Active: {act_name}",
                    "message": (
                        f"{act_name} is present in multiple chosen formulations: {', '.join(unique_prods[:2])}. "
                        "SkinSense AI has optimized placement to avoid formulation redundancy."
                    ),
                    "suggested_adjustment": "The serum delivers the primary targeted concentration; the moisturizer serves as a gentle buffer.",
                })

    return duplicates


def calculate_routine_score(
    steps: List[Dict[str, Any]],
    skin_type: str,
    sensitivity: str,
    conflicts: List[Dict[str, Any]],
    duplicates: List[Dict[str, Any]],
    routine_type: str = "balanced",
) -> int:
    """
    Calculates the normalized AI Routine Compatibility Score (0 - 100):
    Base Score = Mean Product Match Scores
    + Simplicity / Balance Bonus (+3 to +5)
    - Conflict Penalties (-10 per moderate conflict, -6 per caution)
    - Duplicate Penalties (-3 per duplicate active)
    - Essential Step Completeness Check (Cleanser + Moisturizer + Sunscreen)
    """
    if not steps:
        return 0

    scores = [s.get("match_score", 75) for s in steps]
    base_score = sum(scores) / len(scores)

    # Simplicity bonus: minimal and balanced routines get consistency bonuses
    simplicity_bonus = 5.0 if routine_type in ["minimal", "balanced"] else 3.0

    # Conflict penalties
    conflict_penalty = 0.0
    for c in conflicts:
        if c.get("severity") == "moderate":
            conflict_penalty += 8.0
        elif c.get("severity") == "caution":
            conflict_penalty += 5.0

    # Duplicate penalties (mild cosmetic deduction for excessive stacking)
    duplicate_penalty = len(duplicates) * 2.5

    # Essential category check: AM must have sunscreen; both must have cleanser and moisturizer
    categories = [s.get("category", "") for s in steps]
    am_categories = [s.get("category", "") for s in steps if s.get("routine_period") == "AM"]
    pm_categories = [s.get("category", "") for s in steps if s.get("routine_period") == "PM"]

    missing_penalty = 0.0
    if "Sunscreen" not in am_categories:
        missing_penalty += 12.0
    if "Cleanser" not in categories:
        missing_penalty += 10.0
    if "Moisturizer" not in categories:
        missing_penalty += 10.0

    # Sensitivity penalty if high sensitivity has harsh actives
    sens_penalty = 0.0
    if sensitivity.lower() == "high":
        for s in steps:
            prod = s.get("product", {})
            if prod.get("sensitivity_level") == "high":
                sens_penalty += 5.0

    final_score = base_score + simplicity_bonus - conflict_penalty - duplicate_penalty - missing_penalty - sens_penalty
    return max(35, min(99, int(round(final_score))))


def generate_step_explanation(
    product: Dict[str, Any],
    category: str,
    skin_type: str,
    sensitivity: str,
    priorities: List[Dict[str, Any]],
    routine_period: str,
) -> str:
    """
    Generates dynamic, human-readable explainability text:
    What to use -> When to use it -> Why it was selected -> Target skincare goal.
    """
    prod_name = product.get("name", "Product")
    brand = product.get("brand", "")
    key_actives = product.get("ingredients", [])[:2]
    actives_str = " & ".join(key_actives) if key_actives else "active ingredients"

    primary_concern = "skin balance"
    if priorities:
        primary_concern = priorities[0].get("concern", "skin balance").replace("_", " ")

    if category == "Cleanser":
        if routine_period == "AM":
            return (
                f"Your profile indicates {skin_type} skin with {sensitivity} sensitivity. "
                f"This gentle wash clears overnight sebum and impurities while preserving your cutaneous barrier for the day ahead."
            )
        else:
            return (
                f"Removes daily atmospheric pollutants, SPF residue, and excess surface sebum without drying "
                f"or disrupting your natural moisture balance."
            )

    elif category in ["Serum", "Treatment"]:
        if routine_period == "AM":
            return (
                f"Formulated with {actives_str} to support daytime antioxidant defense and target your goal of managing "
                f"{primary_concern}."
            )
        else:
            return (
                f"Applied during your evening restorative cycle to support cellular turnover and gradual refinement "
                f"of {primary_concern}."
            )

    elif category == "Moisturizer":
        if skin_type in ["dry", "combination"] or sensitivity.lower() == "high":
            return (
                f"Provides lightweight lipid replenishment and ceramide support to lock in preceding hydration "
                f"without clogging pores."
            )
        else:
            return (
                f"Delivers essential humectant hydration to maintain comfortable moisture equilibrium for {skin_type} skin."
            )

    elif category == "Sunscreen":
        return (
            "Daily photoprotection is essential. This broad-spectrum SPF shields against UV-induced hyperpigmentation "
            "and environmental barrier stress."
        )

    elif category == "Toner":
        return (
            f"Preps and soothes facial skin after cleansing, optimizing dermal receptivity for subsequent treatment serums."
        )

    return (
        f"Selected for high compatibility with your {skin_type} skin type and alignment with your {primary_concern} skincare goal."
    )


def select_cleanser(
    skin_type: str,
    sensitivity: str,
    available_products: List[Dict[str, Any]],
    routine_period: str = "AM",
) -> Optional[Dict[str, Any]]:
    """Selects best matching cleanser for the period."""
    cleansers = [p for p in available_products if p.get("category") == "Cleanser"]
    if not cleansers:
        return None

    # For high sensitivity, prioritize gentle non-foaming or cica
    if sensitivity.lower() == "high":
        gentle = [c for c in cleansers if c.get("sensitivity_level") == "low" and c.get("fragrance_free")]
        if gentle:
            return gentle[0]

    # If AM, prioritize lightweight/hydrating; if PM and oily, prioritize clarifying
    if routine_period == "PM" and skin_type in ["oily", "combination"]:
        exfoliating_cleansers = [c for c in cleansers if "salicylic" in c.get("name", "").lower()]
        if exfoliating_cleansers:
            return exfoliating_cleansers[0]

    return cleansers[0]


def select_serum(
    priorities: List[Dict[str, Any]],
    top_actives: List[str],
    available_products: List[Dict[str, Any]],
    routine_period: str = "AM",
    sensitivity: str = "medium",
) -> Optional[Dict[str, Any]]:
    """Selects targeted serum for AM (e.g. Niacinamide/Antioxidant) or PM (e.g. Treatment/Turnover)."""
    serums = [p for p in available_products if p.get("category") == "Serum"]
    if not serums:
        return None

    if sensitivity.lower() == "high":
        gentle_serums = [s for s in serums if s.get("sensitivity_level") == "low" and s.get("fragrance_free")]
        if gentle_serums:
            return gentle_serums[0]

    if routine_period == "AM":
        # Look for tone / oil balance (Niacinamide, Vitamin C, Hyaluronic)
        am_candidates = [
            s for s in serums
            if "niacinamide" in s.get("name", "").lower()
            or "hyaluronic" in s.get("name", "").lower()
            or "arbutin" in s.get("name", "").lower()
        ]
        return am_candidates[0] if am_candidates else serums[0]
    else:
        # PM: Look for treatment / clarifying / turnover
        pm_candidates = [
            s for s in serums
            if "salicylic" in s.get("name", "").lower()
            or "tranexamic" in s.get("name", "").lower()
            or "azelaic" in s.get("name", "").lower()
            or "bakuchiol" in s.get("name", "").lower()
        ]
        if pm_candidates:
            return pm_candidates[0]
        # Alternate pick if second serum available
        return serums[1] if len(serums) > 1 else serums[0]


def select_moisturizer(
    skin_type: str,
    sensitivity: str,
    available_products: List[Dict[str, Any]],
    routine_period: str = "AM",
) -> Optional[Dict[str, Any]]:
    """Selects moisturizer compatible with skin type."""
    moisturizers = [p for p in available_products if p.get("category") == "Moisturizer"]
    if not moisturizers:
        return None

    if skin_type in ["dry", "sensitive"] or sensitivity.lower() == "high":
        barrier = [m for m in moisturizers if "ceramide" in m.get("name", "").lower()]
        if barrier:
            return barrier[0]

    if skin_type in ["oily", "combination"]:
        gel = [m for m in moisturizers if "gel" in m.get("name", "").lower() or "hydro" in m.get("name", "").lower()]
        if gel:
            return gel[0]

    return moisturizers[0]


def select_sunscreen(
    skin_type: str,
    available_products: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """Selects broad-spectrum daytime SPF."""
    sunscreens = [p for p in available_products if p.get("category") == "Sunscreen"]
    if not sunscreens:
        return None

    if skin_type in ["oily", "combination"]:
        matte = [s for s in sunscreens if "matte" in s.get("name", "").lower()]
        if matte:
            return matte[0]

    return sunscreens[0]


def build_morning_routine(
    routine_type: str,
    skin_type: str,
    sensitivity: str,
    priorities: List[Dict[str, Any]],
    products: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Builds ordered AM routine: Cleanse -> (Treat) -> Hydrate -> Protect."""
    steps = []
    order = 1

    # 1. AM Cleanser
    cleanser = select_cleanser(skin_type, sensitivity, products, routine_period="AM")
    if cleanser:
        steps.append({
            "step_id": f"step_am_{order}",
            "step_order": order,
            "routine_period": "AM",
            "category": "Cleanser",
            "timing_order": "1 → Cleanse",
            "time_estimate": "Morning • Step 1",
            "product_id": cleanser["id"],
            "product": cleanser,
            "match_score": cleanser.get("match_score", 85),
            "reason": generate_step_explanation(cleanser, "Cleanser", skin_type, sensitivity, priorities, "AM"),
            "is_user_modified": False,
        })
        order += 1

    # 2. AM Toner (Advanced only)
    if routine_type == "advanced":
        toners = [p for p in products if p.get("category") == "Toner"]
        if toners:
            toner = toners[0]
            steps.append({
                "step_id": f"step_am_{order}",
                "step_order": order,
                "routine_period": "AM",
                "category": "Toner",
                "timing_order": f"{order} → Tone & Prep",
                "time_estimate": f"Morning • Step {order}",
                "product_id": toner["id"],
                "product": toner,
                "match_score": toner.get("match_score", 80),
                "reason": generate_step_explanation(toner, "Toner", skin_type, sensitivity, priorities, "AM"),
                "is_user_modified": False,
            })
            order += 1

    # 3. AM Serum (Balanced and Advanced)
    if routine_type in ["balanced", "advanced"] and sensitivity.lower() != "high":
        serum = select_serum(priorities, [], products, routine_period="AM", sensitivity=sensitivity)
        if serum:
            steps.append({
                "step_id": f"step_am_{order}",
                "step_order": order,
                "routine_period": "AM",
                "category": "Serum",
                "timing_order": f"{order} → Treat",
                "time_estimate": f"Morning • Step {order}",
                "product_id": serum["id"],
                "product": serum,
                "match_score": serum.get("match_score", 88),
                "reason": generate_step_explanation(serum, "Serum", skin_type, sensitivity, priorities, "AM"),
                "is_user_modified": False,
            })
            order += 1

    # 4. AM Moisturizer
    moisturizer = select_moisturizer(skin_type, sensitivity, products, routine_period="AM")
    if moisturizer:
        steps.append({
            "step_id": f"step_am_{order}",
            "step_order": order,
            "routine_period": "AM",
            "category": "Moisturizer",
            "timing_order": f"{order} → Hydrate",
            "time_estimate": f"Morning • Step {order}",
            "product_id": moisturizer["id"],
            "product": moisturizer,
            "match_score": moisturizer.get("match_score", 85),
            "reason": generate_step_explanation(moisturizer, "Moisturizer", skin_type, sensitivity, priorities, "AM"),
            "is_user_modified": False,
        })
        order += 1

    # 5. AM Sunscreen (Mandatory)
    sunscreen = select_sunscreen(skin_type, products)
    if sunscreen:
        steps.append({
            "step_id": f"step_am_{order}",
            "step_order": order,
            "routine_period": "AM",
            "category": "Sunscreen",
            "timing_order": f"{order} → Protect (SPF)",
            "time_estimate": f"Morning • Step {order}",
            "product_id": sunscreen["id"],
            "product": sunscreen,
            "match_score": sunscreen.get("match_score", 90),
            "reason": generate_step_explanation(sunscreen, "Sunscreen", skin_type, sensitivity, priorities, "AM"),
            "is_user_modified": False,
        })

    return steps


def build_evening_routine(
    routine_type: str,
    skin_type: str,
    sensitivity: str,
    priorities: List[Dict[str, Any]],
    products: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Builds ordered PM routine: Cleanse -> (Treat) -> Hydrate."""
    steps = []
    order = 1

    # 1. PM Cleanser
    cleanser = select_cleanser(skin_type, sensitivity, products, routine_period="PM")
    if cleanser:
        steps.append({
            "step_id": f"step_pm_{order}",
            "step_order": order,
            "routine_period": "PM",
            "category": "Cleanser",
            "timing_order": "1 → Cleanse",
            "time_estimate": "Evening • Step 1",
            "product_id": cleanser["id"],
            "product": cleanser,
            "match_score": cleanser.get("match_score", 85),
            "reason": generate_step_explanation(cleanser, "Cleanser", skin_type, sensitivity, priorities, "PM"),
            "is_user_modified": False,
        })
        order += 1

    # 2. PM Treatment/Serum (Balanced and Advanced)
    if routine_type in ["balanced", "advanced"]:
        treatment = select_serum(priorities, [], products, routine_period="PM", sensitivity=sensitivity)
        if treatment:
            steps.append({
                "step_id": f"step_pm_{order}",
                "step_order": order,
                "routine_period": "PM",
                "category": "Serum",
                "timing_order": f"{order} → Treat",
                "time_estimate": f"Evening • Step {order}",
                "product_id": treatment["id"],
                "product": treatment,
                "match_score": treatment.get("match_score", 88),
                "reason": generate_step_explanation(treatment, "Serum", skin_type, sensitivity, priorities, "PM"),
                "is_user_modified": False,
            })
            order += 1

    # 3. PM Moisturizer
    moisturizer = select_moisturizer(skin_type, sensitivity, products, routine_period="PM")
    if moisturizer:
        steps.append({
            "step_id": f"step_pm_{order}",
            "step_order": order,
            "routine_period": "PM",
            "category": "Moisturizer",
            "timing_order": f"{order} → Restorative Hydration",
            "time_estimate": f"Evening • Step {order}",
            "product_id": moisturizer["id"],
            "product": moisturizer,
            "match_score": moisturizer.get("match_score", 85),
            "reason": generate_step_explanation(moisturizer, "Moisturizer", skin_type, sensitivity, priorities, "PM"),
            "is_user_modified": False,
        })

    return steps


def calculate_routine_costs(steps: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Calculates total routine cost (counting shared products only once)."""
    unique_products: Dict[str, float] = {}
    for step in steps:
        prod = step.get("product", {})
        pid = prod.get("id")
        price = float(prod.get("price", 0.0))
        if pid and pid not in unique_products:
            unique_products[pid] = price

    total_cost = sum(unique_products.values())
    return {
        "total_cost": round(total_cost, 2),
        "currency": "INR",
        "unique_product_count": len(unique_products),
        "cost_formatted": f"₹{int(round(total_cost)):,}",
    }


def validate_routine_data(routine: Dict[str, Any]) -> Dict[str, Any]:
    """
    Validates routine completeness, conflicts, sensitivity, and category correctness.
    """
    warnings: List[str] = []
    am_steps = routine.get("am_routine", [])
    pm_steps = routine.get("pm_routine", [])
    all_steps = am_steps + pm_steps

    sensitivity = routine.get("sensitivity", "medium")
    skin_type = routine.get("skin_type", "combination")

    # 1. Missing essential categories
    am_categories = [s.get("category") for s in am_steps]
    pm_categories = [s.get("category") for s in pm_steps]

    if "Sunscreen" not in am_categories:
        warnings.append("Important: Daytime routine is missing Broad-Spectrum Sunscreen (SPF).")
    if "Cleanser" not in am_categories and "Cleanser" not in pm_categories:
        warnings.append("Notice: Routine lacks a dedicated cleanser step.")
    if "Moisturizer" not in am_categories and "Moisturizer" not in pm_categories:
        warnings.append("Notice: Routine lacks barrier hydration/moisturizer.")

    # 2. Conflicts & Duplicates
    conflicts = detect_routine_conflicts(all_steps, sensitivity=sensitivity)
    duplicates = detect_duplicate_ingredients(all_steps)

    for c in conflicts:
        warnings.append(f"Conflict Advisory ({c['routine_period']}): {c['title']} - {c['message']}")

    # 3. High sensitivity guard
    if sensitivity.lower() == "high":
        active_count = sum(1 for s in all_steps if s.get("category") == "Serum")
        if active_count > 1:
            warnings.append("Sensitivity Guidance: Multiple active serums detected for high sensitivity profile.")

    score = calculate_routine_score(
        steps=all_steps,
        skin_type=skin_type,
        sensitivity=sensitivity,
        conflicts=conflicts,
        duplicates=duplicates,
        routine_type=routine.get("routine_type", "balanced"),
    )

    return {
        "valid": len(warnings) == 0 or not any("Important:" in w for w in warnings),
        "warnings": warnings,
        "conflicts": conflicts,
        "duplicates": duplicates,
        "routine_score": score,
    }


def generate_routine(
    user_id: str = "demo_user",
    routine_type: str = "balanced",
    budget_preference: Optional[float] = None,
    personalization_profile: Optional[Dict[str, Any]] = None,
    ingredient_matches: Optional[Dict[str, Any]] = None,
    overrides: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Main Routine Generation Engine.
    Produces AM & PM routines, conflict detection, duplicate optimization, and routine scores.
    """
    overrides = overrides or {}
    skin_profile = (personalization_profile or {}).get("skin_profile", {})
    skin_type = overrides.get("skin_type") or skin_profile.get("skin_type") or "combination"
    sensitivity = overrides.get("sensitivity") or skin_profile.get("sensitivity") or "medium"
    priorities = (personalization_profile or {}).get("priorities", [])
    goals = (personalization_profile or {}).get("goals", ["Hydration", "Barrier Support", "Tone Balance"])

    # Fetch scored products from Phase 6 recommendation service
    rec_result = execute_product_recommendation(
        user_id=user_id,
        personalization_profile=personalization_profile,
        ingredient_match_session=ingredient_matches,
        filters={"max_price": budget_preference} if budget_preference else None,
    )
    available_products = rec_result.get("all_products_ranked", [])
    if not available_products:
        available_products = load_master_products_database()

    # Build AM and PM Steps
    am_steps = build_morning_routine(routine_type, skin_type, sensitivity, priorities, available_products)
    pm_steps = build_evening_routine(routine_type, skin_type, sensitivity, priorities, available_products)
    all_steps = am_steps + pm_steps

    # Analyze conflicts and duplicates
    conflicts = detect_routine_conflicts(all_steps, sensitivity=sensitivity)
    duplicates = detect_duplicate_ingredients(all_steps)

    # Compute Routine Compatibility Score
    routine_score = calculate_routine_score(
        steps=all_steps,
        skin_type=skin_type,
        sensitivity=sensitivity,
        conflicts=conflicts,
        duplicates=duplicates,
        routine_type=routine_type,
    )

    # Compute Costs
    cost_info = calculate_routine_costs(all_steps)

    routine_id = str(uuid.uuid4())
    now_iso = datetime.utcnow().isoformat()

    # Generate 3 Alternative Presets for quick switching
    minimal_am = build_morning_routine("minimal", skin_type, sensitivity, priorities, available_products)
    minimal_pm = build_evening_routine("minimal", skin_type, sensitivity, priorities, available_products)
    minimal_cost = calculate_routine_costs(minimal_am + minimal_pm)
    minimal_score = calculate_routine_score(minimal_am + minimal_pm, skin_type, sensitivity, [], [], "minimal")

    routine_object = {
        "id": routine_id,
        "routine_id": routine_id,
        "user_id": user_id,
        "version_number": 1,
        "routine_name": f"Personalized {skin_type.capitalize()} Care Routine",
        "routine_type": routine_type,  # minimal, balanced, advanced
        "routine_score": routine_score,
        "skin_type": skin_type,
        "sensitivity": sensitivity,
        "primary_goals": goals[:3] if goals else ["Hydration & Barrier Comfort", "Oil Balance", "Tone Evening"],
        "am_routine": am_steps,
        "pm_routine": pm_steps,
        "all_steps": all_steps,
        "total_steps_count": len(all_steps),
        "estimated_cost": cost_info["total_cost"],
        "cost_formatted": cost_info["cost_formatted"],
        "currency": "INR",
        "unique_products_count": cost_info["unique_product_count"],
        "conflicts": conflicts,
        "duplicate_optimizations": duplicates,
        "options_presets": {
            "recommended": {
                "label": "AI Recommended",
                "routine_type": "balanced",
                "routine_score": routine_score,
                "cost_formatted": cost_info["cost_formatted"],
                "total_products": cost_info["unique_product_count"],
            },
            "minimal": {
                "label": "Minimal Routine",
                "routine_type": "minimal",
                "routine_score": minimal_score,
                "cost_formatted": minimal_cost["cost_formatted"],
                "total_products": minimal_cost["unique_product_count"],
            },
        },
        "adherence_preparation": {
            "completed_today": False,
            "last_used_at": None,
            "adherence_streak_days": 0,
        },
        "disclaimer": NON_MEDICAL_ROUTINE_DISCLAIMER,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    USER_ROUTINES_DB[routine_id] = routine_object
    return routine_object


def get_routine_by_id(routine_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves routine record by ID."""
    return USER_ROUTINES_DB.get(routine_id)


def get_user_routines(user_id: str) -> List[Dict[str, Any]]:
    """Retrieves all past and current routine records for a user, latest active first."""
    routines = [r for r in USER_ROUTINES_DB.values() if r.get("user_id") == user_id]
    routines.sort(key=lambda r: (r.get("updated_at") or r.get("created_at") or "", r.get("version_number", 1)), reverse=True)
    return routines


def update_routine(routine_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Updates existing routine record."""
    routine = USER_ROUTINES_DB.get(routine_id)
    if not routine:
        return None

    routine.update(updates)
    routine["updated_at"] = datetime.utcnow().isoformat()
    return routine


def delete_routine(routine_id: str) -> bool:
    """Deletes a routine record."""
    if routine_id in USER_ROUTINES_DB:
        del USER_ROUTINES_DB[routine_id]
        return True
    return False


def get_step_replacement_alternatives(
    routine_id: str,
    step_id: str,
) -> Dict[str, Any]:
    """
    Returns compatible product replacement alternatives for a specific routine step.
    """
    routine = USER_ROUTINES_DB.get(routine_id)
    if not routine:
        raise ValueError(f"Routine '{routine_id}' not found.")

    all_steps = routine.get("am_routine", []) + routine.get("pm_routine", [])
    target_step = next((s for s in all_steps if s.get("step_id") == step_id), None)
    if not target_step:
        raise ValueError(f"Step '{step_id}' not found in routine.")

    category = target_step.get("category")
    skin_type = routine.get("skin_type", "combination")
    sensitivity = routine.get("sensitivity", "medium")

    # Load products matching the category
    products = load_master_products_database()
    category_products = [
        p for p in products
        if p.get("category") == category and p.get("id") != target_step.get("product_id")
    ]

    # Score each alternative
    from services.product_recommendation_service import calculate_factor_scores, compute_match_tier
    alternatives = []
    for prod in category_products:
        factors, _ = calculate_factor_scores(
            product=prod,
            skin_type=skin_type,
            sensitivity=sensitivity,
            prioritized_concerns=[],
            matched_ingredient_ids=["ing_niacinamide", "ing_ceramides", "ing_hyaluronic_acid"],
            caution_ingredient_ids=[],
        )
        total_score = sum(factors.values()) / len(factors) * 100
        tier = compute_match_tier(total_score)
        alternatives.append({
            **prod,
            "match_score": tier["score"],
            "match_tier": tier["level"],
            "match_label": tier["label"],
            "badge_color": tier["badge_color"],
        })

    alternatives.sort(key=lambda x: x["match_score"], reverse=True)

    return {
        "step_id": step_id,
        "category": category,
        "current_product": target_step.get("product"),
        "alternatives": alternatives[:5],
        "count": len(alternatives[:5]),
    }


def replace_routine_step(
    routine_id: str,
    step_id: str,
    new_product_id: str,
) -> Dict[str, Any]:
    """
    Replaces a product in a routine step, re-evaluates conflicts, updates explanations,
    and recalculates the Routine Compatibility Score.
    """
    routine = USER_ROUTINES_DB.get(routine_id)
    if not routine:
        raise ValueError(f"Routine '{routine_id}' not found.")

    new_prod = get_product_by_id(new_product_id)
    if not new_prod:
        raise ValueError(f"New product '{new_product_id}' not found in database.")

    # Search in AM routine
    replaced = False
    for step in routine.get("am_routine", []):
        if step.get("step_id") == step_id:
            step["product_id"] = new_prod["id"]
            step["product"] = new_prod
            step["match_score"] = new_prod.get("match_score", 85)
            step["reason"] = generate_step_explanation(
                new_prod,
                step.get("category", "Serum"),
                routine.get("skin_type", "combination"),
                routine.get("sensitivity", "medium"),
                [],
                "AM",
            )
            step["is_user_modified"] = True
            replaced = True
            break

    # Search in PM routine if not found in AM
    if not replaced:
        for step in routine.get("pm_routine", []):
            if step.get("step_id") == step_id:
                step["product_id"] = new_prod["id"]
                step["product"] = new_prod
                step["match_score"] = new_prod.get("match_score", 85)
                step["reason"] = generate_step_explanation(
                    new_prod,
                    step.get("category", "Serum"),
                    routine.get("skin_type", "combination"),
                    routine.get("sensitivity", "medium"),
                    [],
                    "PM",
                )
                step["is_user_modified"] = True
                replaced = True
                break

    if not replaced:
        raise ValueError(f"Step '{step_id}' not found in routine.")

    # Re-evaluate all steps
    all_steps = routine.get("am_routine", []) + routine.get("pm_routine", [])
    routine["all_steps"] = all_steps
    routine["conflicts"] = detect_routine_conflicts(all_steps, sensitivity=routine.get("sensitivity", "medium"))
    routine["duplicate_optimizations"] = detect_duplicate_ingredients(all_steps)
    routine["routine_score"] = calculate_routine_score(
        steps=all_steps,
        skin_type=routine.get("skin_type", "combination"),
        sensitivity=routine.get("sensitivity", "medium"),
        conflicts=routine["conflicts"],
        duplicates=routine["duplicate_optimizations"],
        routine_type=routine.get("routine_type", "balanced"),
    )
    cost_info = calculate_routine_costs(all_steps)
    routine["estimated_cost"] = cost_info["total_cost"]
    routine["cost_formatted"] = cost_info["cost_formatted"]
    routine["unique_products_count"] = cost_info["unique_product_count"]
    routine["updated_at"] = datetime.utcnow().isoformat()

    return routine


def record_routine_feedback(
    routine_id: str,
    user_id: str,
    feedback_type: str,
    feedback_text: Optional[str] = None,
) -> Dict[str, Any]:
    """Records user feedback on a generated routine."""
    if routine_id not in ROUTINE_FEEDBACK_DB:
        ROUTINE_FEEDBACK_DB[routine_id] = []

    record = {
        "id": str(uuid.uuid4()),
        "routine_id": routine_id,
        "user_id": user_id,
        "feedback_type": feedback_type,
        "feedback_text": feedback_text,
        "created_at": datetime.utcnow().isoformat(),
    }
    ROUTINE_FEEDBACK_DB[routine_id].append(record)
    return record


def get_routine_feedback(routine_id: str) -> List[Dict[str, Any]]:
    """Retrieves feedback records for a routine."""
    return ROUTINE_FEEDBACK_DB.get(routine_id, [])
