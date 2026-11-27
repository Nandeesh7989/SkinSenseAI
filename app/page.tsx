import React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import {
  Sparkles,
  Camera,
  ShieldCheck,
  FlaskConical,
  ArrowRight,
  CheckCircle2,
  Layers,
  Cpu,
  Database,
  Activity,
  HeartHandshake,
  Workflow,
  HelpCircle,
} from "lucide-react";

export default function LandingPage() {
  return (
    <div className="w-full space-y-24 pb-16">
      {/* ---------------------------------------------------- */}
      {/* HERO SECTION                                         */}
      {/* ---------------------------------------------------- */}
      <section className="relative pt-12 sm:pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto overflow-hidden">
        {/* Soft background glow accents */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-96 bg-gradient-to-tr from-teal-100/40 via-cyan-50/30 to-lavender-100/30 blur-3xl -z-10 pointer-events-none rounded-full" />

        <div className="text-center space-y-6 max-w-3xl mx-auto">
          {/* Badge Tagline */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white border border-teal-200/80 shadow-soft">
            <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
              SkinSense AI • Phase 1 Clinical Architecture
            </span>
          </div>

          {/* Strong Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-navy-950 leading-[1.12]">
            Intelligent Personalized Skincare Analysis &amp; Recommendation Platform
          </h1>

          {/* Short Explanation */}
          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
            SkinSense AI bridges dermatological clinical science with computer vision and machine learning. Build your verified profile baseline, analyze skin sensitivity, and prepare for precision ingredient matching.
          </p>

          {/* CTAs */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link href="/register" className="w-full sm:w-auto">
              <Button
                variant="teal"
                size="lg"
                className="w-full sm:w-auto shadow-md"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Get Started
              </Button>
            </Link>
            <a href="#how-it-works" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full sm:w-auto">
                How It Works
              </Button>
            </a>
          </div>

          {/* Mandatory Clinical Disclaimer */}
          <div className="pt-4 max-w-xl mx-auto">
            <DisclaimerBanner variant="inline" />
          </div>
        </div>

        {/* Modern Skincare + AI Visual Interactive Preview Card */}
        <div className="mt-12 max-w-4xl mx-auto rounded-3xl border border-slate-200/80 bg-white/95 p-4 sm:p-6 shadow-card backdrop-blur-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Visual Box 1: Profile Mapping */}
            <div className="p-5 rounded-2xl bg-navy-900 text-white space-y-3 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-teal-400 font-bold">
                  Phase 1 System
                </span>
                <span className="w-2 h-2 rounded-full bg-teal-400" />
              </div>
              <h4 className="text-sm font-bold">Clinical Onboarding &amp; Profile</h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Multi-axial questionnaire quantifying skin type, barrier sensitivity, and active concerns into Supabase/PostgreSQL.
              </p>
              <div className="pt-2 flex flex-wrap gap-1">
                <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded text-teal-200">
                  Combination
                </span>
                <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded text-teal-200">
                  Low Sensitivity
                </span>
                <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded text-teal-200">
                  Acne / PIH
                </span>
              </div>
            </div>

            {/* Visual Box 2: Computer Vision Preview */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-navy-900 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Phase 2 Pipeline
                </span>
                <Camera className="w-4 h-4 text-teal-600" />
              </div>
              <h4 className="text-sm font-bold">Derm-Image Computer Vision</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                OpenCV pre-processing and deep CNN neural transfer models for localized facial zone diagnostic mapping.
              </p>
              <div className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md inline-block">
                Scheduled for Phase 2 Integration
              </div>
            </div>

            {/* Visual Box 3: Ingredient Matcher */}
            <div className="p-5 rounded-2xl bg-teal-50/60 border border-teal-200 text-navy-900 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-teal-700 font-bold">
                  Phase 7 &amp; 8 Engine
                </span>
                <FlaskConical className="w-4 h-4 text-teal-600" />
              </div>
              <h4 className="text-sm font-bold">Ingredient-Aware Matching</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Cross-checking chemical formulations against comedogenic indices, allergens, and synergistic concentrations.
              </p>
              <div className="text-[10px] font-semibold text-teal-800 bg-teal-100/70 border border-teal-300 px-2.5 py-1 rounded-md inline-block">
                Formulation Intelligence Matrix
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- */}
      {/* 3 CORE FEATURE CARDS (Required by Section 1)         */}
      {/* ---------------------------------------------------- */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <Badge variant="teal">Intelligent Capabilities</Badge>
          <h2 className="text-3xl font-extrabold text-navy-950 tracking-tight">
            Designed for Real Clinical Dermatology
          </h2>
          <p className="text-sm text-slate-500">
            Engineered with strict healthcare-grade data structures, avoiding fake marketing algorithms.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1 */}
          <Card className="p-8 space-y-4 hover:shadow-card transition-all flex flex-col justify-between group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-600 group-hover:scale-105 transition-transform">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-navy-900">1. AI Skin Analysis</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                “Analyze your skin using computer vision and AI.”
              </p>
              <p className="text-xs text-slate-400 leading-relaxed pt-2">
                Extracts epidermal texture patterns, sebum concentrations, pore distributions, and hyperpigmentation hotspots across 7 distinct facial zones.
              </p>
            </div>
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-teal-700 font-semibold">
              <span>CNN / Transfer Learning</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Card>

          {/* Card 2 */}
          <Card className="p-8 space-y-4 hover:shadow-card transition-all flex flex-col justify-between group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-navy-50 border border-navy-100 flex items-center justify-center text-navy-800 group-hover:scale-105 transition-transform">
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-navy-900">2. Personalized Recommendations</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                “Get skincare guidance based on your skin profile and concerns.”
              </p>
              <p className="text-xs text-slate-400 leading-relaxed pt-2">
                Curates actionable morning and evening routines calibrated to your barrier resilience, lifestyle pace, and prioritized clinical targets.
              </p>
            </div>
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-navy-800 font-semibold">
              <span>Personalization Engine</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Card>

          {/* Card 3 */}
          <Card className="p-8 space-y-4 hover:shadow-card transition-all flex flex-col justify-between group">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-mint-50 border border-mint-100 flex items-center justify-center text-mint-700 group-hover:scale-105 transition-transform">
                <FlaskConical className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-navy-900">3. Ingredient-Aware Matching</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                “Discover products and ingredients matched to your individual needs.”
              </p>
              <p className="text-xs text-slate-400 leading-relaxed pt-2">
                Automated INCI ingredient inspection eliminates harmful fragrance, comedogenic lipids, and clashing acids while spotlighting proven clinical actives.
              </p>
            </div>
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-mint-800 font-semibold">
              <span>Formulation Safety Matrix</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Card>
        </div>
      </section>

      {/* ---------------------------------------------------- */}
      {/* HOW IT WORKS SECTION                                 */}
      {/* ---------------------------------------------------- */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center space-y-2 max-w-2xl mx-auto">
          <Badge variant="navy">System Walkthrough</Badge>
          <h2 className="text-3xl font-extrabold text-navy-950 tracking-tight">
            The Phase 1 User Journey
          </h2>
          <p className="text-sm text-slate-500">
            A frictionless clinical flow from initial landing to persistent dashboard intelligence.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Step 1 */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-soft space-y-2">
            <span className="w-7 h-7 rounded-lg bg-teal-600 text-white font-bold text-xs flex items-center justify-center">
              1
            </span>
            <h4 className="font-bold text-sm text-navy-900">Register &amp; Authenticate</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Create a secure account with live validation, password strength rating, and Supabase Auth session management.
            </p>
          </div>

          {/* Step 2 */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-soft space-y-2">
            <span className="w-7 h-7 rounded-lg bg-teal-600 text-white font-bold text-xs flex items-center justify-center">
              2
            </span>
            <h4 className="font-bold text-sm text-navy-900">Basic Demographics</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Calibrate age range and biological baseline parameters that affect cellular turnover and skin thickness.
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-soft space-y-2">
            <span className="w-7 h-7 rounded-lg bg-teal-600 text-white font-bold text-xs flex items-center justify-center">
              3
            </span>
            <h4 className="font-bold text-sm text-navy-900">Clinical Questionnaire</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              5-step assessment covering Skin Type, Target Concerns, Barrier Sensitivity, Current Routine, and Preferences.
            </p>
          </div>

          {/* Step 4 */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-soft space-y-2">
            <span className="w-7 h-7 rounded-lg bg-teal-600 text-white font-bold text-xs flex items-center justify-center">
              4
            </span>
            <h4 className="font-bold text-sm text-navy-900">Profile Summary &amp; Dashboard</h4>
            <p className="text-xs text-slate-500 leading-relaxed">
              Review your unified skin profile and enter the clinical dashboard with full Phase 2 integration readiness.
            </p>
          </div>
        </div>

        <div className="text-center pt-4">
          <Link href="/register">
            <Button variant="teal" size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Start Your Assessment Now
            </Button>
          </Link>
        </div>
      </section>

      {/* ---------------------------------------------------- */}
      {/* FUTURE-PHASE COMPATIBILITY ROADMAP (Section 12)     */}
      {/* ---------------------------------------------------- */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="p-8 sm:p-10 rounded-3xl bg-navy-950 text-white space-y-6">
          <div className="space-y-2 max-w-2xl">
            <Badge variant="cyan" size="sm">
              Engineering Architecture
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              11-Phase Production Pipeline Compatibility
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Phase 1 establishes clean data contracts and PostgreSQL schemas to seamlessly plug into future computer vision and inference pipelines without code refactoring.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-teal-500/20 border border-teal-500/40 text-teal-200">
              <span className="font-bold block text-[10px] text-teal-400">PHASE 1 (ACTIVE)</span>
              <span className="font-semibold text-white">User Onboarding</span>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-slate-300">
              <span className="font-bold block text-[10px] text-slate-400">PHASE 2</span>
              <span>Skin Image Upload</span>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-slate-300">
              <span className="font-bold block text-[10px] text-slate-400">PHASE 3</span>
              <span>OpenCV Preprocess</span>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-slate-300">
              <span className="font-bold block text-[10px] text-slate-400">PHASE 4</span>
              <span>CNN Skin Analysis</span>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-slate-300">
              <span className="font-bold block text-[10px] text-slate-400">PHASE 5</span>
              <span>Concern Detect</span>
            </div>
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-slate-300">
              <span className="font-bold block text-[10px] text-slate-400">PHASES 6–11</span>
              <span>Formula Matching</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
