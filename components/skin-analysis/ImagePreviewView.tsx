"use client";

import React from "react";
import {
  Trash2,
  RefreshCw,
  ArrowRight,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ImageQualityValidationResult } from "@/types/image";
import { ImageQualityScoreCard } from "./ImageQualityScoreCard";
import { cn } from "@/lib/utils";

interface ImagePreviewViewProps {
  file: File;
  previewUrl: string;
  validationResult: ImageQualityValidationResult | null;
  isValidating: boolean;
  isProcessing: boolean;
  onChangeImage: () => void;
  onRemoveImage: () => void;
  onConfirmAndPreprocess: () => void;
}

export const ImagePreviewView: React.FC<ImagePreviewViewProps> = ({
  file,
  previewUrl,
  validationResult,
  isValidating,
  isProcessing,
  onChangeImage,
  onRemoveImage,
  onConfirmAndPreprocess,
}) => {
  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  };

  const isContinueDisabled =
    isValidating ||
    isProcessing ||
    (validationResult ? !validationResult.isValid && validationResult.status === "error" : false);

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-navy-900 tracking-tight">
            Image Preview & Quality Assessment
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Review your captured skin image before executing OpenCV preprocessing.
          </p>
        </div>

        {/* Buttons top or inline */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onChangeImage}
            disabled={isProcessing}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Change Image
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRemoveImage}
            disabled={isProcessing}
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
          >
            Remove Image
          </Button>
        </div>
      </div>

      {/* Main Grid: Preview on Left, Metadata & Quality Score on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Prominent Image Preview */}
        <div className="lg:col-span-6 space-y-3">
          <Card className="p-3 bg-slate-900 rounded-3xl overflow-hidden shadow-card border border-slate-800">
            <div className="relative aspect-[4/3] rounded-2xl overflow-hidden flex items-center justify-center bg-black/60">
              {/* Image preview */}
              <img
                src={previewUrl}
                alt="Uploaded skin scan"
                className="w-full h-full object-contain"
              />

              {/* Status Overlay Pill */}
              <div className="absolute top-3 left-3">
                <span className="px-3 py-1 rounded-full bg-navy-900/80 text-white text-[11px] font-semibold backdrop-blur-md border border-white/10 flex items-center gap-1.5 shadow-soft">
                  <ImageIcon className="w-3.5 h-3.5 text-teal-400" />
                  <span>Image Preview</span>
                </span>
              </div>

              {isValidating && (
                <div className="absolute inset-0 bg-navy-950/70 backdrop-blur-xs flex items-center justify-center gap-2 text-white text-xs">
                  <RefreshCw className="w-5 h-5 animate-spin text-teal-400" />
                  <span className="font-semibold">Validating image quality...</span>
                </div>
              )}
            </div>
          </Card>

          {/* Clean User-Friendly Metadata Box */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 text-xs space-y-2">
            <div className="flex items-center gap-2 font-bold text-navy-900 border-b border-slate-100 pb-2">
              <FileText className="w-4 h-4 text-teal-600" />
              <span>File Details</span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-slate-600">
              <div className="truncate">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">File Name</span>
                <span className="font-medium text-navy-900 truncate block" title={file.name}>
                  {file.name}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">File Type</span>
                <span className="font-medium text-navy-900 uppercase">
                  {file.type ? file.type.replace("image/", "") : "JPEG"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">File Size</span>
                <span className="font-medium text-navy-900">
                  {formatFileSize(file.size)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Dimensions</span>
                <span className="font-medium text-navy-900">
                  {validationResult?.breakdown.width && validationResult?.breakdown.height
                    ? `${validationResult.breakdown.width} × ${validationResult.breakdown.height} px`
                    : "Calibrating..."}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Image Quality Score & Actions */}
        <div className="lg:col-span-6 space-y-5 flex flex-col justify-between">
          {validationResult ? (
            <ImageQualityScoreCard validationResult={validationResult} />
          ) : (
            <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center text-center space-y-3">
              <RefreshCw className="w-6 h-6 text-teal-600 animate-spin" />
              <p className="text-xs text-slate-500">Checking image resolution, exposure, and lighting...</p>
            </div>
          )}

          {/* Action Row */}
          <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Ready to preprocess?</span>
              <span className="font-semibold text-teal-700">OpenCV Pipeline Ready</span>
            </div>

            <Button
              variant="teal"
              size="lg"
              className="w-full shadow-md text-sm font-bold"
              onClick={onConfirmAndPreprocess}
              disabled={isContinueDisabled}
              isLoading={isProcessing}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              {isProcessing ? "Preprocessing Image..." : "Confirm & Preprocess Image"}
            </Button>

            {isContinueDisabled && validationResult?.status === "error" && (
              <p className="text-[11px] text-rose-600 text-center flex items-center justify-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Please upload a clearer image to continue.</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

