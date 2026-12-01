"""
SkinSense AI - Phase 5 Ingredient Intelligence & Compatibility Engine
Synthesizes:
1. User Skin Profile (Skin type, Sensitivity)
2. Prioritized Concerns (High / Medium / Low with AI Signals & User Reports)
3. Skincare Goals
4. Routine Structure (AM / PM)
Outputs:
- Reusable Ingredient Matching Database
- Compatibility Scoring:
    compatibility_score = (concern_relevance * 0.35)
                        + (skin_type_match * 0.20)
                        + (sensitivity_compatibility * 0.20)
                        + (goal_alignment * 0.15)
                        + (routine_compatibility * 0.10)
- Classification into: Highly Compatible, Compatible, Use With Caution, Low Compatibility
- Sensitivity-aware adjustment (Barrier first for high sensitivity)
- Conflict & Interaction Detection
- Routine Placement & Suggested Frequency
- Transparent "Why This Ingredient?" Explanations
- Phase 6 Product Recommendation Handshake Payload
"""

import json
import uuid
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, List, Optional

# In-memory storage for ingredient matching results
INGREDIENT_MATCHES_DB: Dict[str, Dict[str, Any]] = {}

# Configurable Compatibility Scoring Weights
COMPATIBILITY_WEIGHTS = {
    "concern_relevance": 0.35,
    "skin_type_match": 0.20,
    "sensitivity_compatibility": 0.20,
    "goal_alignment": 0.15,
    "routine_compatibility": 0.10,
}

# Classification Thresholds
THRESHOLD_HIGHLY_COMPATIBLE = 0.80
THRESHOLD_COMPATIBLE = 0.62
THRESHOLD_USE_WITH_CAUTION = 0.45

NON_MEDICAL_INGREDIENT_DISCLAIMER = (
    "Ingredient suitability varies between individuals. SkinSense AI provides personalized "
    "skincare ingredient information and does not provide medical diagnosis, treatment, or prescription advice."
)

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "ingredient_knowledge.json"


def load_ingredient_knowledge_base() -> List[Dict[str, Any]]:
    """Loads master ingredient knowledge base from JSON repository."""
    if DATA_PATH.exists():
        try:
            with open(DATA_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[IngredientService] Error reading JSON knowledge base: {e}")
    return []


# Cached in-memory knowledge base
MASTER_INGREDIENTS = load_ingredient_knowledge_base()


def get_all_ingredients() -> List[Dict[str, Any]]:
    global MASTER_INGREDIENTS
    if not MASTER_INGREDIENTS:
        MASTER_INGREDIENTS = load_ingredient_knowledge_base()
    return MASTER_INGREDIENTS


def get_ingredient_by_id(ingredient_id: str) -> Optional[Dict[str, Any]]:
    ingredients = get_all_ingredients()
    for ing in ingredients:
        if ing["id"] == ingredient_id:
            return ing
    return None


def search_ingredients(query: str) -> List[Dict[str, Any]]:
    """Searches knowledge base by name, INCI name, or category."""
    if not query:
        return get_all_ingredients()
    q = query.strip().lower()
    results = []
    for ing in get_all_ingredients():
        if (
            q in ing["name"].lower()
            or q in ing.get("inci_name", "").lower()
            or q in ing["category"].lower()
            or any(q in c.lower() for c in ing.get("concerns", []))
            or any(q in b.lower() for b in ing.get("benefits", []))
        ):
            results.append(ing)
    return results


def get_all_categories() -> List[str]:
    """Returns unique ingredient categories."""
    categories = set()
    for ing in get_all_ingredients():
        if "category" in ing:
            categories.add(ing["category"])
    return sorted(list(categories))


# ==============================================================================
# COMPATIBILITY SCORING ALGORITHM
# ==============================================================================

def calculate_ingredient_compatibility(
    ingredient: Dict[str, Any],
    profile_data: Dict[str, Any],
    weights: Dict[str, float] = COMPATIBILITY_WEIGHTS,
) -> Dict[str, Any]:
    """
    Computes objective compatibility score (0.00 to 1.00) based on:
    1. Concern relevance (user reported & AI signals)
    2. Skin type match
    3. Sensitivity tolerance
    4. Goal alignment
    5. Routine compatibility
    """
    skin_type = (profile_data.get("skin_type") or "combination").lower()
    sensitivity = (profile_data.get("sensitivity") or "medium").lower()
    priorities = profile_data.get("priorities", [])
    goals = [g.lower() for g in profile_data.get("goals", [])]

    ing_concerns = [c.lower() for c in ingredient.get("concerns", [])]
    ing_skin_types = [st.lower() for st in ingredient.get("skin_types", [])]
    ing_sens_req = ingredient.get("sensitivity_level", "low").lower()

    # 1. Concern Relevance Score (0.0 to 1.0)
    concern_score = 0.25  # baseline
    matching_concerns = []

    for p in priorities:
        c_key = p.get("concern", "").lower()
        if c_key in ing_concerns:
            matching_concerns.append(c_key)
            priority_tier = p.get("priority", "medium")
            ai_sig = p.get("ai_signal", 0.50)
            user_rep = p.get("user_reported", False)

            # Boost proportional to priority tier and AI signal
            tier_mult = 1.0 if priority_tier == "high" else (0.75 if priority_tier == "medium" else 0.45)
            signal_boost = 0.35 + (ai_sig * 0.45) + (0.20 if user_rep else 0.0)
            concern_score = max(concern_score, min(tier_mult * signal_boost, 1.0))

    if not matching_concerns and ing_concerns:
        concern_score = 0.30

    # 2. Skin Type Match Score (0.0 to 1.0)
    if skin_type in ing_skin_types:
        skin_type_score = 1.00
    elif "all" in ing_skin_types:
        skin_type_score = 0.95
    elif skin_type == "combination" and ("oily" in ing_skin_types or "dry" in ing_skin_types):
        skin_type_score = 0.85
    else:
        skin_type_score = 0.40

    # 3. Sensitivity Compatibility Score (0.0 to 1.0)
    # High sensitivity severely penalizes strong active classes and boosts gentle barrier agents
    if sensitivity == "high":
        if ing_sens_req == "low":
            sensitivity_score = 1.00  # Ceramides, Panthenol, Hyaluronic, Cica
        elif ing_sens_req == "medium":
            sensitivity_score = 0.55  # Mild BHA / Azelaic
        else:
            sensitivity_score = 0.15  # Glycolic acid, harsh AHAs
    elif sensitivity == "medium":
        if ing_sens_req == "low":
            sensitivity_score = 1.00
        elif ing_sens_req == "medium":
            sensitivity_score = 0.85
        else:
            sensitivity_score = 0.45
    else:  # low sensitivity
        sensitivity_score = 0.95 if ing_sens_req == "high" else 1.00

    # 4. Goal Alignment Score (0.0 to 1.0)
    goal_score = 0.35
    ing_category = ingredient.get("category", "").lower()
    ing_benefits = " ".join(ingredient.get("benefits", [])).lower()

    for g in goals:
        if (
            ("tone" in g and ("tone" in ing_category or "bright" in ing_benefits))
            or ("dark spot" in g and ("spot" in ing_benefits or "tone" in ing_category))
            or ("oil" in g and ("oil" in ing_category or "sebum" in ing_benefits))
            or ("hydrat" in g and ("hydrat" in ing_category or "moist" in ing_benefits))
            or ("textur" in g and ("smooth" in ing_benefits or "textur" in ing_category))
            or ("calm" in g and ("sooth" in ing_category or "redness" in ing_benefits))
        ):
            goal_score = min(goal_score + 0.30, 1.00)

    # 5. Routine Compatibility Score (0.0 to 1.0)
    routine_pos = ingredient.get("routine_position", ["AM", "PM"])
    if "AM" in routine_pos and "PM" in routine_pos:
        routine_score = 1.00
    elif "AM" in routine_pos:
        routine_score = 0.90
    else:
        routine_score = 0.85

    # Overall Weighted Compatibility Formula
    total_score = (
        (concern_score * weights["concern_relevance"])
        + (skin_type_score * weights["skin_type_match"])
        + (sensitivity_score * weights["sensitivity_compatibility"])
        + (goal_score * weights["goal_alignment"])
        + (routine_score * weights["routine_compatibility"])
    )
    compatibility_score = round(min(max(total_score, 0.10), 0.98), 2)

    # Priority Level Classification
    # If high sensitivity + potent active, force "use_with_caution"
    is_caution_forced = sensitivity == "high" and ing_sens_req in ["high", "medium"] and "exfoliating" in ingredient.get("compatibility_tags", [])

    if is_caution_forced:
        priority_level = "use_with_caution"
        priority_label = "Use With Caution"
    elif compatibility_score >= THRESHOLD_HIGHLY_COMPATIBLE:
        priority_level = "highly_compatible"
        priority_label = "Highly Compatible"
    elif compatibility_score >= THRESHOLD_COMPATIBLE:
        priority_level = "compatible"
        priority_label = "Compatible"
    elif compatibility_score >= THRESHOLD_USE_WITH_CAUTION:
        priority_level = "use_with_caution"
        priority_label = "Use With Caution"
    else:
        priority_level = "low_compatibility"
        priority_label = "Low Compatibility"

    # Qualitative Factor Labels for Explainability
    def to_level_label(val: float) -> str:
        return "High" if val >= 0.75 else ("Moderate" if val >= 0.45 else "Low")

    factor_ratings = {
        "concern_relevance": to_level_label(concern_score),
        "skin_type_match": to_level_label(skin_type_score),
        "sensitivity_compatibility": to_level_label(sensitivity_score),
        "goal_alignment": to_level_label(goal_score),
        "routine_compatibility": to_level_label(routine_score),
    }

    # Generate Explainability Rationale
    why_selected = build_ingredient_explanation(
        ingredient=ingredient,
        matching_concerns=matching_concerns,
        priority_level=priority_level,
        skin_type=skin_type,
        sensitivity=sensitivity,
    )

    return {
        "ingredient_id": ingredient["id"],
        "name": ingredient["name"],
        "inci_name": ingredient.get("inci_name", ingredient["name"]),
        "category": ingredient["category"],
        "description": ingredient["description"],
        "benefits": ingredient.get("benefits", []),
        "concerns": ingredient.get("concerns", []),
        "skin_types": ingredient.get("skin_types", []),
        "compatibility_score": compatibility_score,
        "compatibility_percentage": int(round(compatibility_score * 100)),
        "priority_level": priority_level,
        "priority_label": priority_label,
        "factor_ratings": factor_ratings,
        "raw_factor_scores": {
            "concern_relevance": round(concern_score, 2),
            "skin_type_match": round(skin_type_score, 2),
            "sensitivity_compatibility": round(sensitivity_score, 2),
            "goal_alignment": round(goal_score, 2),
            "routine_compatibility": round(routine_score, 2),
        },
        "routine_placement": ingredient.get("routine_position", ["AM", "PM"]),
        "suggested_frequency": ingredient.get("suggested_frequency", "Daily (AM or PM)"),
        "usage_notes": ingredient.get("usage_notes", ""),
        "why_selected": why_selected,
        "conflicts": ingredient.get("conflicts", []),
        "compatibility_tags": ingredient.get("compatibility_tags", []),
    }


def build_ingredient_explanation(
    ingredient: Dict[str, Any],
    matching_concerns: List[str],
    priority_level: str,
    skin_type: str,
    sensitivity: str,
) -> str:
    """Generates transparent non-medical clinical narrative for why the ingredient was matched."""
    name = ingredient["name"]
    category = ingredient.get("category", "")

    if matching_concerns:
        concern_str = " and ".join(c.replace("_", " ") for c in matching_concerns[:2])
        if priority_level == "highly_compatible":
            return (
                f"Your personalized profile prioritizes {concern_str}. {name} was selected because its "
                f"{category.lower()} properties strongly align with your cosmetic goals and show high compatibility "
                f"with your {skin_type} skin."
            )
        elif priority_level == "use_with_caution":
            return (
                f"While {name} targets {concern_str}, your {sensitivity} sensitivity profile requires careful "
                f"introduction. Introduce gradually 1–2 times weekly, patch test first, and buffer with barrier lipids."
            )
        else:
            return (
                f"{name} supports your focus on {concern_str}. It provides complementary active care within your "
                f"{skin_type} regimen."
            )

    # General barrier / soothing match
    if "barrier" in category.lower() or "soothing" in category.lower() or "hydrat" in category.lower():
        return (
            f"Included as a foundational barrier-protective ingredient. Regardless of active targets, {name} "
            f"helps maintain trans-epidermal moisture balance and comfort for {skin_type} skin."
        )

    return (
        f"{name} offers supportive {category.lower()} properties compatible with a balanced {skin_type} skincare routine."
    )


# ==============================================================================
# CONFLICT & INTERACTION DETECTION ENGINE
# ==============================================================================

def detect_ingredient_conflicts(
    matched_items: List[Dict[str, Any]],
    sensitivity: str,
) -> List[Dict[str, Any]]:
    """
    Identifies potential negative active interactions between matched ingredients.
    Produces concise, scannable conflict notices (why_it_matters + how_to_use_safely)
    while preserving backward-compatible title/guidance fields.
    """
    conflicts: List[Dict[str, Any]] = []
    active_ids = {item["ingredient_id"] for item in matched_items if item["priority_level"] in ["highly_compatible", "compatible"]}

    # Rule 1: Multiple Chemical Exfoliating Acids
    exfoliants = [item for item in matched_items if "exfoliating" in item.get("compatibility_tags", []) and item["priority_level"] != "low_compatibility"]
    if len(exfoliants) >= 2:
        names = [e["name"] for e in exfoliants]
        why = "Using both together may cause dryness, redness, or irritation."
        steps = [
            "Use them on alternate nights.",
            "Apply a gentle moisturizer after treatment.",
            "Stop or reduce use if irritation occurs.",
        ]
        conflicts.append({
            "type": "multiple_exfoliants",
            "title": " + ".join(names),
            "involved_ingredients": names,
            "severity": "moderate" if sensitivity != "high" else "caution",
            "why_it_matters": why,
            "how_to_use_safely": steps,
            "guidance": f"{why} {' '.join(steps)}",
        })

    # Rule 2: Strong Exfoliant + High Sensitivity
    if sensitivity == "high":
        for item in matched_items:
            if item["priority_level"] == "use_with_caution" and "potent_exfoliant" in item.get("compatibility_tags", []):
                why = "Strong exfoliating acids can sting or stress sensitive skin barriers."
                steps = [
                    "Start once a week with a pea-sized amount.",
                    "Apply hydrating moisturizer before or right after.",
                    "Pause use if redness or tightness appears.",
                ]
                conflicts.append({
                    "type": "potent_active_high_sensitivity",
                    "title": f"{item['name']} + Sensitive Skin",
                    "involved_ingredients": [item["name"]],
                    "severity": "caution",
                    "why_it_matters": why,
                    "how_to_use_safely": steps,
                    "guidance": f"{why} {' '.join(steps)}",
                })

    # Rule 3: Known Specific Incompatibilities from Knowledge Base
    exfoliant_names_set = set(e["name"] for e in exfoliants) if len(exfoliants) >= 2 else set()
    for item in matched_items:
        ing_conflicts = item.get("conflicts", [])
        for conf in ing_conflicts:
            target_id = conf.get("ingredient_id")
            if target_id in active_ids:
                target_item = next((i for i in matched_items if i["ingredient_id"] == target_id), None)
                target_name = target_item["name"] if target_item else "Active"
                # Prevent duplicate pairwise conflict notices or overlap with Rule 1 exfoliant notice
                pair_key = tuple(sorted([item["name"], target_name]))
                covered_by_exfoliant = bool(exfoliant_names_set and {item["name"], target_name}.issubset(exfoliant_names_set))
                already_flagged = covered_by_exfoliant or any(c.get("pair_key") == pair_key for c in conflicts)
                if not already_flagged:
                    why = "Layering these actives together can increase skin irritation or weaken the moisture barrier."
                    steps = [
                        "Separate them by morning and evening, or use on alternate nights.",
                        "Follow with a soothing barrier moisturizer.",
                        "Reduce frequency if stinging or dryness occurs.",
                    ]
                    conflicts.append({
                        "type": "pairwise_active_interaction",
                        "title": f"{item['name']} + {target_name}",
                        "involved_ingredients": [item["name"], target_name],
                        "severity": "informational",
                        "why_it_matters": why,
                        "how_to_use_safely": steps,
                        "guidance": conf.get("description") or f"{why} {' '.join(steps)}",
                        "pair_key": pair_key,
                    })

    return conflicts


# ==============================================================================
# MAIN INGREDIENT MATCHING ORCHESTRATOR
# ==============================================================================

def execute_ingredient_matching(
    personalization_profile: Dict[str, Any],
    user_id: Optional[str] = "demo_user",
) -> Dict[str, Any]:
    """
    Main Orchestration:
    1. Extracts profile constraints (skin_type, sensitivity, priorities, goals, routine).
    2. Scores every candidate in the Ingredient Knowledge Base.
    3. Partitions into:
       - Top Matches (Highly Compatible, >= 80%)
       - Other Compatible Ingredients (62% - 79%)
       - Use With Caution (45% - 61% or sensitivity restriction)
       - Low Compatibility (< 45%)
    4. Runs Interaction & Conflict Engine.
    5. Formulates Phase 6 Handshake Payload.
    6. Stores match in memory.
    """
    knowledge_base = get_all_ingredients()

    # Extract Profile Data
    profile_data = {
        "skin_type": personalization_profile.get("skin_type", "combination"),
        "sensitivity": personalization_profile.get("sensitivity", "medium"),
        "priorities": personalization_profile.get("primary_concerns", []) + personalization_profile.get("secondary_concerns", []),
        "goals": [g.get("title") if isinstance(g, dict) else str(g) for g in personalization_profile.get("skin_goals", [])],
        "routine_structure": personalization_profile.get("routine_structure", {}),
    }

    # Evaluate all ingredients
    matched_items: List[Dict[str, Any]] = []
    for ing in knowledge_base:
        scored = calculate_ingredient_compatibility(ing, profile_data)
        matched_items.append(scored)

    # Sort descending by compatibility score
    matched_items.sort(key=lambda x: x["compatibility_score"], reverse=True)

    # Partition by Priority Tiers
    top_matches = [i for i in matched_items if i["priority_level"] == "highly_compatible"]
    other_compatible = [i for i in matched_items if i["priority_level"] == "compatible"]
    use_with_caution = [i for i in matched_items if i["priority_level"] == "use_with_caution"]
    low_compatibility = [i for i in matched_items if i["priority_level"] == "low_compatibility"]

    # If top_matches has fewer than 3 items, promote top compatible items
    if len(top_matches) < 3 and other_compatible:
        shortfall = 3 - len(top_matches)
        for _ in range(min(shortfall, len(other_compatible))):
            item = other_compatible.pop(0)
            item["priority_level"] = "highly_compatible"
            item["priority_label"] = "Highly Compatible"
            top_matches.append(item)

    # Conflict Detection
    conflicts = detect_ingredient_conflicts(
        matched_items=top_matches + other_compatible + use_with_caution,
        sensitivity=profile_data["sensitivity"],
    )

    # Future Phase 6 Product Recommendation Handshake Payload
    phase_6_payload = {
        "personalization_id": personalization_profile.get("personalization_id") or personalization_profile.get("id"),
        "ingredients": [
            {
                "ingredient_id": item["ingredient_id"],
                "name": item["name"],
                "compatibility_score": item["compatibility_score"],
                "priority": item["priority_level"],
                "reasons": [item["why_selected"]],
                "routine": item["routine_placement"],
            }
            for item in (top_matches + other_compatible)
        ],
        "conflicts": conflicts,
        "routine_constraints": [
            f"AM: {', '.join([i['name'] for i in top_matches if 'AM' in i['routine_placement']][:3])}",
            f"PM: {', '.join([i['name'] for i in top_matches if 'PM' in i['routine_placement']][:3])}",
        ],
        "sensitivity_constraints": [
            f"Tolerance Tier: {profile_data['sensitivity'].title()}",
            "Exclude high-strength alcohol and abrasive physical scrubs.",
        ],
    }

    match_id = str(uuid.uuid4())
    now_iso = datetime.utcnow().isoformat()

    match_record = {
        "id": match_id,
        "match_id": match_id,
        "user_id": user_id or personalization_profile.get("user_id", "demo_user"),
        "personalization_id": personalization_profile.get("personalization_id") or personalization_profile.get("id"),
        "skin_type": profile_data["skin_type"],
        "sensitivity": profile_data["sensitivity"],
        "top_matches": top_matches,
        "other_compatible": other_compatible,
        "use_with_caution": use_with_caution,
        "low_compatibility": low_compatibility,
        "all_matched_ingredients": matched_items,
        "conflicts": conflicts,
        "future_product_payload": phase_6_payload,
        "weights": COMPATIBILITY_WEIGHTS,
        "disclaimer": NON_MEDICAL_INGREDIENT_DISCLAIMER,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    INGREDIENT_MATCHES_DB[match_id] = match_record
    return match_record


def get_match_record_by_id(match_id: str) -> Optional[Dict[str, Any]]:
    return INGREDIENT_MATCHES_DB.get(match_id)


def get_user_match_records(user_id: str) -> List[Dict[str, Any]]:
    records = [
        r for r in INGREDIENT_MATCHES_DB.values()
        if r.get("user_id") == user_id or user_id == "all"
    ]
    records.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    return records
