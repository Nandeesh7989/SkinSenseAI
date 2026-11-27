"use client";

import React from "react";
import { Preferences, RoutineStylePreference, PrimaryGoal } from "@/types/profile";
import { cn } from "@/lib/utils";
import { Sparkles, Heart, Leaf, Shield, Zap, Target } from "lucide-react";

interface StepPreferencesProps {
  preferences: Preferences;
  onChange: (updated: Partial<Preferences>) => void;
  error?: string;
}

export const StepPreferences: React.FC<StepPreferencesProps> = ({
  preferences,
  onChange,
  error,
}) => {
  const routineStyles: Array<{
    id: RoutineStylePreference;
    title: string;
    stepsCount: string;
    description: string;
  }> = [
    {
      id: "minimalist",
      title: "Minimalist Routine",
      stepsCount: "2 – 3 steps",
      description: "Fast, essentialist approach. Cleanser, moisturizer, and daytime sunscreen.",
    },
    {
      id: "balanced",
      title: "Balanced Routine",
      stepsCount: "4 – 5 steps",
      description: "The gold standard. Core essentials plus 1–2 targeted clinical serums.",
    },
    {
      id: "comprehensive",
      title: "Comprehensive Regimen",
      stepsCount: "6+ steps",
      description: "Multi-layered protocol with essences, double cleansing, eye treatments, and actives.",
    },
  ];

  const primaryGoals: Array<{
    id: PrimaryGoal;
    label: string;
    tag: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "clear_acne",
      label: "Blemish & Acne Elimination",
      tag: "Salicylic / Azelaic Focus",
      icon: <Zap className="w-4 h-4 text-amber-500" />,
    },
    {
      id: "barrier_repair",
      label: "Barrier Repair & Soothing",
      tag: "Ceramides & Centella",
      icon: <Shield className="w-4 h-4 text-mint-600" />,
    },
    {
      id: "brightening",
      label: "Dark Spot & Tone Brightening",
      tag: "Niacinamide & Tranexamic",
      icon: <Sparkles className="w-4 h-4 text-teal-600" />,
    },
    {
      id: "hydration",
      label: "Deep Cellular Hydration",
      tag: "Multi-MW Hyaluronic",
      icon: <Heart className="w-4 h-4 text-cyan-500" />,
    },
    {
      id: "anti_aging",
      label: "Collagen & Fine Line Defense",
      tag: "Peptides & Retinoids",
      icon: <Target className="w-4 h-4 text-indigo-500" />,
    },
  ];

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900">
          Formulation & Goal Preferences
        </h2>
        <p className="text-sm text-slate-500">
          Customize your routine complexity and formulation values to match your lifestyle and ethical preferences.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Routine Complexity */}
      <div className="space-y-2.5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
          Preferred Routine Complexity <span className="text-rose-500">*</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {routineStyles.map((item) => {
            const isSelected = preferences.routineStyle === item.id;
            return (
              <div
                key={item.id}
                onClick={() => onChange({ routineStyle: item.id })}
                className={cn(
                  "p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between text-left",
                  isSelected
                    ? "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/20 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-sm text-navy-900">{item.title}</span>
                    <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                      {item.stepsCount}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Primary Goal */}
      <div className="space-y-2.5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
          Primary Skincare Goal <span className="text-rose-500">*</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {primaryGoals.map((goal) => {
            const isSelected = preferences.primaryGoal === goal.id;
            return (
              <button
                key={goal.id}
                type="button"
                onClick={() => onChange({ primaryGoal: goal.id })}
                className={cn(
                  "p-3 rounded-xl border text-left transition-all flex items-center justify-between",
                  isSelected
                    ? "border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/30"
                    : "border-slate-200 bg-white hover:border-slate-300"
                )}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                    {goal.icon}
                  </div>
                  <div>
                    <h5 className="font-semibold text-xs text-navy-900">{goal.label}</h5>
                    <span className="text-[10px] text-slate-500 font-mono">{goal.tag}</span>
                  </div>
                </div>
                <div
                  className={cn(
                    "w-4 h-4 rounded-full border flex items-center justify-center shrink-0",
                    isSelected ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300"
                  )}
                >
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Formulation Filters */}
      <div className="space-y-2.5 pt-1">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
          Ingredient & Formulation Filters
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Fragrance-Free */}
          <label
            onClick={() => onChange({ fragranceFree: !preferences.fragranceFree })}
            className={cn(
              "p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between",
              preferences.fragranceFree
                ? "border-teal-500 bg-teal-50/40"
                : "border-slate-200 bg-white hover:border-slate-300"
            )}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                <Leaf className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-xs text-navy-900 block">100% Fragrance-Free</span>
                <span className="text-[11px] text-slate-500">Zero synthetic perfumes or essential oils</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.fragranceFree}
              readOnly
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4"
            />
          </label>

          {/* Cruelty-Free */}
          <label
            onClick={() => onChange({ crueltyFree: !preferences.crueltyFree })}
            className={cn(
              "p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between",
              preferences.crueltyFree
                ? "border-teal-500 bg-teal-50/40"
                : "border-slate-200 bg-white hover:border-slate-300"
            )}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-mint-50 text-mint-700 flex items-center justify-center">
                <Heart className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-xs text-navy-900 block">Cruelty-Free & Vegan</span>
                <span className="text-[11px] text-slate-500">Ethical certification & plant-derived actives</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.crueltyFree}
              readOnly
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
