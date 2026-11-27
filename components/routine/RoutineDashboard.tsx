"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Sparkles,
  Calendar,
  Sun,
  Moon,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Info,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Check,
  X,
  ChevronRight,
  SlidersHorizontal,
  DollarSign,
  Bookmark,
  Layers,
  Repeat,
  Trash2,
  ArrowUpDown,
  ThumbsUp,
  History,
  Eye,
  FileCheck,
  HelpCircle,
  TrendingUp,
  Flame,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  generatePersonalizedRoutine,
  getLatestRoutine,
  getRoutineById,
  getUserRoutineHistory,
  replaceRoutineStepApi,
  getStepAlternativesApi,
  validateRoutineApi,
  submitRoutineFeedbackApi,
} from "@/lib/api/routine-service";
import {
  UserRoutine,
  RoutineStep,
  RoutineComplexity,
  RoutineWarning,
  DuplicateActiveOptimization,
  StepAlternativesResponse,
  RoutineFeedbackType,
} from "@/types/routine";
import { Product } from "@/types/product";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { getTodayRoutineTracking, recordRoutineStepToggle } from "@/lib/api/progress-service";
import { DailyAdherence } from "@/types/progress";

export function RoutineDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryRoutineId = searchParams.get("routineId");
  const queryPersonalizationId = searchParams.get("personalizationId");

  const [routine, setRoutine] = useState<UserRoutine | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active view tab: "all" | "am" | "pm"
  const [activePeriodTab, setActivePeriodTab] = useState<"all" | "am" | "pm">("all");

  // Routine Complexity: "minimal" | "balanced" | "advanced"
  const [complexity, setComplexity] = useState<RoutineComplexity>("balanced");

  // Routine History Drawer / List
  const [historyList, setHistoryList] = useState<UserRoutine[]>([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Step Replacement Modal
  const [replacementStep, setReplacementStep] = useState<RoutineStep | null>(null);
  const [alternativesData, setAlternativesData] = useState<StepAlternativesResponse | null>(null);
  const [loadingAlternatives, setLoadingAlternatives] = useState(false);

  // Product Details Modal
  const [detailsModalProduct, setDetailsModalProduct] = useState<Product | null>(null);

  // Feedback State
  const [feedbackSubmitted, setFeedbackSubmitted] = useState<string | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");

  // Phase 8: Daily Adherence Tracking
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [todayTracking, setTodayTracking] = useState<DailyAdherence | null>(null);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 18) return "Good Afternoon";
    return "Good Evening";
  }, []);

  const handleToggleStep = async (stepId: string, currentCompleted: boolean) => {
    if (!routine) return;
    const userId = currentUser?.id || "demo_user";
    const nextStatus = !currentCompleted;

    if (todayTracking) {
      const updatedSteps = todayTracking.steps.map((st) => {
        if (st.step_id === stepId) {
          return {
            ...st,
            completed: nextStatus,
            completed_at: nextStatus ? new Date().toISOString() : null,
            completed_time_formatted: nextStatus ? "Just now" : null,
          };
        }
        return st;
      });

      const compCount = updatedSteps.filter((s) => s.completed).length;
      const totalCount = updatedSteps.length;
      const amSteps = updatedSteps.filter((s) => s.routine_period === "AM");
      const pmSteps = updatedSteps.filter((s) => s.routine_period === "PM");
      const amComp = amSteps.filter((s) => s.completed).length;
      const pmComp = pmSteps.filter((s) => s.completed).length;

      setTodayTracking({
        ...todayTracking,
        completed_steps: compCount,
        daily_completion_percentage: totalCount > 0 ? Math.round((compCount / totalCount) * 100) : 0,
        am_completed: amComp,
        am_percentage: amSteps.length > 0 ? Math.round((amComp / amSteps.length) * 100) : 0,
        pm_completed: pmComp,
        pm_percentage: pmSteps.length > 0 ? Math.round((pmComp / pmSteps.length) * 100) : 0,
        steps: updatedSteps,
      });
    }

    try {
      await recordRoutineStepToggle(routine.id, stepId, nextStatus, undefined, undefined, userId);
      const refreshed = await getTodayRoutineTracking(userId);
      setTodayTracking(refreshed);
    } catch (e) {
      console.warn("Step toggle error:", e);
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function loadInitialRoutine() {
      setLoading(true);
      setError(null);
      try {
        const user = getCurrentUser();
        if (isMounted) setCurrentUser(user);
        const userId = user?.id || "demo_user";

        if (queryRoutineId) {
          const fetched = await getRoutineById(queryRoutineId);
          if (fetched && isMounted) {
            setRoutine(fetched);
            setComplexity(fetched.routine_type);
            setLoading(false);
            return;
          }
        }

        const data = await getLatestRoutine(userId);
        if (isMounted && data) {
          setRoutine(data);
          setComplexity(data.routine_type);
        }

        const history = await getUserRoutineHistory(userId);
        if (isMounted) {
          setHistoryList(history);
        }

        const tracking = await getTodayRoutineTracking(userId);
        if (isMounted) {
          setTodayTracking(tracking);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err?.message || "Failed to load skincare routine.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadInitialRoutine();
    return () => {
      isMounted = false;
    };
  }, [queryRoutineId]);

  // Handle Complexity Change
  const handleComplexityChange = async (newComplexity: RoutineComplexity) => {
    setComplexity(newComplexity);
    setGenerating(true);
    try {
      const updated = await generatePersonalizedRoutine(
        newComplexity,
        undefined,
        queryPersonalizationId || undefined,
        undefined,
        "demo_user"
      );
      setRoutine(updated);
    } catch (err) {
      console.error(err);
    } finally {
      setGenerating(false);
    }
  };

  // Open Step Replacement Modal
  const handleOpenReplace = async (step: RoutineStep) => {
    if (!routine) return;
    setReplacementStep(step);
    setLoadingAlternatives(true);
    try {
      const data = await getStepAlternativesApi(routine.routine_id || routine.id, step.step_id);
      setAlternativesData(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAlternatives(false);
    }
  };

  // Execute Step Replacement
  const handleSelectAlternative = async (newProductId: string) => {
    if (!routine || !replacementStep) return;
    setGenerating(true);
    try {
      const updated = await replaceRoutineStepApi(
        routine.routine_id || routine.id,
        replacementStep.step_id,
        newProductId
      );
      if (updated) {
        setRoutine(updated);
      }
      setReplacementStep(null);
      setAlternativesData(null);
    } catch (err) {
      console.error(err);
    } finally {
      setGenerating(false);
    }
  };

  // Submit Feedback
  const handleFeedback = async (type: RoutineFeedbackType) => {
    if (!routine) return;
    setFeedbackSubmitted(type);
    await submitRoutineFeedbackApi(
      routine.routine_id || routine.id,
      type,
      feedbackNote || undefined,
      "demo_user"
    );
  };

  // Filtered steps based on activePeriodTab
  const visibleAmSteps = useMemo(() => {
    if (!routine) return [];
    if (activePeriodTab === "pm") return [];
    return routine.am_routine || [];
  }, [routine, activePeriodTab]);

  const visiblePmSteps = useMemo(() => {
    if (!routine) return [];
    if (activePeriodTab === "am") return [];
    return routine.pm_routine || [];
  }, [routine, activePeriodTab]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-20 text-center space-y-6 animate-pulse">
        <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
          <RefreshCw className="w-8 h-8 animate-spin" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-navy-900">
            Building Your Personalized AM/PM Skincare Routine...
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Checking ingredient compatibility, multi-active interactions, and optimizing application sequence.
          </p>
        </div>
      </div>
    );
  }

  if (error || !routine) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-navy-900">Unable to generate routine</h2>
        <p className="text-sm text-slate-600">{error || "Please try again."}</p>
        <Button onClick={() => handleComplexityChange("balanced")} variant="teal">
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      {/* 1. Header Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-950 via-slate-900 to-teal-950 text-white p-6 sm:p-10 shadow-card">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-bold tracking-wide flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Phase 7 • Routine Builder & Regimen Scheduler
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-slate-200 text-xs font-medium border border-white/10 capitalize">
                Skin Type: <strong className="text-teal-200">{routine.skin_type}</strong>
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-slate-200 text-xs font-medium border border-white/10 capitalize">
                Sensitivity: <strong className="text-teal-200">{routine.sensitivity}</strong>
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Your Personalized Skincare Routine
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              AI-generated from your skin profile, ingredient compatibility, and personalized product recommendations.
            </p>
          </div>

          {/* Routine Score Card */}
          <div className="bg-white/10 backdrop-blur-md p-5 rounded-2xl border border-white/15 flex flex-col items-center justify-center text-center min-w-[200px] shadow-soft">
            <span className="text-[11px] font-bold text-teal-300 uppercase tracking-wider mb-1">
              AI Routine Compatibility
            </span>
            <div className="text-4xl font-black text-white flex items-baseline gap-1">
              <span>{routine.routine_score}</span>
              <span className="text-base text-slate-300 font-semibold">/100</span>
            </div>
            <span className="text-[10px] text-slate-300 mt-1">
              Algorithmic Fit Score
            </span>
          </div>
        </div>

        {/* Hero Bottom Bar: Goals & Cost */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-teal-300">Primary Skincare Goals:</span>
            {routine.primary_goals.map((goal, i) => (
              <span
                key={i}
                className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 text-[11px] border border-white/10"
              >
                • {goal}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-[10px] text-slate-400 block uppercase">Estimated Routine Cost</span>
              <span className="text-sm font-extrabold text-white">
                {routine.cost_formatted} <span className="text-[10px] text-teal-300">({routine.unique_products_count} unique items)</span>
              </span>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowHistoryModal(true)}
              className="border-white/20 text-white hover:bg-white/10 flex items-center gap-1.5 text-xs"
            >
              <History className="w-3.5 h-3.5" />
              <span>History</span>
            </Button>
          </div>
        </div>
      </div>

      {/* 2. Clinical Safety Disclaimer */}
      <DisclaimerBanner>
        SkinSense AI provides personalized cosmetic skincare regimen guidance based on algorithmic compatibility. It does not provide medical diagnosis, treatment, or pharmaceutical prescriptions. If you experience irritation, discontinue use and consult a board-certified dermatologist. Always perform a 24-48 hour patch test before introducing new products.
      </DisclaimerBanner>

      {/* 3. Routine Configuration & Complexity Switcher */}
      <Card className="p-5 bg-white border border-slate-200/90 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block">
              Regimen Complexity Level
            </span>
            <p className="text-xs text-slate-600">
              Select your preferred routine depth. SkinSense AI dynamically adjusts steps to prevent active overload.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
            {[
              { id: "minimal", label: "Minimal (3-4 Steps)" },
              { id: "balanced", label: "Balanced (4-5 Steps)" },
              { id: "advanced", label: "Advanced (5-6 Steps)" },
            ].map((lvl) => (
              <button
                key={lvl.id}
                onClick={() => handleComplexityChange(lvl.id as RoutineComplexity)}
                disabled={generating}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  complexity === lvl.id
                    ? "bg-navy-900 text-white shadow-soft"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>

        {/* View Filter Tabs: All, Morning, Evening */}
        <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
          <span className="text-xs font-semibold text-slate-500 mr-2">Filter View:</span>
          <button
            onClick={() => setActivePeriodTab("all")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
              activePeriodTab === "all"
                ? "bg-teal-600 text-white"
                : "bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            Full Regimen (AM + PM)
          </button>
          <button
            onClick={() => setActivePeriodTab("am")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              activePeriodTab === "am"
                ? "bg-amber-600 text-white"
                : "bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>Morning Only ({routine.am_routine.length})</span>
          </button>
          <button
            onClick={() => setActivePeriodTab("pm")}
            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
              activePeriodTab === "pm"
                ? "bg-indigo-600 text-white"
                : "bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Evening Only ({routine.pm_routine.length})</span>
          </button>
        </div>
      </Card>

      {/* 4. Conflict & Duplicate Alerts Banner */}
      {(routine.conflicts.length > 0 || routine.duplicate_optimizations.length > 0) && (
        <div className="space-y-3">
          {routine.conflicts.map((conf) => (
            <div
              key={conf.id}
              className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs"
            >
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-amber-900">{conf.title}</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-800 text-[10px] font-bold uppercase">
                    {conf.severity}
                  </span>
                </div>
                <p className="text-amber-800 leading-relaxed">{conf.message}</p>
                {conf.suggested_adjustment && (
                  <p className="text-amber-950 font-semibold pt-0.5">
                    Suggested Adjustment: {conf.suggested_adjustment}
                  </p>
                )}
              </div>
            </div>
          ))}

          {routine.duplicate_optimizations.map((dup) => (
            <div
              key={dup.id}
              className="p-4 rounded-2xl bg-teal-50 border border-teal-200 flex items-start gap-3 text-xs"
            >
              <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-extrabold text-teal-900">{dup.title}</span>
                <p className="text-teal-800 leading-relaxed">{dup.message}</p>
                {dup.suggested_adjustment && (
                  <p className="text-teal-950 font-semibold pt-0.5">
                    Optimization: {dup.suggested_adjustment}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 5. AM Routine Section */}
      {visibleAmSteps.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                <Sun className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-navy-900">Morning Regimen (AM)</h3>
                <span className="text-xs text-slate-500">
                  Focus: Gentle cleansing, active tone support, and broad-spectrum photoprotection.
                </span>
              </div>
            </div>

            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
              {visibleAmSteps.length} Steps
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleAmSteps.map((step) => {
              const trackingStep = todayTracking?.steps.find((s) => s.step_id === step.step_id);
              const isComp = trackingStep?.completed ?? false;
              return (
                <RoutineStepCard
                  key={step.step_id}
                  step={step}
                  isCompleted={isComp}
                  completedTimeFormatted={trackingStep?.completed_time_formatted}
                  onToggleComplete={() => handleToggleStep(step.step_id, isComp)}
                  onViewDetails={() => setDetailsModalProduct(step.product)}
                  onReplace={() => handleOpenReplace(step)}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* 6. PM Routine Section */}
      {visiblePmSteps.length > 0 && (
        <div className="space-y-4 pt-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold">
                <Moon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-navy-900">Evening Regimen (PM)</h3>
                <span className="text-xs text-slate-500">
                  Focus: Thorough makeup/pollutant cleansing, active cellular renewal, and deep overnight barrier repair.
                </span>
              </div>
            </div>

            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
              {visiblePmSteps.length} Steps
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visiblePmSteps.map((step) => {
              const trackingStep = todayTracking?.steps.find((s) => s.step_id === step.step_id);
              const isComp = trackingStep?.completed ?? false;
              return (
                <RoutineStepCard
                  key={step.step_id}
                  step={step}
                  isCompleted={isComp}
                  completedTimeFormatted={trackingStep?.completed_time_formatted}
                  onToggleComplete={() => handleToggleStep(step.step_id, isComp)}
                  onViewDetails={() => setDetailsModalProduct(step.product)}
                  onReplace={() => handleOpenReplace(step)}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* 7. Live Routine Tracking & Skin Progress Hub (Phase 8 Active) */}
      <Card className="p-6 bg-gradient-to-br from-slate-50 to-teal-50/40 border border-teal-200 shadow-soft space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-teal-700 uppercase tracking-wide">
              <Flame className="w-4 h-4 text-amber-500" />
              <span>Phase 8 Active • Live Routine Adherence</span>
              {todayTracking?.streak_info && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10px]">
                  🔥 {todayTracking.streak_info.current_streak} Day Streak
                </span>
              )}
            </div>
            <h4 className="text-base font-bold text-navy-900">
              {greeting}, {currentUser?.name || "Skincare Seeker"}
            </h4>
            <p className="text-xs text-slate-500">
              Today&apos;s Regimen Progress: <strong>{todayTracking?.daily_completion_percentage ?? 0}% completed</strong> (
              {todayTracking?.completed_steps ?? 0}/{todayTracking?.total_expected_steps ?? 0} steps) • AM:{" "}
              {todayTracking?.am_completed ?? 0}/{todayTracking?.am_expected ?? 0} • PM:{" "}
              {todayTracking?.pm_completed ?? 0}/{todayTracking?.pm_expected ?? 0}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/dashboard/progress">
              <Button
                variant="teal"
                size="sm"
                className="flex items-center gap-2 text-xs font-bold shadow-soft"
              >
                <TrendingUp className="w-4 h-4" />
                <span>Open Progress & Trends Hub →</span>
              </Button>
            </Link>
          </div>
        </div>

        {/* Adherence progress bar */}
        <div className="w-full bg-slate-200/80 rounded-full h-2 overflow-hidden">
          <div
            className="bg-teal-600 h-2 rounded-full transition-all duration-500"
            style={{ width: `${todayTracking?.daily_completion_percentage ?? 0}%` }}
          />
        </div>
      </Card>

      {/* 8. User Routine Feedback Widget */}
      <Card className="p-6 bg-white border border-slate-200 space-y-4">
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-navy-900">
            How does this personalized routine look?
          </h4>
          <p className="text-xs text-slate-500">
            Your feedback helps SkinSense AI fine-tune ingredient placement and product combinations.
          </p>
        </div>

        {feedbackSubmitted ? (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Thank you! Your feedback has been recorded.</span>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {[
              { id: "looks_good", label: "👍 Looks good" },
              { id: "too_many_products", label: "🔄 Too many products" },
              { id: "too_expensive", label: "💰 Too expensive" },
              { id: "too_many_actives", label: "⚠️ Too many active ingredients" },
              { id: "not_matching_goals", label: "🎯 Doesn't match my goals" },
            ].map((btn) => (
              <button
                key={btn.id}
                onClick={() => handleFeedback(btn.id as RoutineFeedbackType)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-teal-500 transition-all"
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* 9. Product Replacement Modal */}
      {replacementStep && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl max-h-[85vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-teal-400 uppercase tracking-wide">
                  Step {replacementStep.step_order} • Replace {replacementStep.category}
                </span>
                <h3 className="text-lg font-bold">Compatible Replacement Formulations</h3>
              </div>
              <button
                onClick={() => {
                  setReplacementStep(null);
                  setAlternativesData(null);
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <strong>Current Step Product:</strong> {replacementStep.product.name} (
                {replacementStep.product.brand}) — ₹{replacementStep.product.price}
              </div>

              {loadingAlternatives ? (
                <div className="py-10 text-center space-y-2">
                  <RefreshCw className="w-8 h-8 text-teal-600 animate-spin mx-auto" />
                  <p className="text-xs text-slate-500">Loading compatible alternatives...</p>
                </div>
              ) : alternativesData && alternativesData.alternatives.length > 0 ? (
                <div className="space-y-3">
                  {alternativesData.alternatives.map((alt) => (
                    <div
                      key={alt.id}
                      className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-teal-400 transition-all flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-teal-700 uppercase">{alt.brand}</span>
                        <h5 className="font-extrabold text-navy-900 text-xs">{alt.name}</h5>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-navy-900">₹{alt.price}</span>
                          <span className="text-slate-400">•</span>
                          <span className="text-emerald-700 font-bold">{alt.match_score}% Match</span>
                          <span className="text-slate-400">•</span>
                          <span className="text-slate-500">★ {alt.rating}</span>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        variant="teal"
                        onClick={() => handleSelectAlternative(alt.id)}
                        className="text-xs font-bold"
                      >
                        Select Alternative
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 text-center py-6">
                  No other alternative products found for this category.
                </p>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setReplacementStep(null);
                  setAlternativesData(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 10. Product Details Modal */}
      {detailsModalProduct && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl max-h-[85vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-6 bg-navy-900 text-white flex items-start justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-teal-400 uppercase tracking-wide">
                  {detailsModalProduct.brand} • {detailsModalProduct.category}
                </span>
                <h3 className="text-lg font-bold">{detailsModalProduct.name}</h3>
              </div>
              <button
                onClick={() => setDetailsModalProduct(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block font-semibold">Price</span>
                  <span className="text-base font-extrabold text-navy-900">₹{detailsModalProduct.price}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block font-semibold">Rating</span>
                  <span className="text-base font-bold text-amber-600">★ {detailsModalProduct.rating}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase block font-semibold">Routine Time</span>
                  <span className="text-xs font-bold text-navy-900">
                    {detailsModalProduct.routine_time.join(" & ")}
                  </span>
                </div>
              </div>

              <div>
                <h5 className="font-bold text-navy-900 text-xs mb-1">Description</h5>
                <p className="text-slate-600 leading-relaxed">{detailsModalProduct.description}</p>
              </div>

              <div>
                <h5 className="font-bold text-navy-900 text-xs mb-1.5">Key Ingredients</h5>
                <div className="flex flex-wrap gap-1.5">
                  {detailsModalProduct.ingredients.map((ing, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 font-medium text-[11px]"
                    >
                      {ing}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="teal" size="sm" onClick={() => setDetailsModalProduct(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 11. Routine History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg max-h-[85vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-teal-400" />
                <h3 className="text-lg font-bold">Routine History</h3>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {historyList.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  No historical routines recorded yet.
                </p>
              ) : (
                historyList.map((hist, i) => (
                  <div
                    key={hist.id || i}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-[10px] font-bold text-teal-700 uppercase">
                        {hist.routine_type} Regimen
                      </span>
                      <h5 className="font-bold text-navy-900 text-xs">{hist.routine_name}</h5>
                      <span className="text-[11px] text-slate-400 block mt-0.5">
                        Created {new Date(hist.created_at).toLocaleDateString()} • {hist.routine_score}/100 Score
                      </span>
                    </div>

                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => {
                        setRoutine(hist);
                        setComplexity(hist.routine_type);
                        setShowHistoryModal(false);
                      }}
                    >
                      Load
                    </Button>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setShowHistoryModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 12. Bottom Navigation Bar */}
      <div className="pt-6 pb-12 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link href="/recommendations/products">
          <Button variant="outline" size="md" className="flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            <span>← Back to Products (Phase 6)</span>
          </Button>
        </Link>

        <Link href="/dashboard">
          <Button variant="teal" size="md" className="flex items-center gap-2 font-bold px-8">
            <span>Return to Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Routine Step Card Component
// -----------------------------------------------------------------------------
function RoutineStepCard({
  step,
  onViewDetails,
  onReplace,
  isCompleted = false,
  completedTimeFormatted,
  onToggleComplete,
}: {
  step: RoutineStep;
  onViewDetails: () => void;
  onReplace: () => void;
  isCompleted?: boolean;
  completedTimeFormatted?: string | null;
  onToggleComplete?: () => void;
}) {
  const isAm = step.routine_period === "AM";

  return (
    <Card
      className={`p-5 border shadow-xs flex flex-col justify-between transition-all ${
        isCompleted
          ? "bg-emerald-50/40 border-emerald-300"
          : "bg-white border-slate-200/90 hover:border-teal-300"
      }`}
    >
      <div className="space-y-3">
        {/* Step Header */}
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-xs ${
                isAm ? "bg-amber-100 text-amber-900" : "bg-indigo-100 text-indigo-900"
              }`}
            >
              0{step.step_order}
            </span>
            <span className="font-extrabold text-navy-900">{step.category}</span>
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-md font-semibold text-[11px] ${
              isAm ? "bg-amber-50 text-amber-800" : "bg-indigo-50 text-indigo-800"
            }`}
          >
            {step.timing_order}
          </span>
        </div>

        {/* Product Brand & Name */}
        <div className="space-y-1">
          <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider">
            {step.product.brand}
          </span>
          <h4 className="font-extrabold text-navy-900 text-sm leading-snug line-clamp-1">
            {step.product.name}
          </h4>
        </div>

        {/* Price & Match Score */}
        <div className="flex items-center justify-between text-xs pt-0.5">
          <span className="font-extrabold text-navy-900 text-sm">
            ₹{step.product.price.toLocaleString("en-IN")}
          </span>

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold text-[11px] border border-emerald-200">
            <Sparkles className="w-3 h-3" />
            <span>{step.match_score}% AI Match</span>
          </span>
        </div>

        {/* Why this step was selected */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
            Why Selected:
          </span>
          <p className="text-[11px] text-slate-600 leading-relaxed">{step.reason}</p>
        </div>

        {/* Interactive Step Adherence Checkbox */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <div className="text-[11px] text-slate-500 font-medium">
            {isCompleted && completedTimeFormatted ? (
              <span className="text-emerald-700 font-bold">✓ Logged ({completedTimeFormatted})</span>
            ) : isCompleted ? (
              <span className="text-emerald-700 font-bold">✓ Completed today</span>
            ) : (
              <span>Today&apos;s step status:</span>
            )}
          </div>

          {onToggleComplete && (
            <button
              onClick={onToggleComplete}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
                isCompleted
                  ? "bg-emerald-600 text-white shadow-soft hover:bg-emerald-700"
                  : "bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-teal-400"
              }`}
            >
              {isCompleted ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Completed ✓</span>
                </>
              ) : (
                <span>Mark Complete</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onViewDetails}
          className="text-xs py-1.5 flex-1 flex items-center justify-center gap-1"
        >
          <Eye className="w-3 h-3" />
          <span>View Product</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={onReplace}
          className="text-xs py-1.5 flex-1 flex items-center justify-center gap-1 border-teal-300 text-teal-700 hover:bg-teal-50"
        >
          <Repeat className="w-3 h-3" />
          <span>Replace</span>
        </Button>
      </div>
    </Card>
  );
}
