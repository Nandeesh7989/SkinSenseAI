import { QuestionnaireState } from "@/types/questionnaire";

export function validateStep(step: number, state: QuestionnaireState): {
  isValid: boolean;
  message?: string;
} {
  switch (step) {
    case 0:
      // Basic Personal Profile
      if (!state.fullName || state.fullName.trim().length < 2) {
        return { isValid: false, message: "Please enter your full name." };
      }
      if (!state.ageRange) {
        return { isValid: false, message: "Please select your age range." };
      }
      return { isValid: true };

    case 1:
      // Skin Type
      if (!state.skinType) {
        return { isValid: false, message: "Please select your skin type." };
      }
      return { isValid: true };

    case 2:
      // Skin Concerns
      if (!state.concerns || state.concerns.length === 0) {
        return { isValid: false, message: "Please select at least one concern." };
      }
      if (state.concerns.includes("other") && (!state.customConcernText || state.customConcernText.trim().length < 2)) {
        return { isValid: false, message: "Please describe your other skin concern." };
      }
      return { isValid: true };

    case 3:
      // Sensitivity
      if (!state.sensitivity) {
        return { isValid: false, message: "Please select your skin sensitivity level." };
      }
      return { isValid: true };

    case 4:
      // Current Routine
      if (!state.currentRoutine) {
        return { isValid: false, message: "Please select your current routine." };
      }
      return { isValid: true };

    case 5:
      // Preferences
      if (!state.preferences?.routineStyle) {
        return { isValid: false, message: "Please select your preferred routine style." };
      }
      if (!state.preferences?.primaryGoal) {
        return { isValid: false, message: "Please select your primary skincare goal." };
      }
      return { isValid: true };

    default:
      return { isValid: true };
  }
}
