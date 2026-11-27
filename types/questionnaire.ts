import {
  AgeRange,
  CurrentRoutineType,
  GenderPreference,
  Preferences,
  SensitivityLevel,
  SkinConcernType,
  SkinType,
} from "./profile";

export interface QuestionnaireState {
  // Step 0: Basic Personal Profile
  fullName: string;
  ageRange: AgeRange | "";
  genderPreference: GenderPreference | "";

  // Step 1: Skin Type
  skinType: SkinType | "";

  // Step 2: Skin Concerns (Multiple selections)
  concerns: SkinConcernType[];
  customConcernText: string;

  // Step 3: Sensitivity Level
  sensitivity: SensitivityLevel | "";

  // Step 4: Current Routine
  currentRoutine: CurrentRoutineType | "";

  // Step 5: Preferences & Goals
  preferences: Preferences;

  // Metadata
  currentStep: number;
  totalSteps: number;
  isSubmitting: boolean;
  isComplete: boolean;
}

export interface StepOption<T = string> {
  id: T;
  title: string;
  subtitle?: string;
  description: string;
  iconName?: string;
  badge?: string;
  tags?: string[];
}

export interface StepValidationResult {
  isValid: boolean;
  message?: string;
}
