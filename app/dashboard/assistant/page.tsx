import React, { Suspense } from "react";
import { AssistantView } from "@/components/assistant/AssistantView";
import { Bot } from "lucide-react";

export const metadata = {
  title: "AI Skincare Assistant (Phase 12) — SkinSense AI",
  description:
    "Personalized, context-aware, grounded AI skincare companion operating across your Skin Digital Twin and routine regimen.",
};

export default function DashboardAssistantPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <Suspense
        fallback={
          <div className="max-w-4xl mx-auto px-4 py-20 text-center space-y-4 animate-pulse">
            <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto">
              <Bot className="w-8 h-8 animate-bounce" />
            </div>
            <h2 className="text-xl font-bold text-white">
              Connecting to SkinSense AI Assistant...
            </h2>
            <p className="text-xs text-slate-400">
              Grounded in your Personal Skin Digital Twin, active routine regimen, and adherence history.
            </p>
          </div>
        }
      >
        <AssistantView />
      </Suspense>
    </div>
  );
}
