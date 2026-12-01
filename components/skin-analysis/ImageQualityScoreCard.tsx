"use client";

import React from "react";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldAlert,
  Gauge,
  Sparkles,
  Info,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ImageQualityValidationResult, ImageQualityBreakdown } from "@/types/image";
import { cn } from "@/lib/utils";

interface ImageQualityScoreCardProps {
  validationResult: ImageQualityValidationResult;
  className?: string;
}

export const ImageQualityScoreCard: React.FC<ImageQualityScoreCardProps> = ({
  validationResult,
  className,
}) => {
  const { score, breakdown, status, messages, warnings, errors } = validationResult;

  // Determine score color theme
  const getScoreColor = (val: number) => {
    if (val >= 75) return "text-teal-600";
    if (val >= 50) return "text-amber-500";
    return "text-rose-600";
  };

  const getScoreBg = (val: number) => {
    if (val >= 75) return "bg-teal-500";
    if (val >= 50) return "bg-amber-500";
    return "bg-rose-500";
  };

  const getBadgeVariant = (val: string): "teal" | "mint" | "navy" | "default" => {
    if (["Good", "Sharp", "Balanced"].includes(val)) return "teal";
    if (["Sufficient", "Acceptable", "Uneven Lighting", "Slightly Dark", "Slightly Bright"].includes(val)) return "mint";
    return "default";
  };

  return (
    <div
      className={cn(
        "p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-5",
        className
      )}
    >
      {/* Header Row: Explicit non-medical Label */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200/80 flex items-center justify-center text-teal-600">
            <Gauge className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-navy-900 leading-tight">
              Image Quality Score
            </h4>
            <span className="text-[10px] text-slate-400 block font-medium">
              Technical Clarity & Lighting Calibration
            </span>
          </div>
        </div>

        {/* Status Badge */}
        {status === "good" && (
          <span className="px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
            <span>Optimal</span>
          </span>
        )}
        {status === "warning" && (
          <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Acceptable</span>
          </span>
        )}
        {status === "error" && (
          <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-rose-600" />
            <span>Action Required</span>
          </span>
        )}
      </div>

      {/* Score Big Display & Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50/80 border border-slate-100">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
            Quality Index
          </span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className={cn("text-3xl sm:text-4xl font-extrabold tracking-tight", getScoreColor(score))}>
              {score}
            </span>
            <span className="text-sm font-bold text-slate-400">/ 100</span>
          </div>
        </div>

        {/* Progress meter */}
        <div className="flex-1 max-w-xs space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-500 font-medium">
            <span>Clarity Confidence</span>
            <span className="font-semibold text-navy-900">{score}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className={cn("h-full transition-all duration-700 ease-out rounded-full", getScoreBg(score))}
              style={{ width: `${score}%` }}
            />
          </div>
        </div>
      </div>

      {/* Metric Breakdown 4-Card Grid */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
          Quality Breakdown
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          {/* Resolution */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <span className="text-slate-400 text-[10px] block font-semibold uppercase">Resolution</span>
            <p className="font-bold text-navy-900">{breakdown.resolution}</p>
            {breakdown.width && breakdown.height && (
              <p className="text-[10px] text-slate-400 font-mono">
                {breakdown.width}x{breakdown.height}
              </p>
            )}
          </div>

          {/* Brightness */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <span className="text-slate-400 text-[10px] block font-semibold uppercase">Brightness</span>
            <p className="font-bold text-navy-900">{breakdown.brightness}</p>
            {breakdown.averageLuminance !== undefined && (
              <p className="text-[10px] text-slate-400 font-mono">
                L: {breakdown.averageLuminance}
              </p>
            )}
          </div>

          {/* Sharpness */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <span className="text-slate-400 text-[10px] block font-semibold uppercase">Sharpness</span>
            <p className="font-bold text-navy-900">{breakdown.sharpness}</p>
            {breakdown.laplacianVariance !== undefined && (
              <p className="text-[10px] text-slate-400 font-mono">
                Var: {breakdown.laplacianVariance}
              </p>
            )}
          </div>

          {/* Exposure & Face Visibility */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <span className="text-slate-400 text-[10px] block font-semibold uppercase">Exposure</span>
            <p className="font-bold text-navy-900">{breakdown.exposure}</p>
            <p className="text-[10px] text-slate-400 truncate">
              {breakdown.face_visibility || "Even Light"}
            </p>
          </div>
        </div>
      </div>

      {/* Friendly Results Feedback Messages */}
      <div className="space-y-2 pt-1 border-t border-slate-100">
        {messages.map((msg, i) => (
          <div key={i} className="flex items-center gap-2 text-xs text-teal-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>{msg}</span>
          </div>
        ))}

        {warnings.map((warn, i) => (
          <div key={i} className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/60">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>{warn}</span>
          </div>
        ))}

        {errors.map((err, i) => (
          <div key={i} className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50/80 p-2.5 rounded-xl border border-rose-200">
            <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
            <span>{err}</span>
          </div>
        ))}
      </div>

      {/* Explicit Non-Medical Disclaimer */}
      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 pt-1">
        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>
          Non-medical image clarity index. Indicates whether lighting and resolution are sufficient for neural network feature extraction.
        </span>
      </div>
    </div>
  );
};

