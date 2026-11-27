"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  ShieldCheck,
  Layers,
  FlaskConical,
  Sun,
  Moon,
  CheckCircle2,
  AlertTriangle,
  Info,
  Clock,
  ArrowRight,
  History,
  UserCheck,
  Cpu,
  RefreshCw,
  Sliders,
  Calendar,
  Droplets,
  HelpCircle,
  FileText,
  ChevronDown,
  ChevronUp,
  Tag,
  Check,
  Lock,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  generatePersonalizedProfile,
  getPersonalizedProfile,
  getUserPersonalizedProfiles,
  getLatestPersonalizedProfile,
  deletePersonalizedProfile,
} from "@/lib/api/personalization-service";
import {
  PersonalizedSkinProfile,
  PersonalizedConcern,
  IngredientCategory,
  RoutineStep,
} from "@/types/personalization";

export function PersonalizedProfileDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryAnalysisId = searchParams.get("analysisId");
  const queryProfileId = searchParams.get("profileId");

  const [profile, setProfile] = useState<PersonalizedSkinProfile | null>(null);
  const [history, setHistory] = useState<PersonalizedSkinProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeRoutineTab, setActiveRoutineTab] = useState<"morning" | "night">("morning");
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [expandedConcern, setExpandedConcern] = useState<string | null>(null);

  // Load or generate personalized profile on mount
  useEffect(() => {
    let isMounted = true;

    async function initializeProfile() {
      setLoading(true);
      setError(null);

      try {
        // 1. If explicit profileId query param provided, fetch it
        if (queryProfileId) {
          const existing = await getPersonalizedProfile(queryProfileId);
          if (existing && isMounted) {
            setProfile(existing);
            loadHistory(existing.user_id);
            setLoading(false);
            return;
          }
        }

        // 2. Otherwise generate / retrieve latest
        const userId = "demo_user";
        const generated = await generatePersonalizedProfile(queryAnalysisId || undefined, userId);
        if (isMounted) {
          setProfile(generated);
          loadHistory(userId);
        }
      } catch (err: any) {
        console.error("Personalization loading error:", err);
        if (isMounted) {
          // Check if cached profile exists
          const cached = getLatestPersonalizedProfile();
          if (cached) {
            setProfile(cached);
          } else {
            setError("Unable to generate personalized skin profile. Please ensure you have completed your profile questionnaire.");
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    async function loadHistory(userId: string) {
      try {
        const hist = await getUserPersonalizedProfiles(userId);
        if (isMounted) setHistory(hist);
      } catch (e) {
        console.warn("Could not load history:", e);
      }
    }

    initializeProfile();

    return () => {
      isMounted = false;
    };
  }, [queryAnalysisId, queryProfileId]);

  const handleRegenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const regenerated = await generatePersonalizedProfile(
        queryAnalysisId || profile?.analysis_id || undefined,
        profile?.user_id || "demo_user"
      );
      setProfile(regenerated);
      const updatedHistory = await getUserPersonalizedProfiles(profile?.user_id || "demo_user");
      setHistory(updatedHistory);
    } catch (e: any) {
      setError("Failed to re-generate profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteHistoryItem = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deletePersonalizedProfile(id);
    setHistory((prev) => prev.filter((p) => p.id !== id && p.personalization_id !== id));
    if (profile?.id === id || profile?.personalization_id === id) {
      const remaining = history.filter((p) => p.id !== id && p.personalization_id !== id);
      if (remaining.length > 0) {
        setProfile(remaining[0]);
      }
    }
  };

  // ----------------------------------------------------------------------------
  // LOADING STATE
  // ----------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-8 animate-fadeIn">
        <div className="bg-white rounded-3xl p-12 border border-slate-200/80 shadow-soft text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center mx-auto shadow-xs animate-pulse">
            <Sparkles className="w-8 h-8 animate-spin" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
              Synthesizing Your Personalized Skin Profile...
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Cross-correlating questionnaire answers, skin type, sensitivity tolerances, and Phase 3 CNN visual characteristics.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 text-xs font-semibold text-teal-700 bg-teal-50/70 border border-teal-100 rounded-xl py-2 px-4 max-w-sm mx-auto">
            <FlaskConical className="w-4 h-4 animate-bounce" />
            <span>Calculating Evidence-Based Formulation Requirements</span>
          </div>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------------------------
  // ERROR STATE
  // ----------------------------------------------------------------------------
  if (error || !profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-6 animate-fadeIn">
        <Card className="p-8 sm:p-10 text-center space-y-6 border-rose-200 bg-rose-50/30">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-navy-900">Profile Synthesis Error</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {error || "Could not load or synthesize your personalized profile."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Button onClick={handleRegenerate} variant="teal">
              <RefreshCw className="w-4 h-4 mr-2" />
              Try Again
            </Button>
            <Link href="/questionnaire">
              <Button variant="outline">
                <UserCheck className="w-4 h-4 mr-2" />
                Review Questionnaire
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const primaryConcerns = profile.primary_concerns || [];
  const secondaryConcerns = profile.secondary_concerns || [];
  const lowPriorityConcerns = profile.low_priority_concerns || [];
  const activeRoutine = profile.routine_structure?.[activeRoutineTab] || [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8 animate-fadeIn">
      {/* Non-Medical Safety Disclaimer */}
      <DisclaimerBanner variant="inline" className="mb-2">
        <span className="font-semibold text-navy-900">Clinical Guidance Notice:</span>{" "}
        {profile.disclaimer}
      </DisclaimerBanner>

      {/* ========================================================================
          1. HERO HEADER: SUMMARY BANNER
          ======================================================================== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-950 via-navy-900 to-teal-950 text-white p-6 sm:p-10 shadow-card">
        {/* Subtle background glow */}
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-20 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-400/30 text-teal-300 text-xs font-bold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                Phase 4 Complete • Intelligence Layer
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-slate-300 text-xs font-medium border border-white/10">
                <Calendar className="w-3 h-3 text-teal-400" />
                {new Date(profile.created_at).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-slate-300 text-xs font-medium border border-white/10">
                v{profile.version}
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Your Personalized Skin Profile
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              Synthesized from your clinical questionnaire responses, skin tolerance baseline, and Phase 3 CNN visual feature analysis. Structured to guide targeted ingredient selection and routine design.
            </p>
          </div>

          {/* Quick Profile Parameters Card */}
          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-5 min-w-[280px] space-y-3">
            <div className="text-xs uppercase tracking-wider text-teal-300 font-bold border-b border-white/10 pb-2">
              Tolerance & Lipid Baseline
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Skin Type</span>
                <span className="font-bold text-white capitalize text-sm">
                  {profile.skin_type}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Sensitivity</span>
                <span className="inline-flex items-center gap-1 font-bold text-teal-200 capitalize text-sm">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
                  {profile.sensitivity}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Routine Style</span>
                <span className="font-bold text-white capitalize text-sm">
                  {profile.routine_structure?.routine_style || "Balanced"}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Primary Focus</span>
                <span className="font-bold text-teal-300 text-sm">
                  {primaryConcerns.length} Priorities
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-white/10">
              <button
                onClick={() => setShowHistoryModal(true)}
                className="text-xs text-teal-300 hover:text-white flex items-center gap-1.5 transition-colors font-medium"
              >
                <History className="w-3.5 h-3.5" />
                History ({history.length})
              </button>
              <button
                onClick={handleRegenerate}
                className="text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          CONFLICT & SAFETY ADVISORY (If triggered)
          ======================================================================== */}
      {profile.conflict_notices && profile.conflict_notices.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-2 text-amber-900 animate-fadeIn">
          <div className="flex items-center gap-2 font-bold text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>Compatibility & Routine Safety Notes</span>
          </div>
          <ul className="space-y-1.5 text-xs text-amber-800 list-disc list-inside">
            {profile.conflict_notices.map((notice, i) => (
              <li key={i} className="leading-relaxed">
                {notice}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ========================================================================
          2. CONCERN PRIORITIZATION: 3-TIER HIERARCHY
          ======================================================================== */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-navy-900 flex items-center gap-2">
              <Sliders className="w-5 h-5 text-teal-600" />
              Personalization Priority Hierarchy
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Non-medical prioritization synthesized from user self-assessment and AI visual markers.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 bg-slate-100 py-1.5 px-3 rounded-xl">
            <span>Weights:</span>
            <span className="text-teal-700">AI 50%</span>
            <span>•</span>
            <span className="text-navy-700">User 30%</span>
            <span>•</span>
            <span className="text-slate-700">Type 20%</span>
          </div>
        </div>

        {/* 3 Columns for High, Medium, Low */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Column 1: PRIMARY SKINCARE FOCUS (HIGH) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b-2 border-teal-500">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-500" />
                <h3 className="font-bold text-sm uppercase tracking-wider text-navy-900">
                  Primary Focus
                </h3>
              </div>
              <Badge variant="teal" size="sm">
                HIGH PRIORITY ({primaryConcerns.length})
              </Badge>
            </div>

            <div className="space-y-3">
              {primaryConcerns.length === 0 ? (
                <div className="text-xs text-slate-400 italic p-4 text-center border border-dashed rounded-xl">
                  No high-priority concerns isolated.
                </div>
              ) : (
                primaryConcerns.map((concern) => (
                  <ConcernCard
                    key={concern.concern}
                    concern={concern}
                    variant="high"
                    isExpanded={expandedConcern === concern.concern}
                    onToggle={() =>
                      setExpandedConcern(
                        expandedConcern === concern.concern ? null : concern.concern
                      )
                    }
                  />
                ))
              )}
            </div>
          </div>

          {/* Column 2: SECONDARY FOCUS (MEDIUM) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b-2 border-cyan-500">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                <h3 className="font-bold text-sm uppercase tracking-wider text-navy-900">
                  Secondary Focus
                </h3>
              </div>
              <Badge variant="slate" size="sm">
                MEDIUM PRIORITY ({secondaryConcerns.length})
              </Badge>
            </div>

            <div className="space-y-3">
              {secondaryConcerns.length === 0 ? (
                <div className="text-xs text-slate-400 italic p-4 text-center border border-dashed rounded-xl">
                  No secondary concerns identified.
                </div>
              ) : (
                secondaryConcerns.map((concern) => (
                  <ConcernCard
                    key={concern.concern}
                    concern={concern}
                    variant="medium"
                    isExpanded={expandedConcern === concern.concern}
                    onToggle={() =>
                      setExpandedConcern(
                        expandedConcern === concern.concern ? null : concern.concern
                      )
                    }
                  />
                ))
              )}
            </div>
          </div>

          {/* Column 3: LOWER SIGNAL (LOW) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-1 border-b-2 border-slate-300">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                <h3 className="font-bold text-sm uppercase tracking-wider text-slate-700">
                  Lower Signal
                </h3>
              </div>
              <Badge variant="slate" size="sm">
                LOW PRIORITY ({lowPriorityConcerns.length})
              </Badge>
            </div>

            <div className="space-y-3">
              {lowPriorityConcerns.length === 0 ? (
                <div className="text-xs text-slate-400 italic p-4 text-center border border-dashed rounded-xl">
                  No low priority categories.
                </div>
              ) : (
                lowPriorityConcerns.map((concern) => (
                  <ConcernCard
                    key={concern.concern}
                    concern={concern}
                    variant="low"
                    isExpanded={expandedConcern === concern.concern}
                    onToggle={() =>
                      setExpandedConcern(
                        expandedConcern === concern.concern ? null : concern.concern
                      )
                    }
                  />
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          3. TRANSPARENCY & CONFIDENCE MATRIX (Section 14)
          ======================================================================== */}
      <Card className="p-6 bg-white border border-slate-200/90 shadow-soft space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold uppercase tracking-wider text-navy-900 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-teal-600" />
              Transparency & Input Correlation Matrix
            </h3>
            <p className="text-xs text-slate-500">
              Direct side-by-side comparison separating user self-assessment from AI computer-vision signals.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline-block">
            Strict Non-Diagnostic Decoupling
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-600 font-bold">
                <th className="py-2.5 px-3">Skin Characteristic</th>
                <th className="py-2.5 px-3">User-Reported</th>
                <th className="py-2.5 px-3">AI Visual Signal</th>
                <th className="py-2.5 px-3">Type Relevance</th>
                <th className="py-2.5 px-3">Priority Score</th>
                <th className="py-2.5 px-3">Personalization Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {(profile.all_evaluated_concerns || [
                ...primaryConcerns,
                ...secondaryConcerns,
                ...lowPriorityConcerns,
              ]).map((c) => (
                <tr key={c.concern} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-2.5 px-3 font-semibold text-navy-900">
                    {c.name}
                  </td>
                  <td className="py-2.5 px-3">
                    {c.user_reported ? (
                      <span className="inline-flex items-center gap-1 font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md">
                        <Check className="w-3 h-3" /> Yes
                      </span>
                    ) : (
                      <span className="text-slate-400">No</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            c.ai_signal >= 0.5 ? "bg-teal-500" : "bg-slate-300"
                          }`}
                          style={{ width: `${c.ai_signal_percentage}%` }}
                        />
                      </div>
                      <span className="font-mono text-slate-600 font-medium">
                        {c.ai_signal_percentage}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {Math.round(c.skin_type_relevance * 100)}%
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-navy-900">
                    {(c.priority_score * 100).toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                        c.priority === "high"
                          ? "bg-teal-100 text-teal-800"
                          : c.priority === "medium"
                          ? "bg-cyan-100 text-cyan-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {c.priority_label}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ========================================================================
          4. WHY THIS PROFILE? EXPLAINABILITY SECTION (Section 12)
          ======================================================================== */}
      <Card className="p-6 sm:p-8 bg-gradient-to-br from-white to-slate-50/70 border border-teal-200/80 shadow-soft space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-navy-900 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-teal-600" />
              Why This Profile? Transparent Synthesis
            </h3>
            <p className="text-xs text-slate-500">
              How your inputs and computer vision measurements combined to determine your personalized priority logic.
            </p>
          </div>
          <Badge variant="teal" size="sm">
            USER INPUT + AI SIGNAL = DECISION
          </Badge>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-white/80 p-4 rounded-xl border border-slate-200/60 shadow-xs">
          {profile.explanation?.synthesis_summary}
        </p>

        {/* Explainability Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {primaryConcerns.map((c) => (
            <div
              key={c.concern}
              className="bg-white p-4 rounded-xl border border-teal-100 shadow-xs space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-navy-900 text-sm flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-500" />
                  {c.name}
                </span>
                <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                  {c.alignment_status}
                </span>
              </div>
              <p className="text-slate-600 leading-relaxed">{c.reasoning}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200/60">
          <span>{profile.explanation?.sensitivity_guidance}</span>
          <span className="italic">Transparent algorithmic scoring</span>
        </div>
      </Card>

      {/* ========================================================================
          5. SKINCARE GOALS & INGREDIENT CATEGORIES (Sections 8 & 9)
          ======================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Skincare Goals */}
        <Card className="p-6 sm:p-7 bg-white border border-slate-200/90 shadow-soft space-y-4">
          <div className="space-y-1 pb-2 border-b border-slate-100">
            <h3 className="text-sm font-bold uppercase tracking-wider text-navy-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600" />
              Your Skincare Goals
            </h3>
            <p className="text-xs text-slate-500">
              Positive cosmetic guidance focusing on appearance improvement and skin support.
            </p>
          </div>

          <div className="space-y-3">
            {profile.skin_goals?.map((goal) => (
              <div
                key={goal.id}
                className="flex items-start gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/60 transition-all hover:bg-teal-50/40"
              >
                <div className="w-5 h-5 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Check className="w-3.5 h-3.5" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-navy-900 text-xs sm:text-sm">
                      {goal.title}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      ({goal.target_concern})
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {goal.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Right: Ingredient Categories To Look For */}
        <Card className="p-6 sm:p-7 bg-white border border-slate-200/90 shadow-soft space-y-4">
          <div className="space-y-1 pb-2 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-navy-900 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-teal-600" />
                Ingredient Categories To Look For
              </h3>
              <Badge variant="teal" size="sm">
                No Specific Brands Yet
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              Evidence-based compound classes recommended for your profile prior to product matching.
            </p>
          </div>

          <div className="space-y-3.5">
            {profile.ingredient_categories?.map((cat) => (
              <div
                key={cat.id}
                className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-2 hover:border-teal-300 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs sm:text-sm text-navy-900">
                    {cat.category_name}
                  </h4>
                  {cat.is_gentle_for_sensitive && (
                    <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                      Gentle / Barrier-Safe
                    </span>
                  )}
                </div>

                {/* Example Classes */}
                <div className="flex flex-wrap gap-1.5">
                  {cat.example_classes.map((ex, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md"
                    >
                      <Tag className="w-2.5 h-2.5 text-teal-600" />
                      {ex}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-slate-500 italic pt-1 border-t border-slate-100">
                  {cat.usage_guidance}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ========================================================================
          6. PERSONALIZED ROUTINE ARCHITECTURE (Section 10)
          ======================================================================== */}
      <Card className="p-6 sm:p-8 bg-white border border-slate-200/90 shadow-soft space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-navy-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-teal-600" />
              Personalized Routine Structure
            </h3>
            <p className="text-xs text-slate-500">
              Structural regimen framework designed for {profile.skin_type} skin with {profile.sensitivity} sensitivity.
            </p>
          </div>

          {/* AM / PM Toggle */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              onClick={() => setActiveRoutineTab("morning")}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeRoutineTab === "morning"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              Morning (AM)
            </button>
            <button
              onClick={() => setActiveRoutineTab("night")}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeRoutineTab === "night"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              <Moon className="w-3.5 h-3.5 text-indigo-500" />
              Evening (PM)
            </button>
          </div>
        </div>

        {/* Steps Flow */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>
              {activeRoutineTab === "morning" ? "AM Morning Sequence" : "PM Evening Sequence"}
            </span>
            <span className="text-teal-600">({activeRoutine.length} Steps)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {activeRoutine.map((step) => (
              <div
                key={step.step_number}
                className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-2 relative hover:border-teal-300 transition-all shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="w-6 h-6 rounded-full bg-teal-600 text-white font-extrabold text-xs flex items-center justify-center">
                    {step.step_number}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    {step.category}
                  </span>
                </div>

                <h4 className="font-bold text-navy-900 text-sm">{step.step_name}</h4>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {step.guidance}
                </p>

                {step.is_optional && (
                  <span className="inline-block text-[10px] font-semibold text-slate-400 bg-slate-200/60 px-2 py-0.5 rounded">
                    Optional Add-on
                  </span>
                )}
              </div>
            ))}
          </div>

          <div className="text-xs text-slate-400 italic text-center pt-2">
            AM: Cleanser → Targeted Treatment → Barrier Moisturizer → Broad-Spectrum Sunscreen • PM: Cleanser → Targeted Treatment → Restorative Moisturizer
          </div>
        </div>
      </Card>

      {/* ========================================================================
          7. FINAL CTA & FUTURE PHASE TRANSITION (Sections 21 & 23)
          ======================================================================== */}
      <div className="bg-gradient-to-r from-teal-900 via-navy-900 to-navy-950 text-white rounded-3xl p-8 sm:p-10 shadow-card text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-teal-400/20 border border-teal-400/30 text-teal-300 flex items-center justify-center mx-auto shadow-soft">
          <FlaskConical className="w-7 h-7" />
        </div>

        <div className="space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Your personalized skincare profile is ready.
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Your profile requirements and ingredient categories are locked. In the next phase, our recommendation engine matches these specifications against certified, non-comedogenic product formulations.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/recommendations">
            <Button
              size="lg"
              className="bg-teal-500 hover:bg-teal-400 text-navy-950 font-extrabold shadow-soft text-sm px-8 py-3.5 rounded-xl group"
            >
              <span>Explore Ingredient & Product Recommendations</span>
              <ArrowRight className="w-4 h-4 ml-2 transition-transform group-hover:translate-x-1" />
            </Button>
          </Link>

          <Link href="/dashboard">
            <Button
              variant="outline"
              size="lg"
              className="border-white/20 text-white hover:bg-white/10 text-sm rounded-xl"
            >
              Back to Dashboard
            </Button>
          </Link>
        </div>

        <div className="text-xs text-teal-200/80 pt-2">
          Strict Policy: Product recommendations are reserved for Phase 5. No commercial brand endorsements are made in Phase 4.
        </div>
      </div>

      {/* ========================================================================
          HISTORY DRAWER / MODAL
          ======================================================================== */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-card border border-slate-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-extrabold text-navy-900 text-base flex items-center gap-2">
                <History className="w-5 h-5 text-teal-600" />
                Personalized Profile History
              </h3>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="text-slate-400 hover:text-navy-900 text-sm font-bold"
              >
                ✕ Close
              </button>
            </div>

            <div className="space-y-3">
              {history.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-6 text-center">
                  No historical profiles saved yet.
                </p>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setProfile(item);
                      setShowHistoryModal(false);
                    }}
                    className={`p-4 rounded-xl border text-xs cursor-pointer transition-all ${
                      profile.id === item.id || profile.personalization_id === item.personalization_id
                        ? "border-teal-500 bg-teal-50/50"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-navy-900 capitalize text-sm">
                        {item.skin_type} Skin ({item.sensitivity} sensitivity)
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="text-slate-600 pt-1">
                      <span className="font-semibold text-navy-900">Primary:</span>{" "}
                      {item.primary_concerns?.map((c) => c.short_name).join(" • ") || "None"}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                      <span>Version: {item.version}</span>
                      <button
                        onClick={(e) => handleDeleteHistoryItem(item.id, e)}
                        className="text-rose-600 hover:text-rose-800 font-semibold"
                      >
                        Delete Record
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// HELPER CARD COMPONENT FOR CONCERN TIERS
// ----------------------------------------------------------------------------
function ConcernCard({
  concern,
  variant,
  isExpanded,
  onToggle,
}: {
  concern: PersonalizedConcern;
  variant: "high" | "medium" | "low";
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const borderColors = {
    high: "border-teal-200 hover:border-teal-400 bg-white",
    medium: "border-cyan-200 hover:border-cyan-400 bg-white",
    low: "border-slate-200 hover:border-slate-300 bg-slate-50/60",
  };

  const badgeColors = {
    high: "bg-teal-50 text-teal-700 border-teal-200",
    medium: "bg-cyan-50 text-cyan-700 border-cyan-200",
    low: "bg-slate-100 text-slate-600 border-slate-200",
  };

  return (
    <div
      className={`rounded-2xl border p-4 transition-all shadow-xs space-y-2 cursor-pointer ${borderColors[variant]}`}
      onClick={onToggle}
    >
      <div className="flex items-center justify-between">
        <h4 className="font-extrabold text-navy-900 text-sm flex items-center gap-1.5">
          {concern.name}
        </h4>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeColors[variant]}`}
        >
          {(concern.priority_score * 100).toFixed(0)}% Priority
        </span>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
        <div className="flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
          <span>Reported:</span>
          <span className="font-bold text-slate-700">
            {concern.user_reported ? "Yes" : "No"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Cpu className="w-3.5 h-3.5 text-teal-600" />
          <span>AI Signal:</span>
          <span className="font-bold text-teal-700">
            {concern.ai_signal_percentage}%
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1.5 animate-fadeIn">
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            Clinical Correlation
          </div>
          <p className="leading-relaxed">{concern.reasoning}</p>
          <div className="text-[11px] text-teal-700 font-medium">
            Status: {concern.alignment_status}
          </div>
        </div>
      )}

      <div className="flex items-center justify-end text-[10px] text-slate-400 pt-1 font-medium">
        {isExpanded ? (
          <span className="flex items-center gap-1">
            Less <ChevronUp className="w-3 h-3" />
          </span>
        ) : (
          <span className="flex items-center gap-1">
            Explain <ChevronDown className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );
}
