import React from "react";
import { QuestionnaireContainer } from "@/components/questionnaire/QuestionnaireContainer";

export const metadata = {
  title: "Clinical Onboarding & Profile — SkinSense AI",
  description:
    "Complete your dermatological baseline and clinical skincare assessment.",
};

export default function OnboardingPage() {
  return (
    <div className="min-h-screen py-8">
      <QuestionnaireContainer />
    </div>
  );
}
