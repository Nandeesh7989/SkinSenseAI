"use client";

import React from "react";
import { SensitivityLevel } from "@/types/profile";
import { cn } from "@/lib/utils";
import { ShieldCheck, AlertTriangle, Flame, HelpCircle } from "lucide-react";

interface StepSensitivityProps {
  value: SensitivityLevel | "";
  onChange: (value: SensitivityLevel) => void;
  error?: string;
}

export const StepSensitivity: React.FC<StepSensitivityProps> = ({ value, onChange, error }) => {
  const options: Array<{
    id: SensitivityLevel;
    title: string;
    level: string;
    description: string;
    reactions: string[];
    icon: React.ReactNode;
    color: string;
  }> = [
    {
      id: "low",
      title: "Low Sensitivity",
      level: "Resilient Barrier",
      description: "Tolerates most active ingredients (retinoids, AHA/BHA, vitamin C) with rare to zero irritation.",
      reactions: ["Minimal tingling", "No redness with new products", "Robust lipid mantle"],
      icon: <ShieldCheck className="w-5 h-5 text-mint-600" />,
      color: "border-mint-500",
    },
    {
      id: "medium",
      title: "Medium Sensitivity",
      level: "Moderate Threshold",
      description: "Occasional reaction when combining potent acids or starting strong concentrations.",
      reactions: ["Temporary flush", "Tingling with glycolic/retinoids", "Mild winter dryness"],
      icon: <AlertTriangle className="w-5 h-5 text-amber-500" />,
      color: "border-amber-500",
    },
    {
      id: "high",
      title: "High Sensitivity",
      level: "Compromised / Reactive",
      description: "Easily flares with redness, burning sensation, fragrance sensitivity, or weather changes.",
      reactions: ["Stinging from simple creams", "Immediate flushing", "Severe fragrance intolerance"],
      icon: <Flame className="w-5 h-5 text-rose-500" />,
      color: "border-rose-500",
    },
    {
      id: "not_sure",
      title: "Not Sure",
      level: "Diagnostic Protocol Needed",
      description: "Uncertain how skin reacts. We will calibrate conservative starter concentrations.",
      reactions: ["Never patch-tested", "Varies significantly", "Unpredictable"],
      icon: <HelpCircle className="w-5 h-5 text-slate-500" />,
      color: "border-teal-500",
    },
  ];

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900">
          Skin Barrier Sensitivity Level
        </h2>
        <p className="text-sm text-slate-500">
          Determines allowable active ingredient percentages (e.g. Niacinamide, Retinoids, Vitamin C) and soothing barrier requirements.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {options.map((opt) => {
          const isSelected = value === opt.id;
          return (
            <div
              key={opt.id}
              onClick={() => onChange(opt.id)}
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
                    {opt.icon}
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
                  <h3 className="font-bold text-base text-navy-900">{opt.title}</h3>
                  <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md inline-block">
                    {opt.level}
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1.5">{opt.description}</p>
                </div>
              </div>

              {/* Reaction indicators */}
              <div className="pt-3 border-t border-slate-100 mt-4 space-y-1">
                {opt.reactions.map((reaction, rIdx) => (
                  <div key={rIdx} className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                    <span>{reaction}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
