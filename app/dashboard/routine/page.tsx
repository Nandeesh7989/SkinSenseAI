import React, { Suspense } from "react";
import { RoutineDashboard } from "@/components/routine/RoutineDashboard";
import { RefreshCw } from "lucide-react";

export const metadata = {
  title: "Personalized Skincare Routine (Phase 7) — SkinSense AI",
  description:
    "AI-generated AM and PM skincare routine optimized for your skin type, sensitivity constraints, ingredient compatibility, and product recommendations.",
};

export default function DashboardRoutinePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-20 text-center space-y-4 animate-pulse">
          <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
            <RefreshCw className="w-8 h-8 animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-navy-900">
            Synthesizing Your AM/PM Skincare Routine...
          </h2>
          <p className="text-xs text-slate-500">
            Evaluating multi-active combinations, conflict detection, and application orders.
          </p>
        </div>
      }
    >
      <RoutineDashboard />
    </Suspense>
  );
}
