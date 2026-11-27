"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  SkinDigitalTwin,
  SkinTwinAttributeEvidence,
  TwinTimelineResponse,
  ConflictingSignal,
} from "@/types/twin";
import {
  getSkinDigitalTwin,
  refreshSkinDigitalTwin,
  getSkinJourneyTimeline,
  getAttributeEvidence,
} from "@/lib/api/twin-service";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  Sparkles,
  RefreshCw,
  HelpCircle,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
  Activity,
  ShieldCheck,
  TrendingUp,
  Cpu,
  Info,
  Sliders,
  Clock,
  ArrowRight,
  X,
  Droplets,
  Eye,
  Camera,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const SkinTwinDashboard: React.FC = () => {
  const [twin, setTwin] = useState<SkinDigitalTwin | null>(null);
  const [timeline, setTimeline] = useState<TwinTimelineResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Evidence Modal state
  const [selectedAttribute, setSelectedAttribute] = useState<string | null>(null);
  const [attributeEvidence, setAttributeEvidence] = useState<SkinTwinAttributeEvidence[]>([]);
  const [evidenceLoading, setEvidenceLoading] = useState<boolean>(false);

  // Quality Modal state
  const [showQualityModal, setShowQualityModal] = useState<boolean>(false);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [twinData, timelineData] = await Promise.all([
          getSkinDigitalTwin(),
          getSkinJourneyTimeline(),
        ]);
        setTwin(twinData);
        setTimeline(timelineData);
      } catch (err) {
        console.error("Failed to load skin digital twin:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const updated = await refreshSkinDigitalTwin();
      const updatedTimeline = await getSkinJourneyTimeline();
      setTwin(updated);
      setTimeline(updatedTimeline);
    } catch (err) {
      console.error("Refresh failed:", err);
    } finally {
      setRefreshing(false);
    }
  };

  const openEvidenceModal = async (attributeName: string) => {
    setSelectedAttribute(attributeName);
    setEvidenceLoading(true);
    try {
      const items = await getAttributeEvidence(attributeName);
      setAttributeEvidence(items);
    } catch (err) {
      console.error("Failed to fetch evidence:", err);
    } finally {
      setEvidenceLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <div className="w-10 h-10 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          Synthesizing Skin Digital Twin...
        </p>
      </div>
    );
  }

  if (!twin) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-sm text-slate-500">Skin Intelligence Profile could not be loaded.</p>
        <Button variant="teal" onClick={handleRefresh}>
          Retry
        </Button>
      </div>
    );
  }

  const curr = twin.current_state;
  const completeness = twin.data_completeness_score;

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* 1. HERO HEADER */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-slate-900 to-indigo-950 p-6 sm:p-8 text-white shadow-xl border border-indigo-500/20">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-bold uppercase tracking-wider">
              <Cpu className="w-3.5 h-3.5 text-teal-400" />
              <span>Phase 11 Active • Personal Skin Digital Twin</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Your Personal Skin Intelligence Profile
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Continuously aggregated, explainable representation of your dermatological state, combining your onboarding questionnaire, OpenCV image scans, CNN vision signals, routine adherence, and adaptive optimizations.
            </p>
          </div>

          {/* Completeness Meter & Refresh CTA */}
          <div className="flex flex-row sm:flex-col sm:items-end justify-between items-center gap-4 bg-white/5 p-4 rounded-2xl border border-white/10 backdrop-blur-sm">
            <div className="text-left sm:text-right">
              <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400 block">
                Data Completeness
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="text-3xl font-extrabold text-teal-300">
                  {completeness}%
                </span>
                <span className="text-xs text-slate-400">Available</span>
              </div>
              <span className="text-[10px] font-semibold text-mint-400 flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3 text-mint-400" />
                <span>Confidence: {twin.overall_confidence.toUpperCase()}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowQualityModal(true)}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <Activity className="w-3.5 h-3.5 text-teal-400" />
                <span>Quality Score</span>
              </button>

              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="px-3 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-navy-950 font-bold text-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
                <span>{refreshing ? "Updating..." : "Recalculate"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. CONFLICTING SIGNALS BANNER (If Any Detected) */}
      {twin.conflicting_signals && twin.conflicting_signals.length > 0 && (
        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-950 space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Conflicting Dermatological Signals Detected ({twin.conflicting_signals.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {twin.conflicting_signals.map((conf) => (
              <div
                key={conf.id}
                className="p-3.5 rounded-xl bg-white/80 border border-amber-200/80 space-y-2 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-navy-900">{conf.title}</span>
                  <Badge variant="amber" size="sm">
                    {conf.severity.toUpperCase()}
                  </Badge>
                </div>
                <p className="text-slate-600 leading-relaxed">{conf.description}</p>
                <div className="grid grid-cols-2 gap-2 p-2 rounded-lg bg-amber-50/60 text-[11px] text-slate-700">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Signal A</span>
                    <span className="font-semibold text-navy-900">{conf.signal_a.value}</span>
                    <p className="text-[9px] text-slate-500 truncate">{conf.signal_a.source}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Signal B</span>
                    <span className="font-semibold text-navy-900">{conf.signal_b.value}</span>
                    <p className="text-[9px] text-slate-500 truncate">{conf.signal_b.source}</p>
                  </div>
                </div>
                <p className="text-[11px] text-amber-800 font-medium">
                  <strong>Recommendation:</strong> {conf.recommendation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. CURRENT SKIN INTELLIGENCE STATE CARDS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-teal-600" />
            <span>Current Skin Intelligence State</span>
          </h2>
          <span className="text-xs text-slate-500">Versioned & Provenanced</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Skin Type */}
          <Card className="p-5 space-y-3 hover:shadow-card transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Skin Classification
                </span>
                <Badge variant="teal" size="sm">
                  {curr.skin_type?.source_type || "USER_REPORTED"}
                </Badge>
              </div>
              <h3 className="text-lg font-bold text-navy-900">
                {curr.skin_type?.value || "Combination"} Skin
              </h3>
              <p className="text-xs text-slate-500">
                Baseline moisture & sebum physiological profile.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[10px] text-slate-400 capitalize">
                Confidence: {curr.skin_type?.confidence || "High"}
              </span>
              <button
                onClick={() => openEvidenceModal("skin_type")}
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
              >
                <span>Why?</span>
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
          </Card>

          {/* Card 2: Sensitivity */}
          <Card className="p-5 space-y-3 hover:shadow-card transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Cutaneous Barrier
                </span>
                <Badge variant="navy" size="sm">
                  {curr.sensitivity?.source_type || "USER_REPORTED"}
                </Badge>
              </div>
              <h3 className="text-lg font-bold text-navy-900">
                {curr.sensitivity?.value || "Medium"} Sensitivity
              </h3>
              <p className="text-xs text-slate-500">
                Reactivity threshold guides formulation potency.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[10px] text-slate-400 capitalize">
                Confidence: {curr.sensitivity?.confidence || "High"}
              </span>
              <button
                onClick={() => openEvidenceModal("sensitivity")}
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1"
              >
                <span>Why?</span>
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
          </Card>

          {/* Card 3: Active Routine */}
          <Card className="p-5 space-y-3 hover:shadow-card transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Regimen Architecture
                </span>
                <Badge variant="mint" size="sm">
                  Version {curr.current_routine?.version_number || 1}
                </Badge>
              </div>
              <h3 className="text-lg font-bold text-navy-900 capitalize">
                {curr.current_routine?.routine_type || "Balanced"} Regimen
              </h3>
              <p className="text-xs text-slate-500">
                {curr.current_routine?.am_steps_count || 4} AM • {curr.current_routine?.pm_steps_count || 3} PM Steps
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                Cost: {curr.current_routine?.estimated_cost || "₹2,499"}
              </span>
              <Link href="/dashboard/routine" className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1">
                <span>View Regimen</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          {/* Card 4: Adherence & Consistency */}
          <Card className="p-5 space-y-3 hover:shadow-card transition-all flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Habit Consistency
                </span>
                <Badge variant="teal" size="sm">
                  {curr.routine_adherence?.streak || 0}-Day Streak
                </Badge>
              </div>
              <h3 className="text-lg font-bold text-navy-900">
                {curr.routine_adherence?.overall_percentage || 80}% Completion
              </h3>
              <p className="text-xs text-slate-500">
                AM: {curr.routine_adherence?.am_percentage || 80}% • PM: {curr.routine_adherence?.pm_percentage || 70}%
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                {curr.routine_adherence?.logs_count || 0} Step Logs
              </span>
              <Link href="/dashboard/progress" className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1">
                <span>Progress Hub</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>
        </div>
      </div>

      {/* 4. AI VISION SIGNALS & PRIORITIZED GOALS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: AI Vision Signals Panel */}
        <Card className="lg:col-span-2 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
                <Camera className="w-4 h-4 text-teal-600" />
                <span>AI Visual Analysis Characteristics</span>
              </h3>
              <p className="text-xs text-slate-500">
                Inference extracted from OpenCV preprocessed facial skin scans.
              </p>
            </div>
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 self-start sm:self-auto">
              EfficientNet Vision Engine
            </span>
          </div>

          {curr.current_ai_signals && curr.current_ai_signals.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {curr.current_ai_signals.map((sig) => {
                const pct = Math.round(sig.signal_score * 100);
                return (
                  <div
                    key={sig.concern}
                    className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-2 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-navy-900">{sig.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold text-teal-700">
                          {pct}%
                        </span>
                        <button
                          onClick={() => openEvidenceModal(`ai_signal_${sig.concern}`)}
                          title="View Evidence Provenance"
                          className="text-slate-400 hover:text-teal-600 transition-colors"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={cn(
                          "h-1.5 rounded-full transition-all duration-500",
                          pct < 30 ? "bg-teal-500" : pct < 60 ? "bg-indigo-500" : "bg-amber-500"
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Confidence: {sig.confidence_label}</span>
                      <span className="capitalize">{sig.freshness}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 space-y-3">
              <p className="text-xs text-slate-500">No AI skin image analysis completed yet.</p>
              <Link href="/skin-analysis">
                <Button variant="teal" size="sm">
                  Upload & Analyze Skin Scan
                </Button>
              </Link>
            </div>
          )}
        </Card>

        {/* Right: Skincare Goals & Active Actives */}
        <div className="space-y-6">
          {/* Skincare Goals */}
          <Card className="p-6 space-y-4">
            <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>Personalized Skincare Goals</span>
            </h3>
            <div className="space-y-2.5">
              {curr.skincare_goals && curr.skincare_goals.length > 0 ? (
                curr.skincare_goals.map((g, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <p className="text-xs text-navy-900 leading-snug font-medium">
                      {g.goal || g}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">Goals being formulated from clinical evaluation.</p>
              )}
            </div>
          </Card>

          {/* Active Ingredients In Regimen */}
          <Card className="p-6 space-y-4">
            <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
              <Droplets className="w-4 h-4 text-teal-600" />
              <span>Active Formulations in Regimen</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {curr.active_ingredients && curr.active_ingredients.length > 0 ? (
                curr.active_ingredients.map((ing, idx) => (
                  <span
                    key={idx}
                    className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold"
                  >
                    {ing.ingredient_name}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">No active ingredients logged in routine.</span>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* 5. SKIN JOURNEY VISUAL TIMELINE */}
      <Card className="p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-lg font-bold text-navy-900 flex items-center gap-2">
              <Clock className="w-5 h-5 text-teal-600" />
              <span>Skin Journey Timeline</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chronological log of your onboarding, scans, routine version iterations, and optimizations.
            </p>
          </div>
          <span className="text-xs font-bold text-slate-400">
            {timeline?.events.length || 0} Key Milestones
          </span>
        </div>

        <div className="relative pl-6 space-y-6 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {timeline && timeline.events.length > 0 ? (
            timeline.events.map((evt) => (
              <div key={evt.id} className="relative group">
                {/* Timeline Dot */}
                <div className="absolute -left-6 mt-1 w-3.5 h-3.5 rounded-full bg-teal-600 border-2 border-white shadow-xs group-hover:scale-125 transition-transform" />
                <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5 hover:bg-white hover:shadow-card transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-navy-900">{evt.title}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(evt.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{evt.description}</p>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-slate-500">No timeline milestones recorded yet.</p>
          )}
        </div>
      </Card>

      {/* 6. EVIDENCE PROVENANCE MODAL ("Why does SkinSense think this?") */}
      {selectedAttribute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200 animate-slideUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-navy-900">
                    Why does SkinSense think this?
                  </h4>
                  <p className="text-[11px] text-slate-400 capitalize">
                    Attribute: {selectedAttribute.replace(/_/g, " ")}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedAttribute(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {evidenceLoading ? (
              <div className="py-8 flex flex-col items-center justify-center space-y-2">
                <div className="w-6 h-6 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs text-slate-400">Tracing provenance...</span>
              </div>
            ) : attributeEvidence.length > 0 ? (
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                {attributeEvidence.map((evi) => (
                  <div
                    key={evi.id}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-navy-900">
                        {evi.attribute_value}
                      </span>
                      <Badge variant="teal" size="sm">
                        {evi.source_type}
                      </Badge>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {evi.evidence_description}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200/60">
                      <span>Source ID: {evi.source_id.slice(0, 16)}</span>
                      <span>Confidence: {evi.confidence.toUpperCase()}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">
                No formal evidence provenance logged for this attribute yet.
              </p>
            )}

            <div className="pt-2 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setSelectedAttribute(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 7. DATA QUALITY & COMPLETENESS MODAL */}
      {showQualityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-200 animate-slideUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-navy-900">
                    Data Completeness & Confidence Breakdown
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Platform information availability score: {completeness}%
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowQualityModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {twin.data_quality?.summary}
            </p>

            <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
              {twin.data_quality?.categories &&
                twin.data_quality.categories.map((cat, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-navy-900">{cat.category}</span>
                      <span className="font-mono font-semibold text-teal-700">
                        {cat.achieved_pct} / {cat.weight_pct}%
                      </span>
                    </div>
                    <p className="text-slate-500 text-[11px]">{cat.details}</p>
                  </div>
                ))}
            </div>

            <div className="pt-2 flex justify-end">
              <Button variant="teal" size="sm" onClick={() => setShowQualityModal(false)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Non-Medical Clinical Disclaimer */}
      <DisclaimerBanner variant="inline" />
    </div>
  );
};
