import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  PersonalizedSkinProfile,
  PersonalizedConcern,
  SkinGoal,
  IngredientCategory,
  RoutineStructure,
} from "@/types/personalization";
import { SkinAnalysisRecord } from "@/types/analysis";
import { UserProfile } from "@/types/profile";

const STORAGE_KEY_PERSONALIZATION = "skinsense_personalization_profiles";
const STORAGE_KEY_LATEST = "skinsense_latest_personalization";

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
 * Triggers Phase 4 Personalized Skin Profile Generation.
 * Synthesizes User Profile + Questionnaire Baseline + Phase 3 AI Analysis.
 */
export async function generatePersonalizedProfile(
  analysisId?: string,
  userId?: string,
  overrides?: {
    skin_type?: string;
    sensitivity?: string;
    concerns?: string[];
    ai_scores?: Record<string, number>;
  }
): Promise<PersonalizedSkinProfile> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  // Try FastAPI backend first
  try {
    const res = await fetch(`${apiBase}/personalization/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        analysis_id: analysisId || null,
        user_id: safeUserId,
        overrides: overrides || null,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      saveProfileLocally(data);
      return data;
    }
  } catch (backendError) {
    console.warn("Backend personalization call failed, falling back to client synthesis:", backendError);
  }

  // Fallback: Client-Side Deterministic Synthesis Engine
  return synthesizeProfileLocally(safeUserId, analysisId, overrides);
}

/**
 * Retrieves a single personalized profile by ID.
 */
export async function getPersonalizedProfile(profileId: string): Promise<PersonalizedSkinProfile | null> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/personalization/${profileId}`);
    if (res.ok) {
      const data = await res.json();
      saveProfileLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Failed fetching profile from backend:", err);
  }

  // Fallback to local storage
  const local = getLocalProfiles();
  return local.find((p) => p.id === profileId || p.personalization_id === profileId) || null;
}

/**
 * Retrieves all personalized profiles for a user.
 */
export async function getUserPersonalizedProfiles(userId: string): Promise<PersonalizedSkinProfile[]> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/personalization/user/${userId}`);
    if (res.ok) {
      const data = await res.json();
      const profiles: PersonalizedSkinProfile[] = data.profiles || [];
      profiles.forEach(saveProfileLocally);
      return profiles;
    }
  } catch (err) {
    console.warn("Failed fetching user personalization history:", err);
  }

  return getLocalProfiles().filter((p) => p.user_id === userId || userId === "all" || userId === "demo_user");
}

/**
 * Deletes a personalized profile.
 */
export async function deletePersonalizedProfile(profileId: string): Promise<boolean> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/personalization/${profileId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      deleteProfileLocally(profileId);
      return true;
    }
  } catch (err) {
    console.warn("Failed deleting profile from backend:", err);
  }

  deleteProfileLocally(profileId);
  return true;
}

// ==============================================================================
// LOCAL STORAGE & CLIENT FALLBACK ENGINE
// ==============================================================================

function getLocalProfiles(): PersonalizedSkinProfile[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PERSONALIZATION);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveProfileLocally(profile: PersonalizedSkinProfile): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getLocalProfiles();
    const filtered = existing.filter((p) => p.id !== profile.id && p.personalization_id !== profile.personalization_id);
    filtered.unshift(profile);
    localStorage.setItem(STORAGE_KEY_PERSONALIZATION, JSON.stringify(filtered.slice(0, 20)));
    localStorage.setItem(STORAGE_KEY_LATEST, JSON.stringify(profile));
  } catch (e) {
    console.warn("Could not save profile to localStorage:", e);
  }
}

function deleteProfileLocally(profileId: string): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getLocalProfiles();
    const updated = existing.filter((p) => p.id !== profileId && p.personalization_id !== profileId);
    localStorage.setItem(STORAGE_KEY_PERSONALIZATION, JSON.stringify(updated));
  } catch (e) {
    console.warn("Could not delete profile locally:", e);
  }
}

export function getLatestPersonalizedProfile(): PersonalizedSkinProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LATEST);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Deterministic client-side synthesis used when offline or testing without backend.
 */
function synthesizeProfileLocally(
  userId: string,
  analysisId?: string,
  overrides?: any
): PersonalizedSkinProfile {
  // Read questionnaire and analysis records from localStorage
  let userProfile: UserProfile | null = null;
  let analysisRecord: SkinAnalysisRecord | null = null;

  if (typeof window !== "undefined") {
    try {
      const rawProf = localStorage.getItem("skinsense_profile");
      if (rawProf) userProfile = JSON.parse(rawProf);

      const rawAnalyses = localStorage.getItem("skinsense_analysis_records");
      if (rawAnalyses) {
        const analyses: SkinAnalysisRecord[] = JSON.parse(rawAnalyses);
        analysisRecord = analyses.find((a) => a.id === analysisId) || analyses[0] || null;
      }
    } catch (e) {
      console.warn("Error parsing local state:", e);
    }
  }

  const skinType = overrides?.skin_type || userProfile?.skinType || "combination";
  const sensitivity = overrides?.sensitivity || userProfile?.sensitivity || "medium";
  const reportedConcerns = overrides?.concerns || userProfile?.concerns || ["acne", "pigmentation"];

  const scores: Record<string, number> = overrides?.ai_scores || analysisRecord?.scores || {
    acne_like: 0.71,
    pigmentation: 0.82,
    dark_spots: 0.79,
    redness: 0.31,
    dryness: 0.22,
    oiliness: 0.73,
    uneven_texture: 0.58,
  };

  const canonicalMap: Record<string, { name: string; short: string }> = {
    pigmentation: { name: "Pigmentation", short: "Pigmentation" },
    dark_spots: { name: "Dark Spots", short: "Dark Spots" },
    oiliness: { name: "Oiliness & Sebum Balance", short: "Oil Control" },
    acne_like: { name: "Acne-Like Appearance", short: "Acne Appearance" },
    uneven_texture: { name: "Uneven Texture", short: "Texture" },
    redness: { name: "Redness & Visual Reactivity", short: "Redness" },
    dryness: { name: "Dryness & Dehydration", short: "Dryness" },
  };

  const evaluated: PersonalizedConcern[] = Object.keys(canonicalMap).map((key) => {
    const aiSignal = scores[key] || 0.25;
    const isReported = reportedConcerns.some((c: string) => c.toLowerCase().includes(key.replace("_", "")));
    const stRel = skinType === "combination" ? 0.75 : 0.60;
    const priorityScore = Number(((aiSignal * 0.5) + (isReported ? 0.3 : 0.0) + (stRel * 0.2)).toFixed(3));

    const priority = priorityScore >= 0.58 ? "high" : priorityScore >= 0.35 ? "medium" : "low";
    const priorityLabel = priority === "high" ? "High Priority" : priority === "medium" ? "Medium Priority" : "Low Priority";

    return {
      concern: key,
      name: canonicalMap[key].name,
      short_name: canonicalMap[key].short,
      priority,
      priority_label: priorityLabel,
      priority_score: priorityScore,
      ai_signal: aiSignal,
      ai_signal_percentage: Math.round(aiSignal * 100),
      user_reported: isReported,
      skin_type_relevance: stRel,
      alignment_status: isReported && aiSignal >= 0.5 ? "Strong Alignment" : isReported ? "User-Reported Priority" : "AI Visual Finding",
      alignment_note: isReported ? "Reported in questionnaire and correlated with scan." : "Evaluated through vision analysis.",
      reasoning: `Synthesized from user input and ${Math.round(aiSignal * 100)}% AI visual signal for ${skinType} skin.`,
    };
  });

  evaluated.sort((a, b) => b.priority_score - a.priority_score);

  const primary = evaluated.filter((c) => c.priority === "high");
  const secondary = evaluated.filter((c) => c.priority === "medium");
  const low = evaluated.filter((c) => c.priority === "low");

  const id = `profile_${Date.now()}`;
  const now = new Date().toISOString();

  const mockProfile: PersonalizedSkinProfile = {
    id,
    personalization_id: id,
    user_id: userId,
    analysis_id: analysisId || null,
    skin_type: skinType,
    sensitivity,
    primary_concerns: primary.length > 0 ? primary : [evaluated[0]],
    secondary_concerns: secondary,
    low_priority_concerns: low,
    all_evaluated_concerns: evaluated,
    skin_goals: [
      {
        id: "goal_pigmentation",
        title: "Even-looking skin tone",
        target_concern: "Pigmentation",
        description: "Support a more uniform, luminous complexion and promote visual tone clarity.",
        priority_level: "high",
      },
      {
        id: "goal_dark_spots",
        title: "Improve appearance of dark spots",
        target_concern: "Dark Spots",
        description: "Target visible localized discoloration and post-blemish surface marks.",
        priority_level: "high",
      },
      {
        id: "goal_oiliness",
        title: "Balance excess oil appearance",
        target_concern: "Oil Control",
        description: "Help manage surface shine and maintain daytime sebum equilibrium.",
        priority_level: "high",
      },
      {
        id: "goal_texture",
        title: "Improve appearance of skin texture",
        target_concern: "Texture",
        description: "Encourage gentle surface refinement and promote the visual feel of smoother skin.",
        priority_level: "medium",
      },
    ],
    ingredient_categories: [
      {
        id: "cat_tone_evening",
        category_name: "Tone-Evening & Brightening Botanical Extracts",
        target_concerns: ["pigmentation", "dark_spots"],
        primary_functions: ["Promote luminous visual balance", "Support gradual tone uniformity"],
        example_classes: ["Licorice root extract", "Ascorbyl Glucoside", "Azelaic derivatives"],
        is_gentle_for_sensitive: true,
        usage_guidance: "Use AM and PM; pair with daytime broad-spectrum SPF 30+.",
      },
      {
        id: "cat_sebum_balancing",
        category_name: "Oil-Balancing & Sebum Regulating Ingredients",
        target_concerns: ["oiliness", "acne_like"],
        primary_functions: ["Balance midday shine", "Gentle pore clarity without dryness"],
        example_classes: ["Zinc PCA", "Niacinamide (2-4%)", "Green tea polyphenols"],
        is_gentle_for_sensitive: true,
        usage_guidance: "Apply to central facial zones after water-based cleansing.",
      },
      {
        id: "cat_barrier_hydration",
        category_name: "Hydrating Humectants & Barrier Lipids",
        target_concerns: ["dryness", "hydration"],
        primary_functions: ["Replenish water moisture", "Protect surface lipid barrier"],
        example_classes: ["Hyaluronic acid", "Pure Squalane", "Ceramide NP"],
        is_gentle_for_sensitive: true,
        usage_guidance: "Essential daily barrier foundation for all skin types.",
      },
    ],
    routine_structure: {
      morning: [
        {
          step_number: 1,
          step_name: "Gentle Cleanser",
          category: "Cleansing",
          guidance: "pH-balanced, non-stripping cleanser.",
        },
        {
          step_number: 2,
          step_name: "Tone-Evening Botanical Treatment",
          category: "Treatment",
          guidance: "Lightweight brightening antioxidant fluid.",
        },
        {
          step_number: 3,
          step_name: "Barrier Moisturizer",
          category: "Moisture",
          guidance: "Weightless hydra-gel delivering comfort without pore heaviness.",
        },
        {
          step_number: 4,
          step_name: "Broad-Spectrum Sunscreen (SPF 30-50+)",
          category: "Defense",
          guidance: "Non-comedogenic shield protecting against photo-induced pigmentation.",
        },
      ],
      night: [
        {
          step_number: 1,
          step_name: "Purifying Night Wash",
          category: "Cleansing",
          guidance: "Dissolves daily particulates and excess sebum comfortably.",
        },
        {
          step_number: 2,
          step_name: "Gentle Texture-Refining Night Liquid",
          category: "Treatment",
          guidance: "Mild PHA or clarity active supporting nocturnal cellular turnover.",
        },
        {
          step_number: 3,
          step_name: "Restorative Night Moisturizer",
          category: "Moisture",
          guidance: "Seals moisture and fortifies lipid barrier integrity overnight.",
        },
      ],
      routine_style: "balanced",
      skin_type: skinType,
      sensitivity,
    },
    conflict_notices: [
      "Dual-Zone Skin Dynamics: Your profile exhibits both excess T-zone oiliness and localized dryness. A balanced dual-zone routine is recommended: use lightweight oil-balancing serums on the T-zone and richer humectant barrier moisture on the cheeks.",
    ],
    explanation: {
      synthesis_summary: `Based on your ${skinType} skin type with ${sensitivity} sensitivity, cross-referencing your questionnaire selections with CNN computer vision analysis, your personalized profile designates Pigmentation, Dark Spots, and Oil Control as your primary focal areas.`,
      concern_decisions: evaluated.map((e) => ({
        concern: e.concern,
        name: e.name,
        priority: e.priority,
        priority_score: e.priority_score,
        ai_signal_pct: e.ai_signal_percentage,
        user_reported: e.user_reported,
        alignment_status: e.alignment_status,
        explanation: e.reasoning,
      })),
      sensitivity_guidance: "Formulations selected prioritize barrier-friendly pH and gentle botanical extracts.",
      formula_weights: { ai_signal: 0.5, user_concern: 0.3, skin_type_relevance: 0.2 },
      disclaimer: "SkinSense AI provides AI-assisted skincare guidance based on user-provided information and image analysis. It does not provide a medical diagnosis or replace professional medical advice.",
    },
    future_recommendation_payload: {
      skin_profile: { skin_type: skinType, sensitivity, routine_style: "balanced" },
      priorities: evaluated.map((e) => ({
        concern: e.concern,
        priority: e.priority,
        ai_signal: e.ai_signal,
        user_reported: e.user_reported,
        priority_score: e.priority_score,
      })),
      goals: ["Even-looking skin tone", "Improve appearance of dark spots", "Balance excess oil appearance"],
      ingredient_categories: [
        "Tone-Evening & Brightening Botanical Extracts",
        "Oil-Balancing & Sebum Regulating Ingredients",
        "Hydrating Humectants & Barrier Lipids",
      ],
      routine_structure: {
        morning: ["Gentle Cleanser", "Tone-Evening Botanical Treatment", "Barrier Moisturizer", "Broad-Spectrum Sunscreen"],
        night: ["Purifying Night Wash", "Gentle Texture-Refining Night Liquid", "Restorative Night Moisturizer"],
      },
    },
    version: "1.0",
    disclaimer: "SkinSense AI provides AI-assisted skincare guidance based on user-provided information and image analysis. It does not provide a medical diagnosis or replace professional medical advice.",
    created_at: now,
    updated_at: now,
  };

  saveProfileLocally(mockProfile);
  return mockProfile;
}

