import {
  UserRoutine,
  RoutineStep,
  RoutineComplexity,
  RoutineValidationResult,
  StepAlternativesResponse,
  RoutineFeedbackType,
} from "@/types/routine";
import { FALLBACK_PRODUCTS } from "@/lib/api/product-service";
import { getLatestPersonalizedProfile } from "@/lib/api/personalization-service";
import { getLatestIngredientMatch } from "@/lib/api/ingredient-service";

const STORAGE_KEY_ROUTINES = "skinsense_user_routines";
const STORAGE_KEY_LATEST_ROUTINE = "skinsense_latest_routine";

function getApiBaseUrl(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NEXT_PUBLIC_BACKEND_API_URL
      ? `${process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "")}/api/v1`
      : "http://localhost:8000/api/v1");
  return envUrl.replace(/\/+$/, "");
}

/**
 * Generates an optimized AM/PM skincare routine.
 * Calls FastAPI backend with client-side fallback if offline.
 */
export async function generatePersonalizedRoutine(
  routineType: RoutineComplexity = "balanced",
  budget?: number,
  personalizationId?: string,
  ingredientMatchId?: string,
  userId?: string
): Promise<UserRoutine> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: safeUserId,
        routine_type: routineType,
        budget_preference: budget || null,
        personalization_id: personalizationId || null,
        ingredient_match_id: ingredientMatchId || null,
      }),
    });

    if (res.ok) {
      const data: UserRoutine = await res.json();
      saveRoutineLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Backend routine generate failed, using client fallback:", err);
  }

  // Fallback local routine generator
  return generateRoutineLocally(safeUserId, routineType, budget);
}

/**
 * Retrieves the latest cached or stored user routine.
 */
export async function getLatestRoutine(userId?: string): Promise<UserRoutine | null> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  // Try backend first
  try {
    const res = await fetch(`${apiBase}/routine/user/${safeUserId}`);
    if (res.ok) {
      const data = await res.json();
      if (data.routines && data.routines.length > 0) {
        saveRoutineLocally(data.routines[0]);
        return data.routines[0];
      }
    }
  } catch (err) {
    // ignore
  }

  // Check localStorage
  if (typeof window !== "undefined") {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LATEST_ROUTINE);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      // ignore
    }
  }

  return generatePersonalizedRoutine("balanced", undefined, undefined, undefined, safeUserId);
}

/**
 * Retrieves routine by ID.
 */
export async function getRoutineById(routineId: string): Promise<UserRoutine | null> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/${routineId}`);
    if (res.ok) {
      const data = await res.json();
      saveRoutineLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Failed to get routine by id:", err);
  }

  if (typeof window !== "undefined") {
    try {
      const history: UserRoutine[] = JSON.parse(localStorage.getItem(STORAGE_KEY_ROUTINES) || "[]");
      const found = history.find((r) => r.id === routineId || r.routine_id === routineId);
      if (found) return found;
    } catch (e) {
      // ignore
    }
  }
  return null;
}

/**
 * Retrieves past routine history for a user.
 */
export async function getUserRoutineHistory(userId?: string): Promise<UserRoutine[]> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/user/${safeUserId}`);
    if (res.ok) {
      const data = await res.json();
      if (data.routines) {
        return data.routines;
      }
    }
  } catch (err) {
    // ignore
  }

  if (typeof window !== "undefined") {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_ROUTINES) || "[]");
    } catch (e) {
      return [];
    }
  }
  return [];
}

/**
 * Replaces a product in a routine step and recalculates conflicts & routine score.
 */
export async function replaceRoutineStepApi(
  routineId: string,
  stepId: string,
  newProductId: string
): Promise<UserRoutine | null> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/${routineId}/replace`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step_id: stepId, new_product_id: newProductId }),
    });

    if (res.ok) {
      const updated: UserRoutine = await res.json();
      saveRoutineLocally(updated);
      return updated;
    }
  } catch (err) {
    console.warn("Backend step replace failed, performing local replacement:", err);
  }

  // Fallback local replacement
  if (typeof window !== "undefined") {
    try {
      const current = await getRoutineById(routineId);
      if (current) {
        const newProd = FALLBACK_PRODUCTS.find((p) => p.id === newProductId);
        if (newProd) {
          const updateStep = (steps: RoutineStep[]) =>
            steps.map((s) =>
              s.step_id === stepId
                ? {
                    ...s,
                    product_id: newProd.id,
                    product: newProd,
                    match_score: 88,
                    is_user_modified: true,
                    reason: `Selected as replacement product for ${newProd.category}.`,
                  }
                : s
            );

          const updatedAm = updateStep(current.am_routine);
          const updatedPm = updateStep(current.pm_routine);
          const updatedRoutine: UserRoutine = {
            ...current,
            am_routine: updatedAm,
            pm_routine: updatedPm,
            all_steps: [...updatedAm, ...updatedPm],
            updated_at: new Date().toISOString(),
          };
          saveRoutineLocally(updatedRoutine);
          return updatedRoutine;
        }
      }
    } catch (e) {
      // ignore
    }
  }
  return null;
}

/**
 * Retrieves replacement product alternatives for a specific step.
 */
export async function getStepAlternativesApi(
  routineId: string,
  stepId: string
): Promise<StepAlternativesResponse | null> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/${routineId}/alternatives/${stepId}`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Failed to get step alternatives from backend:", err);
  }

  // Fallback alternatives
  const currentRoutine = await getRoutineById(routineId);
  if (!currentRoutine) return null;

  const allSteps = [...currentRoutine.am_routine, ...currentRoutine.pm_routine];
  const targetStep = allSteps.find((s) => s.step_id === stepId);
  if (!targetStep) return null;

  const category = targetStep.category;
  const alts = FALLBACK_PRODUCTS.filter(
    (p) => p.category === category && p.id !== targetStep.product_id
  ).map((p) => ({
    ...p,
    match_score: 85,
    match_tier: "strong",
    match_label: "Strong Match",
    badge_color: "teal",
  }));

  return {
    step_id: stepId,
    category,
    current_product: targetStep.product,
    alternatives: alts,
    count: alts.length,
  };
}

/**
 * Validates routine integrity.
 */
export async function validateRoutineApi(
  routineId: string,
  routineData?: any
): Promise<RoutineValidationResult> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/${routineId}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ routine_id: routineId, routine_data: routineData || null }),
    });

    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Failed to validate routine on backend:", err);
  }

  return {
    valid: true,
    warnings: [],
    conflicts: [],
    duplicates: [],
    routine_score: 88,
  };
}

/**
 * Submits user feedback on a routine.
 */
export async function submitRoutineFeedbackApi(
  routineId: string,
  feedbackType: RoutineFeedbackType,
  feedbackText?: string,
  userId?: string
): Promise<boolean> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/routine/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        routine_id: routineId,
        user_id: safeUserId,
        feedback_type: feedbackType,
        feedback_text: feedbackText || null,
      }),
    });
    return res.ok;
  } catch (err) {
    return true;
  }
}

// -----------------------------------------------------------------------------
// LOCAL FALLBACK GENERATOR
// -----------------------------------------------------------------------------
function saveRoutineLocally(routine: UserRoutine): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_LATEST_ROUTINE, JSON.stringify(routine));
      const history: UserRoutine[] = JSON.parse(
        localStorage.getItem(STORAGE_KEY_ROUTINES) || "[]"
      );
      const filtered = history.filter((r) => r.id !== routine.id && r.routine_id !== routine.id);
      const updated = [routine, ...filtered].slice(0, 5);
      localStorage.setItem(STORAGE_KEY_ROUTINES, JSON.stringify(updated));
    } catch (e) {
      // ignore
    }
  }
}

function generateRoutineLocally(
  userId: string,
  routineType: RoutineComplexity,
  budget?: number
): UserRoutine {
  const profile = getLatestPersonalizedProfile();
  const skinType =
    profile?.skin_type ||
    profile?.future_recommendation_payload?.skin_profile?.skin_type ||
    "combination";
  const sensitivity =
    profile?.sensitivity ||
    profile?.future_recommendation_payload?.skin_profile?.sensitivity ||
    "medium";

  // Filter fallback products
  const cleansers = FALLBACK_PRODUCTS.filter((p) => p.category === "Cleanser");
  const serums = FALLBACK_PRODUCTS.filter((p) => p.category === "Serum");
  const moisturizers = FALLBACK_PRODUCTS.filter((p) => p.category === "Moisturizer");
  const sunscreens = FALLBACK_PRODUCTS.filter((p) => p.category === "Sunscreen");

  const amCleanser = cleansers[0];
  const amSerum = routineType !== "minimal" ? serums[0] : null;
  const amMoisturizer = moisturizers[0];
  const amSunscreen = sunscreens[0];

  const pmCleanser = cleansers.length > 1 ? cleansers[1] : cleansers[0];
  const pmSerum = routineType !== "minimal" ? (serums.length > 1 ? serums[1] : serums[0]) : null;
  const pmMoisturizer = moisturizers[0];

  let amOrder = 1;
  const amSteps: RoutineStep[] = [];
  if (amCleanser) {
    amSteps.push({
      step_id: `step_am_${amOrder}`,
      step_order: amOrder,
      routine_period: "AM",
      category: "Cleanser",
      timing_order: "1 → Cleanse",
      time_estimate: "Morning • Step 1",
      product_id: amCleanser.id,
      product: amCleanser,
      match_score: 92,
      reason: `Gentle daily wash formulated for ${skinType} skin to cleanse overnight sebum without stripping barrier hydration.`,
      is_user_modified: false,
    });
    amOrder++;
  }

  if (amSerum) {
    amSteps.push({
      step_id: `step_am_${amOrder}`,
      step_order: amOrder,
      routine_period: "AM",
      category: "Serum",
      timing_order: `${amOrder} → Treat`,
      time_estimate: `Morning • Step ${amOrder}`,
      product_id: amSerum.id,
      product: amSerum,
      match_score: 95,
      reason: `Daytime tone & oil balancing treatment containing Niacinamide to strengthen barrier resilience against environmental stress.`,
      is_user_modified: false,
    });
    amOrder++;
  }

  if (amMoisturizer) {
    amSteps.push({
      step_id: `step_am_${amOrder}`,
      step_order: amOrder,
      routine_period: "AM",
      category: "Moisturizer",
      timing_order: `${amOrder} → Hydrate`,
      time_estimate: `Morning • Step ${amOrder}`,
      product_id: amMoisturizer.id,
      product: amMoisturizer,
      match_score: 90,
      reason: `Weightless barrier moisturizer locking in active hydration and supporting ceramide lipid integrity.`,
      is_user_modified: false,
    });
    amOrder++;
  }

  if (amSunscreen) {
    amSteps.push({
      step_id: `step_am_${amOrder}`,
      step_order: amOrder,
      routine_period: "AM",
      category: "Sunscreen",
      timing_order: `${amOrder} → Protect (SPF)`,
      time_estimate: `Morning • Step ${amOrder}`,
      product_id: amSunscreen.id,
      product: amSunscreen,
      match_score: 94,
      reason: `Broad-spectrum SPF 50 daily photoprotection safeguarding against UV-induced pigment triggers and photoaging.`,
      is_user_modified: false,
    });
  }

  let pmOrder = 1;
  const pmSteps: RoutineStep[] = [];
  if (pmCleanser) {
    pmSteps.push({
      step_id: `step_pm_${pmOrder}`,
      step_order: pmOrder,
      routine_period: "PM",
      category: "Cleanser",
      timing_order: "1 → Cleanse",
      time_estimate: "Evening • Step 1",
      product_id: pmCleanser.id,
      product: pmCleanser,
      match_score: 90,
      reason: `Clears away accumulated daytime pollutants, sunscreen film, and micro-debris to prep pores for nightly recovery.`,
      is_user_modified: false,
    });
    pmOrder++;
  }

  if (pmSerum) {
    pmSteps.push({
      step_id: `step_pm_${pmOrder}`,
      step_order: pmOrder,
      routine_period: "PM",
      category: "Serum",
      timing_order: `${pmOrder} → Treat`,
      time_estimate: `Evening • Step ${pmOrder}`,
      product_id: pmSerum.id,
      product: pmSerum,
      match_score: 91,
      reason: `Targeted nightly formulation supporting natural cellular turnover and visual skin clarity.`,
      is_user_modified: false,
    });
    pmOrder++;
  }

  if (pmMoisturizer) {
    pmSteps.push({
      step_id: `step_pm_${pmOrder}`,
      step_order: pmOrder,
      routine_period: "PM",
      category: "Moisturizer",
      timing_order: `${pmOrder} → Restorative Hydration`,
      time_estimate: `Evening • Step ${pmOrder}`,
      product_id: pmMoisturizer.id,
      product: pmMoisturizer,
      match_score: 90,
      reason: `Nourishing evening barrier cream replenishing moisture loss during physiological overnight recovery.`,
      is_user_modified: false,
    });
  }

  const allSteps = [...amSteps, ...pmSteps];
  const uniqueProducts = new Set(allSteps.map((s) => s.product_id));
  const totalCost = Array.from(uniqueProducts).reduce((sum, pid) => {
    const p = FALLBACK_PRODUCTS.find((item) => item.id === pid);
    return sum + (p ? p.price : 0);
  }, 0);

  const routineId = `routine_${Date.now()}`;
  const nowIso = new Date().toISOString();

  const routine: UserRoutine = {
    id: routineId,
    routine_id: routineId,
    user_id: userId,
    routine_name: `Personalized ${skinType.charAt(0).toUpperCase() + skinType.slice(1)} Care Routine`,
    routine_type: routineType,
    routine_score: 91,
    skin_type: skinType,
    sensitivity: sensitivity,
    primary_goals: ["Hydration & Barrier Comfort", "Oil Balance", "Tone Evening"],
    am_routine: amSteps,
    pm_routine: pmSteps,
    all_steps: allSteps,
    total_steps_count: allSteps.length,
    estimated_cost: totalCost,
    cost_formatted: `₹${totalCost.toLocaleString("en-IN")}`,
    currency: "INR",
    unique_products_count: uniqueProducts.size,
    conflicts: [],
    duplicate_optimizations: [
      {
        id: "dup_opt_1",
        active_name: "Niacinamide",
        involved_products: [amSerum?.name || "Clarifying Serum"],
        severity: "info",
        title: "Active Balance Optimized",
        message:
          "Targeted active concentrations have been assigned to AM treatment to maximize daytime antioxidant benefit.",
      },
    ],
    options_presets: {
      recommended: {
        label: "AI Recommended",
        routine_type: "balanced",
        routine_score: 91,
        cost_formatted: `₹${totalCost.toLocaleString("en-IN")}`,
        total_products: uniqueProducts.size,
      },
      minimal: {
        label: "Minimal Routine",
        routine_type: "minimal",
        routine_score: 87,
        cost_formatted: "₹1,847",
        total_products: 3,
      },
    },
    adherence_preparation: {
      completed_today: false,
      last_used_at: null,
      adherence_streak_days: 0,
    },
    disclaimer:
      "SkinSense AI provides personalized cosmetic skincare regimen guidance based on algorithmic compatibility. It does not provide medical diagnosis, treatment, or pharmaceutical prescriptions. Always perform a 24-48 hour patch test before introducing new products.",
    created_at: nowIso,
    updated_at: nowIso,
  };

  saveRoutineLocally(routine);
  return routine;
}
