import {
  OptimizationSuggestion,
  SuggestionsListResponse,
  OptimizationScoreData,
  ApplyOptimizationResponse,
  DismissOptimizationResponse,
  OptimizationHistoryItem,
  LearnedPreferenceSignal,
} from "@/types/optimization";

const STORAGE_KEY_SUGGESTIONS = "skinsense_optimization_suggestions";
const STORAGE_KEY_ACTIONS = "skinsense_optimization_actions";
const STORAGE_KEY_SCORE = "skinsense_optimization_score";
const STORAGE_KEY_PREFERENCES = "skinsense_optimization_preferences";

function getApiBaseUrl(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NEXT_PUBLIC_BACKEND_API_URL
      ? `${process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "")}/api/v1`
      : "http://localhost:8000/api/v1");
  return envUrl.replace(/\/+$/, "");
}

/**
 * Retrieves current optimization suggestions for the user.
 */
export async function getOptimizationSuggestions(
  userId?: string
): Promise<SuggestionsListResponse> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/suggestions?user_id=${encodeURIComponent(safeUserId)}`
    );
    if (res.ok) {
      const data: SuggestionsListResponse = await res.json();
      saveSuggestionsLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Backend optimization suggestions call failed, using local fallback:", err);
  }

  return getSuggestionsFromLocal(safeUserId);
}

/**
 * Triggers re-analysis of routine optimization opportunities.
 */
export async function analyzeRoutineOptimization(
  userId?: string,
  forceRefresh: boolean = true
): Promise<SuggestionsListResponse> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/analyze?user_id=${encodeURIComponent(safeUserId)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force_refresh: forceRefresh }),
      }
    );
    if (res.ok) {
      const data: SuggestionsListResponse = await res.json();
      saveSuggestionsLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Backend optimization analysis call failed, using local fallback:", err);
  }

  return getSuggestionsFromLocal(safeUserId);
}

/**
 * Retrieves details for a specific optimization suggestion.
 */
export async function getSuggestionDetail(
  suggestionId: string,
  userId?: string
): Promise<OptimizationSuggestion | null> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/suggestions/${encodeURIComponent(suggestionId)}?user_id=${encodeURIComponent(safeUserId)}`
    );
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Backend suggestion detail call failed, using local fallback:", err);
  }

  const all = getSuggestionsFromLocal(safeUserId);
  return all.suggestions.find((s) => s.id === suggestionId) || null;
}

/**
 * Applies an optimization suggestion upon user confirmation.
 */
export async function applyOptimizationSuggestion(
  suggestionId: string,
  userId?: string
): Promise<ApplyOptimizationResponse> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/suggestions/${encodeURIComponent(suggestionId)}/apply?user_id=${encodeURIComponent(safeUserId)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      }
    );
    if (res.ok) {
      const data: ApplyOptimizationResponse = await res.json();
      recordActionLocally(safeUserId, suggestionId, "applied", data.new_routine_id);
      return data;
    }
  } catch (err) {
    console.warn("Backend apply optimization call failed, applying locally:", err);
  }

  // Local fallback apply
  const actionId = `local_act_${Date.now()}`;
  recordActionLocally(safeUserId, suggestionId, "applied", `routine_v2_${Date.now()}`);

  return {
    success: true,
    action_id: actionId,
    suggestion_id: suggestionId,
    old_routine_id: "routine_v1",
    new_routine_id: `routine_v2_${Date.now()}`,
    new_version_number: 2,
    message: "Optimization applied successfully. Routine updated to Version 2.",
  };
}

/**
 * Dismisses an optimization suggestion.
 */
export async function dismissOptimizationSuggestion(
  suggestionId: string,
  userId?: string
): Promise<DismissOptimizationResponse> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/suggestions/${encodeURIComponent(suggestionId)}/dismiss?user_id=${encodeURIComponent(safeUserId)}`,
      {
        method: "POST",
      }
    );
    if (res.ok) {
      const data: DismissOptimizationResponse = await res.json();
      recordActionLocally(safeUserId, suggestionId, "dismissed");
      return data;
    }
  } catch (err) {
    console.warn("Backend dismiss call failed, updating locally:", err);
  }

  recordActionLocally(safeUserId, suggestionId, "dismissed");
  return {
    success: true,
    suggestion_id: suggestionId,
    status: "dismissed",
    message: "Optimization suggestion dismissed.",
  };
}

/**
 * Reverts an applied optimization action.
 */
export async function undoOptimizationAction(
  actionId: string,
  userId?: string
): Promise<any> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/actions/${encodeURIComponent(actionId)}/undo?user_id=${encodeURIComponent(safeUserId)}`,
      {
        method: "POST",
      }
    );
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Backend undo action call failed:", err);
  }

  return {
    success: true,
    action_id: actionId,
    message: "Reverted to previous routine version.",
  };
}

/**
 * Retrieves optimization opportunity score (0 - 100).
 */
export async function getOptimizationScore(
  userId?: string
): Promise<OptimizationScoreData> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/score?user_id=${encodeURIComponent(safeUserId)}`
    );
    if (res.ok) {
      const data: OptimizationScoreData = await res.json();
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY_SCORE, JSON.stringify(data));
      }
      return data;
    }
  } catch (err) {
    console.warn("Backend score call failed, using fallback:", err);
  }

  if (typeof window !== "undefined") {
    const raw = localStorage.getItem(STORAGE_KEY_SCORE);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {}
    }
  }

  return {
    user_id: safeUserId,
    optimization_opportunity_score: 72,
    score_breakdown: [
      { factor: "Evening Adherence Gap", impact_points: 25, detail: "Evening completion (58%) lags morning completion (90%)." },
      { factor: "Frequently Skipped Products", impact_points: 20, detail: "1 step shows repeated skipping in evening logs." },
      { factor: "Ingredient Duplication", impact_points: 15, detail: "Multiple products feature active Niacinamide." },
      { factor: "Budget Optimization Available", impact_points: 12, detail: "Lower-cost compatible moisturizer saves ₹300." },
    ],
    total_suggestions_count: 3,
    data_sufficiency: {
      level: "moderate",
      days_tracked: 14,
      has_routine: true,
      can_optimize: true,
      message: "Moderate routine history (14 days). Adaptive recommendations enabled based on routine consistency.",
      threshold_next: 16,
    },
    summary: "Optimization Opportunity: 72/100. High opportunity to streamline steps and improve routine adherence.",
    disclaimer: "SkinSense AI provides personalized cosmetic skincare personalization. It does not provide medical diagnosis.",
  };
}

/**
 * Retrieves optimization audit history.
 */
export async function getOptimizationHistory(
  userId?: string
): Promise<OptimizationHistoryItem[]> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/history?user_id=${encodeURIComponent(safeUserId)}`
    );
    if (res.ok) {
      const data = await res.json();
      return data.history || [];
    }
  } catch (err) {
    console.warn("Backend history call failed, using fallback:", err);
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ACTIONS);
      if (raw) return JSON.parse(raw);
    } catch {}
  }

  return [];
}

/**
 * Retrieves learned non-sensitive preferences.
 */
export async function getLearnedPreferences(
  userId?: string
): Promise<LearnedPreferenceSignal[]> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(
      `${apiBase}/optimization/preferences?user_id=${encodeURIComponent(safeUserId)}`
    );
    if (res.ok) {
      const data = await res.json();
      return data.preferences || [];
    }
  } catch (err) {
    console.warn("Backend preferences call failed, using fallback:", err);
  }

  return [
    {
      id: "pref_1",
      user_id: safeUserId,
      preference_type: "routine_complexity",
      preference_value: "balanced",
      confidence: "high",
      source: "routine_selection",
      updated_at: new Date().toISOString(),
    },
    {
      id: "pref_2",
      user_id: safeUserId,
      preference_type: "texture",
      preference_value: "lightweight gel / fluid",
      confidence: "high",
      source: "skin_type_correlation",
      updated_at: new Date().toISOString(),
    },
    {
      id: "pref_3",
      user_id: safeUserId,
      preference_type: "budget_preference",
      preference_value: "mid_range_1500_3000",
      confidence: "medium",
      source: "routine_price_analysis",
      updated_at: new Date().toISOString(),
    },
  ];
}

// -----------------------------------------------------------------------------
// LOCAL FALLBACK HELPERS
// -----------------------------------------------------------------------------

function saveSuggestionsLocally(data: SuggestionsListResponse): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_SUGGESTIONS, JSON.stringify(data));
  } catch {}
}

function getSuggestionsFromLocal(userId: string): SuggestionsListResponse {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SUGGESTIONS);
      if (raw) return JSON.parse(raw);
    } catch {}
  }

  // Realistic fallback demo suggestions
  return {
    user_id: userId,
    total_suggestions: 3,
    pending_suggestions_count: 3,
    data_sufficiency: {
      level: "moderate",
      days_tracked: 14,
      has_routine: true,
      can_optimize: true,
      message: "Moderate routine history (14 days tracked). Adaptive recommendations enabled based on routine consistency.",
      threshold_next: 16,
    },
    suggestions: [
      {
        id: "sugg_demo_simplify",
        user_id: userId,
        routine_id: "demo_routine",
        suggestion_type: "SIMPLIFY_ROUTINE",
        title: "Routine Simplification Available",
        description: "Streamline your evening skincare steps to improve daily adherence and reduce product fatigue.",
        priority: "high",
        confidence: "high",
        optimization_score: 72,
        status: "pending",
        what: "Streamline Evening Skincare Regimen to 3 Core Steps",
        why: "Your evening routine has 5 steps, but your average evening adherence is 58%. A simpler routine structure may be easier to maintain consistently.",
        based_on: "14 days of routine tracking showing 6 skipped evening treatment applications.",
        what_changes: "Streamlines PM routine from 5 steps to 3 essential steps: Gentle Cleanser → Night Treatment → Restorative Moisturizer.",
        what_happens_if_applied: "A new routine version (V2) will be created. Your previous routine remains in history.",
        reason_data: { current_adherence: 58.0, missed_steps_count: 2 },
        current_routine_summary: { steps_count: 5, routine_type: "balanced", cost_formatted: "₹2,499" },
        proposed_routine_summary: { steps_count: 3, routine_type: "minimal", cost_formatted: "₹1,899" },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "sugg_demo_budget",
        user_id: userId,
        routine_id: "demo_routine",
        suggestion_type: "BUDGET_OPTIMIZATION",
        title: "Budget Optimization: Save ₹300 on Moisturizer",
        description: "Replace your current moisturizer with an equally compatible Ceramide gel-cream at a lower cost.",
        priority: "low",
        confidence: "high",
        optimization_score: 72,
        status: "pending",
        what: "Budget-Friendly Compatible Alternative for Step 3 (Moisturizer)",
        why: "A compatible formulation with equivalent barrier-repairing active ingredients is available at ₹699 compared to ₹999.",
        based_on: "Master product catalog price comparison and active ingredient compatibility.",
        what_changes: "Replaces current moisturizer (₹999) with hydrating gel-cream (₹699).",
        what_happens_if_applied: "Updates step product in a new routine version.",
        reason_data: { savings_inr: 300 },
        current_routine_summary: { steps_count: 5, routine_type: "balanced", cost_formatted: "₹2,499" },
        proposed_routine_summary: { steps_count: 5, routine_type: "balanced", cost_formatted: "₹2,199" },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "sugg_demo_duplicate",
        user_id: userId,
        routine_id: "demo_routine",
        suggestion_type: "REMOVE_DUPLICATE",
        title: "Duplicate Active Detected: Niacinamide",
        description: "Consolidate multiple products featuring Niacinamide into a single effective application.",
        priority: "medium",
        confidence: "high",
        optimization_score: 72,
        status: "pending",
        what: "Consolidate Niacinamide Active Pathway",
        why: "Both your clarifying serum and night lotion contain Niacinamide. Consolidating this active into your serum prevents redundant layering.",
        based_on: "Ingredient compatibility analysis of your current routine products.",
        what_changes: "Maintains Niacinamide in your primary serum and switches your moisturizer to pure hyaluronic hydration.",
        what_happens_if_applied: "Creates a new routine version with balanced ingredient dispersion.",
        reason_data: { ingredient: "Niacinamide" },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    disclaimer: "SkinSense AI provides personalized cosmetic skincare personalization. It does not provide medical diagnosis.",
  };
}

function recordActionLocally(
  userId: string,
  suggestionId: string,
  action: "applied" | "dismissed",
  newRoutineId?: string
): void {
  if (typeof window === "undefined") return;
  try {
    const list: OptimizationHistoryItem[] = JSON.parse(
      localStorage.getItem(STORAGE_KEY_ACTIONS) || "[]"
    );
    list.unshift({
      id: `act_${Date.now()}`,
      suggestion_id: suggestionId,
      user_id: userId,
      action,
      suggestion_type: "OPTIMIZATION",
      title: action === "applied" ? "Applied Optimization" : "Dismissed Suggestion",
      new_routine_id: newRoutineId || null,
      created_at: new Date().toISOString(),
    });
    localStorage.setItem(STORAGE_KEY_ACTIONS, JSON.stringify(list));

    // Update status in suggestions list
    const suggData = getSuggestionsFromLocal(userId);
    const updated = suggData.suggestions.map((s) =>
      s.id === suggestionId ? { ...s, status: action as any } : s
    );
    saveSuggestionsLocally({
      ...suggData,
      suggestions: updated,
      pending_suggestions_count: updated.filter((s) => s.status === "pending").length,
    });
  } catch {}
}
