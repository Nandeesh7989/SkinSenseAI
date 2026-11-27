"use client";

import React, { useRef, useState } from "react";
import {
  Upload,
  Camera,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Sparkles,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { validateFileConstraints } from "@/lib/validation/image";
import { cn } from "@/lib/utils";

interface ImageDropzoneProps {
  onFileSelected: (file: File) => void;
  onOpenLiveCamera: () => void;
  isLoading?: boolean;
}

export const ImageDropzone: React.FC<ImageDropzoneProps> = ({
  onFileSelected,
  onOpenLiveCamera,
  isLoading = false,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    setErrorMessage(null);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processSelectedFile(files[0]);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = e.target.files;
    if (files && files.length > 0) {
      processSelectedFile(files[0]);
    }
  };

  const processSelectedFile = (file: File) => {
    const check = validateFileConstraints(file);
    if (!check.valid) {
      setErrorMessage(check.error || "Invalid file format or size.");
      return;
    }
    onFileSelected(file);
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Title & Subtitle */}
      <div className="text-center space-y-2 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold mb-1">
          <Sparkles className="w-3.5 h-3.5 text-teal-600" />
          <span>Phase 2 • Skin Image Upload & Preprocessing</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
          Upload Your Skin Image
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Upload a clear image of your skin for AI-assisted analysis.
        </p>
      </div>

      {/* Error Alert if any */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 text-xs max-w-2xl mx-auto animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold block">Upload Notice</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Main Upload Area Grid */}
      <div className="max-w-2xl mx-auto">
        <Card
          className={cn(
            "p-8 border-2 border-dashed transition-all relative overflow-hidden text-center",
            isDragOver
              ? "border-teal-500 bg-teal-50/40 shadow-card scale-[1.01]"
              : "border-slate-300 hover:border-teal-400 bg-white"
          )}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInputChange}
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            id="skin-image-file-input"
          />

          <div className="flex flex-col items-center justify-center space-y-4 py-4">
            {/* Visual Icon Badge */}
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-teal-50 to-teal-100/70 border border-teal-200/80 text-teal-700 flex items-center justify-center shadow-xs">
              <ImageIcon className="w-8 h-8 text-teal-600" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-navy-900">
                Drag and drop your skin image here
              </h3>
              <p className="text-xs text-slate-500">
                Or choose one of the options below to get started
              </p>
            </div>

            {/* Action Buttons: Upload from Device & Use Camera */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 w-full max-w-xs">
              <Button
                variant="teal"
                size="md"
                className="w-full sm:w-auto flex-1 shadow-soft"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                leftIcon={<Upload className="w-4 h-4" />}
              >
                Upload from Device
              </Button>

              <Button
                variant="outline"
                size="md"
                className="w-full sm:w-auto flex-1 border-teal-200 text-teal-800 hover:bg-teal-50"
                onClick={onOpenLiveCamera}
                disabled={isLoading}
                leftIcon={<Camera className="w-4 h-4 text-teal-600" />}
              >
                Use Camera
              </Button>
            </div>

            {/* Technical Specifications Bar */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <span className="font-semibold text-navy-900">Supported formats:</span> JPG, JPEG, PNG, WEBP
              </span>
              <span className="hidden sm:inline text-slate-300">•</span>
              <span className="flex items-center gap-1">
                <span className="font-semibold text-navy-900">Maximum file size:</span> 10 MB
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* For Better Results Guidance Section */}
      <div className="max-w-2xl mx-auto">
        <div className="p-5 rounded-2xl bg-slate-50/90 border border-slate-200/90 space-y-3">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-teal-600" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-navy-900">
              For Better Results
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-mint-600 shrink-0" />
              <span>Use natural or evenly distributed lighting</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-mint-600 shrink-0" />
              <span>Keep the camera steady</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-mint-600 shrink-0" />
              <span>Keep the skin area clearly visible</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-mint-600 shrink-0" />
              <span>Avoid heavy filters</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-mint-600 shrink-0" />
              <span>Avoid extreme shadows</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-mint-600 shrink-0" />
              <span>Use a reasonably clear image</span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/60 text-[11px] text-slate-500 italic">
            “AI analysis quality depends on image quality and lighting.”
          </div>
        </div>
      </div>

      {/* Privacy Notice Requirement */}
      <div className="max-w-2xl mx-auto flex items-center justify-center gap-2 text-xs text-slate-500 py-1">
        <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
        <span>
          Your uploaded skin images are securely associated with your account and are used for AI-assisted skincare analysis.
        </span>
      </div>
    </div>
  );
};

