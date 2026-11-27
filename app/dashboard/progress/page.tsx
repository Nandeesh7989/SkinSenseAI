import React, { Suspense } from "react";
import { ProgressDashboard } from "@/components/progress/ProgressDashboard";
import { RefreshCw } from "lucide-react";

export const metadata = {
  title: "Skin Progress & Routine Adherence (Phase 8) — SkinSense AI",
  description:
    "Track daily skincare regimen completion, view adherence streaks, and observe longitudinal AI visual skin analysis trends.",
};

export default function DashboardProgressPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-20 text-center space-y-4 animate-pulse">
          <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
            <RefreshCw className="w-8 h-8 animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-navy-900">
            Loading Progress & Routine Tracking...
          </h2>
          <p className="text-xs text-slate-500">
            Retrieving daily adherence records, streak metrics, and longitudinal visual analysis trends.
          </p>
        </div>
      }
    >
      <ProgressDashboard />
    </Suspense>
  );
}

