"""
SkinSense AI - Phase 4 Personalization Rules & Scoring Engine
Defines:
- Configurable prioritization formula weights:
    priority_score = (AI_signal * 0.5) + (user_concern * 0.3) + (skin_type_relevance * 0.2)
- Normalization dictionaries for user inputs and questionnaire responses
- Skin-type relevance matrices
- Priority classification thresholds (High, Medium, Low)
- High-level Skincare Goal mappings (Strictly non-medical language)
- Ingredient Requirement mapping (Ingredient Categories only, no specific products)
- Routine Structure generator (AM/PM) based on skin type & sensitivity
- Conflict Detection & Compatibility Engine (Sensitivity guardrails, dual-zone care)
- Explainability generator ("Why this profile?")
"""

from typing import Dict, List, Any, Optional

# ==============================================================================
# 1. CONFIGURABLE WEIGHTS & THRESHOLDS
# ==============================================================================

PRIORITIZATION_WEIGHTS = {
    "ai_signal": 0.50,
    "user_concern": 0.30,
    "skin_type_relevance": 0.20,
}

# Priority Classification Cutoffs (Non-medical Personalization Priority)
THRESHOLD_HIGH_PRIORITY = 0.58
THRESHOLD_MEDIUM_PRIORITY = 0.35

# ==============================================================================
# 2. DATA NORMALIZATION MAPPINGS
# ==============================================================================

NORMALIZED_SKIN_TYPES = {
    "normal": "normal",
    "dry": "dry",
    "oily": "oily",
    "combination": "combination",
    "combination skin": "combination",
    "sensitive": "sensitive",
    "not_sure": "combination",  # Balanced default
}

NORMALIZED_SENSITIVITIES = {
    "low": "low",
    "medium": "medium",
    "moderate": "medium",
    "high": "high",
    "severe": "high",
    "not_sure": "medium",
}

# Map various questionnaire and user wording variations to 7 canonical concerns
CONCERN_ALIASES = {
    # Acne-like
    "acne": "acne_like",
    "acne_like": "acne_like",
    "acne-like": "acne_like",
    "acne_like appearance": "acne_like",
    "breakouts": "acne_like",
    "pimples": "acne_like",
    "blemishes": "acne_like",
    "clear_acne": "acne_like",
    # Pigmentation
    "pigmentation": "pigmentation",
    "hyperpigmentation": "pigmentation",
    "uneven_skin_tone": "pigmentation",
    "uneven tone": "pigmentation",
    "melasma": "pigmentation",
    "brightening": "pigmentation",
    # Dark Spots
    "dark_spots": "dark_spots",
    "dark spots": "dark_spots",
    "age_spots": "dark_spots",
    "sun_spots": "dark_spots",
    "post_blemish_marks": "dark_spots",
    "pih": "dark_spots",
    # Redness
    "redness": "redness",
    "flushing": "redness",
    "erythema": "redness",
    "soothe_redness": "redness",
    "rosacea_like": "redness",
    # Dryness
    "dryness": "dryness",
    "dry": "dryness",
    "dehydration": "dryness",
    "flaking": "dryness",
    "tightness": "dryness",
    "hydration": "dryness",
    # Oiliness
    "oiliness": "oiliness",
    "oily": "oiliness",
    "excess_oil": "oiliness",
    "shine": "oiliness",
    "greasiness": "oiliness",
    "sebum": "oiliness",
    # Uneven Texture
    "uneven_texture": "uneven_texture",
    "texture": "uneven_texture",
    "roughness": "uneven_texture",
    "enlarged_pores": "uneven_texture",
    "pores": "uneven_texture",
    "dullness": "uneven_texture",
}

CANONICAL_CONCERN_METADATA = {
    "acne_like": {
        "key": "acne_like",
        "display_name": "Acne-Like Appearance",
        "short_name": "Acne Appearance",
    },
    "pigmentation": {
        "key": "pigmentation",
        "display_name": "Pigmentation",
        "short_name": "Pigmentation",
    },
    "dark_spots": {
        "key": "dark_spots",
        "display_name": "Dark Spots",
        "short_name": "Dark Spots",
    },
    "redness": {
        "key": "redness",
        "display_name": "Redness & Visual Reactivity",
        "short_name": "Redness",
    },
    "dryness": {
        "key": "dryness",
        "display_name": "Dryness & Dehydration",
        "short_name": "Dryness",
    },
    "oiliness": {
        "key": "oiliness",
        "display_name": "Oiliness & Sebum Balance",
        "short_name": "Oil Control",
    },
    "uneven_texture": {
        "key": "uneven_texture",
        "display_name": "Uneven Texture",
        "short_name": "Texture",
    },
}

# ==============================================================================
# 3. SKIN-TYPE RELEVANCE MATRIX
# ==============================================================================

SKIN_TYPE_RELEVANCE = {
    "combination": {
        "oiliness": 0.85,
        "uneven_texture": 0.75,
        "acne_like": 0.70,
        "dryness": 0.65,
        "pigmentation": 0.50,
        "dark_spots": 0.50,
        "redness": 0.45,
    },
    "oily": {
        "oiliness": 1.00,
        "acne_like": 0.90,
        "uneven_texture": 0.75,
        "dark_spots": 0.60,
        "pigmentation": 0.50,
        "redness": 0.40,
        "dryness": 0.20,
    },
    "dry": {
        "dryness": 1.00,
        "uneven_texture": 0.70,
        "redness": 0.65,
        "pigmentation": 0.50,
        "dark_spots": 0.50,
        "acne_like": 0.30,
        "oiliness": 0.15,
    },
    "sensitive": {
        "redness": 0.95,
        "dryness": 0.75,
        "uneven_texture": 0.60,
        "pigmentation": 0.50,
        "dark_spots": 0.50,
        "acne_like": 0.45,
        "oiliness": 0.35,
    },
    "normal": {
        "pigmentation": 0.50,
        "dark_spots": 0.50,
        "uneven_texture": 0.45,
        "dryness": 0.40,
        "oiliness": 0.40,
        "redness": 0.35,
        "acne_like": 0.35,
    },
}

# ==============================================================================
# 4. SKINCARE GOAL MAPPINGS (Non-Medical Phrasing)
# ==============================================================================

SKINCARE_GOALS = {
    "pigmentation": {
        "title": "Even-looking skin tone",
        "description": "Support a more uniform, luminous complexion and promote visual tone clarity.",
        "action_type": "tone_clarity",
    },
    "dark_spots": {
        "title": "Improve appearance of dark spots",
        "description": "Target the appearance of localized surface marks and post-blemish discoloration.",
        "action_type": "clarify_marks",
    },
    "oiliness": {
        "title": "Balance excess oil appearance",
        "description": "Help manage surface shine and maintain comfortable daytime sebum equilibrium.",
        "action_type": "balance_sebum",
    },
    "dryness": {
        "title": "Support hydration & barrier comfort",
        "description": "Replenish moisture levels and support resilient skin lipid barrier feel.",
        "action_type": "support_hydration",
    },
    "uneven_texture": {
        "title": "Improve appearance of skin texture",
        "description": "Encourage gentle surface refinement and promote the visual feel of smoother skin.",
        "action_type": "refine_texture",
    },
    "redness": {
        "title": "Support a calmer-looking complexion",
        "description": "Soothe visible flushing and help maintain a tranquil, comforted skin appearance.",
        "action_type": "calm_reactivity",
    },
    "acne_like": {
        "title": "Clarify appearance of blemish-prone areas",
        "description": "Help maintain clear-looking pores and manage congestion without stripping moisture.",
        "action_type": "clarify_pores",
    },
}

# ==============================================================================
# 5. INGREDIENT REQUIREMENT MAPPINGS (Ingredient Categories Only)
# ==============================================================================

INGREDIENT_CATEGORY_MAP = {
    "pigmentation": {
        "id": "cat_tone_evening",
        "category_name": "Tone-Evening & Brightening Botanical Extracts",
        "target_concerns": ["pigmentation", "dark_spots"],
        "primary_functions": [
            "Promote luminous visual balance",
            "Support gradual tone uniformity",
            "Antioxidant environmental defense",
        ],
        "example_classes": [
            "Licorice root extract (Glabridin)",
            "Ascorbyl Glucoside & stabilized Vitamin C esters",
            "Azelaic acid derivatives (Potassium Azeloyl Diglycinate)",
            "Alpha-Arbutin botanical derivatives",
        ],
        "is_gentle_for_sensitive": True,
        "usage_guidance": "Incorporate in morning and evening regimens; always pair with daytime broad-spectrum SPF.",
    },
    "dark_spots": {
        "id": "cat_localized_spot_clarity",
        "category_name": "Localized Clarifying & Post-Blemish Refining Categories",
        "target_concerns": ["dark_spots", "pigmentation"],
        "primary_functions": [
            "Visually fade post-blemish discoloration",
            "Inhibit appearance of photo-induced spotting",
        ],
        "example_classes": [
            "Tranexamic acid derivatives",
            "Niacinamide (Vitamin B3) at gentle 2-5% concentration",
            "Bakuchiol botanical alternative",
        ],
        "is_gentle_for_sensitive": True,
        "usage_guidance": "Layer under daytime moisturizer and apply consistently to targeted areas.",
    },
    "oiliness": {
        "id": "cat_sebum_balancing",
        "category_name": "Oil-Balancing & Sebum Regulating Ingredients",
        "target_concerns": ["oiliness", "acne_like"],
        "primary_functions": [
            "Help balance visual T-zone shine",
            "Purify pore surface feel without dehydration",
            "Provide lightweight hydration",
        ],
        "example_classes": [
            "Zinc PCA & Zinc Gluconate",
            "Green Tea (Camellia Sinensis) polyphenols",
            "Silica & natural mineral micro-absorbers",
            "Willow Bark Extract (salicin source)",
        ],
        "is_gentle_for_sensitive": True,
        "usage_guidance": "Apply directly after water-based cleansing; focus on central forehead and nasal zones.",
    },
    "dryness": {
        "id": "cat_barrier_hydration",
        "category_name": "Hydrating Humectants & Barrier Lipids",
        "target_concerns": ["dryness"],
        "primary_functions": [
            "Bind water molecules within surface strata",
            "Replenish physiological barrier lipids",
            "Prevent trans-epidermal moisture evaporation",
        ],
        "example_classes": [
            "Multi-molecular Hyaluronic Acid & Sodium Hyaluronate",
            "Pure plant-derived Squalane",
            "Panthenol (Pro-Vitamin B5)",
            "Glycerin & Beta-Glucan",
        ],
        "is_gentle_for_sensitive": True,
        "usage_guidance": "Apply to slightly damp skin to maximize water retention and lock with a barrier cream.",
    },
    "uneven_texture": {
        "id": "cat_texture_refining",
        "category_name": "Gentle Surface Refining & Texture Support",
        "target_concerns": ["uneven_texture", "acne_like"],
        "primary_functions": [
            "Support non-abrasive epidermal smoothing",
            "Visually refine surface pore contours",
            "Enhance product absorption receptivity",
        ],
        "example_classes": [
            "Polyhydroxy Acids (Gluconolactone / Lactobionic Acid)",
            "Fruit-derived enzymatic smoothers (Papain, Bromelain)",
            "LHA (Capryloyl Salicylic Acid)",
            "Ectoin cell-protective complex",
        ],
        "is_gentle_for_sensitive": True,
        "usage_guidance": "Introduce gradually 2-3 nights per week to maintain calm barrier tolerance.",
    },
    "redness": {
        "id": "cat_soothing_barrier",
        "category_name": "Calming Botanical Extracts & Soothing Ceramides",
        "target_concerns": ["redness", "sensitivity"],
        "primary_functions": [
            "Visibly alleviate skin flushing",
            "Reinforce fragile barrier micro-structures",
            "Shield against reactive temperature shifts",
        ],
        "example_classes": [
            "Centella Asiatica (Madecassoside, Asiaticoside / Cica)",
            "Colloidal Oat Extract & Beta-Glucan",
            "Ceramide NP, AP, EOP complex",
            "Allantoin & Bisabolol",
        ],
        "is_gentle_for_sensitive": True,
        "usage_guidance": "Generously layer morning and night; essential foundational element for sensitive types.",
    },
    "acne_like": {
        "id": "cat_blemish_clarifying",
        "category_name": "Gentle Clarity-Promoting & Blemish-Support Actives",
        "target_concerns": ["acne_like", "uneven_texture"],
        "primary_functions": [
            "Cleanse sebum-congested follicles",
            "Support calm cellular recovery",
            "Discourage buildup of superficial debris",
        ],
        "example_classes": [
            "Encapsulated Salicylic Acid (BHA 0.5-1.0%)",
            "Tea Tree Leaf Hydrosol",
            "Sulfur micro-dispersions",
            "Succinic acid",
        ],
        "is_gentle_for_sensitive": False,
        "usage_guidance": "Target specific congestion zones; buffer with a hydrating moisturizer if dryness occurs.",
    },
}

# ==============================================================================
# 6. ROUTINE STRUCTURE DEFINITIONS
# ==============================================================================

def generate_routine_structure(
    skin_type: str,
    sensitivity: str,
    routine_style: str = "balanced",
    primary_concerns: List[str] = None,
) -> Dict[str, Any]:
    """
    Constructs an AM/PM personalized routine framework.
    Adapts step count and ingredient emphasis according to skin type,
    sensitivity level, and user routine preference (minimalist, balanced, comprehensive).
    """
    primary_concerns = primary_concerns or []
    is_sensitive = sensitivity in ["high", "medium"]

    # Morning Framework
    am_steps = [
        {
            "step_number": 1,
            "step_name": "Gentle Cleanser",
            "category": "Cleansing & Skin Preparation",
            "guidance": "Sulfate-free, pH-balanced foaming gel or soothing cream wash that cleanses without stripping.",
            "is_optional": False,
        },
    ]

    # AM Treatment Step
    if "pigmentation" in primary_concerns or "dark_spots" in primary_concerns:
        treatment_name = "Tone-Evening Botanical Treatment"
        treatment_cat = "Tone-Evening & Brightening Botanical Extracts"
        treatment_guide = "Water-light serum targeting tone clarity and providing daytime antioxidant defense."
    elif "oiliness" in primary_concerns:
        treatment_name = "Oil-Balancing Fluid"
        treatment_cat = "Oil-Balancing & Sebum Regulating Ingredients"
        treatment_guide = "Fast-absorbing niacinamide or zinc serum targeting daytime shine in the T-zone."
    elif "redness" in primary_concerns or is_sensitive:
        treatment_name = "Calming Barrier Serum"
        treatment_cat = "Calming Botanical Extracts & Soothing Ceramides"
        treatment_guide = "Centella and ceramide serum that minimizes visible flushing and bolsters resilience."
    else:
        treatment_name = "Targeted Balance Serum"
        treatment_cat = "Hydrating Humectants & Barrier Lipids"
        treatment_guide = "Hydration and barrier-comforting liquid applied to clean skin."

    am_steps.append({
        "step_number": 2,
        "step_name": treatment_name,
        "category": treatment_cat,
        "guidance": treatment_guide,
        "is_optional": False,
    })

    # AM Moisturizer Step
    if skin_type in ["oily", "combination"]:
        moisturizer_guide = "Oil-free hydra-gel or weightless water cream that delivers hydration without pore heaviness."
    else:
        moisturizer_guide = "Nutrient-rich barrier cream containing squalane and ceramides to seal moisture."

    am_steps.append({
        "step_number": 3,
        "step_name": "Barrier Moisturizer",
        "category": "Hydrating Humectants & Barrier Lipids",
        "guidance": moisturizer_guide,
        "is_optional": False,
    })

    # AM Sun Protection
    am_steps.append({
        "step_number": 4,
        "step_name": "Broad-Spectrum Sunscreen (SPF 30-50+)",
        "category": "Photoprotective Barrier Defense",
        "guidance": "Non-comedogenic, broad-spectrum UVA/UVB shield. Essential to prevent tone discoloration.",
        "is_optional": False,
    })

    # Night Framework
    pm_steps = [
        {
            "step_number": 1,
            "step_name": "Purifying / Gentle Night Wash",
            "category": "Cleansing & Skin Preparation",
            "guidance": "Melt away environmental particulates, SPF, and excess sebum with a gentle circular massage.",
            "is_optional": False,
        },
    ]

    # PM Treatment Step
    if "uneven_texture" in primary_concerns or "acne_like" in primary_concerns:
        pm_treatment_name = "Gentle Texture-Refining Night Liquid"
        pm_cat = "Gentle Surface Refining & Texture Support"
        pm_guide = "Mild PHA or encapsulated clarity active applied 2-3 evenings weekly to support cellular turnover."
    elif "pigmentation" in primary_concerns or "dark_spots" in primary_concerns:
        pm_treatment_name = "Overnight Tone Recovery Essence"
        pm_cat = "Tone-Evening & Brightening Botanical Extracts"
        pm_guide = "Concentrated tone-evening formula operating during nocturnal cellular replenishment."
    else:
        pm_treatment_name = "Nocturnal Barrier Replenishment"
        pm_cat = "Calming Botanical Extracts & Soothing Ceramides"
        pm_guide = "Restorative ceramide, cica, and peptide elixir supporting nighttime recovery."

    pm_steps.append({
        "step_number": 2,
        "step_name": pm_treatment_name,
        "category": pm_cat,
        "guidance": pm_guide,
        "is_optional": False,
    })

    # PM Moisturizer Step
    pm_steps.append({
        "step_number": 3,
        "step_name": "Restorative Night Moisturizer",
        "category": "Hydrating Humectants & Barrier Lipids",
        "guidance": "Comforting lipid emulsion that locks in treatments and prevents nocturnal moisture loss.",
        "is_optional": False,
    })

    # Comprehensive Additions
    if routine_style == "comprehensive":
        pm_steps.append({
            "step_number": 4,
            "step_name": "Targeted Barrier Salve or Facial Oil (Optional)",
            "category": "Hydrating Humectants & Barrier Lipids",
            "guidance": "2-3 drops of pure squalane pressed into high-dryness zones for intensive barrier fortification.",
            "is_optional": True,
        })

    return {
        "morning": am_steps,
        "night": pm_steps,
        "routine_style": routine_style,
        "skin_type": skin_type,
        "sensitivity": sensitivity,
    }

# ==============================================================================
# 7. CONFLICT DETECTION & COMPATIBILITY ENGINE
# ==============================================================================

def detect_compatibility_conflicts(
    skin_type: str,
    sensitivity: str,
    primary_concerns: List[str],
    user_concerns: List[str],
    ai_scores: Dict[str, float],
) -> List[str]:
    """
    Identifies potential routine and ingredient incompatibilities:
    1. High Sensitivity safety checks (avoid aggressive active regimens).
    2. Dryness + High Sensitivity combinations.
    3. Oiliness + Dryness dual-zone conflict handling.
    4. Conflicting exfoliating requirements.
    """
    notices = []

    # 1. High Sensitivity Guardrail
    if sensitivity == "high":
        notices.append(
            "High Sensitivity Detected: Aggressive chemical exfoliants, high-percentage AHAs, and drying astringents have been excluded from your recommended categories. Your profile emphasizes barrier-first lipids and soothing botanical extracts (Cica, Ceramides, Allantoin)."
        )

    # 2. Dryness + High Sensitivity
    if ("dryness" in primary_concerns or ai_scores.get("dryness", 0) >= 0.50) and sensitivity in ["high", "medium"]:
        notices.append(
            "Moisture Barrier Priority: Visual dryness combined with skin sensitivity indicates potential trans-epidermal moisture loss. Hydration replenishment must precede targeted visual active categories."
        )

    # 3. Dual-Zone Conflict (Oiliness + Dryness in Combination Skin)
    has_oil = "oiliness" in primary_concerns or ai_scores.get("oiliness", 0) >= 0.50
    has_dry = "dryness" in primary_concerns or ai_scores.get("dryness", 0) >= 0.50
    if has_oil and has_dry:
        notices.append(
            "Dual-Zone Skin Dynamics: Your profile exhibits both excess T-zone oiliness and localized dryness. A balanced dual-zone routine is recommended: use lightweight oil-balancing serums on the T-zone and richer humectant barrier moisture on the cheeks."
        )

    # 4. Acne-like Appearance + High Sensitivity
    if "acne_like" in primary_concerns and sensitivity == "high":
        notices.append(
            "Gentle Blemish Management: Due to heightened sensitivity, harsh benzoyl peroxide and drying alcohols are discouraged. Gentle willow bark and buffered niacinamide are prioritized to preserve barrier integrity."
        )

    return notices

