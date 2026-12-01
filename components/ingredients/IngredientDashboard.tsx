"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  FlaskConical,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Info,
  Clock,
  ArrowRight,
  Sun,
  Moon,
  ShieldCheck,
  Tag,
  ChevronRight,
  X,
  SlidersHorizontal,
  RefreshCw,
  Layers,
  BookOpen,
  HelpCircle,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  matchIngredients,
  getIngredientMatch,
  getLatestIngredientMatch,
} from "@/lib/api/ingredient-service";
import {
  IngredientMatchSession,
  MatchedIngredient,
  IngredientConflictNotice,
} from "@/types/ingredient";

export function IngredientDashboard() {
  const searchParams = useSearchParams();
  const queryPersonalizationId = searchParams.get("personalizationId");
  const queryMatchId = searchParams.get("matchId");

  const [matchSession, setMatchSession] = useState<IngredientMatchSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedConcern, setSelectedConcern] = useState<string>("all");
  const [selectedGoal, setSelectedGoal] = useState<string>("all");
  const [selectedRoutine, setSelectedRoutine] = useState<string>("all");
  const [selectedTier, setSelectedTier] = useState<string>("all");

  // Modal State for Ingredient Detail
  const [selectedIngredient, setSelectedIngredient] = useState<MatchedIngredient | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadIngredientMatch() {
      setLoading(true);
      setError(null);

      try {
        if (queryMatchId) {
          const existing = await getIngredientMatch(queryMatchId);
          if (existing && isMounted) {
            setMatchSession(existing);
            setLoading(false);
            return;
          }
        }

        const data = await matchIngredients(queryPersonalizationId || undefined, "demo_user");
        if (isMounted) {
          setMatchSession(data);
        }
      } catch (err: any) {
        console.error("Error loading ingredient matches:", err);
        if (isMounted) {
          const cached = getLatestIngredientMatch();
          if (cached) {
            setMatchSession(cached);
          } else {
            setError("Unable to generate ingredient matches. Please verify that your Personalized Skin Profile is created.");
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadIngredientMatch();

    return () => {
      isMounted = false;
    };
  }, [queryPersonalizationId, queryMatchId]);

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await matchIngredients(matchSession?.personalization_id || undefined, "demo_user");
      setMatchSession(data);
    } catch {
      setError("Failed to refresh ingredient matching. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Filtered ingredients
  const allIngredients = useMemo(() => {
    if (!matchSession) return [];
    return matchSession.all_matched_ingredients || [
      ...matchSession.top_matches,
      ...matchSession.other_compatible,
      ...matchSession.use_with_caution,
    ];
  }, [matchSession]);

  const filteredIngredients = useMemo(() => {
    return allIngredients.filter((ing) => {
      // 1. Text Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = ing.name.toLowerCase().includes(q);
        const matchesInci = ing.inci_name.toLowerCase().includes(q);
        const matchesCategory = ing.category.toLowerCase().includes(q);
        const matchesBenefits = ing.benefits.some((b) => b.toLowerCase().includes(q));
        if (!matchesName && !matchesInci && !matchesCategory && !matchesBenefits) {
          return false;
        }
      }

      // 2. Concern Filter
      if (selectedConcern !== "all") {
        if (!ing.concerns.some((c) => c.toLowerCase().includes(selectedConcern))) {
          return false;
        }
      }

      // 3. Goal Filter
      if (selectedGoal !== "all") {
        const g = selectedGoal.toLowerCase();
        const matchesGoal =
          ing.category.toLowerCase().includes(g) ||
          ing.benefits.some((b) => b.toLowerCase().includes(g));
        if (!matchesGoal) return false;
      }

      // 4. Routine Filter
      if (selectedRoutine !== "all") {
        if (selectedRoutine === "AM" && !ing.routine_placement.includes("AM")) return false;
        if (selectedRoutine === "PM" && !ing.routine_placement.includes("PM")) return false;
      }

      // 5. Tier Filter
      if (selectedTier !== "all") {
        if (ing.priority_level !== selectedTier) return false;
      }

      return true;
    });
  }, [allIngredients, searchQuery, selectedConcern, selectedGoal, selectedRoutine, selectedTier]);

  // Partitioned views based on filter
  const displayedTop = useMemo(
    () => filteredIngredients.filter((i) => i.priority_level === "highly_compatible"),
    [filteredIngredients]
  );
  const displayedOther = useMemo(
    () => filteredIngredients.filter((i) => i.priority_level === "compatible"),
    [filteredIngredients]
  );
  const displayedCaution = useMemo(
    () => filteredIngredients.filter((i) => i.priority_level === "use_with_caution"),
    [filteredIngredients]
  );

  // ----------------------------------------------------------------------------
  // LOADING STATE
  // ----------------------------------------------------------------------------
  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-8 animate-fadeIn">
        <div className="bg-white rounded-3xl p-12 border border-slate-200/80 shadow-soft text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center mx-auto shadow-xs animate-pulse">
            <FlaskConical className="w-8 h-8 animate-spin" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-navy-900">
              Matching Active Ingredients to Your Profile...
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Evaluating compatibility scores against your skin type, sensitivity threshold, prioritized concerns, and AM/PM routine constraints.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 text-xs font-semibold text-teal-700 bg-teal-50/70 border border-teal-100 rounded-xl py-2 px-4 max-w-sm mx-auto">
            <Sparkles className="w-4 h-4 animate-bounce" />
            <span>Calculating Multi-Factor Compatibility & Interaction Checks</span>
          </div>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------------------------
  // ERROR STATE
  // ----------------------------------------------------------------------------
  if (error || !matchSession) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-6 animate-fadeIn">
        <Card className="p-8 sm:p-10 text-center space-y-6 border-rose-200 bg-rose-50/30">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-navy-900">Ingredient Matching Error</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {error || "Could not match ingredients against your skin profile."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Button onClick={handleRefresh} variant="teal">
              <RefreshCw className="w-4 h-4 mr-2" />
              Try Again
            </Button>
            <Link href="/personalization">
              <Button variant="outline">
                <SlidersHorizontal className="w-4 h-4 mr-2" />
                Review Personalized Skin Profile
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8 animate-fadeIn">
      {/* Non-Medical Clinical Disclaimer */}
      <DisclaimerBanner variant="inline" className="mb-2">
        <span className="font-semibold text-navy-900">Ingredient Guidance Notice:</span>{" "}
        {matchSession.disclaimer}
      </DisclaimerBanner>

      {/* ========================================================================
          1. HERO HEADER: SUMMARY BANNER
          ======================================================================== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-950 via-navy-900 to-teal-950 text-white p-6 sm:p-10 shadow-card">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-20 w-80 h-80 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-400/30 text-teal-300 text-xs font-bold uppercase tracking-wider">
                <FlaskConical className="w-3.5 h-3.5" />
                Phase 5 • Ingredient Intelligence Engine
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-slate-300 text-xs font-medium border border-white/10">
                {allIngredients.length} Ingredients Evaluated
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Ingredients Matched to Your Skin Profile
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              Based on your {matchSession.skin_type} skin profile, {matchSession.sensitivity} sensitivity tolerance, AI-assisted image analysis, and skincare goals. Each active is ranked with a transparent compatibility score and conflict check.
            </p>
          </div>

          {/* Quick Target Parameters */}
          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-5 min-w-[280px] space-y-3">
            <div className="text-xs uppercase tracking-wider text-teal-300 font-bold border-b border-white/10 pb-2">
              Tolerance & Profile Targets
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Skin Type</span>
                <span className="font-bold text-white capitalize text-sm">
                  {matchSession.skin_type}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Sensitivity</span>
                <span className="inline-flex items-center gap-1 font-bold text-teal-200 capitalize text-sm">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
                  {matchSession.sensitivity}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Top Matches</span>
                <span className="font-bold text-teal-300 text-sm">
                  {matchSession.top_matches.length} Actives
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Cautions</span>
                <span className="font-bold text-amber-300 text-sm">
                  {matchSession.use_with_caution.length} Monitored
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-white/10">
              <Link
                href="/personalization"
                className="text-xs text-teal-300 hover:text-white flex items-center gap-1.5 transition-colors font-medium"
              >
                <span>Edit Profile</span>
                <ChevronRight className="w-3 h-3" />
              </Link>
              <button
                onClick={handleRefresh}
                className="text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors font-medium"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Re-calculate
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================
          2. INGREDIENT CONFLICT & INTERACTION GUIDE (Section 8)
          ======================================================================== */}
      {matchSession.conflicts && matchSession.conflicts.length > 0 && (
        <Card className="p-5 sm:p-6 bg-amber-50/70 border border-amber-200 rounded-3xl space-y-4 animate-fadeIn">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm sm:text-base text-amber-950 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
              <span>Routine Conflict &amp; Interaction Advisories ({matchSession.conflicts.length})</span>
            </h3>
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-900 bg-teal-50 px-3 py-1 rounded-full border border-teal-200 pointer-events-none select-none"
            >
              <span aria-hidden="true" className="text-teal-700 font-bold">✓</span>
              Actionable Guidance
            </span>
          </div>

          <div
            className={`grid grid-cols-1 ${
              matchSession.conflicts.length > 1 ? "md:grid-cols-2" : ""
            } gap-4`}
          >
            {matchSession.conflicts.map((conf, idx) => {
              const ingredientsList =
                conf.involved_ingredients && conf.involved_ingredients.length > 0
                  ? conf.involved_ingredients
                  : [conf.title];
              const whyText =
                conf.why_it_matters ||
                "Using these together may cause dryness, redness, or irritation.";
              const safeSteps =
                conf.how_to_use_safely && conf.how_to_use_safely.length > 0
                  ? conf.how_to_use_safely.slice(0, 3)
                  : [
                      "Use them on alternate nights.",
                      "Apply moisturizer after treatment.",
                      "Stop or reduce use if irritation occurs.",
                    ];

              return (
                <div
                  key={idx}
                  className="p-4 sm:p-5 rounded-2xl bg-white border border-amber-200 shadow-xs space-y-3.5 text-xs text-slate-700"
                >
                  {/* 1. Conflict (most prominent) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                        <span aria-hidden="true">⚠️</span>
                        Conflict
                      </span>
                      <span className="text-[10px] uppercase font-bold tracking-wide text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-200">
                        {conf.severity}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {ingredientsList.map((ing, i) => (
                        <React.Fragment key={ing + i}>
                          {i > 0 && (
                            <span className="text-sm font-extrabold text-amber-600 px-0.5">+</span>
                          )}
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-navy-900 font-bold text-xs sm:text-sm">
                            {ing}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* 2. Why It Matters */}
                  <div className="pt-3 border-t border-slate-100 space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-navy-900">
                      <Info className="w-3.5 h-3.5 text-sky-600 flex-shrink-0" />
                      <span>Why It Matters</span>
                    </div>
                    <p className="text-slate-700 leading-relaxed text-xs pl-5">
                      {whyText}
                    </p>
                  </div>

                  {/* 3. How to Use Safely */}
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-900">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                      <span>How to Use Safely</span>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-slate-700 text-xs pl-5">
                      {safeSteps.map((step, sIdx) => (
                        <li key={sIdx} className="leading-snug">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* ========================================================================
          3. SEARCH & MULTI-FILTER BAR (Sections 13 & 14)
          ======================================================================== */}
      <Card className="p-5 bg-white border border-slate-200/90 shadow-soft space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ingredient name, INCI, or category (e.g., Niacinamide, Vitamin C, Ceramides)..."
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 text-slate-800"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500 flex items-center gap-1 flex-shrink-0">
            <Filter className="w-3.5 h-3.5 text-teal-600" />
            <span>Showing <strong>{filteredIngredients.length}</strong> of {allIngredients.length} ingredients</span>
          </div>
        </div>

        {/* Filters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
          {/* Concern Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Target Concern
            </label>
            <select
              value={selectedConcern}
              onChange={(e) => setSelectedConcern(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs focus:outline-none focus:border-teal-500"
            >
              <option value="all">All Concerns</option>
              <option value="pigmentation">Pigmentation</option>
              <option value="dark_spots">Dark Spots</option>
              <option value="oiliness">Oiliness</option>
              <option value="dryness">Dryness</option>
              <option value="redness">Redness</option>
              <option value="texture">Texture</option>
              <option value="acne_like">Acne-Like</option>
            </select>
          </div>

          {/* Skin Goal Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Skin Goal
            </label>
            <select
              value={selectedGoal}
              onChange={(e) => setSelectedGoal(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs focus:outline-none focus:border-teal-500"
            >
              <option value="all">All Goals</option>
              <option value="tone">Tone Evening</option>
              <option value="oil">Oil Balance</option>
              <option value="hydrat">Hydration & Barrier</option>
              <option value="sooth">Soothing / Calm</option>
              <option value="smooth">Texture Smoothing</option>
            </select>
          </div>

          {/* Routine Filter */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Routine Step
            </label>
            <select
              value={selectedRoutine}
              onChange={(e) => setSelectedRoutine(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs focus:outline-none focus:border-teal-500"
            >
              <option value="all">AM or PM (Any)</option>
              <option value="AM">Morning (AM)</option>
              <option value="PM">Evening (PM)</option>
            </select>
          </div>

          {/* Compatibility Tier */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Compatibility Tier
            </label>
            <select
              value={selectedTier}
              onChange={(e) => setSelectedTier(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs focus:outline-none focus:border-teal-500"
            >
              <option value="all">All Tiers</option>
              <option value="highly_compatible">Highly Compatible</option>
              <option value="compatible">Compatible</option>
              <option value="use_with_caution">Use With Caution</option>
            </select>
          </div>
        </div>
      </Card>

      {/* ========================================================================
          4. TOP MATCHES SECTION (Section 12)
          ======================================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-1 border-b-2 border-teal-500">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-teal-500" />
            <h2 className="text-lg font-extrabold uppercase tracking-wider text-navy-900">
              Top Matches (Highly Compatible)
            </h2>
          </div>
          <Badge variant="teal" size="sm">
            {displayedTop.length} Identified
          </Badge>
        </div>

        {displayedTop.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 italic bg-white border border-dashed rounded-2xl">
            No ingredients in the Highly Compatible tier match your current search or filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedTop.map((ing) => (
              <IngredientCard
                key={ing.ingredient_id}
                ingredient={ing}
                onSelect={() => setSelectedIngredient(ing)}
              />
            ))}
          </div>
        )}
      </div>

      {/* ========================================================================
          5. OTHER COMPATIBLE INGREDIENTS SECTION (Section 12)
          ======================================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-1 border-b-2 border-cyan-500">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-cyan-500" />
            <h2 className="text-lg font-extrabold uppercase tracking-wider text-navy-900">
              Other Compatible Ingredients
            </h2>
          </div>
          <Badge variant="slate" size="sm">
            {displayedOther.length} Ingredients
          </Badge>
        </div>

        {displayedOther.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400 italic bg-white border border-dashed rounded-2xl">
            No secondary compatible ingredients found for current filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedOther.map((ing) => (
              <IngredientCard
                key={ing.ingredient_id}
                ingredient={ing}
                onSelect={() => setSelectedIngredient(ing)}
              />
            ))}
          </div>
        )}
      </div>

      {/* ========================================================================
          6. USE WITH CAUTION SECTION (Section 12)
          ======================================================================== */}
      {displayedCaution.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-1 border-b-2 border-amber-400">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-400" />
              <h2 className="text-lg font-extrabold uppercase tracking-wider text-navy-900">
                Use With Caution (Monitoring Advised)
              </h2>
            </div>
            <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
              {displayedCaution.length} Ingredients
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedCaution.map((ing) => (
              <IngredientCard
                key={ing.ingredient_id}
                ingredient={ing}
                onSelect={() => setSelectedIngredient(ing)}
              />
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================
          7. FINAL CTA: PHASE 6 TRANSITION (Section 24)
          ======================================================================== */}
      <div className="bg-gradient-to-r from-navy-950 via-navy-900 to-teal-950 text-white rounded-3xl p-8 sm:p-10 shadow-card text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-teal-400/20 border border-teal-400/30 text-teal-300 flex items-center justify-center mx-auto shadow-soft">
          <Sparkles className="w-7 h-7" />
        </div>

        <div className="space-y-2 max-w-xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Your ingredient intelligence matrix is complete.
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Your profile requirements and matched actives are locked. In the next phase, our recommendation engine cross-references these validated ingredients against certified cosmetic product formulations.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/recommendations/products">
            <Button
              size="lg"
              className="bg-teal-500 hover:bg-teal-400 text-navy-950 font-extrabold shadow-soft text-sm px-8 py-3.5 rounded-xl group"
            >
              <span>Explore Personalized Products</span>
              <ArrowRight className="w-4 h-4 ml-2 transition-transform group-hover:translate-x-1" />
            </Button>
          </Link>

          <Link href="/personalization">
            <Button
              variant="outline"
              size="lg"
              className="border-white/20 text-white hover:bg-white/10 text-sm rounded-xl"
            >
              Back to Personalized Skin Profile
            </Button>
          </Link>
        </div>

        <div className="text-xs text-teal-200/80 pt-2">
          Strict Policy: Product rankings are reserved for Phase 6. No commercial brand endorsements or medical treatment claims are made in Phase 5.
        </div>
      </div>

      {/* ========================================================================
          8. INGREDIENT DETAIL MODAL (Section 11)
          ======================================================================== */}
      {selectedIngredient && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-card border border-slate-200 max-h-[90vh] overflow-y-auto animate-scaleUp">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                    {selectedIngredient.category}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      selectedIngredient.priority_level === "highly_compatible"
                        ? "bg-teal-100 text-teal-800 border-teal-300"
                        : selectedIngredient.priority_level === "use_with_caution"
                        ? "bg-amber-100 text-amber-800 border-amber-300"
                        : "bg-cyan-100 text-cyan-800 border-cyan-300"
                    }`}
                  >
                    {selectedIngredient.priority_label} ({selectedIngredient.compatibility_percentage}%)
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-navy-900">
                  {selectedIngredient.name}
                </h3>
                <p className="text-xs font-mono text-slate-400">
                  {selectedIngredient.inci_name}
                </p>
              </div>

              <button
                onClick={() => setSelectedIngredient(null)}
                className="text-slate-400 hover:text-navy-900 p-1.5 rounded-full hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* What it is */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-teal-600" />
                What It Is
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200/60">
                {selectedIngredient.description}
              </p>
            </div>

            {/* Why SkinSense AI Selected It (Section 10) */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                Why SkinSense AI Selected It
              </h4>
              <div className="bg-teal-50/70 border border-teal-200/80 rounded-xl p-4 text-xs text-teal-950 leading-relaxed">
                {selectedIngredient.why_selected}
              </div>
            </div>

            {/* Transparent Factor Breakdown (Section 4 & 17) */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600" />
                Compatibility Score Factor Breakdown ({selectedIngredient.compatibility_percentage}%)
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-medium">Concern Fit (35%)</span>
                  <span className="font-bold text-navy-900">{selectedIngredient.factor_ratings.concern_relevance}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-medium">Skin Type (20%)</span>
                  <span className="font-bold text-navy-900">{selectedIngredient.factor_ratings.skin_type_match}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-medium">Sensitivity (20%)</span>
                  <span className="font-bold text-navy-900">{selectedIngredient.factor_ratings.sensitivity_compatibility}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-400 block font-medium">Goal Align (15%)</span>
                  <span className="font-bold text-navy-900">{selectedIngredient.factor_ratings.goal_alignment}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-400 block font-medium">Routine (10%)</span>
                  <span className="font-bold text-navy-900">{selectedIngredient.factor_ratings.routine_compatibility}</span>
                </div>
              </div>
            </div>

            {/* Key Benefits */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                Key Cosmetic Benefits
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {selectedIngredient.benefits.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500 mt-1.5 flex-shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Routine Placement & Usage Notes (Section 9) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Suggested Routine Placement
                </span>
                <div className="flex items-center gap-2 font-bold text-navy-900">
                  {selectedIngredient.routine_placement.includes("AM") && (
                    <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      <Sun className="w-3 h-3 text-amber-500" /> Morning
                    </span>
                  )}
                  {selectedIngredient.routine_placement.includes("PM") && (
                    <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      <Moon className="w-3 h-3 text-indigo-500" /> Night
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 pt-1">{selectedIngredient.suggested_frequency}</p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Application Guidance
                </span>
                <p className="text-slate-700 leading-relaxed text-[11px]">
                  {selectedIngredient.usage_notes}
                </p>
              </div>
            </div>

            {/* Conflict Warnings */}
            {selectedIngredient.conflicts && selectedIngredient.conflicts.length > 0 && (
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-1.5 text-xs text-amber-900">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Interaction Note</span>
                </div>
                {selectedIngredient.conflicts.map((conf, idx) => (
                  <p key={idx} className="text-[11px] leading-relaxed text-amber-800">
                    {conf.description}
                  </p>
                ))}
              </div>
            )}

            {/* Modal Footer */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-100">
              <span className="text-[11px] text-slate-400 italic">
                AI-assisted cosmetic ingredient intelligence
              </span>
              <Button onClick={() => setSelectedIngredient(null)} variant="teal" size="sm">
                Close Detail
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// INGREDIENT CARD COMPONENT
// ----------------------------------------------------------------------------
function IngredientCard({
  ingredient,
  onSelect,
}: {
  ingredient: MatchedIngredient;
  onSelect: () => void;
}) {
  const isHigh = ingredient.priority_level === "highly_compatible";
  const isCaution = ingredient.priority_level === "use_with_caution";

  const cardBorder = isHigh
    ? "border-teal-200/90 hover:border-teal-400 bg-white"
    : isCaution
    ? "border-amber-200/90 hover:border-amber-400 bg-amber-50/30"
    : "border-slate-200 hover:border-slate-300 bg-white";

  const badgeStyle = isHigh
    ? "bg-teal-50 text-teal-800 border-teal-200"
    : isCaution
    ? "bg-amber-100 text-amber-800 border-amber-300"
    : "bg-cyan-50 text-cyan-800 border-cyan-200";

  return (
    <Card
      onClick={onSelect}
      className={`p-5 space-y-3 cursor-pointer transition-all hover:shadow-card flex flex-col justify-between ${cardBorder}`}
    >
      <div className="space-y-2.5">
        {/* Top Badges */}
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {ingredient.category}
          </span>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle}`}>
            {ingredient.compatibility_percentage}% Fit
          </span>
        </div>

        {/* Title & INCI */}
        <div>
          <h3 className="font-extrabold text-navy-900 text-base flex items-center justify-between">
            <span>{ingredient.name}</span>
          </h3>
          <p className="text-[11px] text-slate-400 font-mono truncate">
            {ingredient.inci_name}
          </p>
        </div>

        {/* Why Selected (Short preview) */}
        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
          {ingredient.why_selected}
        </p>

        {/* Routine placement & tags */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {ingredient.routine_placement.includes("AM") && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
              <Sun className="w-2.5 h-2.5 text-amber-500" /> AM
            </span>
          )}
          {ingredient.routine_placement.includes("PM") && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
              <Moon className="w-2.5 h-2.5 text-indigo-500" /> PM
            </span>
          )}
          <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
            {ingredient.suggested_frequency}
          </span>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-teal-600 font-bold group">
        <span>View Full Profile</span>
        <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
      </div>
    </Card>
  );
}
