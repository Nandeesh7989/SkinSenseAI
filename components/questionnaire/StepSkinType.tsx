"use client";

import React from "react";
import { SkinType } from "@/types/profile";
import { cn } from "@/lib/utils";
import { Droplets, Sparkles, Flame, Layers, ShieldCheck, HelpCircle } from "lucide-react";

interface StepSkinTypeProps {
  value: SkinType | "";
  onChange: (value: SkinType) => void;
  error?: string;
}

export const StepSkinType: React.FC<StepSkinTypeProps> = ({ value, onChange, error }) => {
  const skinTypes: Array<{
    id: SkinType;
    title: string;
    clinicalTag: string;
    description: string;
    symptoms: string[];
    icon: React.ReactNode;
  }> = [
    {
      id: "normal",
      title: "Normal",
      clinicalTag: "Balanced Eudermic",
      description: "Neither too oily nor too dry. Smooth texture, fine pores, and resilient barrier.",
      symptoms: ["Even moisture balance", "Rare breakouts", "Comfortable all day"],
      icon: <Sparkles className="w-5 h-5 text-teal-600" />,
    },
    {
      id: "dry",
      title: "Dry",
      clinicalTag: "Alipidic / Moisture Deficient",
      description: "Tight feeling, flaking, or rough patches. Needs lipid and ceramide barrier support.",
      symptoms: ["Feels tight after cleansing", "Dull look", "Micro-flaking"],
      icon: <Droplets className="w-5 h-5 text-cyan-600" />,
    },
    {
      id: "oily",
      title: "Oily",
      clinicalTag: "Hyper-Sebaceous",
      description: "Excess sebum over entire face, visible pores, and propensity for blackheads or sheen.",
      symptoms: ["Shine appears by midday", "Enlarged pores", "Blemish prone"],
      icon: <Flame className="w-5 h-5 text-amber-500" />,
    },
    {
      id: "combination",
      title: "Combination",
      clinicalTag: "Heterogeneous T-Zone",
      description: "Oily T-zone (forehead, nose, chin) with normal to dry cheeks and perimeter.",
      symptoms: ["Oily forehead & nose", "Dry or normal cheeks", "Mixed texture"],
      icon: <Layers className="w-5 h-5 text-indigo-500" />,
    },
    {
      id: "sensitive",
      title: "Sensitive",
      clinicalTag: "Hyper-Reactive Barrier",
      description: "Easily reacts with redness, stinging, burning, or allergy to common formulations.",
      symptoms: ["Flushes easily", "Prone to tingling/stinging", "Fragrance reactive"],
      icon: <ShieldCheck className="w-5 h-5 text-rose-500" />,
    },
    {
      id: "not_sure",
      title: "Not Sure",
      clinicalTag: "Needs AI Derm Scan",
      description: "Uncertain of classification. SkinSense AI will analyze patterns in Phase 2.",
      symptoms: ["Fluctuates with seasons", "Different in AM vs PM", "Requires assessment"],
      icon: <HelpCircle className="w-5 h-5 text-slate-500" />,
    },
  ];

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900">
          Identify Your Primary Skin Type
        </h2>
        <p className="text-sm text-slate-500">
          Select the classification that best describes how your bare facial skin feels 2 hours after gentle cleansing.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {skinTypes.map((item) => {
          const isSelected = value === item.id;
          return (
            <div
              key={item.id}
              onClick={() => onChange(item.id)}
              className={cn(
                "p-4 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between text-left relative group",
                isSelected
                  ? "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/30 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 shadow-xs"
              )}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                    {item.icon}
                  </div>
                  <div
                    className={cn(
                      "w-5 h-5 rounded-full border flex items-center justify-center transition-all",
                      isSelected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-300 bg-white group-hover:border-slate-400"
                    )}
                  >
                    {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-navy-900">{item.title}</h3>
                  </div>
                  <span className="text-[11px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md inline-block">
                    {item.clinicalTag}
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">{item.description}</p>
                </div>
              </div>

              {/* Symptoms Pills */}
              <div className="pt-3 border-t border-slate-100 mt-3 flex flex-wrap gap-1">
                {item.symptoms.map((symptom, sIdx) => (
                  <span
                    key={sIdx}
                    className="text-[10px] text-slate-500 bg-slate-100/80 px-2 py-0.5 rounded-md"
                  >
                    • {symptom}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
