export type SkinType =
  | "normal"
  | "dry"
  | "oily"
  | "combination"
  | "sensitive"
  | "not_sure";

export type SkinConcernType =
  | "acne"
  | "pigmentation"
  | "dark_spots"
  | "dryness"
  | "oiliness"
  | "redness"
  | "uneven_texture"
  | "dullness"
  | "other";

export type SensitivityLevel = "low" | "medium" | "high" | "not_sure";

export type CurrentRoutineType = "no_routine" | "basic" | "advanced";

export type AgeRange =
  | "under_18"
  | "18_24"
  | "25_34"
  | "35_44"
  | "45_54"
  | "55_plus";

export type GenderPreference = "female" | "male" | "non_binary" | "prefer_not_to_say";

export type RoutineStylePreference = "minimalist" | "balanced" | "comprehensive";

export type PrimaryGoal =
  | "clear_acne"
  | "anti_aging"
  | "hydration"
  | "brightening"
  | "barrier_repair"
  | "soothe_redness";

export interface Preferences {
  routineStyle: RoutineStylePreference;
  fragranceFree: boolean;
  crueltyFree: boolean;
  primaryGoal: PrimaryGoal;
  customNotes?: string;
}

export interface BasicPersonalInfo {
  fullName: string;
  ageRange: AgeRange | "";
  genderPreference?: GenderPreference | "";
}

export interface UserProfile {
  id: string;
  userId: string;
  ageRange: AgeRange | "";
  gender?: GenderPreference | "";
  skinType: SkinType | "";
  concerns: SkinConcernType[];
  customConcernText?: string;
  sensitivity: SensitivityLevel | "";
  currentRoutine: CurrentRoutineType | "";
  preferences: Preferences;
  completedAt?: string;
  updatedAt?: string;
}

// Database-level schema representations matching Supabase / PostgreSQL
export interface DbUser {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface DbUserProfile {
  id: string;
  user_id: string;
  age_range: string;
  gender: string | null;
  skin_type: string;
  sensitivity: string;
  current_routine: string;
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DbSkinConcern {
  id: string;
  profile_id: string;
  concern: string;
}
