import React, { Suspense } from "react";
import { SkinTwinDashboard } from "@/components/twin/SkinTwinDashboard";
import { Cpu } from "lucide-react";

export const metadata = {
  title: "Personal Skin Digital Twin (Phase 11) — SkinSense AI",
  description:
    "AI-assisted Personal Skin Digital Twin providing a unified, explainable, and versioned Skin Intelligence State.",
};

export default function DashboardSkinTwinPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-20 text-center space-y-4 animate-pulse">
          <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
            <Cpu className="w-8 h-8 animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-navy-900">
            Synthesizing Skin Digital Twin...
          </h2>
          <p className="text-xs text-slate-500">
            Aggregating onboarding data, AI vision signals, routine adherence, and clinical parameters into your unified Skin Intelligence Profile.
          </p>
        </div>
      }
    >
      <SkinTwinDashboard />
    </Suspense>
  );
}
