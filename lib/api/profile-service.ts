import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { UserProfile, SkinConcernType } from "@/types/profile";
import { QuestionnaireState } from "@/types/questionnaire";

const STORAGE_KEY_PROFILE = "skinsense_profile_data";
const STORAGE_KEY_DRAFT = "skinsense_questionnaire_draft";

export async function saveCompleteProfile(
  userId: string,
  state: QuestionnaireState
): Promise<{ success: boolean; profile: UserProfile | null; error: string | null }> {
  // Simulate network latency for realistic health-tech UI experience
  await new Promise((resolve) => setTimeout(resolve, 500));

  const profile: UserProfile = {
    id: "prof_" + Math.random().toString(36).substring(2, 10),
    userId,
    ageRange: state.ageRange,
    gender: state.genderPreference,
    skinType: state.skinType,
    concerns: state.concerns,
    customConcernText: state.customConcernText,
    sensitivity: state.sensitivity,
    currentRoutine: state.currentRoutine,
    preferences: state.preferences,
    completedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  try {
    if (isSupabaseConfigured() && supabase) {
      // 1. Upsert profile into public.user_profiles
      const { data: profileRecord, error: profileError } = await supabase
        .from("user_profiles")
        .upsert(
          {
            user_id: userId,
            age_range: state.ageRange,
            gender: state.genderPreference || null,
            skin_type: state.skinType,
            sensitivity: state.sensitivity,
            current_routine: state.currentRoutine,
            preferences: state.preferences,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        )
        .select()
        .single();

      if (profileError) {
        console.error("Supabase profile save error:", profileError);
      }

      // 2. Insert concerns into public.skin_concerns
      if (profileRecord?.id && state.concerns.length > 0) {
        // Delete existing concerns first to maintain sync
        await supabase.from("skin_concerns").delete().eq("profile_id", profileRecord.id);

        const concernRows = state.concerns.map((concern: SkinConcernType) => ({
          profile_id: profileRecord.id,
          concern,
          notes: concern === "other" ? state.customConcernText : null,
        }));

        await supabase.from("skin_concerns").insert(concernRows);
      }
    }

    // Persist in local storage for instant retrieval and offline resilience
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile));
      localStorage.removeItem(STORAGE_KEY_DRAFT);
    }

    return { success: true, profile, error: null };
  } catch (err: unknown) {
    console.error("Save profile error:", err);
    return {
      success: false,
      profile: null,
      error: "Could not save your profile. Please try again.",
    };
  }
}

export function getUserProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(STORAGE_KEY_PROFILE);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function saveQuestionnaireDraft(state: Partial<QuestionnaireState>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_DRAFT, JSON.stringify(state));
  } catch (e) {
    console.warn("Could not save questionnaire draft", e);
  }
}

export function getQuestionnaireDraft(): Partial<QuestionnaireState> | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(STORAGE_KEY_DRAFT);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearQuestionnaireDraft(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY_DRAFT);
}
