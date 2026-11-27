import React, { Suspense } from "react";
import { IngredientDashboard } from "@/components/ingredients/IngredientDashboard";
import { FlaskConical } from "lucide-react";

export const metadata = {
  title: "Ingredient Intelligence (Phase 5) — SkinSense AI",
  description:
    "Evidence-based active ingredient matching and compatibility engine synthesized from your personalized skin profile.",
};

export default function RecommendationsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto animate-pulse">
            <FlaskConical className="w-6 h-6 animate-spin" />
          </div>
          <p className="text-sm font-semibold text-slate-500">
            Matching evidence-based active ingredients to your skin profile...
          </p>
        </div>
      }
    >
      <IngredientDashboard />
    </Suspense>
  );
}
