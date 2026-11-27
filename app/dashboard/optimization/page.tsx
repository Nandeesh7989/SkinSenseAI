import React, { Suspense } from "react";
import { OptimizationDashboard } from "@/components/optimization/OptimizationDashboard";
import { Sliders } from "lucide-react";

export const metadata = {
  title: "Optimize Your Routine (Phase 10) — SkinSense AI",
  description:
    "AI-powered routine optimization and adaptive personalization based on habit adherence, skipped steps, active conflicts, and longitudinal skin trends.",
};

export default function DashboardOptimizationPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-20 text-center space-y-4 animate-pulse">
          <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
            <Sliders className="w-8 h-8 animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-navy-900">
            Analyzing Routine Optimization Opportunities...
          </h2>
          <p className="text-xs text-slate-500">
            Evaluating adherence consistency, skipped products, active ingredient layering, and longitudinal trends.
          </p>
        </div>
      }
    >
      <OptimizationDashboard />
    </Suspense>
  );
}
