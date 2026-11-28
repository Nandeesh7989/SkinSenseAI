import React, { Suspense } from "react";
import { SkinAnalysisContainer } from "@/components/skin-analysis/SkinAnalysisContainer";

export const metadata = {
  title: "Skin Image Analysis & Upload (Phase 2 & 3) — SkinSense AI",
  description:
    "Live WebRTC derm-camera capture, high-res scan upload, and OpenCV quality preprocessing pipeline.",
};

export default function SkinAnalysisPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <SkinAnalysisContainer />
    </Suspense>
  );
}
