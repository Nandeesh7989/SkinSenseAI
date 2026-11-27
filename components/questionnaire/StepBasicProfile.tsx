"use client";

import React from "react";
import { Input } from "@/components/ui/Input";
import { AgeRange, GenderPreference } from "@/types/profile";
import { User, Calendar, HeartHandshake } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepBasicProfileProps {
  fullName: string;
  ageRange: AgeRange | "";
  genderPreference: GenderPreference | "";
  onChange: (fields: {
    fullName?: string;
    ageRange?: AgeRange | "";
    genderPreference?: GenderPreference | "";
  }) => void;
  error?: string;
}

export const StepBasicProfile: React.FC<StepBasicProfileProps> = ({
  fullName,
  ageRange,
  genderPreference,
  onChange,
  error,
}) => {
  const ageOptions: Array<{ id: AgeRange; label: string; desc: string }> = [
    { id: "under_18", label: "< 18", desc: "Adolescent skin barrier" },
    { id: "18_24", label: "18 – 24", desc: "Early adult cellular renewal" },
    { id: "25_34", label: "25 – 34", desc: "First signs of moisture loss" },
    { id: "35_44", label: "35 – 44", desc: "Collagen & fine line focus" },
    { id: "45_54", label: "45 – 54", desc: "Perimenopause & elasticity" },
    { id: "55_plus", label: "55+", desc: "Mature barrier protection" },
  ];

  const genderOptions: Array<{ id: GenderPreference; label: string }> = [
    { id: "female", label: "Female" },
    { id: "male", label: "Male" },
    { id: "non_binary", label: "Non-binary" },
    { id: "prefer_not_to_say", label: "Prefer not to say" },
  ];

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900">
          Personal Profile Baseline
        </h2>
        <p className="text-sm text-slate-500">
          Biological demographics influence skin thickness, hormonal turnover rates, and sebaceous activity.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Name */}
      <Input
        label="Full Name or Preferred Name"
        value={fullName}
        onChange={(e) => onChange({ fullName: e.target.value })}
        placeholder="e.g. Dr. Jordan Reed"
        leftIcon={<User className="w-4 h-4" />}
      />

      {/* Age Range Grid */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
          Age Range <span className="text-rose-500">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {ageOptions.map((opt) => {
            const isSelected = ageRange === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ ageRange: opt.id })}
                className={cn(
                  "p-3 rounded-xl border text-left transition-all duration-200 select-none flex flex-col justify-between",
                  isSelected
                    ? "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/20 text-navy-900"
                    : "border-slate-200 hover:border-slate-300 bg-white text-slate-700 hover:bg-slate-50/50"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-navy-900">{opt.label}</span>
                  <div
                    className={cn(
                      "w-4 h-4 rounded-full border flex items-center justify-center text-[10px]",
                      isSelected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-300 bg-white"
                    )}
                  >
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 mt-1">{opt.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Gender Preference (Optional) */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
          Gender Preference <span className="text-slate-400 font-normal lowercase">(optional)</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {genderOptions.map((opt) => {
            const isSelected = genderPreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChange({ genderPreference: opt.id })}
                className={cn(
                  "py-2.5 px-3 rounded-xl border text-xs font-medium text-center transition-all select-none",
                  isSelected
                    ? "border-teal-500 bg-teal-50 text-teal-800 ring-1 ring-teal-500/30"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
