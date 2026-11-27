"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserProfile } from "@/types/profile";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { getUserProfile } from "@/lib/api/profile-service";
import { formatSkinType, formatConcern, formatSensitivity, formatRoutine } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import confetti from "canvas-confetti";
import {
  Sparkles,
  ShieldCheck,
  Edit3,
  Camera,
  ArrowRight,
  Layers,
  Heart,
  Droplets,
  CheckCircle2,
  Calendar,
  Zap,
} from "lucide-react";

export const ProfileSummaryView: React.FC = () => {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [userName, setUserName] = useState<string>("SkinSense Member");

  useEffect(() => {
    const user = getCurrentUser();
    if (user?.name) setUserName(user.name);

    const data = getUserProfile();
    if (data) {
      setProfile(data);
      // Trigger subtle celebratory confetti for reaching milestone
      try {
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.6 },
          colors: ["#14b8a6", "#0b1f3a", "#22d3ee", "#3bb182"],
        });
      } catch {
        // Safe fallback
      }
    }
  }, []);

  if (!profile) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center mx-auto">
          <Sparkles className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-navy-900">No Profile Detected</h2>
        <p className="text-sm text-slate-500">
          Please complete your clinical skin questionnaire to generate your profile.
        </p>
        <Link href="/onboarding">
          <Button variant="teal">Begin Questionnaire</Button>
        </Link>
      </div>
    );
  }

  const formatGoal = (goal: string) => {
    const map: Record<string, string> = {
      clear_acne: "Blemish & Acne Elimination",
      barrier_repair: "Barrier Repair & Soothing",
      brightening: "Dark Spot & Tone Brightening",
      hydration: "Deep Cellular Hydration",
      anti_aging: "Collagen & Fine Line Defense",
    };
    return map[goal] || goal;
  };

  const formatStyle = (style: string) => {
    switch (style) {
      case "minimalist":
        return "Simple AM/PM routine (2–3 steps)";
      case "balanced":
        return "Balanced Essential routine (4–5 steps)";
      case "comprehensive":
        return "Comprehensive Derm regimen (6+ steps)";
      default:
        return style;
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-fadeIn">
      {/* Top Completion Header */}
      <div className="bg-gradient-to-r from-navy-900 via-navy-800 to-teal-900 text-white p-8 rounded-3xl shadow-card relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-400/30 text-teal-300 text-xs font-semibold uppercase tracking-wider">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Onboarding Assessment Complete</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            YOUR CLINICAL SKIN PROFILE
          </h1>
          <p className="text-sm text-teal-100 max-w-xl leading-relaxed">
            Baseline dermatological mapping generated for <strong className="text-white">{userName}</strong>. This profile calibrates AI analysis, ingredient exclusion lists, and Phase 2 computer vision scanning.
          </p>
        </div>
      </div>

      {/* Main Profile Breakdown Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Core Parameters Card */}
        <Card className="md:col-span-2 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-navy-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-teal-600" />
              <span>Dermatological Parameters</span>
            </h2>
            <Link href="/questionnaire">
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Edit3 className="w-3.5 h-3.5 text-slate-500" />}
              >
                Edit Answers
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Skin Type */}
            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Skin Type
              </span>
              <p className="text-lg font-extrabold text-navy-900">
                {formatSkinType(profile.skinType)}
              </p>
              <p className="text-xs text-slate-500">Bare skin lipid & moisture baseline</p>
            </div>

            {/* Sensitivity */}
            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Barrier Sensitivity
              </span>
              <p className="text-lg font-extrabold text-navy-900 capitalize">
                {profile.sensitivity}
              </p>
              <p className="text-xs text-slate-500">{formatSensitivity(profile.sensitivity)}</p>
            </div>

            {/* Current Routine */}
            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Current Routine
              </span>
              <p className="text-lg font-extrabold text-navy-900 capitalize">
                {profile.currentRoutine === "no_routine" ? "None" : profile.currentRoutine}
              </p>
              <p className="text-xs text-slate-500">{formatRoutine(profile.currentRoutine)}</p>
            </div>

            {/* Preferences */}
            <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Preferences
              </span>
              <p className="text-sm font-bold text-navy-900">
                {formatStyle(profile.preferences?.routineStyle || "balanced")}
              </p>
              <div className="flex gap-2 pt-1">
                {profile.preferences?.fragranceFree && (
                  <Badge variant="teal" size="sm">
                    Fragrance-Free
                  </Badge>
                )}
                {profile.preferences?.crueltyFree && (
                  <Badge variant="mint" size="sm">
                    Cruelty-Free
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Main Concerns Pills */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Main Prioritized Concerns
            </span>
            <div className="flex flex-wrap gap-2">
              {profile.concerns.map((c, i) => (
                <span
                  key={i}
                  className="px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200/80 text-teal-800 text-xs font-semibold flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                  {formatConcern(c)}
                </span>
              ))}
              {profile.customConcernText && (
                <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
                  Custom: {profile.customConcernText}
                </span>
              )}
            </div>
          </div>

          {/* Primary Goal */}
          <div className="space-y-1 pt-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Primary Skincare Goal
            </span>
            <p className="text-sm font-semibold text-navy-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>{formatGoal(profile.preferences?.primaryGoal || "barrier_repair")}</span>
            </p>
          </div>
        </Card>

        {/* Right Column: AI Readiness & Next Phase Card */}
        <div className="space-y-6">
          <Card className="p-6 bg-gradient-to-br from-teal-50/50 via-white to-mint-50/30 border-teal-200/80 space-y-5">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                <Camera className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-base text-navy-900">Phase 2 AI Readiness</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Your questionnaire profile is locked and ready. In <strong>Phase 2</strong>, you will upload high-resolution facial images for computer vision skin layer zoning.
              </p>
            </div>

            <div className="space-y-2 text-xs text-slate-600 border-t border-teal-100 pt-3">
              <div className="flex items-center justify-between">
                <span>Profile Status</span>
                <span className="font-semibold text-teal-700">Verified & Synced</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Database Sync</span>
                <span className="font-semibold text-navy-900">PostgreSQL / Supabase</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Next Module</span>
                <span className="font-semibold text-teal-700">OpenCV Preprocessing</span>
              </div>
            </div>

            {/* Primary Action Button: Continue to Skin Analysis */}
            <div className="pt-2">
              <Link href="/skin-analysis" className="block w-full">
                <Button
                  variant="teal"
                  size="lg"
                  className="w-full shadow-md"
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Continue to Skin Analysis
                </Button>
              </Link>
            </div>
          </Card>

          {/* Quick Demographics Card */}
          <Card className="p-5 space-y-3 bg-white text-xs text-slate-500">
            <h4 className="font-bold text-navy-900 text-xs uppercase tracking-wider">
              Participant Metadata
            </h4>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span>Age Demographic:</span>
                <span className="font-semibold text-navy-900">
                  {profile.ageRange ? profile.ageRange.replace("_", " ") : "Not provided"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Gender Identity:</span>
                <span className="font-semibold text-navy-900 capitalize">
                  {profile.gender ? profile.gender.replace(/_/g, " ") : "Unspecified"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Timestamp:</span>
                <span className="font-mono text-[10px] text-slate-400">
                  {new Date().toLocaleDateString()}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Clinical Disclaimer */}
      <DisclaimerBanner variant="inline" />
    </div>
  );
};
