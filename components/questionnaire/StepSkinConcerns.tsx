"use client";

import React from "react";
import { SkinConcernType } from "@/types/profile";
import { cn } from "@/lib/utils";
import { Check, Info } from "lucide-react";

interface StepSkinConcernsProps {
  selectedConcerns: SkinConcernType[];
  customText: string;
  onChange: (concerns: SkinConcernType[]) => void;
  onCustomTextChange: (text: string) => void;
  error?: string;
}

export const StepSkinConcerns: React.FC<StepSkinConcernsProps> = ({
  selectedConcerns,
  customText,
  onChange,
  onCustomTextChange,
  error,
}) => {
  const concernList: Array<{
    id: SkinConcernType;
    label: string;
    clinicalTerm: string;
    description: string;
    category: "texture" | "pigment" | "barrier" | "active";
  }> = [
    {
      id: "acne",
      label: "Acne & Blemishes",
      clinicalTerm: "Acne Vulgaris",
      description: "Whiteheads, blackheads, papules, pustules, or hormonal jawline breakouts.",
      category: "active",
    },
    {
      id: "pigmentation",
      label: "Pigmentation & Melasma",
      clinicalTerm: "Hyperpigmentation",
      description: "Patches of darker skin caused by UV exposure, pregnancy, or hormonal shifts.",
      category: "pigment",
    },
    {
      id: "dark_spots",
      label: "Dark Spots (PIH / PIE)",
      clinicalTerm: "Post-Inflammatory Marks",
      description: "Red or brown marks left behind after blemishes and skin trauma heal.",
      category: "pigment",
    },
    {
      id: "dryness",
      label: "Dryness & Tightness",
      clinicalTerm: "Transepidermal Water Loss",
      description: "Micro-cracking, flaking, tightness, or parched skin lacking hydration.",
      category: "barrier",
    },
    {
      id: "oiliness",
      label: "Excess Oil & Congestion",
      clinicalTerm: "Seborrhea",
      description: "Overactive sebum glands, enlarged pores, and midday shine in facial zones.",
      category: "active",
    },
    {
      id: "redness",
      label: "Redness & Erythema",
      clinicalTerm: "Capillary Reactivity / Rosacea",
      description: "Persistent flush, visible capillaries, or irritation around nose and cheeks.",
      category: "barrier",
    },
    {
      id: "uneven_texture",
      label: "Uneven Texture & Bumps",
      clinicalTerm: "Keratinization Imbalance",
      description: "Rough patches, closed comedones, textured skin, and loss of smoothness.",
      category: "texture",
    },
    {
      id: "dullness",
      label: "Dullness & Lack of Radiance",
      clinicalTerm: "Slow Stratum Corneum Turnover",
      description: "Tired appearance, lackluster skin tone, and sluggish cellular turnover.",
      category: "texture",
    },
    {
      id: "other",
      label: "Other Dermatological Concerns",
      clinicalTerm: "Custom Focus",
      description: "Specify any unique dermatological conditions or goals for personalized tuning.",
      category: "active",
    },
  ];

  const toggleConcern = (id: SkinConcernType) => {
    if (selectedConcerns.includes(id)) {
      onChange(selectedConcerns.filter((c) => c !== id));
    } else {
      onChange([...selectedConcerns, id]);
    }
  };

  const isOtherSelected = selectedConcerns.includes("other");

  return (
    <div className="space-y-6 text-left animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-900">
            Target Skin Concerns
          </h2>
          <p className="text-sm text-slate-500">
            Select all specific issues you want SkinSense AI to prioritize. Multiple selections supported.
          </p>
        </div>
        <div className="shrink-0">
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
            {selectedConcerns.length} concern{selectedConcerns.length === 1 ? "" : "s"} selected
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Grid of Concerns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {concernList.map((item) => {
          const isSelected = selectedConcerns.includes(item.id);
          return (
            <div
              key={item.id}
              onClick={() => toggleConcern(item.id)}
              className={cn(
                "p-3.5 rounded-xl border transition-all duration-200 cursor-pointer flex flex-col justify-between text-left select-none relative",
                isSelected
                  ? "border-teal-500 bg-teal-50/40 ring-1 ring-teal-500/40 shadow-xs"
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
              )}
            >
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-mono text-teal-700 uppercase tracking-wider font-semibold">
                    {item.clinicalTerm}
                  </span>
                  <div
                    className={cn(
                      "w-4 h-4 rounded-md border flex items-center justify-center transition-all",
                      isSelected
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-300 bg-white"
                    )}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </div>

                <h4 className="font-bold text-sm text-navy-900 leading-snug">{item.label}</h4>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom concern input if 'other' selected */}
      {isOtherSelected && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 animate-fadeIn">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
            Describe Your Other Concern
          </label>
          <input
            type="text"
            value={customText}
            onChange={(e) => onCustomTextChange(e.target.value)}
            placeholder="e.g. Perioral dermatitis, sun sensitivity, seasonal eczema..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none"
          />
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Info className="w-3.5 h-3.5 text-teal-600 shrink-0" />
        <span>
          Selected concerns will directly inform Phase 7 Ingredient Matching & Phase 8 Product Formulation algorithms.
        </span>
      </div>
    </div>
  );
};
