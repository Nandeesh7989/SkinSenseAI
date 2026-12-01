import {
  IngredientMatchSession,
  MatchedIngredient,
  IngredientPriorityLevel,
} from "@/types/ingredient";
import { PersonalizedSkinProfile } from "@/types/personalization";
import { getLatestPersonalizedProfile } from "@/lib/api/personalization-service";

const STORAGE_KEY_MATCHES = "skinsense_ingredient_matches";
const STORAGE_KEY_LATEST_MATCH = "skinsense_latest_ingredient_match";

function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");
  }
  if (process.env.NEXT_PUBLIC_BACKEND_API_URL) {
    const base = process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "");
    return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
  }
  if (typeof window !== "undefined") {
    const origin = window.location.origin;
    if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
      return `${origin}/api/v1`;
    }
  }
  return "http://localhost:8000/api/v1";
}

/**
 * Triggers Phase 5 Ingredient Intelligence & Matching.
 * Matches candidate ingredients against the User's Personalized Skin Profile.
 */
export async function matchIngredients(
  personalizationId?: string,
  userId?: string,
  profileOverride?: any
): Promise<IngredientMatchSession> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  // Try FastAPI backend first
  try {
    const res = await fetch(`${apiBase}/ingredients/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        personalization_id: personalizationId || null,
        user_id: safeUserId,
        profile_override: profileOverride || null,
      }),
    });

    if (res.ok) {
      const data: IngredientMatchSession = await res.json();
      saveMatchLocally(data);
      return data;
    }
  } catch (backendError) {
    console.warn("Backend ingredient matching call failed, falling back to client synthesis:", backendError);
  }

  // Fallback: Client-Side Deterministic Ingredient Matching
  return matchIngredientsLocally(safeUserId, personalizationId);
}

/**
 * Retrieves a single ingredient match session by ID.
 */
export async function getIngredientMatch(matchId: string): Promise<IngredientMatchSession | null> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/ingredients/match/${matchId}`);
    if (res.ok) {
      const data = await res.json();
      saveMatchLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Failed fetching match from backend:", err);
  }

  const local = getLocalMatches();
  return local.find((m) => m.id === matchId || m.match_id === matchId) || null;
}

/**
 * Retrieves full specification for an individual ingredient.
 */
export async function getIngredientDetail(ingredientId: string): Promise<any | null> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/ingredients/${ingredientId}`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Failed fetching ingredient detail from backend:", err);
  }

  // Fallback: search locally cached match items
  const latest = getLatestIngredientMatch();
  if (latest && latest.all_matched_ingredients) {
    const found = latest.all_matched_ingredients.find((i) => i.ingredient_id === ingredientId);
    if (found) return found;
  }
  return null;
}

/**
 * Searches the ingredient knowledge base.
 */
export async function searchIngredientsKnowledgeBase(query: string): Promise<any[]> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/ingredients/search?q=${encodeURIComponent(query)}`);
    if (res.ok) {
      const data = await res.json();
      return data.ingredients || [];
    }
  } catch (err) {
    console.warn("Failed searching ingredients from backend:", err);
  }

  // Local fallback search
  const latest = getLatestIngredientMatch();
  if (latest && latest.all_matched_ingredients) {
    const q = query.toLowerCase();
    return latest.all_matched_ingredients.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.inci_name.toLowerCase().includes(q)
    );
  }
  return [];
}

/**
 * Retrieves all distinct ingredient categories.
 */
export async function getIngredientCategories(): Promise<string[]> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/ingredients/categories`);
    if (res.ok) {
      const data = await res.json();
      return data.categories || [];
    }
  } catch (err) {
    console.warn("Failed fetching categories from backend:", err);
  }

  return [
    "Tone + Oil Balance",
    "Hydration / Barrier",
    "Soothing & Barrier",
    "Oil Control / Clarity",
    "Oil Control",
    "Soothing",
    "Tone + Redness & Clarity",
    "Tone-Evening",
    "Brightening / Tone",
    "Antioxidant & Brightening",
    "Gentle Surface Smoothing",
    "Intensive Texture Smoothing",
    "Gentle Smoothing & Tone",
  ];
}

// ==============================================================================
// LOCAL STORAGE & CLIENT FALLBACK ENGINE
// ==============================================================================

function getLocalMatches(): IngredientMatchSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MATCHES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveMatchLocally(match: IngredientMatchSession): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getLocalMatches();
    const filtered = existing.filter((m) => m.id !== match.id && m.match_id !== match.match_id);
    filtered.unshift(match);
    localStorage.setItem(STORAGE_KEY_MATCHES, JSON.stringify(filtered.slice(0, 15)));
    localStorage.setItem(STORAGE_KEY_LATEST_MATCH, JSON.stringify(match));
  } catch (e) {
    console.warn("Could not save match to localStorage:", e);
  }
}

export function getLatestIngredientMatch(): IngredientMatchSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LATEST_MATCH);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Deterministic client-side ingredient matching used when offline.
 */
function matchIngredientsLocally(
  userId: string,
  personalizationId?: string
): IngredientMatchSession {
  const profile: PersonalizedSkinProfile | null = getLatestPersonalizedProfile();
  const skinType = profile?.skin_type || "combination";
  const sensitivity = profile?.sensitivity || "medium";

  const starterIngredients = [
    {
      ingredient_id: "ing_niacinamide",
      name: "Niacinamide",
      inci_name: "Niacinamide (Vitamin B3)",
      category: "Tone + Oil Balance",
      description: "Multi-functional water-soluble vitamin that helps balance surface oiliness, support natural ceramide synthesis, and improve the visual appearance of uneven skin tone and enlarged pores.",
      benefits: ["Helps balance surface sebum", "Visually refines enlarged pores", "Supports skin barrier lipid maintenance", "Promotes uniform tone"],
      concerns: ["oiliness", "pigmentation", "dark_spots", "uneven_texture", "acne_like"],
      skin_types: ["combination", "oily", "dry", "normal", "sensitive"],
      compatibility_score: 0.91,
      compatibility_percentage: 91,
      priority_level: "highly_compatible" as IngredientPriorityLevel,
      priority_label: "Highly Compatible",
      factor_ratings: {
        concern_relevance: "High",
        skin_type_match: "High",
        sensitivity_compatibility: "High",
        goal_alignment: "High",
        routine_compatibility: "High",
      },
      routine_placement: ["AM", "PM"],
      suggested_frequency: "Daily (AM & PM)",
      usage_notes: "Well tolerated across nearly all skin types. Can be layered smoothly with hydrating humectants and ceramides.",
      why_selected: "Matches your oil-control and tone-evening goals with broad tolerance.",
      conflicts: [],
      compatibility_tags: ["barrier_safe", "oil_balancing"],
    },
    {
      ingredient_id: "ing_panthenol",
      name: "Panthenol (Pro-Vitamin B5)",
      inci_name: "D-Panthenol",
      category: "Soothing & Barrier",
      description: "Pro-vitamin that penetrates readily and hydrolyzes to pantothenic acid. Acts as a soothing humectant that comforts sensitized skin and eases visible redness.",
      benefits: ["Visibly soothes and calms reactive redness", "Provides barrier-cushioning moisture", "Promotes comfortable epidermal recovery"],
      concerns: ["redness", "dryness", "sensitivity"],
      skin_types: ["sensitive", "dry", "combination", "normal", "oily"],
      compatibility_score: 0.89,
      compatibility_percentage: 89,
      priority_level: "highly_compatible" as IngredientPriorityLevel,
      priority_label: "Highly Compatible",
      factor_ratings: {
        concern_relevance: "High",
        skin_type_match: "High",
        sensitivity_compatibility: "High",
        goal_alignment: "Moderate",
        routine_compatibility: "High",
      },
      routine_placement: ["AM", "PM"],
      suggested_frequency: "Daily (AM & PM)",
      usage_notes: "Extremely gentle. Can be used multiple times daily without risk of sensitization.",
      why_selected: "Provides essential soothing barrier comfort for combination skin.",
      conflicts: [],
      compatibility_tags: ["gentle", "calming", "barrier_safe"],
    },
    {
      ingredient_id: "ing_ceramides",
      name: "Ceramides (NP, AP, EOP)",
      inci_name: "Ceramide Complex (NP, AP, EOP)",
      category: "Hydration / Barrier",
      description: "Essential intercellular lipids naturally constituting over 50% of the stratum corneum barrier matrix. Replenishes moisture retention and fortifies resistance against environmental stressors.",
      benefits: ["Reinforces compromised lipid barrier feel", "Helps reduce trans-epidermal water loss", "Supports skin comfort and elasticity"],
      concerns: ["dryness", "redness", "sensitivity"],
      skin_types: ["combination", "dry", "sensitive", "normal"],
      compatibility_score: 0.87,
      compatibility_percentage: 87,
      priority_level: "highly_compatible" as IngredientPriorityLevel,
      priority_label: "Highly Compatible",
      factor_ratings: {
        concern_relevance: "Moderate",
        skin_type_match: "High",
        sensitivity_compatibility: "High",
        goal_alignment: "High",
        routine_compatibility: "High",
      },
      routine_placement: ["AM", "PM"],
      suggested_frequency: "Daily (AM & PM)",
      usage_notes: "Foundational restorative active. Highly recommended for barrier maintenance.",
      why_selected: "Essential physiological lipid for barrier repair and moisture retention.",
      conflicts: [],
      compatibility_tags: ["barrier_restorative", "universal_tolerance"],
    },
    {
      ingredient_id: "ing_zinc_pca",
      name: "Zinc PCA",
      inci_name: "Zinc Pyrrolidone Carboxylic Acid",
      category: "Oil Control",
      description: "Physiological complex of zinc and L-PCA that helps moderate excess daytime sebum production while maintaining natural skin moisture balance.",
      benefits: ["Helps regulate excess visual sebum", "Clarifies skin appearance without drying"],
      concerns: ["oiliness", "acne_like"],
      skin_types: ["oily", "combination"],
      compatibility_score: 0.84,
      compatibility_percentage: 84,
      priority_level: "highly_compatible" as IngredientPriorityLevel,
      priority_label: "Highly Compatible",
      factor_ratings: {
        concern_relevance: "High",
        skin_type_match: "High",
        sensitivity_compatibility: "Moderate",
        goal_alignment: "High",
        routine_compatibility: "High",
      },
      routine_placement: ["AM", "PM"],
      suggested_frequency: "Daily (AM & PM)",
      usage_notes: "Ideal daytime oil-balancer. Often combined with Niacinamide.",
      why_selected: "Targets surface T-zone shine while preserving cheek hydration.",
      conflicts: [],
      compatibility_tags: ["oil_balancing", "tzone_focus"],
    },
    {
      ingredient_id: "ing_salicylic_acid",
      name: "Salicylic Acid (BHA)",
      inci_name: "Salicylic Acid (0.5% - 2.0%)",
      category: "Oil Control / Clarity",
      description: "Lipophilic beta-hydroxy acid that penetrates into pore interiors, helping dissolve superficial follicular debris and minimize congestion.",
      benefits: ["Penetrates sebum to clarify pore congestion", "Refines surface texture around T-zone"],
      concerns: ["acne_like", "oiliness", "uneven_texture"],
      skin_types: ["oily", "combination"],
      compatibility_score: 0.72,
      compatibility_percentage: 72,
      priority_level: "compatible" as IngredientPriorityLevel,
      priority_label: "Compatible",
      factor_ratings: {
        concern_relevance: "High",
        skin_type_match: "High",
        sensitivity_compatibility: "Moderate",
        goal_alignment: "Moderate",
        routine_compatibility: "Moderate",
      },
      routine_placement: ["PM"],
      suggested_frequency: "2-3 nights per week",
      usage_notes: "Introduce gradually 2-3 evenings weekly. Follow with a barrier moisturizer.",
      why_selected: "Penetrates sebum to clarify pore congestion and refine texture.",
      conflicts: [],
      compatibility_tags: ["pore_clarifying", "exfoliating"],
    },
    {
      ingredient_id: "ing_glycolic_acid",
      name: "Glycolic Acid",
      inci_name: "Glycolic Acid (5% - 8%)",
      category: "Intensive Texture Smoothing",
      description: "Smallest molecular weight AHA with high epidermal penetration, accelerating cellular renewal and dramatically improving the appearance of surface texture and dullness.",
      benefits: ["Fast-acting cellular renewal", "Visibly enhances luminosity and clarity"],
      concerns: ["uneven_texture", "pigmentation"],
      skin_types: ["normal", "oily", "combination"],
      compatibility_score: 0.54,
      compatibility_percentage: 54,
      priority_level: "use_with_caution" as IngredientPriorityLevel,
      priority_label: "Use With Caution",
      factor_ratings: {
        concern_relevance: "Moderate",
        skin_type_match: "Moderate",
        sensitivity_compatibility: "Low",
        goal_alignment: "Moderate",
        routine_compatibility: "Moderate",
      },
      routine_placement: ["PM"],
      suggested_frequency: "1-2 nights per week",
      usage_notes: "Potent exfoliant. Limit use to 1-2 evenings per week. High sensitivity skin should choose milder PHAs or Lactic Acid instead.",
      why_selected: "Potent active for surface smoothing, but requires cautious introduction.",
      conflicts: [],
      compatibility_tags: ["potent_exfoliant", "texture_refining"],
    },
  ];

  const top = starterIngredients.filter((i) => i.priority_level === "highly_compatible");
  const comp = starterIngredients.filter((i) => i.priority_level === "compatible");
  const caution = starterIngredients.filter((i) => i.priority_level === "use_with_caution");

  const matchId = `match_${Date.now()}`;
  const now = new Date().toISOString();

  const mockSession: IngredientMatchSession = {
    id: matchId,
    match_id: matchId,
    user_id: userId,
    personalization_id: personalizationId || profile?.id || null,
    skin_type: skinType,
    sensitivity,
    top_matches: top,
    other_compatible: comp,
    use_with_caution: caution,
    all_matched_ingredients: starterIngredients,
    conflicts: [
      {
        type: "multiple_exfoliants",
        title: "Salicylic Acid (BHA) + Glycolic Acid",
        involved_ingredients: ["Salicylic Acid (BHA)", "Glycolic Acid"],
        severity: "moderate",
        why_it_matters: "Using both together may cause dryness, redness, or irritation.",
        how_to_use_safely: [
          "Use them on alternate nights.",
          "Apply moisturizer after treatment.",
          "Stop or reduce use if irritation occurs.",
        ],
        guidance: "Using both together may cause dryness, redness, or irritation. Use them on alternate nights and apply moisturizer afterward.",
      },
    ],
    future_product_payload: {
      personalization_id: personalizationId || "profile_default",
      ingredients: starterIngredients.map((i) => ({
        ingredient_id: i.ingredient_id,
        name: i.name,
        compatibility_score: i.compatibility_score,
        priority: i.priority_level,
        reasons: [i.why_selected],
        routine: i.routine_placement,
      })),
      conflicts: [],
      routine_constraints: ["AM: Niacinamide, Zinc PCA", "PM: Salicylic Acid (limited)"],
      sensitivity_constraints: [`Tolerance Tier: ${sensitivity}`],
    },
    weights: {
      concern_relevance: 0.35,
      skin_type_match: 0.20,
      sensitivity_compatibility: 0.20,
      goal_alignment: 0.15,
      routine_compatibility: 0.10,
    },
    disclaimer:
      "Ingredient suitability varies between individuals. SkinSense AI provides personalized skincare ingredient information and does not provide medical diagnosis, treatment, or prescription advice.",
    created_at: now,
    updated_at: now,
  };

  saveMatchLocally(mockSession);
  return mockSession;
}
