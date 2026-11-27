"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Sparkles,
  ArrowRight,
  SlidersHorizontal,
  Layers,
  ShieldCheck,
  RotateCcw,
  LayoutDashboard,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SkinImageRecord } from "@/types/image";

interface ImageProcessedViewProps {
  imageRecord: SkinImageRecord;
  onUploadAnother: () => void;
}

export const ImageProcessedView: React.FC<ImageProcessedViewProps> = ({
  imageRecord,
  onUploadAnother,
}) => {
  const [activeView, setActiveView] = useState<"side_by_side" | "processed" | "original">("side_by_side");

  const pipelineSteps = [
    { name: "Format Validation", desc: "MIME type & byte integrity verified" },
    { name: "Dimension Standardization", desc: "Resized to 512×512 AI input resolution" },
    { name: "Color Space Conversion & Lighting Normalization", desc: "CLAHE on LAB luminance channel" },
    { name: "Noise Reduction", desc: "Bilateral filter preserving surface skin texture" },
    { name: "Pixel Normalization", desc: "Scaled to [0.0, 1.0] float tensor for CNN inference" },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-fadeIn">
      {/* Phase 2 Completion Banner */}
      <div className="bg-gradient-to-r from-navy-900 via-navy-800 to-teal-900 text-white p-6 sm:p-8 rounded-3xl shadow-card relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-72 h-72 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-400/30 text-teal-300 text-xs font-semibold uppercase tracking-wider">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Phase 2 Preprocessing Complete</span>
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Your Image is Ready for AI Analysis
            </h1>
            <p className="text-sm text-teal-100 max-w-xl leading-relaxed">
              OpenCV normalization, lighting calibration, and bilateral noise reduction have been applied successfully.
            </p>
          </div>

          {/* Three Explicit Phase 2 Completion Checklist Items */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-xs px-3.5 py-2 rounded-xl text-xs font-medium border border-white/10">
              <Check className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Image uploaded</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-xs px-3.5 py-2 rounded-xl text-xs font-medium border border-white/10">
              <Check className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Image quality checked</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-xs px-3.5 py-2 rounded-xl text-xs font-medium border border-white/10">
              <Check className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Image preprocessing completed</span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Visualizer: Original vs OpenCV Preprocessed */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-teal-600" />
              <span>OpenCV Preprocessed Visualizer</span>
            </h3>
            <p className="text-xs text-slate-500">
              Side-by-side comparison of captured skin scan before and after neural illumination normalization.
            </p>
          </div>

          {/* View Toggle Tabs */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setActiveView("side_by_side")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeView === "side_by_side"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-500 hover:text-navy-900"
              }`}
            >
              Side-by-Side
            </button>
            <button
              onClick={() => setActiveView("processed")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeView === "processed"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-500 hover:text-navy-900"
              }`}
            >
              Preprocessed
            </button>
            <button
              onClick={() => setActiveView("original")}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeView === "original"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-500 hover:text-navy-900"
              }`}
            >
              Original
            </button>
          </div>
        </div>

        {/* Visualizer Display Area */}
        {activeView === "side_by_side" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Original Card */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-500">Original Upload</span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {imageRecord.width}×{imageRecord.height}
                </span>
              </div>
              <div className="aspect-square bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 shadow-xs">
                <img
                  src={imageRecord.originalImageUrl}
                  alt="Original skin scan"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Preprocessed Card */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-teal-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-teal-500" />
                  <span>OpenCV Processed</span>
                </span>
                <Badge variant="teal" size="sm">
                  512×512 CLAHE
                </Badge>
              </div>
              <div className="aspect-square bg-slate-900 rounded-2xl overflow-hidden border border-teal-300 shadow-soft">
                <img
                  src={imageRecord.processedImageUrl}
                  alt="Preprocessed skin scan"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        )}

        {activeView === "processed" && (
          <div className="max-w-md mx-auto aspect-square bg-slate-900 rounded-2xl overflow-hidden border-2 border-teal-500 shadow-card">
            <img
              src={imageRecord.processedImageUrl}
              alt="Preprocessed scan"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {activeView === "original" && (
          <div className="max-w-md mx-auto aspect-square bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 shadow-card">
            <img
              src={imageRecord.originalImageUrl}
              alt="Original scan"
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </Card>

      {/* Preprocessing Pipeline Steps Overview */}
      <Card className="p-6 space-y-4">
        <h3 className="text-base font-bold text-navy-900 flex items-center gap-2">
          <Layers className="w-4 h-4 text-teal-600" />
          <span>OpenCV Preprocessing Pipeline Executed</span>
        </h3>

        <div className="space-y-2.5">
          {pipelineSteps.map((step, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 font-bold text-[11px] flex items-center justify-center">
                  {idx + 1}
                </span>
                <div>
                  <span className="font-bold text-navy-900 block">{step.name}</span>
                  <span className="text-[11px] text-slate-500">{step.desc}</span>
                </div>
              </div>
              <div className="flex items-center gap-1 text-teal-700 font-semibold text-[11px]">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>Ready</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Primary Action Button: "Continue to AI Skin Analysis →" */}
      <div className="p-6 rounded-3xl bg-teal-50/80 border border-teal-200/80 space-y-4 text-center">
        <div className="space-y-1">
          <h3 className="font-bold text-lg text-navy-900">
            Next Milestone: Computer Vision Inference
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Your standardized, lighting-normalized skin tensor is saved securely in your profile and ready for Phase 3 CNN transfer learning.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link href={`/ai-analysis?imageId=${imageRecord.id}`} className="w-full sm:w-auto">
            <Button
              variant="teal"
              size="lg"
              className="w-full sm:w-auto px-8 shadow-md text-sm font-bold"
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Continue to AI Skin Analysis →
            </Button>
          </Link>

          <Button
            variant="outline"
            size="lg"
            className="w-full sm:w-auto"
            onClick={onUploadAnother}
            leftIcon={<RotateCcw className="w-4 h-4" />}
          >
            Upload Another Image
          </Button>

          <Link href="/dashboard" className="w-full sm:w-auto">
            <Button
              variant="ghost"
              size="lg"
              className="w-full sm:w-auto text-slate-600"
              leftIcon={<LayoutDashboard className="w-4 h-4" />}
            >
              Dashboard
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

