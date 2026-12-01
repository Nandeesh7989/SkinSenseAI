"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { User } from "@/types/user";
import { UserProfile } from "@/types/profile";
import { getCurrentUser, logoutUser, verifyActiveSession } from "@/lib/auth/auth-service";
import { getUserProfile } from "@/lib/api/profile-service";
import { getUserSkinImages } from "@/lib/api/image-service";
import { SkinImageRecord } from "@/types/image";
import { formatSkinType, formatConcern, formatSensitivity, formatRoutine } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  LayoutDashboard,
  UserCheck,
  Scan,
  Sparkles,
  FlaskConical,
  TrendingUp,
  Settings,
  LogOut,
  Camera,
  Layers,
  ShieldCheck,
  Clock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Lock,
  ChevronRight,
  Menu,
  X,
  FileText,
  Cpu,
  Calendar,
  Sliders,
  Bot,
} from "lucide-react";
import { cn } from "@/lib/utils";

type DashboardTab =
  | "overview"
  | "profile"
  | "analysis"
  | "personalization"
  | "ingredients"
  | "recommendations"
  | "routine"
  | "progress"
  | "optimization"
  | "skin-twin"
  | "assistant"
  | "settings";

export const DashboardView: React.FC = () => {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [recentImages, setRecentImages] = useState<SkinImageRecord[]>([]);
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      router.push("/login");
      return;
    }
    setUser(currentUser);

    verifyActiveSession().then((isValid) => {
      if (!isValid) {
        router.push("/login");
      }
    });

    const currentProfile = getUserProfile();
    setProfile(currentProfile);

    getUserSkinImages(currentUser.id)
      .then((imgs) => setRecentImages(imgs))
      .catch(() => {});
  }, [router]);

  const handleLogout = async () => {
    await logoutUser();
    router.push("/");
  };

  const navItems: Array<{ id: DashboardTab; label: string; icon: React.ReactNode; badge?: string; href?: string }> = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "profile", label: "My Skin Profile", icon: <UserCheck className="w-4 h-4" /> },
    {
      id: "analysis",
      label: "Skin Analysis",
      icon: <Scan className="w-4 h-4" />,
      badge: "Phase 3 Active",
    },
    {
      id: "personalization",
      label: "Personalization",
      icon: <Cpu className="w-4 h-4" />,
      href: "/personalization",
      badge: "Phase 4",
    },
    {
      id: "ingredients",
      label: "Ingredients",
      icon: <FlaskConical className="w-4 h-4" />,
      href: "/recommendations/ingredients",
      badge: "Phase 5",
    },
    {
      id: "recommendations",
      label: "Recommendations",
      icon: <Sparkles className="w-4 h-4" />,
      href: "/recommendations/products",
      badge: "Phase 6",
    },
    {
      id: "routine",
      label: "My Routine",
      icon: <Calendar className="w-4 h-4" />,
      href: "/dashboard/routine",
      badge: "Phase 7 Active",
    },
    {
      id: "progress",
      label: "Progress",
      icon: <TrendingUp className="w-4 h-4" />,
      href: "/dashboard/progress",
      badge: "Phase 8 Active",
    },
    {
      id: "optimization",
      label: "Optimize Routine",
      icon: <Sliders className="w-4 h-4" />,
      href: "/dashboard/optimization",
      badge: "Phase 10 Active",
    },
    {
      id: "skin-twin",
      label: "Skin Intelligence",
      icon: <Cpu className="w-4 h-4" />,
      href: "/dashboard/skin-twin",
      badge: "Phase 11 Active",
    },
    {
      id: "assistant",
      label: "AI Assistant",
      icon: <Bot className="w-4 h-4" />,
      href: "/dashboard/assistant",
      badge: "Phase 12 Active",
    },
    { id: "settings", label: "Settings", icon: <Settings className="w-4 h-4" /> },
  ];

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/60 flex flex-col md:flex-row">
      {/* Mobile Header Bar */}
      <div className="md:hidden flex items-center justify-between p-4 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2 font-bold text-navy-900">
          <div className="w-8 h-8 rounded-lg bg-navy-900 flex items-center justify-center text-teal-400">
            <Sparkles className="w-4 h-4" />
          </div>
          <span>SkinSense AI</span>
        </div>
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={cn(
          "w-full md:w-64 bg-white border-r border-slate-200/80 p-4 shrink-0 flex flex-col justify-between transition-all",
          mobileMenuOpen ? "block" : "hidden md:flex"
        )}
      >
        <div className="space-y-6">
          {/* Brand block (desktop) */}
          <div className="hidden md:flex items-center gap-2.5 px-3 py-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-navy-900 to-teal-800 flex items-center justify-center text-white shadow-soft">
              <Sparkles className="w-4 h-4 text-teal-300" />
            </div>
            <div>
              <span className="font-bold text-base text-navy-900 block leading-tight">
                SkinSense AI
              </span>
              <span className="text-[10px] text-teal-600 font-semibold uppercase tracking-wider">
                Phase 1 Prototype
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.href) {
                      router.push(item.href);
                    } else {
                      setActiveTab(item.id);
                    }
                    setMobileMenuOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all select-none text-left",
                    isActive
                      ? "bg-navy-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-navy-900"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className={isActive ? "text-teal-400" : "text-slate-400"}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={cn(
                        "text-[9px] uppercase px-1.5 py-0.5 rounded-md font-bold",
                        isActive
                          ? "bg-teal-500/20 text-teal-300 border border-teal-500/30"
                          : "bg-slate-100 text-slate-500"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Card at bottom of sidebar */}
        <div className="pt-4 border-t border-slate-100 mt-6 space-y-2">
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
            <div className="w-8 h-8 rounded-full bg-teal-600 text-white font-bold text-xs flex items-center justify-center uppercase shrink-0">
              {user.name.charAt(0)}
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-navy-900 truncate">{user.name}</p>
              <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-6 overflow-y-auto max-w-7xl">
        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-navy-900">
              Welcome to SkinSense AI, {user.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Clinical Onboarding Hub • Personalized Skincare Intelligence Platform
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center gap-2 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-mint-500 animate-pulse" />
              <span>Phase 1 Active</span>
            </span>
            <Link href="/questionnaire">
              <Button variant="outline" size="sm">
                Retake Questionnaire
              </Button>
            </Link>
          </div>
        </div>

        {/* Tab 1: OVERVIEW (Main requested dashboard view) */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Phase 10: Adaptive Optimization Alert Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-900 via-navy-900 to-indigo-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md border border-indigo-500/20">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0 text-indigo-300">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                      Phase 10 • Adaptive Personalization
                    </span>
                    <span className="text-xs text-indigo-300 font-medium">AI Insights Ready</span>
                  </div>
                  <h4 className="text-sm font-bold text-white mt-0.5">
                    Routine Optimization Opportunities Available
                  </h4>
                  <p className="text-xs text-indigo-200/80 max-w-xl">
                    SkinSense AI analyzes your daily adherence, skipped products, active conflicts, and skin progress to recommend tailored, explainable routine updates.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <Link href="/dashboard/optimization">
                  <Button
                    variant="teal"
                    size="sm"
                    className="shadow-md bg-indigo-500 hover:bg-indigo-600 text-white border-none font-semibold text-xs whitespace-nowrap"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Review Optimizations
                  </Button>
                </Link>
              </div>
            </div>

            {/* Phase 12: Grounded AI Assistant Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950 via-slate-900 to-teal-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md border border-emerald-500/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0 text-emerald-400">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-300 border border-emerald-400/30">
                      Phase 12 • AI Skincare Assistant
                    </span>
                    <span className="text-xs text-emerald-300 font-medium">Grounded AI Active</span>
                  </div>
                  <h4 className="text-sm font-bold text-white mt-0.5">
                    Consult Your Context-Aware AI Skincare Companion
                  </h4>
                  <p className="text-xs text-emerald-200/80 max-w-xl">
                    Ask questions about your skin digital twin, verify ingredient synergy, understand recommendation reasons, or request safe routine simplifications.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <Link href="/dashboard/assistant">
                  <Button
                    variant="teal"
                    size="sm"
                    className="shadow-md bg-emerald-600 hover:bg-emerald-500 text-white border-none font-semibold text-xs whitespace-nowrap"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                  >
                    Launch Assistant
                  </Button>
                </Link>
              </div>
            </div>

            {/* Top 5 Mandatory Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {/* CARD 1: Skin Profile */}
              <Card className="p-6 space-y-4 hover:shadow-card transition-all flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Card 1
                    </span>
                    <Badge variant="teal" size="sm">
                      Baseline Profile
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-teal-600" />
                    <span>Skin Profile</span>
                  </h3>

                  {profile ? (
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Skin Type:</span>
                        <span className="font-bold text-navy-900">
                          {formatSkinType(profile.skinType)}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Sensitivity:</span>
                        <span className="font-bold text-navy-900 capitalize">
                          {profile.sensitivity || "Assessing"}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Current Routine:</span>
                        <span className="font-bold text-navy-900 capitalize">
                          {profile.currentRoutine === "no_routine" ? "None" : profile.currentRoutine}
                        </span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-500">Demographic:</span>
                        <span className="font-bold text-navy-900">
                          {profile.ageRange ? profile.ageRange.replace("_", " ") : "Recorded"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500">
                      No profile data completed yet.
                    </div>
                  )}
                </div>

                <Link href="/profile-summary" className="pt-3 block">
                  <span className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1">
                    View Complete Summary <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              </Card>

              {/* CARD 2: Current Concerns */}
              <Card className="p-6 space-y-4 hover:shadow-card transition-all flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Card 2
                    </span>
                    <Badge variant="navy" size="sm">
                      Priorities
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-indigo-600" />
                    <span>Current Concerns</span>
                  </h3>

                  {profile && profile.concerns && profile.concerns.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-500">
                        Targeted concerns selected during your clinical evaluation:
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {profile.concerns.map((concern, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-navy-900 font-medium text-xs border border-slate-200"
                          >
                            {formatConcern(concern)}
                          </span>
                        ))}
                      </div>
                      {profile.customConcernText && (
                        <p className="text-xs text-slate-500 pt-1 italic">
                          "{profile.customConcernText}"
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500">
                      No concerns logged yet.
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-mint-600" />
                  <span>Mapped to Phase 7 Ingredient Matcher</span>
                </div>
              </Card>

              {/* CARD 3: Skin Analysis (Phase 2 & 3 Active) */}
              <Card className="p-6 space-y-4 hover:shadow-card transition-all flex flex-col justify-between border-teal-200 bg-gradient-to-br from-teal-50/20 via-white to-slate-50/40">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Card 3
                    </span>
                    <Badge variant="teal" size="sm">
                      Phase 3 Active
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                    <Camera className="w-5 h-5 text-teal-600" />
                    <span>Skin Analysis</span>
                  </h3>

                  {recentImages.length > 0 ? (
                    <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-100 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Processed Scans:</span>
                        <span className="font-bold text-navy-900">{recentImages.length} Ready</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Latest Quality:</span>
                        <span className="font-extrabold text-teal-700">
                          {recentImages[0].qualityScore} / 100
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">AI Vision Engine:</span>
                        <span className="font-semibold text-mint-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-mint-600" />
                          <span>EfficientNet Active</span>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2 shadow-xs">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Upload a clear facial/skin image. The system validates quality, runs OpenCV preprocessing, and executes CNN skin analysis.
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <Link href="/ai-analysis" className="block w-full">
                    <Button variant="teal" size="sm" className="w-full shadow-soft" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                      {recentImages.length > 0 ? "Launch AI Skin Analysis →" : "Start Skin Analysis →"}
                    </Button>
                  </Link>
                  {recentImages.length > 0 && (
                    <Link href="/skin-analysis" className="block w-full">
                      <Button variant="outline" size="sm" className="w-full text-xs">
                        Upload New Scan
                      </Button>
                    </Link>
                  )}
                </div>
              </Card>

              {/* CARD 4: Personalized Skin Profile (Phase 4 Active) */}
              <Card className="p-6 space-y-4 hover:shadow-card transition-all flex flex-col justify-between border-teal-200 bg-gradient-to-br from-teal-50/20 via-white to-slate-50/40">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Card 4
                    </span>
                    <Badge variant="teal" size="sm">
                      Phase 4 Active
                    </Badge>
                  </div>
                  <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-teal-600" />
                    <span>Personalized Profile</span>
                  </h3>

                  <div className="p-3.5 rounded-xl bg-teal-50/60 border border-teal-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Synthesis Engine:</span>
                      <span className="font-bold text-teal-800">Intelligence Layer</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Priority Logic:</span>
                      <span className="font-semibold text-navy-900">AI + User + Skin Type</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Regimen Plan:</span>
                      <span className="font-semibold text-teal-700">AM / PM Structured</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <Link href="/personalization" className="block w-full">
                    <Button variant="teal" size="sm" className="w-full shadow-soft" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                      View Personalized Profile →
                    </Button>
                  </Link>
                </div>
              </Card>

              {/* CARD 5: Progress & Milestones */}
              <Card className="p-6 space-y-4 md:col-span-2 lg:col-span-2 hover:shadow-card transition-all">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Card 5
                  </span>
                  <Badge variant="mint" size="sm">
                    Platform Roadmap
                  </Badge>
                </div>
                <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-mint-600" />
                  <span>Onboarding & Architecture Milestones</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
                  {/* Step 1 */}
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-teal-700 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Phase 1 (Done)</span>
                    </div>
                    <p className="font-semibold text-navy-900">User Onboarding</p>
                    <p className="text-[11px] text-slate-500">Profile & Questionnaire</p>
                  </div>

                  {/* Step 2 */}
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-teal-700 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Phase 2 (Done)</span>
                    </div>
                    <p className="font-semibold text-navy-900">Skin Image Upload</p>
                    <p className="text-[11px] text-slate-500">OpenCV Preprocessing</p>
                  </div>

                  {/* Step 3 */}
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-teal-700 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Phase 3 (Done)</span>
                    </div>
                    <p className="font-semibold text-navy-900">AI Skin Analysis</p>
                    <p className="text-[11px] text-slate-500">CNN Feature Extraction</p>
                  </div>

                  {/* Step 4 */}
                  <div className="p-3 rounded-xl bg-teal-50/80 border border-teal-300 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 text-teal-700 font-bold">
                      <Sparkles className="w-4 h-4" />
                      <span>Phase 4 (Active)</span>
                    </div>
                    <p className="font-semibold text-navy-900">Personalization</p>
                    <p className="text-[11px] text-slate-500">Concern & Routine Matrix</p>
                  </div>
                </div>
              </Card>
            </div>

            {/* Technical Architecture Info Box */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-navy-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-teal-600" />
                  <span>Database & API Architecture Readiness</span>
                </h4>
                <span className="text-xs font-mono text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                  PostgreSQL / Supabase Schema Active
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                User records, profile parameters, and skin concern entries are persisted via decoupled service layers (<code>lib/api/profile-service.ts</code>) ready to communicate with Supabase Row Level Security or the Python FastAPI backend service in <code>backend/main.py</code>.
              </p>
            </div>
          </div>
        )}

        {/* Tab 2: MY SKIN PROFILE */}
        {activeTab === "profile" && (
          <div className="space-y-4">
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-lg text-navy-900">Complete Profile Details</h3>
                <Link href="/profile-summary">
                  <Button variant="outline" size="sm">
                    Open Clinical Summary View
                  </Button>
                </Link>
              </div>

              {profile ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50">
                    <span className="text-slate-400 block font-semibold uppercase">Skin Type</span>
                    <span className="text-base font-bold text-navy-900">
                      {formatSkinType(profile.skinType)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <span className="text-slate-400 block font-semibold uppercase">
                      Sensitivity
                    </span>
                    <span className="text-base font-bold text-navy-900 capitalize">
                      {profile.sensitivity}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <span className="text-slate-400 block font-semibold uppercase">
                      Current Routine
                    </span>
                    <span className="text-base font-bold text-navy-900 capitalize">
                      {formatRoutine(profile.currentRoutine)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50">
                    <span className="text-slate-400 block font-semibold uppercase">
                      Formulation Focus
                    </span>
                    <span className="text-base font-bold text-navy-900">
                      {profile.preferences?.routineStyle || "Balanced"}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No profile found.</p>
              )}
            </Card>
          </div>
        )}

        {/* Tab 3: SKIN ANALYSIS (Phase 2 & 3 Active) */}
        {activeTab === "analysis" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-teal-50/40 via-white to-slate-50 border border-teal-200">
            <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center mx-auto shadow-md">
              <Cpu className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                <span>Phase 3 CNN Vision Engine Active</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">AI Skin Analysis Hub</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Analyze visible cutaneous characteristics, evaluate model confidence scores, and view Grad-CAM attention visualizations using our transfer-learning pipeline.
              </p>
            </div>

            {recentImages.length > 0 && (
              <div className="max-w-md mx-auto p-4 rounded-xl bg-white border border-slate-200 text-xs space-y-2 text-left shadow-xs">
                <span className="font-bold text-navy-900 block border-b border-slate-100 pb-1">
                  Active User Scans ({recentImages.length})
                </span>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Most Recent:</span>
                  <span className="font-semibold text-navy-900">{recentImages[0].fileName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Quality Score:</span>
                  <span className="font-bold text-teal-700">{recentImages[0].qualityScore} / 100</span>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link href="/ai-analysis">
                <Button variant="teal" size="lg" className="shadow-md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Launch AI Skin Analysis (Phase 3)
                </Button>
              </Link>
              <Link href="/skin-analysis">
                <Button variant="outline" size="lg">
                  Upload / Manage Scans
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 4: RECOMMENDATIONS */}
        {activeTab === "recommendations" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-teal-50/40 via-white to-slate-50 border border-teal-200">
            <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center mx-auto shadow-md">
              <Sparkles className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                <span>Phase 6 Active</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">Personalized Product Recommendations</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Explore curated product formulations ranked against your AI skin analysis, prioritized concerns, and matched active ingredients.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/recommendations/products">
                <Button variant="teal" size="lg" className="shadow-md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  View Personalized Products
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 5: INGREDIENTS */}
        {activeTab === "ingredients" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-teal-50/40 via-white to-slate-50 border border-teal-200">
            <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center mx-auto shadow-md">
              <FlaskConical className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                <span>Phase 5 Active</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">Ingredient Intelligence & Compatibility</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Review active ingredient compatibility scores, sensitivity buffers, and multi-active interaction alerts.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/recommendations/ingredients">
                <Button variant="teal" size="lg" className="shadow-md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Explore Matched Ingredients
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 6: MY ROUTINE */}
        {activeTab === "routine" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-teal-50/40 via-white to-slate-50 border border-teal-200">
            <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center mx-auto shadow-md">
              <Calendar className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                <span>Phase 7 Active</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">Personalized Skincare Routine</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Step-by-step AM/PM skincare regimen optimized for your skin type, sensitivity constraints, and personalized product recommendations.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/dashboard/routine">
                <Button variant="teal" size="lg" className="shadow-md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Open Routine Builder
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 6: PROGRESS */}
        {activeTab === "progress" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-teal-50/40 via-white to-slate-50 border border-teal-200">
            <div className="w-16 h-16 rounded-2xl bg-teal-600 text-white flex items-center justify-center mx-auto shadow-md">
              <TrendingUp className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                <span>Phase 8 Active • Tracking & Progress</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                Skin Progress & Routine Adherence
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Log daily morning and evening regimen steps, track consecutive day adherence streaks, and observe longitudinal AI visual skin analysis trends.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/dashboard/progress">
                <Button variant="teal" size="lg" className="shadow-md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Open Progress & Adherence Hub
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 7: OPTIMIZATION (Phase 10 Active) */}
        {activeTab === "optimization" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-indigo-50/40 via-white to-slate-50 border border-indigo-200">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-md">
              <Sliders className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Phase 10 Active • Adaptive Personalization</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                AI Routine Optimization Hub
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Analyze your actual routine adherence, skipped steps, active ingredient conflicts, and longitudinal skin trends to safely optimize your regimen with full routine versioning.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/dashboard/optimization">
                <Button variant="teal" size="lg" className="shadow-md bg-indigo-600 hover:bg-indigo-700 text-white border-none" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Open Optimization Dashboard
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 8: SKIN INTELLIGENCE PROFILE (Phase 11 Active) */}
        {activeTab === "skin-twin" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-teal-50/50 via-white to-indigo-50/30 border border-teal-200">
            <div className="w-16 h-16 rounded-2xl bg-navy-950 text-teal-400 flex items-center justify-center mx-auto shadow-md border border-teal-500/30">
              <Cpu className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                <span>Phase 11 Active • Personal Skin Digital Twin</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                Skin Intelligence Profile & Digital Twin
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Explore your unified, explainable skin intelligence state across visual scans, questionnaire inputs, routine versions, and adherence data with full provenance and evidence tracing.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/dashboard/skin-twin">
                <Button variant="teal" size="lg" className="shadow-md bg-navy-900 hover:bg-navy-800 text-white border-none" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Open Skin Intelligence Profile
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 9: AI SKINCARE ASSISTANT (Phase 12 Active) */}
        {activeTab === "assistant" && (
          <Card className="p-8 sm:p-10 text-center space-y-6 bg-gradient-to-br from-emerald-50/50 via-white to-teal-50/30 border border-emerald-200">
            <div className="w-16 h-16 rounded-2xl bg-navy-950 text-emerald-400 flex items-center justify-center mx-auto shadow-md border border-emerald-500/30">
              <Bot className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Phase 12 Active • AI Skincare Assistant</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                SkinSense AI Skincare Assistant
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Interact with your personalized, context-aware skincare companion grounded in your Skin Digital Twin, active routine, ingredient exposure, and adherence records with zero hallucinations.
              </p>
            </div>
            <div className="pt-2">
              <Link href="/dashboard/assistant">
                <Button variant="teal" size="lg" className="shadow-md bg-navy-900 hover:bg-navy-800 text-white border-none" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Launch AI Assistant
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* Tab 9: SETTINGS */}
        {activeTab === "settings" && (
          <Card className="p-8 space-y-4">
            <h3 className="text-lg font-bold text-navy-900">Account & Security Settings</h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Account Name</span>
                <span className="font-bold text-navy-900">{user.name}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Email Address</span>
                <span className="font-bold text-navy-900">{user.email}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-600 font-medium">Data Storage</span>
                <span className="font-bold text-teal-700">Supabase RLS / PostgreSQL</span>
              </div>
            </div>
          </Card>
        )}

        {/* Mandatory Medical Disclaimer Banner */}
        <DisclaimerBanner variant="inline" />
      </main>
    </div>
  );
};
