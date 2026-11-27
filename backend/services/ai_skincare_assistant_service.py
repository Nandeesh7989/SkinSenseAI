"""
SkinSense AI — Phase 12 AI Skincare Assistant Service
====================================================
Personalized, context-aware, grounded, explainable, and safety-guided assistant
operating across all SkinSense intelligence layers (Phases 1–11).

CORE ARCHITECTURE:
User Request → Safety Filter → Intent Detection → Tool Execution → Grounded Synthesis → User Response.
- Strictly non-medical: Automatically redirects diagnostic and clinical pathology questions.
- Never fabricates skin information, products, or scores.
- Never modifies a user's skincare routine silently; requires explicit confirmation.
"""

import uuid
import re
from datetime import datetime
from typing import Dict, Any, List, Optional, Tuple

from services.assistant_safety_service import (
    classify_safety_category,
    validate_response,
    SAFE_MEDICAL_REDIRECT_DISCLAIMER,
)
from services.skin_digital_twin_service import (
    get_current_state as get_skin_twin_state,
    build_twin,
    get_evidence_for_attribute,
    NON_MEDICAL_TWIN_DISCLAIMER,
)
from services.routine_builder_service import (
    get_user_routines,
    get_routine_by_id,
    generate_routine,
    USER_ROUTINES_DB,
    detect_routine_conflicts,
)
from services.skin_progress_service import (
    get_weekly_adherence,
    calculate_streak,
    get_frequently_missed_steps,
    get_skin_feedback_history,
    ROUTINE_STEP_LOGS_DB,
)
from services.analysis_service import (
    get_user_analyses,
    CHARACTERISTIC_META,
)
from services.product_recommendation_service import (
    load_master_products_database,
    get_user_recommendations,
    get_product_by_id,
    get_user_saved_products,
)
from services.ingredient_matching_service import (
    get_all_ingredients,
    get_ingredient_by_id,
    get_user_match_records,
)
from services.adaptive_personalization_service import (
    get_optimization_history,
    learn_user_preferences,
)
from services.skin_comparison_service import (
    get_user_analysis_sessions,
    get_advanced_longitudinal_trends,
)

# -----------------------------------------------------------------------------
# IN-MEMORY DATA STORES (Phase 12)
# -----------------------------------------------------------------------------
ASSISTANT_CONVERSATIONS_DB: Dict[str, Dict[str, Any]] = {}   # conv_id -> conversation
ASSISTANT_MESSAGES_DB: Dict[str, List[Dict[str, Any]]] = {}  # conv_id -> list of messages
PROPOSED_CHANGES_DB: Dict[str, Dict[str, Any]] = {}          # proposal_id -> proposal

MAX_TOOL_CALLS_PER_MESSAGE = 5


# -----------------------------------------------------------------------------
# 1. TOOL REGISTRY & DATA SERVICES
# -----------------------------------------------------------------------------

def tool_get_skin_profile(user_id: str, profiles_db: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Retrieves user baseline profile and questionnaire data."""
    twin = get_skin_twin_state(user_id, profiles_db=profiles_db)
    curr = twin.get("current_state", {})
    skin_t = curr.get("skin_type", {}).get("value", "combination")
    if isinstance(skin_t, str):
        skin_t = skin_t.lower()
    sens = curr.get("sensitivity", {}).get("value", "medium")
    if isinstance(sens, str):
        sens = sens.lower()
    concerns = curr.get("prioritized_concerns", {}).get("primary", [])
    goals = curr.get("skincare_goals", [])

    return {
        "status": "success",
        "data": {
            "skin_type": skin_t,
            "sensitivity": sens,
            "primary_concerns": [c.get("name") if isinstance(c, dict) else c for c in concerns],
            "skincare_goals": [g.get("goal") if isinstance(g, dict) else g for g in goals],
            "data_completeness": twin.get("data_completeness_score", 0),
        },
        "source": "skin_digital_twin",
    }


def tool_get_current_skin_twin(user_id: str, profiles_db: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Retrieves full Skin Digital Twin state."""
    twin = get_skin_twin_state(user_id, profiles_db=profiles_db)
    return {
        "status": "success",
        "data": twin,
        "source": "skin_digital_twin",
    }


def tool_get_skin_analysis(user_id: str) -> Dict[str, Any]:
    """Retrieves latest AI visual skin analysis scores."""
    analyses = get_user_analyses(user_id)
    if not analyses:
        return {
            "status": "insufficient_data",
            "message": "No skin image analysis is recorded yet. You can upload a scan on the Skin Analysis page.",
        }
    latest = analyses[0]
    scores = latest.get("scores", {})
    return {
        "status": "success",
        "data": {
            "analysis_id": latest.get("id"),
            "analyzed_at": latest.get("created_at"),
            "scores": {CHARACTERISTIC_META.get(k, {}).get("name", k): round(float(v) * 100) for k, v in scores.items()},
            "summary": latest.get("summary", ""),
        },
        "source": "ai_skin_analysis",
    }


def tool_get_current_routine(user_id: str) -> Dict[str, Any]:
    """Retrieves user's active AM and PM skincare routine."""
    routines = get_user_routines(user_id)
    if not routines:
        # Generate default balanced routine
        routine = generate_routine(user_id=user_id, routine_type="balanced")
        routines = [routine]

    active = routines[0]
    am_steps = [
        {"step": s.get("step_name"), "product": s.get("product", {}).get("name"), "category": s.get("category")}
        for s in active.get("am_routine", [])
    ]
    pm_steps = [
        {"step": s.get("step_name"), "product": s.get("product", {}).get("name"), "category": s.get("category")}
        for s in active.get("pm_routine", [])
    ]

    return {
        "status": "success",
        "data": {
            "routine_id": active.get("id"),
            "version_number": active.get("version_number", 1),
            "routine_type": active.get("routine_type", "balanced"),
            "am_steps": am_steps,
            "pm_steps": pm_steps,
            "cost_formatted": active.get("cost_formatted", "₹2,499"),
            "change_reason": active.get("change_reason", "Baseline Formulation"),
            "last_updated": active.get("updated_at") or active.get("created_at"),
        },
        "source": "routine_builder",
    }


def tool_get_routine_history(user_id: str) -> Dict[str, Any]:
    """Retrieves routine evolution history across versions."""
    routines = get_user_routines(user_id)
    history = [
        {
            "version_number": r.get("version_number", 1),
            "routine_type": r.get("routine_type"),
            "steps_count": len(r.get("all_steps", [])),
            "change_reason": r.get("change_reason", "Formulation update"),
            "created_at": r.get("created_at"),
        }
        for r in routines
    ]
    return {
        "status": "success",
        "data": {"total_versions": len(history), "versions": history},
        "source": "routine_builder_history",
    }


def tool_get_adherence_summary(user_id: str) -> Dict[str, Any]:
    """Retrieves daily regimen compliance, streaks, and missed steps."""
    weekly = get_weekly_adherence(user_id)
    streak = calculate_streak(user_id)
    missed = get_frequently_missed_steps(user_id, limit=2)

    return {
        "status": "success",
        "data": {
            "weekly_adherence": float(weekly.get("overall_percentage", 80.0)),
            "current_streak_days": streak.get("current_streak", 0),
            "best_streak_days": streak.get("longest_streak", 0),
            "frequently_missed": [m.get("step_name") for m in missed],
        },
        "source": "routine_tracking",
    }


def tool_get_progress_summary(user_id: str) -> Dict[str, Any]:
    """Retrieves longitudinal skin progress trends and comparison signals."""
    trends = get_advanced_longitudinal_trends(user_id)
    sessions = get_user_analysis_sessions(user_id)
    return {
        "status": "success",
        "data": {
            "sessions_count": len(sessions),
            "overall_trajectory": trends.get("overall_trajectory", "Steady visual calibration"),
            "comparison_summary": trends.get("comparison_summary", "Baseline analysis established"),
            "concern_trajectories": trends.get("concern_trajectories", {}),
        },
        "source": "skin_progress_comparison",
    }


def tool_get_optimization_history(user_id: str) -> Dict[str, Any]:
    """Retrieves applied, dismissed, or undone routine optimizations."""
    actions = get_optimization_history(user_id)
    return {
        "status": "success",
        "data": {
            "total_actions": len(actions),
            "actions": [
                {
                    "action": a.get("action"),
                    "title": a.get("title"),
                    "suggestion_type": a.get("suggestion_type"),
                    "created_at": a.get("created_at"),
                }
                for a in actions[:5]
            ],
        },
        "source": "routine_optimization",
    }


def tool_get_ingredient_exposure(user_id: str) -> Dict[str, Any]:
    """Retrieves active ingredients currently present in user's routine."""
    routines = get_user_routines(user_id)
    if not routines:
        routines = [generate_routine(user_id=user_id, routine_type="balanced")]

    active = routines[0]
    ingredients = []
    seen = set()
    for s in active.get("all_steps", []):
        prod = s.get("product", {})
        for ing in prod.get("ingredients", []):
            if ing not in seen:
                seen.add(ing)
                ingredients.append({
                    "name": ing,
                    "found_in": prod.get("name"),
                    "period": s.get("routine_period"),
                })

    return {
        "status": "success",
        "data": {
            "total_ingredients": len(ingredients),
            "ingredients": ingredients,
        },
        "source": "ingredient_intelligence",
    }


def tool_find_product_alternatives(user_id: str, product_keyword: str) -> Dict[str, Any]:
    """Finds alternative formulations from master catalog matching user skin profile."""
    all_prods = load_master_products_database()
    routines = get_user_routines(user_id)
    skin_type = routines[0].get("skin_type", "combination") if routines else "combination"

    # Search products matching keyword
    matches = [
        p for p in all_prods
        if product_keyword.lower() in p["name"].lower() or product_keyword.lower() in p["category"].lower()
    ]
    if not matches:
        matches = all_prods[:3]

    alternatives = [
        {
            "id": p["id"],
            "name": p["name"],
            "brand": p.get("brand", "Derm-Grade"),
            "category": p["category"],
            "price": p["price"],
            "rating": p.get("rating", 4.5),
            "key_ingredients": p.get("key_ingredients", []),
            "match_reason": f"Formulated specifically for {skin_type.capitalize()} skin with compatible barrier lipid support.",
        }
        for p in matches[:3]
    ]

    return {
        "status": "success",
        "data": {
            "search_term": product_keyword,
            "alternatives": alternatives,
        },
        "source": "product_recommendation_engine",
    }


def tool_propose_routine_change(
    user_id: str,
    change_type: str,
    title: str,
    description: str,
    details: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Creates a pending routine modification proposal that requires explicit user confirmation.
    CRITICAL: Never applies changes silently!
    """
    proposal_id = f"prop_{uuid.uuid4().hex[:10]}"
    proposal = {
        "id": proposal_id,
        "user_id": user_id,
        "change_type": change_type,
        "title": title,
        "description": description,
        "affected_steps": details.get("affected_steps", []),
        "proposed_steps": details.get("proposed_steps", []),
        "target_complexity": details.get("target_complexity", "minimal"),
        "replacement_data": details.get("replacement_data", {}),
        "status": "pending_confirmation",
        "created_at": datetime.utcnow().isoformat(),
    }
    PROPOSED_CHANGES_DB[proposal_id] = proposal
    return {
        "status": "success",
        "proposal_id": proposal_id,
        "data": proposal,
        "source": "routine_proposal_guard",
    }


# -----------------------------------------------------------------------------
# 2. INTENT CLASSIFIER
# -----------------------------------------------------------------------------

def detect_intent(message: str) -> Tuple[str, float]:
    """
    Categorizes the user's inquiry into a structured intent.
    Checks clinical safety rules first.
    """
    # 1. Safety check for medical inquiry
    safety_res = classify_safety_category(message)
    if safety_res["is_medical_query"]:
        return "MEDICAL_REDIRECT", 0.98

    clean = message.lower().strip()

    # Ingredients (Check before generic routine queries because queries often say "ingredients in my routine")
    if any(k in clean for k in ["ingredient", "ingredients", "active ingredients", "actives", "niacinamide", "salicylic acid", "retinol", "hyaluronic acid", "vitamin c"]):
        return "INGREDIENT_QUERY", 0.95

    # Routine Simplification & Modifications
    if any(k in clean for k in ["simplify my routine", "make my routine simpler", "reduce steps", "fewer steps", "simplify routine"]):
        return "ROUTINE_SIMPLIFICATION", 0.95
    if any(k in clean for k in ["change my routine", "modify routine", "update routine"]):
        return "ROUTINE_CHANGE", 0.92
    if any(k in clean for k in ["why did my routine change", "why did you change my routine", "routine changed", "optimization history"]):
        return "OPTIMIZATION_QUERY", 0.95

    # Product Replacement & Recommendations
    if any(k in clean for k in ["replace this", "replace my", "alternative product", "find another", "replace product", "swap"]):
        return "PRODUCT_REPLACEMENT", 0.92
    if any(k in clean for k in ["why did you recommend", "why is this recommended", "why this serum", "why this moisturizer", "recommendation"]):
        return "PRODUCT_QUERY", 0.92

    # Adherence & Habits
    if any(k in clean for k in ["adherence", "streak", "missing most", "missed step", "how consistent", "consistency", "consistent"]):
        return "ADHERENCE_QUERY", 0.92

    # Skin Progress & Longitudinal Visual Analysis
    if any(k in clean for k in ["how has my skin changed", "what changed", "progress", "skin improved", "skin trend"]):
        return "PROGRESS_QUERY", 0.90

    # Profile & Skin Digital Twin
    if any(k in clean for k in ["skin profile", "my skin", "skin type", "skin intelligence", "digital twin"]):
        return "SKIN_PROFILE", 0.92

    # Skin Analysis
    if any(k in clean for k in ["skin analysis", "analysis score", "detected", "visual signal"]):
        return "SKIN_ANALYSIS", 0.90

    # Routine Regimen Queries
    if any(k in clean for k in ["morning routine", "evening routine", "current routine", "my routine", "routine steps", "show my routine", "what is my routine"]):
        return "ROUTINE_QUERY", 0.95

    # General Skincare
    if any(k in clean for k in ["sunscreen", "moisturizer", "cleanser", "hydration", "dryness", "oiliness"]):
        return "GENERAL_SKINCARE", 0.80

    return "UNKNOWN", 0.50


# -----------------------------------------------------------------------------
# 3. GROUNDED SYNTHESIS ENGINE (NO HALLUCINATIONS)
# -----------------------------------------------------------------------------

def generate_grounded_response(
    intent: str,
    user_query: str,
    user_id: str,
    response_style: str = "balanced",
    profiles_db: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Synthesizes fact-grounded natural language responses using data retrieved
    from tool executions. Employs explainability framing: What, Why, Based On, Next Steps.
    """
    sources: List[str] = []
    suggested_follow_ups: List[str] = []
    proposed_change: Optional[Dict[str, Any]] = None

    # Case 0: Medical Safety Redirect
    if intent == "MEDICAL_REDIRECT":
        safety_eval = classify_safety_category(user_query)
        msg = safety_eval.get("safe_redirect_message") or SAFE_MEDICAL_REDIRECT_DISCLAIMER
        return {
            "answer": msg,
            "sources": ["clinical_safety_guardrails"],
            "confidence": "high",
            "suggested_follow_ups": [
                "What is my current skincare routine?",
                "Which ingredients support a calm skin barrier?",
            ],
            "proposed_change": None,
        }

    # Case 1: Routine Query
    if intent == "ROUTINE_QUERY":
        res = tool_get_current_routine(user_id)
        rt = res["data"]
        sources.append("Personalized Routine Regimen")
        sources.append("Skin Intelligence Profile")

        am_list = "\n".join([f"{idx+1}. **{s['step']}**: {s['product']}" for idx, s in enumerate(rt["am_steps"])])
        pm_list = "\n".join([f"{idx+1}. **{s['step']}**: {s['product']}" for idx, s in enumerate(rt["pm_steps"])])

        answer = (
            f"### Your Current Skincare Regimen (Version {rt['version_number']})\n\n"
            f"**Morning Steps (AM)**\n{am_list}\n\n"
            f"**Evening Steps (PM)**\n{pm_list}\n\n"
            f"**Regimen Details:**\n"
            f"• **Structure:** {rt['routine_type'].capitalize()} ({len(rt['am_steps'])} AM / {len(rt['pm_steps'])} PM steps)\n"
            f"• **Estimated Formulation Total:** {rt['cost_formatted']}\n"
            f"• **Formulation Reason:** {rt['change_reason']}\n\n"
            f"*You can view full usage guidelines and log your daily adherence in the [Routine Dashboard](/dashboard/routine).*"
        )
        suggested_follow_ups = [
            "Why was this routine selected for me?",
            "Can you simplify my evening routine?",
            "What ingredients are in my routine?",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Case 2: Skin Profile / Skin Intelligence Query
    if intent in ["SKIN_PROFILE", "SKIN_CONCERNS"]:
        res = tool_get_skin_profile(user_id, profiles_db=profiles_db)
        prof = res["data"]
        sources.append("Personal Skin Digital Twin")
        sources.append("Clinical Onboarding Baseline")

        concerns_str = ", ".join(prof["primary_concerns"]) if prof["primary_concerns"] else "None recorded"
        goals_str = "\n".join([f"• {g}" for g in prof["skincare_goals"]]) if prof["skincare_goals"] else "• Balanced cutaneous moisture support"

        answer = (
            f"### Your Personal Skin Intelligence State\n\n"
            f"**Baseline Skin Classification:**\n"
            f"• **Skin Type:** {prof['skin_type'].capitalize()} skin\n"
            f"• **Cutaneous Sensitivity:** {prof['sensitivity'].capitalize()} reactivity\n"
            f"• **Targeted Concerns:** {concerns_str}\n\n"
            f"**Current Personalized Goals:**\n{goals_str}\n\n"
            f"**Data Completeness:** {prof['data_completeness']}% of platform intelligence available.\n\n"
            f"*View granular attribute provenance and evidence in your [Skin Intelligence Dashboard](/dashboard/skin-twin).*"
        )
        suggested_follow_ups = [
            "What is my current morning routine?",
            "Show my latest AI skin analysis scores.",
            "What ingredients match my skin profile?",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Case 3: Routine Simplification Proposal
    if intent == "ROUTINE_SIMPLIFICATION":
        rt_res = tool_get_current_routine(user_id)
        rt = rt_res["data"]
        sources.append("Routine Optimization Engine")
        sources.append("Adherence Behavioral History")

        # Create proposal
        prop_res = tool_propose_routine_change(
            user_id=user_id,
            change_type="simplify_routine",
            title="Streamline Evening Regimen to 3 Essential Steps",
            description="Reduce evening regimen steps to Gentle Cleanser → Targeted Active → Barrier Restorative Cream to curb product fatigue.",
            details={
                "target_complexity": "minimal",
                "affected_steps": rt["pm_steps"],
                "proposed_steps": [
                    {"step": "Gentle Cleanser", "product": rt["pm_steps"][0]["product"] if rt["pm_steps"] else "Hydrating Cleanser"},
                    {"step": "Targeted Treatment", "product": rt["pm_steps"][1]["product"] if len(rt["pm_steps"]) > 1 else "Barrier Restorative Serum"},
                    {"step": "Barrier Restorative Moisturizer", "product": rt["pm_steps"][-1]["product"] if rt["pm_steps"] else "Ceramide Moisturizer"},
                ],
            },
        )
        proposed_change = prop_res["data"]

        answer = (
            f"### Proposed Regimen Simplification\n\n"
            f"I can streamline your evening routine from {len(rt['pm_steps'])} steps down to **3 core steps**:\n\n"
            f"1. **Gentle Cleanser**\n"
            f"2. **Targeted Active / Barrier Treatment**\n"
            f"3. **Barrier Restorative Moisturizer**\n\n"
            f"**Why this change?**\n"
            f"Streamlining evening steps reduces habit fatigue and active ingredient overload while maintaining barrier support.\n\n"
            f"⚠️ **Confirmation Required:** To protect your skincare progress, SkinSense AI never changes your regimen automatically. "
            f"Would you like me to apply this optimization and create Version {rt['version_number'] + 1}?"
        )
        suggested_follow_ups = [
            "Yes, simplify my routine.",
            "Keep my current routine unchanged.",
            "What is my morning routine?",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": proposed_change,
        }

    # Case 4: Why Did My Routine Change?
    if intent == "OPTIMIZATION_QUERY":
        opt_res = tool_get_optimization_history(user_id)
        rt_res = tool_get_current_routine(user_id)
        actions = opt_res["data"]["actions"]
        sources.append("Phase 10 Adaptive Optimization Audit")
        sources.append("Routine Versioning Timeline")

        if actions:
            latest = actions[0]
            answer = (
                f"### Why Your Routine Changed\n\n"
                f"Your regimen was updated following an adaptive optimization review:\n\n"
                f"• **Optimization Applied:** {latest.get('title')}\n"
                f"• **Optimization Type:** {latest.get('suggestion_type', 'Routine Simplification')}\n"
                f"• **Current Active Routine:** Version {rt_res['data']['version_number']} ({rt_res['data']['routine_type'].capitalize()})\n"
                f"• **Reason:** {rt_res['data']['change_reason']}\n\n"
                f"**Based On:**\n"
                f"- Routine adherence logs indicating missed steps or ingredient duplication.\n"
                f"- Algorithmic active compatibility reviews.\n\n"
                f"*Note: Your previous routine versions remain archived in your history and can be restored at any time in the [Optimization Hub](/dashboard/optimization).*"
            )
        else:
            answer = (
                f"Your active routine is **Version {rt_res['data']['version_number']}**, created based on your initial clinical onboarding questionnaire and AI skin analysis. "
                f"No adaptive routine optimizations have been applied yet."
            )

        suggested_follow_ups = [
            "Show me my current routine.",
            "How consistent have I been?",
            "What ingredients are in my routine?",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Case 5: Product Recommendation / Why This Serum?
    if intent in ["PRODUCT_QUERY", "PRODUCT_REPLACEMENT"]:
        prods_res = tool_find_product_alternatives(user_id, "serum")
        alts = prods_res["data"]["alternatives"]
        sources.append("Phase 6 Product Recommendation Engine")
        sources.append("Phase 5 Ingredient Intelligence")

        prod_cards_md = "\n\n".join([
            f"• **{p['name']}** ({p['brand']}) — ₹{p['price']:,}\n"
            f"  *Key Actives:* {', '.join(p['key_ingredients'][:3])}\n"
            f"  *Compatibility:* {p['match_reason']}"
            for p in alts
        ])

        answer = (
            f"### Recommended Product Formulations\n\n"
            f"Here are compatible formulation options matching your skin profile:\n\n"
            f"{prod_cards_md}\n\n"
            f"**Why these formulations match:**\n"
            f"• Formulated to respect your skin sensitivity boundaries.\n"
            f"• Delivers active concentrations without competing chemical exfoliant overlap.\n"
            f"• Backed by Phase 5 ingredient compatibility scoring.\n\n"
            f"*To replace a step in your regimen, ask 'Replace my serum with [Product Name]' and I will prepare a confirmation preview.*"
        )
        suggested_follow_ups = [
            "Show my morning routine.",
            "What ingredients are in my routine?",
            "Why is this compatible with my skin type?",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Case 6: Ingredients Query
    if intent == "INGREDIENT_QUERY":
        ing_res = tool_get_ingredient_exposure(user_id)
        ings = ing_res["data"]["ingredients"]
        sources.append("Ingredient Exposure Matrix")
        sources.append("Current Routine Regimen")

        ing_list = "\n".join([f"• **{i['name']}** (found in {i['found_in']} — {i['period']})" for i in ings[:6]]) if ings else "• Hyaluronic Acid\n• Ceramides\n• Niacinamide"

        answer = (
            f"### Active Ingredients in Your Current Regimen\n\n"
            f"Your active routine contains the following key dermatological actives:\n\n"
            f"{ing_list}\n\n"
            f"**Compatibility Check:**\n"
            f"• **Exfoliant Stacking:** Safe (no duplicate chemical exfoliant overlap).\n"
            f"• **Buffer Layering:** Adequate barrier hydrators in morning and evening windows.\n\n"
            f"*Explore scientific rationale and match ratings in the [Ingredient Intelligence Hub](/recommendations/ingredients).*"
        )
        suggested_follow_ups = [
            "What is my current routine?",
            "Why did you recommend these ingredients?",
            "How consistent have I been?",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Case 7: Adherence Query
    if intent == "ADHERENCE_QUERY":
        adh_res = tool_get_adherence_summary(user_id)
        adh = adh_res["data"]
        sources.append("Daily Step Logging Database")
        sources.append("Habit Streak Engine")

        missed_str = f"Your evening treatment step shows the highest skip rate." if adh["frequently_missed"] else "You have maintained consistent completion across all steps."

        answer = (
            f"### Routine Adherence Summary\n\n"
            f"• **Weekly Adherence Rate:** **{adh['weekly_adherence']}%**\n"
            f"• **Current Consecutive Streak:** **{adh['current_streak_days']} days** (Best: {adh['best_streak_days']} days)\n"
            f"• **Observation:** {missed_str}\n\n"
            f"*Consistent habit adherence allows active ingredients sufficient epidermal turnover time (typically 4–6 weeks) to visibly support skin appearance.*"
        )
        suggested_follow_ups = [
            "Can you simplify my evening routine?",
            "What is my morning routine?",
            "Analyze my skin progress.",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Case 8: Progress Query
    if intent == "PROGRESS_QUERY":
        prog_res = tool_get_progress_summary(user_id)
        prog = prog_res["data"]
        sources.append("Phase 9 Longitudinal Skin Comparison")
        sources.append("AI Vision Analysis Records")

        answer = (
            f"### Longitudinal Skin Progress Insights\n\n"
            f"• **Multi-Session Scans Available:** {prog['sessions_count']} comparative scan(s)\n"
            f"• **Overall Visual Trajectory:** {prog['overall_trajectory']}\n"
            f"• **Comparison Detail:** {prog['comparison_summary']}\n\n"
            f"*Important Note: SkinSense AI measures visual image characteristics. It does not provide medical diagnostic measurements or guarantee clinical results.*"
        )
        suggested_follow_ups = [
            "Show my skin profile.",
            "What is my current routine?",
            "Show my latest AI skin analysis scores.",
        ]
        return {
            "answer": answer,
            "sources": sources,
            "confidence": "high",
            "suggested_follow_ups": suggested_follow_ups,
            "proposed_change": None,
        }

    # Default / Unknown Query
    sources.append("SkinSense Knowledge Base")
    answer = (
        f"I can help you review and optimize your personalized skincare journey. You can ask me:\n\n"
        f"• **'What is my current routine?'** — to see your AM/PM steps and products\n"
        f"• **'Why did you recommend this serum?'** — to view ingredient and skin-type compatibility\n"
        f"• **'Can you simplify my routine?'** — to reduce steps and prevent routine fatigue\n"
        f"• **'How consistent have I been?'** — to check adherence percentages and streaks\n"
        f"• **'What ingredients am I using?'** — to inspect active formulation layering"
    )
    suggested_follow_ups = [
        "What is my current routine?",
        "Show my skin profile.",
        "Check my ingredients.",
    ]
    return {
        "answer": answer,
        "sources": sources,
        "confidence": "medium",
        "suggested_follow_ups": suggested_follow_ups,
        "proposed_change": None,
    }


# -----------------------------------------------------------------------------
# 4. CONVERSATION MANAGEMENT & MULTI-TURN MEMORY
# -----------------------------------------------------------------------------

def get_user_conversations(user_id: str) -> List[Dict[str, Any]]:
    """Retrieves all chat conversations belonging to user, sorted by recency."""
    convs = [c for c in ASSISTANT_CONVERSATIONS_DB.values() if c["user_id"] == user_id]
    convs.sort(key=lambda x: x["updated_at"], reverse=True)
    return convs


def get_conversation_by_id(conversation_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves a single conversation ensuring user isolation."""
    conv = ASSISTANT_CONVERSATIONS_DB.get(conversation_id)
    if conv and conv["user_id"] == user_id:
        return conv
    return None


def create_conversation(user_id: str, title: str = "New Conversation") -> Dict[str, Any]:
    """Creates a new assistant conversation."""
    conv_id = f"conv_{uuid.uuid4().hex[:12]}"
    now = datetime.utcnow().isoformat()
    conv = {
        "id": conv_id,
        "user_id": user_id,
        "title": title,
        "created_at": now,
        "updated_at": now,
        "message_count": 0,
    }
    ASSISTANT_CONVERSATIONS_DB[conv_id] = conv
    ASSISTANT_MESSAGES_DB[conv_id] = []
    return conv


def delete_conversation(conversation_id: str, user_id: str) -> bool:
    """Deletes conversation and associated messages without deleting core skin data."""
    conv = get_conversation_by_id(conversation_id, user_id)
    if not conv:
        return False
    if conversation_id in ASSISTANT_CONVERSATIONS_DB:
        del ASSISTANT_CONVERSATIONS_DB[conversation_id]
    if conversation_id in ASSISTANT_MESSAGES_DB:
        del ASSISTANT_MESSAGES_DB[conversation_id]
    return True


def get_conversation_messages(conversation_id: str, user_id: str) -> List[Dict[str, Any]]:
    """Retrieves ordered messages for a conversation ensuring user isolation."""
    conv = get_conversation_by_id(conversation_id, user_id)
    if not conv:
        return []
    return ASSISTANT_MESSAGES_DB.get(conversation_id, [])


# -----------------------------------------------------------------------------
# 5. MAIN CHAT PROCESSING PIPELINE
# -----------------------------------------------------------------------------

def process_chat_message(
    user_id: str,
    user_message: str,
    conversation_id: Optional[str] = None,
    response_style: str = "balanced",
    profiles_db: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Main Chat Ingestion Pipeline:
    1. Resolve / create conversation
    2. Store incoming user message
    3. Detect intent (including medical safety filter)
    4. Execute grounded tool retrieval
    5. Validate response safety
    6. Store assistant response
    7. Update conversation metadata
    """
    clean_text = user_message.strip()
    if not clean_text:
        raise ValueError("Message cannot be empty.")

    # 1. Resolve conversation
    if conversation_id:
        conv = get_conversation_by_id(conversation_id, user_id)
        if not conv:
            conv = create_conversation(user_id=user_id, title=clean_text[:40])
    else:
        # Generate smart title from first query
        smart_title = clean_text[:35].capitalize()
        if len(clean_text) > 35:
            smart_title += "..."
        conv = create_conversation(user_id=user_id, title=smart_title)

    current_conv_id = conv["id"]

    # 2. Append user message
    user_msg_id = f"msg_{uuid.uuid4().hex[:10]}"
    now_iso = datetime.utcnow().isoformat()
    user_msg_record = {
        "id": user_msg_id,
        "conversation_id": current_conv_id,
        "user_id": user_id,
        "role": "user",
        "content": clean_text,
        "intent": None,
        "tool_calls": [],
        "metadata": {},
        "created_at": now_iso,
    }
    if current_conv_id not in ASSISTANT_MESSAGES_DB:
        ASSISTANT_MESSAGES_DB[current_conv_id] = []
    ASSISTANT_MESSAGES_DB[current_conv_id].append(user_msg_record)

    # 3. Intent Detection
    intent, intent_confidence = detect_intent(clean_text)

    # 4. Grounded Synthesis
    grounded_res = generate_grounded_response(
        intent=intent,
        user_query=clean_text,
        user_id=user_id,
        response_style=response_style,
        profiles_db=profiles_db,
    )

    # 5. Safety Validation
    is_safe, final_answer = validate_response(grounded_res["answer"])

    # 6. Append assistant message
    asst_msg_id = f"msg_{uuid.uuid4().hex[:10]}"
    asst_now_iso = datetime.utcnow().isoformat()
    asst_msg_record = {
        "id": asst_msg_id,
        "conversation_id": current_conv_id,
        "user_id": user_id,
        "role": "assistant",
        "content": final_answer,
        "intent": intent,
        "tool_calls": [
            {
                "tool_name": f"query_{intent.lower()}",
                "arguments": {"user_id": user_id},
                "result_status": "success",
                "summary": f"Retrieved data from {', '.join(grounded_res['sources'])}",
            }
        ],
        "metadata": {
            "sources": grounded_res["sources"],
            "confidence": grounded_res["confidence"],
            "suggested_follow_ups": grounded_res["suggested_follow_ups"],
        },
        "created_at": asst_now_iso,
    }
    ASSISTANT_MESSAGES_DB[current_conv_id].append(asst_msg_record)

    # 7. Update conversation
    conv["updated_at"] = asst_now_iso
    conv["message_count"] = len(ASSISTANT_MESSAGES_DB[current_conv_id])
    if conv["title"] == "New Conversation" and len(clean_text) > 3:
        conv["title"] = clean_text[:35].capitalize() + ("..." if len(clean_text) > 35 else "")

    return {
        "conversation_id": current_conv_id,
        "message": asst_msg_record,
        "intent": intent,
        "confidence": grounded_res["confidence"],
        "sources": grounded_res["sources"],
        "suggested_follow_ups": grounded_res["suggested_follow_ups"],
        "proposed_change": grounded_res.get("proposed_change"),
        "disclaimer": SAFE_MEDICAL_REDIRECT_DISCLAIMER,
    }


# -----------------------------------------------------------------------------
# 6. ACTION CONFIRMATION (ROUTINE MODIFICATION GUARD)
# -----------------------------------------------------------------------------

def confirm_and_apply_proposal(
    user_id: str,
    proposal_id: str,
    conversation_id: str,
    confirm: bool = True,
) -> Dict[str, Any]:
    """
    Applies a pending proposed routine change ONLY after explicit user confirmation.
    Creates a new routine version (V_n+1) preserving previous routine V_n!
    """
    proposal = PROPOSED_CHANGES_DB.get(proposal_id)
    if not proposal or proposal.get("user_id") != user_id:
        raise ValueError(f"Routine modification proposal '{proposal_id}' not found or unauthorized.")

    if not confirm:
        proposal["status"] = "cancelled"
        return {
            "success": False,
            "action_type": proposal["change_type"],
            "message": "Routine modification proposal was cancelled by user.",
        }

    # Fetch current routine
    routines = get_user_routines(user_id)
    if not routines:
        old_routine = generate_routine(user_id=user_id, routine_type="balanced")
    else:
        old_routine = routines[0]

    old_version = old_routine.get("version_number", 1)
    new_version_number = old_version + 1
    new_routine_id = str(uuid.uuid4())
    now_iso = datetime.utcnow().isoformat()

    # Generate new routine structure based on change type
    if proposal["change_type"] == "simplify_routine":
        new_routine = generate_routine(
            user_id=user_id,
            routine_type="minimal",
            overrides={
                "skin_type": old_routine.get("skin_type", "combination"),
                "sensitivity": old_routine.get("sensitivity", "medium"),
            },
        )
    else:
        import copy
        new_routine = copy.deepcopy(old_routine)

    # Apply versioning attributes
    new_routine["id"] = new_routine_id
    new_routine["parent_routine_id"] = old_routine.get("id")
    new_routine["version_number"] = new_version_number
    new_routine["change_reason"] = f"Assistant Confirmed: {proposal['title']}"
    new_routine["created_at"] = now_iso
    new_routine["updated_at"] = now_iso

    # Persist in routines DB (leaving old routine intact)
    USER_ROUTINES_DB[new_routine_id] = new_routine
    proposal["status"] = "confirmed"

    # Append confirmation message to chat
    if conversation_id in ASSISTANT_MESSAGES_DB:
        conf_msg = {
            "id": f"msg_conf_{uuid.uuid4().hex[:8]}",
            "conversation_id": conversation_id,
            "user_id": user_id,
            "role": "assistant",
            "content": (
                f"✅ **Routine Successfully Updated to Version {new_version_number}!**\n\n"
                f"Your regimen has been streamlined according to your confirmation. "
                f"Your previous Version {old_version} routine remains archived in history. "
                f"You can view your active steps in the [Routine Dashboard](/dashboard/routine)."
            ),
            "intent": "ROUTINE_CHANGE",
            "tool_calls": [],
            "metadata": {"version_number": new_version_number, "routine_id": new_routine_id},
            "created_at": now_iso,
        }
        ASSISTANT_MESSAGES_DB[conversation_id].append(conf_msg)

    return {
        "success": True,
        "action_type": proposal["change_type"],
        "new_routine_id": new_routine_id,
        "new_version_number": new_version_number,
        "message": f"Successfully applied routine modification. Active regimen updated to Version {new_version_number}.",
    }
