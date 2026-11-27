"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Info,
  Clock,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  X,
  Check,
  TrendingUp,
  Flame,
  DollarSign,
  Layers,
  Repeat,
  RefreshCw,
  ShieldCheck,
  History,
  ThumbsUp,
  Tag,
  HelpCircle,
  ChevronRight,
  Filter,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { User } from "@/types/user";
import {
  OptimizationSuggestion,
  SuggestionsListResponse,
  OptimizationScoreData,
  OptimizationHistoryItem,
  LearnedPreferenceSignal,
} from "@/types/optimization";
import {
  getOptimizationSuggestions,
  analyzeRoutineOptimization,
  applyOptimizationSuggestion,
  dismissOptimizationSuggestion,
  undoOptimizationAction,
  getOptimizationScore,
  getOptimizationHistory,
  getLearnedPreferences,
} from "@/lib/api/optimization-service";

export function OptimizationDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Optimization data
  const [suggestionsData, setSuggestionsData] = useState<SuggestionsListResponse | null>(null);
  const [scoreData, setScoreData] = useState<OptimizationScoreData | null>(null);
  const [historyItems, setHistoryItems] = useState<OptimizationHistoryItem[]>([]);
  const [preferences, setPreferences] = useState<LearnedPreferenceSignal[]>([]);

  // Filter state: "pending" | "applied" | "dismissed" | "all" | "history" | "preferences"
  const [activeFilter, setActiveFilter] = useState<string>("pending");

  // Confirmation Modal state for applying optimization
  const [confirmSuggestion, setConfirmSuggestion] = useState<OptimizationSuggestion | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyResultMsg, setApplyResultMsg] = useState<string | null>(null);

  // Undo state
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    const currentUser = getCurrentUser();
    setUser(currentUser);
    const userId = currentUser?.id || "demo_user";

    loadAllOptimizationData(userId);
  }, []);

  async function loadAllOptimizationData(userId: string) {
    setLoading(true);
    setError(null);
    try {
      const [sugg, sc, hist, prefs] = await Promise.all([
        getOptimizationSuggestions(userId),
        getOptimizationScore(userId),
        getOptimizationHistory(userId),
        getLearnedPreferences(userId),
      ]);
      setSuggestionsData(sugg);
      setScoreData(sc);
      setHistoryItems(hist);
      setPreferences(prefs);
    } catch (err: any) {
      console.error("Error loading optimization data:", err);
      setError("Unable to load latest routine optimization data. Operating in offline cached mode.");
    } finally {
      setLoading(false);
    }
  }

  // Handle Manual Trigger: "Analyze My Routine"
  async function handleAnalyze() {
    setAnalyzing(true);
    const userId = user?.id || "demo_user";
    try {
      const [newSugg, newScore] = await Promise.all([
        analyzeRoutineOptimization(userId, true),
        getOptimizationScore(userId),
      ]);
      setSuggestionsData(newSugg);
      setScoreData(newScore);
    } catch (err) {
      console.error("Failed to run optimization analysis:", err);
    } finally {
      setAnalyzing(false);
    }
  }

  // Handle Dismiss
  async function handleDismiss(suggestionId: string) {
    const userId = user?.id || "demo_user";
    try {
      await dismissOptimizationSuggestion(suggestionId, userId);
      // Update local state
      if (suggestionsData) {
        const updated = suggestionsData.suggestions.map((s) =>
          s.id === suggestionId ? { ...s, status: "dismissed" as any } : s
        );
        setSuggestionsData({
          ...suggestionsData,
          suggestions: updated,
          pending_suggestions_count: updated.filter((s) => s.status === "pending").length,
        });
      }
      const newHist = await getOptimizationHistory(userId);
      setHistoryItems(newHist);
    } catch (err) {
      console.error("Failed to dismiss suggestion:", err);
    }
  }

  // Handle Confirm Apply
  async function handleConfirmApply() {
    if (!confirmSuggestion) return;
    setApplying(true);
    const userId = user?.id || "demo_user";
    try {
      const res = await applyOptimizationSuggestion(confirmSuggestion.id, userId);
      setApplyResultMsg(res.message);

      setTimeout(async () => {
        setApplying(false);
        setConfirmSuggestion(null);
        setApplyResultMsg(null);
        // Refresh data
        await loadAllOptimizationData(userId);
      }, 1400);
    } catch (err: any) {
      console.error("Failed to apply suggestion:", err);
      setApplying(false);
      setError(err?.message || "Failed to apply optimization suggestion.");
    }
  }

  // Handle Undo
  async function handleUndo(actionId: string) {
    setUndoing(true);
    const userId = user?.id || "demo_user";
    try {
      await undoOptimizationAction(actionId, userId);
      await loadAllOptimizationData(userId);
    } catch (err) {
      console.error("Failed to undo action:", err);
    } finally {
      setUndoing(false);
    }
  }

  // Filtered suggestions
  const visibleSuggestions = useMemo(() => {
    if (!suggestionsData) return [];
    if (activeFilter === "all") return suggestionsData.suggestions;
    if (activeFilter === "pending") return suggestionsData.suggestions.filter((s) => s.status === "pending");
    if (activeFilter === "applied") return suggestionsData.suggestions.filter((s) => s.status === "applied");
    if (activeFilter === "dismissed") return suggestionsData.suggestions.filter((s) => s.status === "dismissed");
    return [];
  }, [suggestionsData, activeFilter]);

  if (loading && !suggestionsData) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-8 text-center space-y-4">
        <div className="w-10 h-10 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-600 font-medium">Evaluating Adaptive Skincare Optimization Opportunities...</p>
      </div>
    );
  }

  const sufficiency = scoreData?.data_sufficiency;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      {/* 1. Header & Context */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[11px] font-bold uppercase tracking-wide">
              Phase 10 • AI-Powered Adaptive Personalization
            </span>
            <span className="text-xs text-slate-400 font-semibold">• Non-Automatic Human-in-the-Loop</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight mt-1">
            Optimize Your Routine
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
            SkinSense AI reviews your actual routine adherence, skipped products, user feedback, ingredient compatibility, and skin-analysis trends to identify personalized optimization opportunities.
          </p>
        </div>

        {/* Action Button: Analyze My Routine */}
        <div className="flex items-center gap-3">
          <Button
            variant="teal"
            size="sm"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="flex items-center gap-2 text-xs font-bold shadow-soft"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? "animate-spin" : ""}`} />
            <span>{analyzing ? "Analyzing Regimen..." : "Analyze My Routine"}</span>
          </Button>

          <Link href="/dashboard/routine">
            <Button variant="outline" size="sm" className="text-xs">
              View Current Routine (Phase 7)
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. Top Metric Cards: Optimization Score, Data Sufficiency, Pending Count */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Opportunity Score */}
        <Card className="p-6 bg-gradient-to-br from-white to-teal-50/50 border border-teal-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Optimization Opportunity
            </span>
            <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-black text-navy-900">
                {scoreData?.optimization_opportunity_score ?? 70}
              </span>
              <span className="text-base font-bold text-slate-400">/ 100</span>
            </div>
            <p className="text-xs text-slate-600 mt-1 font-medium leading-snug">
              {scoreData?.summary || "Opportunities available to streamline steps and improve adherence."}
            </p>
          </div>
          <div className="text-[10px] text-slate-400 pt-2 border-t border-teal-100 flex items-center gap-1">
            <HelpCircle className="w-3 h-3 text-teal-600" />
            <span>Represents opportunity to improve routine fit, not medical skin risk.</span>
          </div>
        </Card>

        {/* Data Sufficiency Level */}
        <Card className="p-6 bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Data Sufficiency Level
            </span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <History className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold text-navy-900 capitalize">
                {sufficiency?.level || "Moderate"} History
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                sufficiency?.level === "strong"
                  ? "bg-emerald-100 text-emerald-800"
                  : sufficiency?.level === "moderate"
                  ? "bg-teal-100 text-teal-800"
                  : "bg-amber-100 text-amber-800"
              }`}>
                {sufficiency?.days_tracked || 14} Days Tracked
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {sufficiency?.message || "Adaptive suggestions enabled based on routine consistency."}
            </p>
          </div>
          <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span>Minimum: 7 days</span>
            <span>Target for high confidence: 30 days</span>
          </div>
        </Card>

        {/* Actionable Suggestions Counter */}
        <Card className="p-6 bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Optimization Signals
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-black text-navy-900">
                {suggestionsData?.pending_suggestions_count ?? 0}
              </span>
              <span className="text-xs font-semibold text-slate-500">pending review</span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {suggestionsData?.pending_suggestions_count
                ? "Review proposed adjustments before confirming any routine changes."
                : "No pending suggestions. Your routine is well-calibrated."}
            </p>
          </div>
          <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-100 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Never changes your routine without explicit confirmation</span>
          </div>
        </Card>
      </div>

      {/* 3. Score Breakdown Accordion Card */}
      {scoreData?.score_breakdown && scoreData.score_breakdown.length > 0 && (
        <Card className="p-5 bg-slate-50/70 border border-slate-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-teal-600" />
              <h3 className="text-xs font-bold text-navy-900 uppercase tracking-wide">
                Why this opportunity score? Breakdown:
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Score: {scoreData.optimization_opportunity_score}/100
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {scoreData.score_breakdown.map((item, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-navy-900">{item.factor}</span>
                  <span className="text-[10px] font-black text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                    +{item.impact_points}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-snug">{item.detail}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4. Filter Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: "pending", label: `Pending Suggestions (${suggestionsData?.pending_suggestions_count ?? 0})` },
            { id: "all", label: `All Suggestions (${suggestionsData?.total_suggestions ?? 0})` },
            { id: "applied", label: "Applied" },
            { id: "dismissed", label: "Dismissed" },
            { id: "history", label: `History (${historyItems.length})` },
            { id: "preferences", label: `Learned Preferences (${preferences.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeFilter === tab.id
                  ? "bg-navy-900 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 5. Main Suggestions View */}
      {activeFilter === "history" ? (
        /* History View */
        <Card className="p-6 bg-white border border-slate-200 shadow-soft space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-teal-600" />
              <h3 className="text-base font-bold text-navy-900">Optimization Audit History</h3>
            </div>
            <span className="text-xs text-slate-400">Total Actions: {historyItems.length}</span>
          </div>

          {historyItems.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No optimizations applied or dismissed yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {historyItems.map((act) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        act.action === "applied"
                          ? "bg-emerald-100 text-emerald-800"
                          : act.action === "undone"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                      }`}>
                        {act.action}
                      </span>
                      <span className="font-bold text-navy-900">{act.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Logged {new Date(act.created_at).toLocaleDateString()} • Type: {act.suggestion_type}
                    </p>
                  </div>

                  {act.action === "applied" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleUndo(act.id)}
                      disabled={undoing}
                      className="text-xs py-1 text-slate-600 hover:text-navy-900 flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Undo</span>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : activeFilter === "preferences" ? (
        /* Learned Preferences View */
        <Card className="p-6 bg-white border border-slate-200 shadow-soft space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-navy-900">Learned Non-Sensitive Preferences</h3>
            <p className="text-xs text-slate-500">
              SkinSense AI aggregates non-sensitive usage habits (product textures, routine styles, budget comfort) to tailor suggestions without storing sensitive profiling data.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {preferences.map((p) => (
              <div key={p.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 block">
                  {p.preference_type.replace(/_/g, " ")}
                </span>
                <span className="text-sm font-bold text-navy-900 block capitalize">
                  {p.preference_value}
                </span>
                <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200">
                  <span>Confidence: <strong className="capitalize">{p.confidence}</strong></span>
                  <span>Source: {p.source.replace(/_/g, " ")}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        /* Suggestions Cards List */
        <div className="space-y-4">
          {visibleSuggestions.length === 0 ? (
            <Card className="p-10 text-center space-y-3 bg-white border border-slate-200 shadow-xs">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h3 className="text-base font-bold text-navy-900">Your Routine is Well-Calibrated!</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                No active optimization opportunities found for this filter. Continue tracking your daily regimen steps and logging skin progress.
              </p>
              <Link href="/dashboard/routine">
                <Button variant="outline" size="sm" className="mt-2">
                  View Current Routine
                </Button>
              </Link>
            </Card>
          ) : (
            visibleSuggestions.map((suggestion) => {
              const isApplied = suggestion.status === "applied";
              const isDismissed = suggestion.status === "dismissed";
              const isPending = suggestion.status === "pending";

              return (
                <Card
                  key={suggestion.id}
                  className={`p-6 border shadow-xs transition-all space-y-4 ${
                    isApplied
                      ? "bg-emerald-50/30 border-emerald-300"
                      : isDismissed
                      ? "bg-slate-50/60 border-slate-200 opacity-75"
                      : "bg-white border-slate-200 hover:border-teal-300"
                  }`}
                >
                  {/* Top Bar: Title, Type, Priority, Confidence */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        suggestion.priority === "high"
                          ? "bg-rose-100 text-rose-800"
                          : suggestion.priority === "medium"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                      }`}>
                        {suggestion.priority} Priority
                      </span>

                      <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold uppercase">
                        {suggestion.confidence} Confidence
                      </span>

                      <span className="text-xs text-slate-400 font-semibold">• {suggestion.suggestion_type.replace(/_/g, " ")}</span>
                    </div>

                    <span className="text-[11px] text-slate-400">
                      Generated {new Date(suggestion.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Title & Core Explanation */}
                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold text-navy-900">
                      {suggestion.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {suggestion.description}
                    </p>
                  </div>

                  {/* Structured 4-Point Explainability Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                    {/* What & Why */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div>
                        <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider block">
                          What We Are Suggesting:
                        </span>
                        <p className="font-semibold text-navy-900 mt-0.5">{suggestion.what}</p>
                      </div>
                      <div className="pt-1.5 border-t border-slate-200/60">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Why:
                        </span>
                        <p className="text-slate-600 mt-0.5 leading-relaxed">{suggestion.why}</p>
                      </div>
                    </div>

                    {/* Based on & What Changes */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                          Based On Actual Data:
                        </span>
                        <p className="font-semibold text-navy-900 mt-0.5">{suggestion.based_on}</p>
                      </div>
                      <div className="pt-1.5 border-t border-slate-200/60">
                        <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider block">
                          If You Approve:
                        </span>
                        <p className="text-slate-600 mt-0.5 leading-relaxed">{suggestion.what_happens_if_applied}</p>
                      </div>
                    </div>
                  </div>

                  {/* Routine Comparison Preview snippet (if available) */}
                  {suggestion.current_routine_summary && suggestion.proposed_routine_summary && (
                    <div className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-200 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">Current Regimen</span>
                        <span className="font-bold text-navy-900">
                          {suggestion.current_routine_summary.steps_count} Steps • {suggestion.current_routine_summary.cost_formatted}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-teal-600" />
                      <div>
                        <span className="text-[10px] font-bold uppercase text-teal-700 block">Proposed Regimen</span>
                        <span className="font-bold text-teal-900">
                          {suggestion.proposed_routine_summary.steps_count} Steps • {suggestion.proposed_routine_summary.cost_formatted}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-400 italic">
                      Status: <strong className="capitalize text-navy-900">{suggestion.status}</strong>
                    </span>

                    {isPending && (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDismiss(suggestion.id)}
                          className="text-xs text-slate-600 hover:text-rose-700"
                        >
                          Dismiss
                        </Button>

                        <Button
                          variant="teal"
                          size="sm"
                          onClick={() => setConfirmSuggestion(suggestion)}
                          className="text-xs font-bold shadow-soft flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Review & Apply</span>
                        </Button>
                      </div>
                    )}

                    {isApplied && (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Applied to Routine (Version 2)</span>
                      </div>
                    )}

                    {isDismissed && (
                      <span className="text-xs text-slate-400 font-medium">Suggestion Dismissed</span>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* 6. Routine Modification Confirmation Modal */}
      {confirmSuggestion && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-5 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-teal-400" />
                <h3 className="text-base font-bold">Apply Routine Optimization?</h3>
              </div>
              <button
                onClick={() => setConfirmSuggestion(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {applyResultMsg ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>{applyResultMsg}</span>
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1">
                    <span className="font-extrabold text-amber-900 block text-sm">
                      {confirmSuggestion.title}
                    </span>
                    <p className="text-amber-800 leading-relaxed">
                      {confirmSuggestion.what_changes}
                    </p>
                  </div>

                  {/* Routine Versioning Notice */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <span className="font-bold text-navy-900 block">Routine Versioning Safety:</span>
                    <p className="text-slate-600 leading-relaxed">
                      Applying this change will create a new version of your skincare routine.
                      Your current routine will remain completely intact in your routine history and can be restored at any time.
                    </p>
                  </div>

                  {/* Side-by-side snippet */}
                  {confirmSuggestion.current_routine_summary && confirmSuggestion.proposed_routine_summary && (
                    <div className="grid grid-cols-2 gap-3 text-center">
                      <div className="p-3 rounded-xl bg-slate-100">
                        <span className="text-[10px] text-slate-500 uppercase block font-bold">Current Routine</span>
                        <span className="font-bold text-navy-900 text-sm">
                          {confirmSuggestion.current_routine_summary.steps_count} Steps
                        </span>
                        <span className="text-[11px] text-slate-600 block">
                          {confirmSuggestion.current_routine_summary.cost_formatted}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-teal-50 border border-teal-200">
                        <span className="text-[10px] text-teal-700 uppercase block font-bold">New Routine</span>
                        <span className="font-bold text-teal-900 text-sm">
                          {confirmSuggestion.proposed_routine_summary.steps_count} Steps
                        </span>
                        <span className="text-[11px] text-teal-700 block">
                          {confirmSuggestion.proposed_routine_summary.cost_formatted}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Confirmation Buttons */}
                  <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmSuggestion(null)}
                    >
                      Cancel
                    </Button>

                    <Button
                      type="button"
                      variant="teal"
                      size="sm"
                      onClick={handleConfirmApply}
                      disabled={applying}
                      className="font-bold shadow-soft"
                    >
                      {applying ? "Creating New Version..." : "Confirm & Update Routine"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. Bottom Navigation & Safety Banner */}
      <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link href="/dashboard/progress">
          <Button variant="outline" size="md" className="flex items-center gap-2 text-xs">
            <ArrowLeft className="w-4 h-4" />
            <span>← Back to Progress Hub (Phase 8/9)</span>
          </Button>
        </Link>

        <Link href="/dashboard">
          <Button variant="teal" size="md" className="flex items-center gap-2 text-xs font-bold px-6">
            <span>Return to Main Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>

      <DisclaimerBanner variant="inline" />
    </div>
  );
}
