import React from "react";
import { QuestionnaireContainer } from "@/components/questionnaire/QuestionnaireContainer";

export const metadata = {
  title: "Skincare Questionnaire — SkinSense AI",
  description:
    "Multi-step clinical skincare assessment for skin type, concerns, and routine.",
};

export default function QuestionnairePage() {
  return (
    <div className="min-h-screen py-8">
      <QuestionnaireContainer />
    </div>
  );
}
