import React, { Suspense } from "react";
import { AiAnalysisDashboard } from "@/components/ai-analysis/AiAnalysisDashboard";

export const metadata = {
  title: "AI Skin Analysis (Phase 3) — SkinSense AI",
  description:
    "AI-powered cutaneous characteristic estimation and visual feature analysis using CNN transfer-learning.",
};

export default function AiAnalysisPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AiAnalysisDashboard />
    </Suspense>
  );
}
