"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { getUserProfile } from "@/lib/api/profile-service";
import { UserProfile } from "@/types/profile";
import { formatSkinType, formatSensitivity } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  Camera,
  Scan,
  Sparkles,
  Lock,
  ArrowLeft,
  LayoutDashboard,
  Cpu,
  Layers,
  ShieldCheck,
  Clock,
  AlertCircle,
  ChevronRight,
  Eye,
} from "lucide-react";

export default function SkinAnalysisPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [userName, setUserName] = useState<string>("SkinSense Member");
  const [showSimNotice, setShowSimNotice] = useState(false);

  useEffect(() => {
    const user = getCurrentUser();
    if (user?.name) setUserName(user.name);
    setProfile(getUserProfile());
  }, []);

  const facialZones = [
    { zone: "Forehead", metric: "Sebum & Expression Lines", phase: "Phase 4 CNN" },
    { zone: "T-Zone", metric: "Pore Dilatation & Shine Index", phase: "Phase 3 OpenCV" },
    { zone: "Cheeks (Bilateral)", metric: "Erythema & Moisture Barrier", phase: "Phase 4 CNN" },
    { zone: "Periorbital", metric: "Micro-Circulation & Thinness", phase: "Phase 5 Model" },
    { zone: "Chin & Jawline", metric: "Hormonal Breakout Hotspots", phase: "Phase 4 CNN" },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 animate-fadeIn">
      {/* Navigation Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link href="/profile-summary">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Profile Summary
          </Button>
        </Link>
        <Link href="/dashboard">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<LayoutDashboard className="w-4 h-4 text-teal-600" />}
          >
            Go to Dashboard
          </Button>
        </Link>
      </div>

      {/* Hero Banner for Phase 2 Module */}
      <div className="rounded-3xl bg-gradient-to-r from-navy-950 via-navy-900 to-teal-950 text-white p-8 sm:p-10 shadow-card relative overflow-hidden">
        <div className="relative z-10 space-y-4 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-semibold uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5" />
            <span>Phase 2 Architecture Pipeline</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            AI Computer Vision Skin Analysis
          </h1>

          <p className="text-sm sm:text-base text-teal-100 leading-relaxed">
            Welcome, <strong>{userName}</strong>. This module is the designated bridge between your Phase 1 questionnaire profile and the upcoming <strong>Phase 2 OpenCV image preprocessing &amp; CNN inference pipeline</strong>.
          </p>

          <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-xs text-teal-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
            <p>
              <strong>Clinical Integrity Policy:</strong> SkinSense AI does not simulate fake diagnostic results. Live derm-camera analysis will activate in Phase 2 with authentic transfer-learning models.
            </p>
          </div>
        </div>
      </div>

      {/* Grid: Profile Parameters Input into Phase 2 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: Questionnaire Baseline Ready */}
        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-navy-900 uppercase tracking-wider">
              Profile Input Layer
            </h3>
            <Badge variant="teal" size="sm">
              Phase 1 Active
            </Badge>
          </div>

          {profile ? (
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Skin Type:</span>
                <span className="font-bold text-navy-900">{formatSkinType(profile.skinType)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Sensitivity:</span>
                <span className="font-bold text-navy-900 capitalize">{profile.sensitivity}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Routine:</span>
                <span className="font-bold text-navy-900 capitalize">
                  {profile.currentRoutine === "no_routine" ? "None" : profile.currentRoutine}
                </span>
              </div>

              <div className="space-y-1.5 pt-2">
                <span className="text-slate-500 block">Identified Concerns to Match:</span>
                <div className="flex flex-wrap gap-1">
                  {profile.concerns.map((c, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[11px] font-semibold"
                    >
                      {c.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500">
              No profile found. Complete questionnaire first.
            </div>
          )}
        </Card>

        {/* Middle & Right Column: Phase 2 Facial Zoning Engine Preview */}
        <Card className="md:col-span-2 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-navy-900 uppercase tracking-wider flex items-center gap-2">
              <Scan className="w-4 h-4 text-teal-600" />
              <span>Facial Zone Diagnostic Matrix (Phase 2 Preview)</span>
            </h3>
            <span className="text-xs font-mono text-slate-400">7 Landmark Zones</span>
          </div>

          <div className="space-y-2.5">
            {facialZones.map((fz, i) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-navy-900 text-teal-400 font-bold text-[10px] flex items-center justify-center">
                    0{i + 1}
                  </span>
                  <div>
                    <p className="font-bold text-navy-900">{fz.zone}</p>
                    <p className="text-slate-500 text-[11px]">{fz.metric}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-medium">
                  {fz.phase}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            <Button
              variant="teal"
              size="md"
              className="w-full sm:w-auto"
              leftIcon={<Camera className="w-4 h-4" />}
              onClick={() => setShowSimNotice(true)}
            >
              Test Derm-Capture Trigger
            </Button>
            <Link href="/dashboard" className="w-full sm:w-auto">
              <Button variant="outline" size="md" className="w-full sm:w-auto">
                Proceed to Dashboard
              </Button>
            </Link>
          </div>

          {showSimNotice && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1 animate-fadeIn">
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Phase 2 Camera Upload Hook Armed</span>
              </p>
              <p>
                In Phase 2, this triggers WebRTC camera capture or high-res photo upload, passing the multi-channel tensor to the FastAPI backend at <code>/api/v1/skin-analysis/analyze</code> for OpenCV edge detection and CNN concern extraction.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Clinical Disclaimer */}
      <DisclaimerBanner variant="inline" />
    </div>
  );
}
