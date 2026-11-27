"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { QuestionnaireState } from "@/types/questionnaire";
import { getCurrentUser } from "@/lib/auth/auth-service";
import {
  saveCompleteProfile,
  saveQuestionnaireDraft,
  getQuestionnaireDraft,
} from "@/lib/api/profile-service";
import { validateStep } from "@/lib/validation/profile";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StepBasicProfile } from "./StepBasicProfile";
import { StepSkinType } from "./StepSkinType";
import { StepSkinConcerns } from "./StepSkinConcerns";
import { StepSensitivity } from "./StepSensitivity";
import { StepCurrentRoutine } from "./StepCurrentRoutine";
import { StepPreferences } from "./StepPreferences";
import {
  ArrowLeft,
  ArrowRight,
  Save,
  CheckCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const STEP_TITLES = [
  "Profile",
  "Skin Type",
  "Concerns",
  "Sensitivity",
  "Routine",
  "Preferences",
];

const INITIAL_STATE: QuestionnaireState = {
  fullName: "",
  ageRange: "",
  genderPreference: "",
  skinType: "",
  concerns: [],
  customConcernText: "",
  sensitivity: "",
  currentRoutine: "",
  preferences: {
    routineStyle: "balanced",
    fragranceFree: true,
    crueltyFree: false,
    primaryGoal: "barrier_repair",
  },
  currentStep: 0,
  totalSteps: 6,
  isSubmitting: false,
  isComplete: false,
};

export const QuestionnaireContainer: React.FC = () => {
  const router = useRouter();
  const [state, setState] = useState<QuestionnaireState>(INITIAL_STATE);
  const [stepError, setStepError] = useState<string | undefined>(undefined);
  const [saveToast, setSaveToast] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // Initialize draft / user session
  useEffect(() => {
    const user = getCurrentUser();
    const draft = getQuestionnaireDraft();

    setState((prev) => ({
      ...prev,
      ...draft,
      fullName: draft?.fullName || user?.name || prev.fullName,
      currentStep: draft?.currentStep !== undefined ? draft.currentStep : 0,
    }));
    setIsReady(true);
  }, []);

  // Auto-save draft on state change
  useEffect(() => {
    if (isReady) {
      saveQuestionnaireDraft(state);
    }
  }, [state, isReady]);

  const handleManualSave = () => {
    saveQuestionnaireDraft(state);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2000);
  };

  const handleNext = async () => {
    setStepError(undefined);

    const validation = validateStep(state.currentStep, state);
    if (!validation.isValid) {
      setStepError(validation.message);
      return;
    }

    if (state.currentStep < state.totalSteps - 1) {
      setState((prev) => ({ ...prev, currentStep: prev.currentStep + 1 }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      // Final submission
      setState((prev) => ({ ...prev, isSubmitting: true }));
      const user = getCurrentUser();
      const userId = user?.id || "guest_" + Math.random().toString(36).substring(2, 9);

      const result = await saveCompleteProfile(userId, state);
      if (result.success) {
        router.push("/profile-summary");
      } else {
        setStepError(result.error || "Failed to finalize profile. Please retry.");
        setState((prev) => ({ ...prev, isSubmitting: false }));
      }
    }
  };

  const handleBack = () => {
    setStepError(undefined);
    if (state.currentStep > 0) {
      setState((prev) => ({ ...prev, currentStep: prev.currentStep - 1 }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleStepJump = (targetStep: number) => {
    // Only allow jumping backwards or to already visited steps
    if (targetStep < state.currentStep) {
      setStepError(undefined);
      setState((prev) => ({ ...prev, currentStep: targetStep }));
    }
  };

  if (!isReady) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Questionnaire Header & Progress Tracker */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-navy-900 leading-tight">
                Clinical Skincare Assessment
              </h1>
              <p className="text-xs text-slate-500">
                Phase 1 Onboarding & Dermatological Profile Creation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleManualSave}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-navy-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-teal-600" />
              <span>{saveToast ? "Progress Saved!" : "Save Progress"}</span>
            </button>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              Auto-saved
            </span>
          </div>
        </div>

        {/* Progress Bar Component */}
        <ProgressBar
          currentStep={state.currentStep}
          totalSteps={state.totalSteps}
          stepTitles={STEP_TITLES}
          onStepClick={handleStepJump}
        />
      </div>

      {/* Main Question Step Card */}
      <Card className="p-6 sm:p-8 bg-white border-slate-200/80 shadow-soft">
        {state.currentStep === 0 && (
          <StepBasicProfile
            fullName={state.fullName}
            ageRange={state.ageRange}
            genderPreference={state.genderPreference}
            onChange={(fields) => setState((prev) => ({ ...prev, ...fields }))}
            error={stepError}
          />
        )}

        {state.currentStep === 1 && (
          <StepSkinType
            value={state.skinType}
            onChange={(val) => setState((prev) => ({ ...prev, skinType: val }))}
            error={stepError}
          />
        )}

        {state.currentStep === 2 && (
          <StepSkinConcerns
            selectedConcerns={state.concerns}
            customText={state.customConcernText}
            onChange={(concerns) => setState((prev) => ({ ...prev, concerns }))}
            onCustomTextChange={(text) =>
              setState((prev) => ({ ...prev, customConcernText: text }))
            }
            error={stepError}
          />
        )}

        {state.currentStep === 3 && (
          <StepSensitivity
            value={state.sensitivity}
            onChange={(val) => setState((prev) => ({ ...prev, sensitivity: val }))}
            error={stepError}
          />
        )}

        {state.currentStep === 4 && (
          <StepCurrentRoutine
            value={state.currentRoutine}
            onChange={(val) => setState((prev) => ({ ...prev, currentRoutine: val }))}
            error={stepError}
          />
        )}

        {state.currentStep === 5 && (
          <StepPreferences
            preferences={state.preferences}
            onChange={(pref) =>
              setState((prev) => ({
                ...prev,
                preferences: { ...prev.preferences, ...pref },
              }))
            }
            error={stepError}
          />
        )}

        {/* Navigation Action Buttons */}
        <div className="pt-8 mt-8 border-t border-slate-100 flex items-center justify-between gap-4">
          <Button
            type="button"
            variant="outline"
            onClick={handleBack}
            disabled={state.currentStep === 0 || state.isSubmitting}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Back
          </Button>

          <Button
            type="button"
            variant="teal"
            size="md"
            onClick={handleNext}
            isLoading={state.isSubmitting}
            rightIcon={
              state.currentStep === state.totalSteps - 1 ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )
            }
          >
            {state.currentStep === state.totalSteps - 1
              ? "Complete Assessment & View Summary"
              : "Continue"}
          </Button>
        </div>
      </Card>
    </div>
  );
};
