import React from "react";
import { ProfileSummaryView } from "@/components/onboarding/ProfileSummaryView";

export const metadata = {
  title: "Your Skin Profile Summary — SkinSense AI",
  description:
    "Review your personalized clinical skin profile and prepare for Phase 2 AI skin analysis.",
};

export default function ProfileSummaryPage() {
  return (
    <div className="min-h-screen py-8">
      <ProfileSummaryView />
    </div>
  );
}
