"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  PackageCheck,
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
  Star,
  Bookmark,
  BookmarkCheck,
  ThumbsUp,
  ThumbsDown,
  ExternalLink,
  Check,
  Percent,
  DollarSign,
  Eye,
  Scale,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { getCurrentUser } from "@/lib/auth/auth-service";
import {
  generateProductRecommendations,
  getLatestProductRecommendations,
  compareProductsApi,
  saveProductToBookmarks,
  removeSavedProduct,
  getLocalSavedProductIds,
  submitProductFeedback,
} from "@/lib/api/product-service";
import {
  Product,
  RecommendedProduct,
  ProductRecommendationSession,
  ProductComparisonResponse,
  ProductFilterOptions,
} from "@/types/product";

export function ProductRecommendationDashboard() {
  const searchParams = useSearchParams();
  const queryPersonalizationId = searchParams.get("personalizationId");
  const queryIngredientMatchId = searchParams.get("matchId");

  const [session, setSession] = useState<ProductRecommendationSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters & Search
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBudget, setSelectedBudget] = useState<number | null>(null);
  const [fragranceFreeOnly, setFragranceFreeOnly] = useState(false);
  const [crueltyFreeOnly, setCrueltyFreeOnly] = useState(false);
  const [nonComedogenicOnly, setNonComedogenicOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"match" | "price_asc" | "price_desc" | "rating" | "reviews">("match");
  const [showFiltersDrawer, setShowFiltersDrawer] = useState(false);

  // Comparison State (up to 3 products)
  const [selectedForComparison, setSelectedForComparison] = useState<string[]>([]);
  const [comparisonData, setComparisonData] = useState<ProductComparisonResponse | null>(null);
  const [isComparing, setIsComparing] = useState(false);
  const [loadingComparison, setLoadingComparison] = useState(false);

  // Saved Products State
  const [savedProductIds, setSavedProductIds] = useState<string[]>([]);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);

  // Modals
  const [detailsModalProduct, setDetailsModalProduct] = useState<RecommendedProduct | null>(null);
  const [expandedExplanationId, setExpandedExplanationId] = useState<string | null>(null);

  // User feedback toast/state: product_id -> "helpful" | "not_relevant"
  const [feedbackState, setFeedbackState] = useState<Record<string, string>>({});

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const activeUser = getCurrentUser();
        const uid = activeUser?.id || "demo_user";
        const data = await generateProductRecommendations(
          queryPersonalizationId || undefined,
          queryIngredientMatchId || undefined,
          undefined,
          uid
        );
        if (isMounted) {
          setSession(data);
          setSavedProductIds(getLocalSavedProductIds());
        }
      } catch (err: any) {
        if (isMounted) {
          setError(err?.message || "Failed to generate product recommendations.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      isMounted = false;
    };
  }, [queryPersonalizationId, queryIngredientMatchId]);

  // Handle Manual Refresh
  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const uid = getCurrentUser()?.id || "demo_user";
      const data = await generateProductRecommendations(
        queryPersonalizationId || undefined,
        queryIngredientMatchId || undefined,
        {
          max_price: selectedBudget || undefined,
          fragrance_free: fragranceFreeOnly,
          cruelty_free: crueltyFreeOnly,
          non_comedogenic: nonComedogenicOnly,
        },
        uid
      );
      setSession(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setRefreshing(false);
    }
  };

  // Toggle Save Product
  const toggleSaveProduct = async (product: Product) => {
    const isSaved = savedProductIds.includes(product.id);
    if (isSaved) {
      await removeSavedProduct(product.id, "demo_user");
      setSavedProductIds((prev) => prev.filter((id) => id !== product.id));
    } else {
      await saveProductToBookmarks(product.id, "demo_user");
      setSavedProductIds((prev) => [...prev, product.id]);
    }
  };

  // Toggle Product Comparison
  const toggleComparison = (productId: string) => {
    setSelectedForComparison((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 3) {
        alert("You can compare up to 3 products at a time.");
        return prev;
      }
      return [...prev, productId];
    });
  };

  // Open Comparison Modal
  const handleOpenComparison = async () => {
    if (selectedForComparison.length < 2) return;
    setLoadingComparison(true);
    setIsComparing(true);
    try {
      const result = await compareProductsApi(selectedForComparison);
      setComparisonData(result);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingComparison(false);
    }
  };

  // Feedback action
  const handleFeedback = async (productId: string, type: "helpful" | "not_relevant") => {
    setFeedbackState((prev) => ({ ...prev, [productId]: type }));
    await submitProductFeedback(productId, type, undefined, "demo_user");
  };

  // Filtered and Sorted Products
  const displayedProducts = useMemo(() => {
    if (!session?.all_products_ranked) return [];

    let list = [...session.all_products_ranked];

    // Category filter
    if (selectedCategory !== "all") {
      list = list.filter((p) => p.category.toLowerCase() === selectedCategory.toLowerCase());
    }

    // Budget filter
    if (selectedBudget !== null) {
      list = list.filter((p) => p.price <= selectedBudget);
    }

    // Attribute filters
    if (fragranceFreeOnly) {
      list = list.filter((p) => p.fragrance_free);
    }
    if (crueltyFreeOnly) {
      list = list.filter((p) => p.cruelty_free);
    }
    if (nonComedogenicOnly) {
      list = list.filter((p) => p.non_comedogenic);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.ingredients.some((ing) => ing.toLowerCase().includes(q)) ||
          p.concerns.some((c) => c.toLowerCase().includes(q))
      );
    }

    // Sorting
    switch (sortBy) {
      case "match":
        list.sort((a, b) => b.match_score - a.match_score);
        break;
      case "price_asc":
        list.sort((a, b) => a.price - b.price);
        break;
      case "price_desc":
        list.sort((a, b) => b.price - a.price);
        break;
      case "rating":
        list.sort((a, b) => b.rating - a.rating);
        break;
      case "reviews":
        list.sort((a, b) => b.review_count - a.review_count);
        break;
    }

    return list;
  }, [
    session,
    selectedCategory,
    selectedBudget,
    fragranceFreeOnly,
    crueltyFreeOnly,
    nonComedogenicOnly,
    searchQuery,
    sortBy,
  ]);

  // Saved products list
  const savedProductsList = useMemo(() => {
    if (!session?.all_products_ranked) return [];
    return session.all_products_ranked.filter((p) => savedProductIds.includes(p.id));
  }, [session, savedProductIds]);

  // Core Routine picks
  const corePicks = session?.routine_core_picks || {};
  const totalCoreRoutineCost = useMemo(() => {
    let cost = 0;
    if (corePicks.am_cleanser) cost += corePicks.am_cleanser.price;
    if (corePicks.am_serum) cost += corePicks.am_serum.price;
    if (corePicks.am_moisturizer) cost += corePicks.am_moisturizer.price;
    if (corePicks.am_sunscreen) cost += corePicks.am_sunscreen.price;
    return cost;
  }, [corePicks]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center space-y-6 animate-pulse">
        <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
          <RefreshCw className="w-8 h-8 animate-spin" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-navy-900">
            Synthesizing Personalized Product Formulations...
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Matching verified skincare ingredients against your sensitivity constraints, prioritized concerns, and skin type.
          </p>
        </div>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-navy-900">Unable to load recommendations</h2>
          <p className="text-sm text-slate-600">{error || "Please try again."}</p>
        </div>
        <Button onClick={handleRefresh} variant="teal">
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      {/* 1. Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-950 via-slate-900 to-teal-950 text-white p-6 sm:p-10 shadow-card">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-bold tracking-wide flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Phase 6 • Product Intelligence Engine
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-slate-200 text-xs font-medium border border-white/10">
                Skin Type: <strong className="text-teal-200 capitalize">{session.skin_type}</strong>
              </span>
              <span className="px-3 py-1 rounded-full bg-white/10 text-slate-200 text-xs font-medium border border-white/10">
                Sensitivity: <strong className="text-teal-200 capitalize">{session.sensitivity}</strong>
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Personalized Skincare Recommendations
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              Curated product formulations ranked specifically against your AI skin analysis, prioritized concerns, and matched active ingredients.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowSavedDrawer(true)}
              className="border-white/20 text-white hover:bg-white/10 flex items-center gap-2"
            >
              <Bookmark className="w-4 h-4 text-amber-300" />
              <span>Saved ({savedProductIds.length})</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
              className="border-white/20 text-white hover:bg-white/10 flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-teal-300" : ""}`} />
              <span>Regenerate</span>
            </Button>
          </div>
        </div>

        {/* Scoring formula pill banner */}
        <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-teal-300">Scoring Formula:</span>
            <span>Ingredients (30%) + Concerns (25%) + Skin Type (15%) + Image Signals (10%) + Compatibility (10%) + Prefs & Quality (10%)</span>
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Strict Non-Diagnostic Cosmetic Guidance</span>
          </div>
        </div>
      </div>

      {/* Conservative Fallback Notice when visual analysis is unavailable */}
      {session.fallback_notice && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">Conservative Recommendation Fallback Active</span>
            <span>{session.fallback_notice}</span>
          </div>
        </div>
      )}

      {/* Image-to-Recommendation Traceability Chain */}
      {session.traceability && (
        <Card className="p-4 bg-white border border-slate-200/90 space-y-2 text-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-bold text-navy-900 uppercase tracking-wider text-[11px]">
              Image-to-Recommendation Traceability
            </span>
            <span className="text-[11px] text-slate-500">
              Evaluated {session.total_products_evaluated} • Eligible {session.total_products_matched} ({session.traceability.filtered_out_count ?? 0} filtered out)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
              Visual Signals:{" "}
              {session.traceability.detected_visual_signals && session.traceability.detected_visual_signals.length > 0
                ? session.traceability.detected_visual_signals
                    .map((s) => `${s.signal.replace(/_/g, " ")} (${Math.round(s.score * 100)}%)`)
                    .join(", ")
                : "None (Preference-only)"}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 font-medium capitalize">
              Skin Type: {session.traceability.detected_skin_type || session.skin_type}
            </span>
            {session.traceability.hard_filters_applied && session.traceability.hard_filters_applied.length > 0 && (
              <>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-medium">
                  Filters: {session.traceability.hard_filters_applied.join(" • ")}
                </span>
              </>
            )}
          </div>
        </Card>
      )}

      {/* 2. Medical Safety Disclaimer Banner */}
      <DisclaimerBanner>
        Product recommendations are tailored cosmetic suggestions based on algorithmically matched ingredients. SkinSense AI does not provide medical diagnoses or prescribe medications. If you have an active inflammatory dermatological condition or severe allergy, consult a board-certified dermatologist. Always patch-test new products for 24-48 hours.
      </DisclaimerBanner>

      {/* 3. Core Daily Routine Snapshot ("The Daily 4-Step Regimen") */}
      <Card className="p-6 bg-gradient-to-br from-teal-50/50 via-white to-sky-50/40 border border-teal-200/80 shadow-soft">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-teal-800 font-bold text-xs uppercase tracking-wider mb-1">
              <Layers className="w-4 h-4" />
              <span>Essential Routine Architecture</span>
            </div>
            <h3 className="text-xl font-bold text-navy-900">
              Your Recommended Daily Regimen
            </h3>
            <p className="text-xs text-slate-500">
              The highest scoring formula selected for each critical step of your daily skincare routine.
            </p>
          </div>

          <div className="bg-white px-4 py-2.5 rounded-2xl border border-teal-100 shadow-xs flex items-center gap-3">
            <div className="text-right">
              <span className="text-[10px] text-slate-500 uppercase font-semibold block">Total Estimated Cost</span>
              <span className="text-lg font-extrabold text-navy-900">₹{totalCoreRoutineCost.toLocaleString("en-IN")}</span>
            </div>
            <Link href="/routine-builder">
              <Button size="sm" variant="teal" className="flex items-center gap-1.5 shadow-sm">
                <span>Customize Routine</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        {/* 4 Steps Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Step 1: Cleanser */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-teal-300 transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md">Step 1 • Cleanse</span>
                <span className="text-slate-400 font-medium">AM / PM</span>
              </div>
              {corePicks.am_cleanser ? (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 uppercase">{corePicks.am_cleanser.brand}</span>
                  <h4 className="font-bold text-navy-900 text-sm line-clamp-1">{corePicks.am_cleanser.name}</h4>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-700 font-bold">{corePicks.am_cleanser.match_score}% Match</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-extrabold text-navy-900">₹{corePicks.am_cleanser.price}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3">No cleanser selected</p>
              )}
            </div>
            {corePicks.am_cleanser && (
              <button
                onClick={() => setDetailsModalProduct(corePicks.am_cleanser!)}
                className="mt-3 text-left text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
              >
                <span>View Details</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Step 2: Serum */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-teal-300 transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md">Step 2 • Treat</span>
                <span className="text-slate-400 font-medium">AM / PM</span>
              </div>
              {corePicks.am_serum ? (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 uppercase">{corePicks.am_serum.brand}</span>
                  <h4 className="font-bold text-navy-900 text-sm line-clamp-1">{corePicks.am_serum.name}</h4>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-700 font-bold">{corePicks.am_serum.match_score}% Match</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-extrabold text-navy-900">₹{corePicks.am_serum.price}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3">No serum selected</p>
              )}
            </div>
            {corePicks.am_serum && (
              <button
                onClick={() => setDetailsModalProduct(corePicks.am_serum!)}
                className="mt-3 text-left text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
              >
                <span>View Details</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Step 3: Moisturizer */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-teal-300 transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md">Step 3 • Hydrate</span>
                <span className="text-slate-400 font-medium">AM / PM</span>
              </div>
              {corePicks.am_moisturizer ? (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 uppercase">{corePicks.am_moisturizer.brand}</span>
                  <h4 className="font-bold text-navy-900 text-sm line-clamp-1">{corePicks.am_moisturizer.name}</h4>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-700 font-bold">{corePicks.am_moisturizer.match_score}% Match</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-extrabold text-navy-900">₹{corePicks.am_moisturizer.price}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3">No moisturizer selected</p>
              )}
            </div>
            {corePicks.am_moisturizer && (
              <button
                onClick={() => setDetailsModalProduct(corePicks.am_moisturizer!)}
                className="mt-3 text-left text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
              >
                <span>View Details</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Step 4: Sunscreen */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-teal-300 transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-md">Step 4 • Protect</span>
                <span className="text-amber-600 font-medium flex items-center gap-1">
                  <Sun className="w-3 h-3" /> AM Only
                </span>
              </div>
              {corePicks.am_sunscreen ? (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 uppercase">{corePicks.am_sunscreen.brand}</span>
                  <h4 className="font-bold text-navy-900 text-sm line-clamp-1">{corePicks.am_sunscreen.name}</h4>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-emerald-700 font-bold">{corePicks.am_sunscreen.match_score}% Match</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-extrabold text-navy-900">₹{corePicks.am_sunscreen.price}</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-3">No sunscreen selected</p>
              )}
            </div>
            {corePicks.am_sunscreen && (
              <button
                onClick={() => setDetailsModalProduct(corePicks.am_sunscreen!)}
                className="mt-3 text-left text-xs text-teal-600 hover:text-teal-700 font-semibold flex items-center gap-1"
              >
                <span>View Details</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </Card>

      {/* 4. Filter, Search, and Sort Bar */}
      <div className="space-y-4">
        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-200">
          {[
            { id: "all", label: "All Products" },
            { id: "cleanser", label: "Cleansers" },
            { id: "serum", label: "Serums & Treatments" },
            { id: "moisturizer", label: "Moisturizers" },
            { id: "sunscreen", label: "Sunscreens (SPF)" },
            { id: "toner", label: "Toners & Mists" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                selectedCategory === cat.id
                  ? "bg-navy-900 text-white shadow-soft"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search, Filter Drawer Toggle, and Sorting */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, brand, active (e.g. Niacinamide, CeraVe)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Filter Toggle Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFiltersDrawer(!showFiltersDrawer)}
              className={`text-xs flex items-center gap-1.5 ${
                selectedBudget !== null || fragranceFreeOnly || crueltyFreeOnly || nonComedogenicOnly
                  ? "border-teal-500 text-teal-700 bg-teal-50"
                  : ""
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {(selectedBudget !== null || fragranceFreeOnly || crueltyFreeOnly || nonComedogenicOnly) && (
                <span className="w-2 h-2 rounded-full bg-teal-600"></span>
              )}
            </Button>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-medium text-slate-700 focus:ring-2 focus:ring-teal-500"
            >
              <option value="match">Sort: Match Score (High to Low)</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Rating: High to Low</option>
              <option value="reviews">Most Reviewed</option>
            </select>
          </div>
        </div>

        {/* Collapsible Filter Panel */}
        {showFiltersDrawer && (
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <span className="text-xs font-bold text-navy-900 uppercase tracking-wide">Refine Recommendations</span>
              <button
                onClick={() => {
                  setSelectedBudget(null);
                  setFragranceFreeOnly(false);
                  setCrueltyFreeOnly(false);
                  setNonComedogenicOnly(false);
                }}
                className="text-xs text-teal-600 hover:text-teal-700 font-semibold"
              >
                Reset All
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Budget INR Presets */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Budget Limit (INR ₹)</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: "All Prices", val: null },
                    { label: "Under ₹500", val: 500 },
                    { label: "Under ₹1,000", val: 1000 },
                    { label: "Under ₹1,500", val: 1500 },
                    { label: "Under ₹2,000", val: 2000 },
                  ].map((preset, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedBudget(preset.val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        selectedBudget === preset.val
                          ? "bg-teal-600 text-white font-bold"
                          : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Formulation Criteria Toggles */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Formulation Attributes</label>
                <div className="flex flex-wrap gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fragranceFreeOnly}
                      onChange={(e) => setFragranceFreeOnly(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                    <span>Fragrance-Free Only</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crueltyFreeOnly}
                      onChange={(e) => setCrueltyFreeOnly(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                    <span>Cruelty-Free Only</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nonComedogenicOnly}
                      onChange={(e) => setNonComedogenicOnly(e.target.checked)}
                      className="rounded text-teal-600 focus:ring-teal-500"
                    />
                    <span>Non-Comedogenic Only</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 5. Products Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong>{displayedProducts.length}</strong> verified formulation{displayedProducts.length === 1 ? "" : "s"}
          </span>
          {selectedForComparison.length > 0 && (
            <span className="text-teal-700 font-semibold">
              {selectedForComparison.length} of 3 selected for comparison
            </span>
          )}
        </div>

        {displayedProducts.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 space-y-3">
            <PackageCheck className="w-12 h-12 text-slate-300 mx-auto" />
            <h4 className="text-base font-bold text-navy-900">No matching products found</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Try relaxing your budget, clearing search filters, or selecting "All Products".
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedCategory("all");
                setSearchQuery("");
                setSelectedBudget(null);
                setFragranceFreeOnly(false);
                setCrueltyFreeOnly(false);
                setNonComedogenicOnly(false);
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedProducts.map((product) => {
              const isSaved = savedProductIds.includes(product.id);
              const isCompared = selectedForComparison.includes(product.id);
              const isExplanationOpen = expandedExplanationId === product.id;
              const feedback = feedbackState[product.id];

              return (
                <Card
                  key={product.id}
                  className={`p-5 flex flex-col justify-between bg-white border transition-all duration-200 hover:shadow-card hover:-translate-y-0.5 ${
                    isCompared
                      ? "border-teal-500 ring-2 ring-teal-500/20"
                      : "border-slate-200/90"
                  }`}
                >
                  <div className="space-y-4">
                    {/* Top Row: Tier Badge & Quick Actions */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                            product.match_tier === "excellent"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : product.match_tier === "strong"
                              ? "bg-teal-100 text-teal-800 border border-teal-200"
                              : product.match_tier === "good"
                              ? "bg-sky-100 text-sky-800 border border-sky-200"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{product.match_score}% Match • {product.match_label}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 pl-1">
                          {product.data_source_type === "verified" ? "✓ Verified Database" : "Demo Catalog"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {/* Bookmark Button */}
                        <button
                          onClick={() => toggleSaveProduct(product)}
                          title={isSaved ? "Remove bookmark" : "Save product"}
                          className={`p-1.5 rounded-lg border transition-all ${
                            isSaved
                              ? "bg-amber-50 border-amber-300 text-amber-600"
                              : "bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600"
                          }`}
                        >
                          {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                        </button>

                        {/* Compare Checkbox */}
                        <button
                          onClick={() => toggleComparison(product.id)}
                          title="Add to product comparison"
                          className={`px-2 py-1 rounded-lg border text-xs font-semibold transition-all flex items-center gap-1 ${
                            isCompared
                              ? "bg-teal-600 text-white border-teal-600"
                              : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <Scale className="w-3 h-3" />
                          <span>{isCompared ? "Added" : "Compare"}</span>
                        </button>
                      </div>
                    </div>

                    {/* Brand & Name */}
                    <div className="space-y-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                        {product.brand}
                      </span>
                      <h4 className="font-extrabold text-navy-900 text-base leading-snug line-clamp-2">
                        {product.name}
                      </h4>
                    </div>

                    {/* Price, Rating, & Reviews */}
                    <div className="flex items-center justify-between text-xs pt-1">
                      <div className="flex items-baseline gap-1">
                        <span className="text-lg font-extrabold text-navy-900">
                          ₹{product.price.toLocaleString("en-IN")}
                        </span>
                        <span className="text-slate-400 text-[10px]">INR</span>
                      </div>

                      <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span className="font-bold text-slate-800">{product.rating}</span>
                        <span className="text-slate-400 text-[10px]">({product.review_count.toLocaleString()})</span>
                      </div>
                    </div>

                    {/* Routine Step & Routine Time Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                        {product.category}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 font-medium flex items-center gap-1">
                        {product.routine_time.includes("AM") && <Sun className="w-2.5 h-2.5" />}
                        {product.routine_time.includes("PM") && <Moon className="w-2.5 h-2.5" />}
                        {product.routine_time.join(" & ")}
                      </span>
                      {product.fragrance_free && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-medium">
                          Fragrance-Free
                        </span>
                      )}
                    </div>

                    {/* Matched Key Actives */}
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Matching Active Ingredients:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {product.key_actives_matched.map((active, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-800 text-[11px] font-semibold border border-teal-200"
                          >
                            {active}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* "Why We Recommended This" Collapsible Factor Drawer */}
                    <div className="pt-2 border-t border-slate-100">
                      <button
                        onClick={() =>
                          setExpandedExplanationId(isExplanationOpen ? null : product.id)
                        }
                        className="w-full flex items-center justify-between text-xs font-bold text-teal-700 hover:text-teal-800 py-1"
                      >
                        <span className="flex items-center gap-1.5">
                          <Info className="w-3.5 h-3.5" />
                          <span>Why We Recommended This</span>
                        </span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform ${
                            isExplanationOpen ? "rotate-90" : ""
                          }`}
                        />
                      </button>

                      {isExplanationOpen && (
                        <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs animate-fadeIn">
                          <p className="text-slate-700 font-medium leading-relaxed">
                            {product.explanation.summary}
                          </p>

                          {/* Factor Breakdown Bars */}
                          <div className="space-y-2 pt-1 border-t border-slate-200/80">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                              Algorithm Score Breakdown
                            </span>

                            <div className="space-y-1.5">
                              <div>
                                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                                  <span>Ingredient Compatibility (35%)</span>
                                  <span className="font-bold">
                                    {Math.round(product.factor_scores.ingredient_match * 100)}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-teal-500 rounded-full"
                                    style={{
                                      width: `${product.factor_scores.ingredient_match * 100}%`,
                                    }}
                                  ></div>
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                                  <span>Concern Relevance (25%)</span>
                                  <span className="font-bold">
                                    {Math.round(product.factor_scores.concern_match * 100)}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-sky-500 rounded-full"
                                    style={{
                                      width: `${product.factor_scores.concern_match * 100}%`,
                                    }}
                                  ></div>
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                                  <span>Skin Type Suitability (15%)</span>
                                  <span className="font-bold">
                                    {Math.round(product.factor_scores.skin_type_match * 100)}%
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-indigo-500 rounded-full"
                                    style={{
                                      width: `${product.factor_scores.skin_type_match * 100}%`,
                                    }}
                                  ></div>
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                                  <span>Compatibility Match (10%)</span>
                                  <span className="font-bold">
                                    {Math.round(
                                      (product.factor_scores.ingredient_compatibility ??
                                        product.factor_scores.sensitivity_match ??
                                        0.8) * 100
                                    )}
                                    %
                                  </span>
                                </div>
                                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-500 rounded-full"
                                    style={{
                                      width: `${
                                        (product.factor_scores.ingredient_compatibility ??
                                          product.factor_scores.sensitivity_match ??
                                          0.8) * 100
                                      }%`,
                                    }}
                                  ></div>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Qualitative bullets */}
                          <ul className="space-y-1 pt-1 text-slate-600 text-[11px]">
                            {product.explanation.bullets.map((b, bi) => (
                              <li key={bi} className="flex items-start gap-1.5">
                                <Check className="w-3 h-3 text-teal-600 shrink-0 mt-0.5" />
                                <span>{b}</span>
                              </li>
                            ))}
                          </ul>

                          {product.explanation.caution_note && (
                            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                              <span>{product.explanation.caution_note}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Action Footer */}
                  <div className="mt-5 pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        variant="teal"
                        size="sm"
                        className="flex-1 text-xs font-semibold py-2"
                        onClick={() => setDetailsModalProduct(product)}
                      >
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        <span>View Details</span>
                      </Button>

                      {/* User Feedback */}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleFeedback(product.id, "helpful")}
                          title="This recommendation is helpful"
                          className={`p-2 rounded-lg border transition-all ${
                            feedback === "helpful"
                              ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                              : "bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600"
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleFeedback(product.id, "not_relevant")}
                          title="Not relevant for my skin"
                          className={`p-2 rounded-lg border transition-all ${
                            feedback === "not_relevant"
                              ? "bg-rose-50 border-rose-300 text-rose-700"
                              : "bg-slate-50 border-slate-200 text-slate-400 hover:text-slate-600"
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* 6. Sticky Product Comparison Bar (Appears when 1+ products selected) */}
      {selectedForComparison.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-navy-950 text-white px-6 py-3.5 rounded-2xl shadow-2xl border border-teal-500/40 flex items-center gap-4 animate-slideUp">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-teal-400" />
            <span className="text-xs font-bold">
              Comparing {selectedForComparison.length} of 3 products
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="teal"
              disabled={selectedForComparison.length < 2 || loadingComparison}
              onClick={handleOpenComparison}
              className="text-xs font-bold"
            >
              {loadingComparison ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                `Compare Now (${selectedForComparison.length})`
              )}
            </Button>

            <button
              onClick={() => setSelectedForComparison([])}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 7. Product Comparison Modal */}
      {isComparing && comparisonData && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Scale className="w-6 h-6 text-teal-400" />
                <h3 className="text-lg font-bold">Side-by-Side Product Comparison</h3>
              </div>
              <button
                onClick={() => setIsComparing(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Product Cards Row */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {comparisonData.products.map((prod) => (
                  <div key={prod.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <span className="text-[10px] font-bold text-teal-700 uppercase">{prod.brand}</span>
                    <h5 className="font-extrabold text-navy-900 text-xs line-clamp-2">{prod.name}</h5>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="font-bold text-navy-900">₹{prod.price}</span>
                      <span className="text-slate-500 font-medium">★ {prod.rating}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Shared Ingredients Highlight */}
              {comparisonData.shared_ingredients.length > 0 && (
                <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 space-y-1.5">
                  <span className="text-xs font-bold text-teal-900 block">
                    Shared Ingredients in Common ({comparisonData.shared_ingredients.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {comparisonData.shared_ingredients.map((ing, i) => (
                      <span key={i} className="px-2.5 py-0.5 rounded-full bg-white text-teal-800 text-xs font-semibold border border-teal-200">
                        {ing}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Comparison Matrix Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <tbody>
                    <tr className="border-b border-slate-100 bg-slate-50 font-bold text-slate-700">
                      <td className="p-3 w-1/4">Attribute</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3 font-extrabold text-navy-900">
                          {p.brand}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="p-3 font-semibold text-slate-500">Category</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3">{p.category}</td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="p-3 font-semibold text-slate-500">Price (INR)</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3 font-bold text-navy-900">₹{p.price}</td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="p-3 font-semibold text-slate-500">Rating & Reviews</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3">★ {p.rating} ({p.review_count.toLocaleString()})</td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="p-3 font-semibold text-slate-500">Fragrance-Free</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3">
                          {p.fragrance_free ? (
                            <span className="text-emerald-700 font-semibold">✓ Yes</span>
                          ) : (
                            <span className="text-slate-400">No</span>
                          )}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="p-3 font-semibold text-slate-500">Cruelty-Free</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3">
                          {p.cruelty_free ? (
                            <span className="text-emerald-700 font-semibold">✓ Yes</span>
                          ) : (
                            <span className="text-slate-400">No</span>
                          )}
                        </td>
                      ))}
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="p-3 font-semibold text-slate-500">Non-Comedogenic</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3">
                          {p.non_comedogenic ? (
                            <span className="text-emerald-700 font-semibold">✓ Yes</span>
                          ) : (
                            <span className="text-slate-400">No</span>
                          )}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-slate-500">Key Ingredients</td>
                      {comparisonData.products.map((p) => (
                        <td key={p.id} className="p-3">
                          <p className="text-[11px] text-slate-600 line-clamp-3">
                            {p.ingredients.join(", ")}
                          </p>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-slate-400 italic text-center">
                {comparisonData.disclaimer}
              </p>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setIsComparing(false)}>
                Close Comparison
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Product Details Modal */}
      {detailsModalProduct && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-6 bg-navy-900 text-white flex items-start justify-between">
              <div className="space-y-1">
                <span className="text-xs font-bold text-teal-400 uppercase tracking-wider">
                  {detailsModalProduct.brand} • {detailsModalProduct.category}
                </span>
                <h3 className="text-xl font-extrabold">{detailsModalProduct.name}</h3>
              </div>
              <button
                onClick={() => setDetailsModalProduct(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Header metrics */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Match Score</span>
                  <span className="text-xl font-black text-emerald-700">
                    {detailsModalProduct.match_score}%
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Price</span>
                  <span className="text-xl font-extrabold text-navy-900">
                    ₹{detailsModalProduct.price}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Rating</span>
                  <span className="text-xl font-bold text-amber-600 flex items-center gap-1">
                    ★ {detailsModalProduct.rating}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase font-bold">Routine Time</span>
                  <span className="text-sm font-bold text-navy-900">
                    {detailsModalProduct.routine_time.join(" & ")}
                  </span>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <h5 className="font-bold text-navy-900 text-sm">Formulation Overview</h5>
                <p className="text-slate-600 leading-relaxed">{detailsModalProduct.description}</p>
              </div>

              {/* Why Selected Breakdown */}
              <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 space-y-2">
                <h5 className="font-bold text-teal-900 text-xs uppercase tracking-wide">
                  Why SkinSense AI Matched This Formula
                </h5>
                <p className="text-teal-950 font-medium leading-relaxed">
                  {detailsModalProduct.explanation.summary}
                </p>
                <ul className="space-y-1 pt-1 text-teal-900">
                  {detailsModalProduct.explanation.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check className="w-3 h-3 text-teal-600 mt-0.5 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Complete INCI Ingredients */}
              <div className="space-y-2">
                <h5 className="font-bold text-navy-900 text-sm">Full INCI Ingredients</h5>
                <div className="flex flex-wrap gap-1.5">
                  {detailsModalProduct.ingredients.map((ing, i) => {
                    const isMatched = detailsModalProduct.key_actives_matched.includes(ing);
                    return (
                      <span
                        key={i}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          isMatched
                            ? "bg-teal-100 border-teal-300 text-teal-900 font-bold"
                            : "bg-slate-50 border-slate-200 text-slate-600"
                        }`}
                      >
                        {isMatched ? `★ ${ing}` : ing}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Clinical Guidelines Notice */}
              <div className="p-3 rounded-xl bg-slate-100 text-slate-500 text-[11px] leading-relaxed">
                <strong>Safety Guidance:</strong> Apply a dime-sized amount to the inner forearm or behind the ear for 24 hours prior to regular use. If irritation, burning, or redness develops, discontinue use immediately.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => toggleSaveProduct(detailsModalProduct)}
              >
                {savedProductIds.includes(detailsModalProduct.id) ? "Saved in Bookmarks" : "Save Product"}
              </Button>
              <Button variant="teal" size="sm" onClick={() => setDetailsModalProduct(null)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Saved Products Drawer / Modal */}
      {showSavedDrawer && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg max-h-[85vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bookmark className="w-5 h-5 text-amber-300" />
                <h3 className="text-lg font-bold">Saved Skincare Products</h3>
              </div>
              <button
                onClick={() => setShowSavedDrawer(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {savedProductsList.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <Bookmark className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-navy-900">No saved products yet</p>
                  <p className="text-xs text-slate-500">
                    Click the bookmark icon on any product card to save it here for later.
                  </p>
                </div>
              ) : (
                savedProductsList.map((prod) => (
                  <div
                    key={prod.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-[10px] font-bold text-teal-700 uppercase">{prod.brand}</span>
                      <h5 className="font-bold text-navy-900 text-xs">{prod.name}</h5>
                      <span className="text-xs font-extrabold text-navy-900 block mt-0.5">₹{prod.price}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs py-1"
                        onClick={() => {
                          setShowSavedDrawer(false);
                          setDetailsModalProduct(prod);
                        }}
                      >
                        View
                      </Button>
                      <button
                        onClick={() => toggleSaveProduct(prod)}
                        className="text-rose-500 hover:text-rose-700 text-xs font-semibold px-2 py-1"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setShowSavedDrawer(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 10. Final Call to Action Handshake to Phase 7 */}
      <div className="pt-8 pb-12 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link href="/recommendations/ingredients">
          <Button variant="outline" size="md" className="flex items-center gap-2">
            <span>← Review Matched Ingredients (Phase 5)</span>
          </Button>
        </Link>

        <Link href="/routine-builder">
          <Button
            variant="teal"
            size="lg"
            className="w-full sm:w-auto shadow-lg hover:shadow-xl transition-all flex items-center gap-2 font-bold px-8 py-3.5"
          >
            <span>Build My Personalized Routine →</span>
          </Button>
        </Link>
      </div>
    </div>
  );
}
