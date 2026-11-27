"use client";

import React from "react";
import { CurrentRoutineType } from "@/types/profile";
import { cn } from "@/lib/utils";
import { SunMedium, Moon, Sparkles, Layers, CheckCircle2 } from "lucide-react";

interface StepCurrentRoutineProps {
  value: CurrentRoutineType | "";
  onChange: (value: CurrentRoutineType) => void;
  error?: string;
}

export const StepCurrentRoutine: React.FC<StepCurrentRoutineProps> = ({
  value,
  onChange,
  error,
}) => {
  const routineOptions: Array<{
    id: CurrentRoutineType;
    title: string;
    tagline: string;
    description: string;
    steps: string[];
    commitment: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "no_routine",
      title: "No Routine",
      tagline: "Clean Slate / Minimal Habits",
      description: "Wash with water or basic soap occasionally; no consistent daily AM or PM regimen.",
      steps: ["Water rinse or occasional bar soap", "No daily SPF or moisturizer"],
      commitment: "0 – 1 min / day",
      icon: <Sparkles className="w-5 h-5 text-slate-600" />,
    },
    {
      id: "basic",
      title: "Basic Routine",
      tagline: "The Core Dermatology Triad",
      description: "Consistent use of a facial cleanser, daily moisturizer, and broad-spectrum sunscreen.",
      steps: ["Gentle Cleanser", "Hydrating Moisturizer", "Broad-Spectrum SPF 30+"],
      commitment: "2 – 3 mins / day",
      icon: <SunMedium className="w-5 h-5 text-teal-600" />,
    },
    {
      id: "advanced",
      title: "Advanced Routine",
      tagline: "Targeted Actives & Treatments",
      description: "Multi-step regimen with targeted chemical exfoliants, serums (Vitamin C, Retinol), and masks.",
      steps: [
        "Double Cleanse (Oil + Water)",
        "Targeted Actives (AHA/BHA/Retinoids)",
        "Antioxidant / Peptide Serums",
        "Moisturizer & SPF 50+",
      ],
      commitment: "5 – 10 mins / day",
      icon: <Layers className="w-5 h-5 text-indigo-600" />,
    },
  ];

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900">
          Your Current Skincare Routine
        </h2>
        <p className="text-sm text-slate-500">
          Understanding your current habit level helps SkinSense AI design recommendations that are realistic and build gradually without overwhelming your skin barrier.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {routineOptions.map((item) => {
          const isSelected = value === item.id;
          return (
            <div
              key={item.id}
              onClick={() => onChange(item.id)}
              className={cn(
                "p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between text-left group",
                isSelected
                  ? "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/30 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
              )}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                    {item.icon}
                  </div>
                  <div
                    className={cn(
                      "w-5 h-5 rounded-full border flex items-center justify-center transition-all",
                      isSelected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-300 bg-white"
                    )}
                  >
                    {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="font-bold text-base text-navy-900">{item.title}</h3>
                  <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md inline-block">
                    {item.tagline}
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1.5">{item.description}</p>
                </div>
              </div>

              {/* Routine steps detail */}
              <div className="pt-4 border-t border-slate-100 mt-4 space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Typical steps included:
                </span>
                <div className="space-y-1">
                  {item.steps.map((st, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 text-xs text-slate-600">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>{st}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-1 text-[11px] text-slate-400 font-medium">
                  Est. time: {item.commitment}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
