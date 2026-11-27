import React, { Suspense } from "react";
import { PersonalizedProfileDashboard } from "@/components/personalization/PersonalizedProfileDashboard";
import { Sparkles } from "lucide-react";

export const metadata = {
  title: "Personalized Skin Profile (Phase 4) — SkinSense AI",
  description:
    "Evidence-based personalized skincare profile synthesizing clinical questionnaires, sensitivity tolerances, and Phase 3 CNN visual characteristics.",
};

export default function PersonalizationPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto animate-pulse">
            <Sparkles className="w-6 h-6 animate-spin" />
          </div>
          <p className="text-sm font-semibold text-slate-500">
            Loading your personalized skin profile...
          </p>
        </div>
      }
    >
      <PersonalizedProfileDashboard />
    </Suspense>
  );
}
