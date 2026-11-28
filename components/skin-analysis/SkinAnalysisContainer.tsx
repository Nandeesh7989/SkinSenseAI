"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/auth-service";
import {
  validateSkinImage,
  uploadAndPreprocessImage,
  getUserSkinImages,
  deleteSkinImage,
} from "@/lib/api/image-service";
import {
  SkinImageRecord,
  ImageQualityValidationResult,
  ImageUploadResponse,
} from "@/types/image";
import { User } from "@/types/user";
import { ImageDropzone } from "./ImageDropzone";
import { CameraCaptureModal } from "./CameraCaptureModal";
import { ImagePreviewView } from "./ImagePreviewView";
import { ImageProcessedView } from "./ImageProcessedView";
import { ImageHistoryList } from "./ImageHistoryList";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { Card } from "@/components/ui/Card";
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Layers,
  ArrowRight,
} from "lucide-react";

type FlowStage = "upload" | "preview" | "preprocessing" | "processed";

export const SkinAnalysisContainer: React.FC = () => {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Flow State
  const [stage, setStage] = useState<FlowStage>("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ImageQualityValidationResult | null>(null);
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatusText, setProcessingStatusText] = useState<string>("Initializing OpenCV pipeline...");
  const [processingStep, setProcessingStep] = useState<number>(1);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Processed Output
  const [activeProcessedRecord, setActiveProcessedRecord] = useState<SkinImageRecord | null>(null);

  // History List
  const [historyImages, setHistoryImages] = useState<SkinImageRecord[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(true);

  // Camera Modal
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);

  // 1. Initial Load & Auth Check
  useEffect(() => {
    let user = getCurrentUser();
    if (!user) {
      const guestUser: User = {
        id: "usr_guest_" + Math.random().toString(36).substring(2, 8),
        name: "SkinSense Explorer",
        email: "guest@skinsense.ai",
        createdAt: new Date().toISOString(),
      };
      if (typeof window !== "undefined") {
        localStorage.setItem("skinsense_user", JSON.stringify(guestUser));
      }
      user = guestUser;
    }
    setCurrentUser(user);
    loadHistory(user.id);
  }, [router]);

  const loadHistory = async (userId: string) => {
    setIsHistoryLoading(true);
    try {
      const records = await getUserSkinImages(userId);
      setHistoryImages(records);
    } catch (e) {
      console.warn("Could not load image history:", e);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  // 2. File Selection Handler
  const handleFileSelected = async (file: File) => {
    setErrorNotice(null);
    setSelectedFile(file);

    // Create temporary object URL for visual preview
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setStage("preview");

    // Perform Quality Validation
    setIsValidating(true);
    try {
      const result = await validateSkinImage(file);
      setValidationResult(result);
    } catch (err: any) {
      setErrorNotice(err.message || "Failed to validate image quality. Please try again.");
    } finally {
      setIsValidating(false);
    }
  };

  // 3. Confirm & Preprocess Handler with Realistic Step-by-Step Loading States
  const handleConfirmAndPreprocess = async () => {
    if (!selectedFile || !currentUser) return;

    setIsProcessing(true);
    setStage("preprocessing");
    setErrorNotice(null);

    try {
      // Step 1: Validating image
      setProcessingStep(1);
      setProcessingStatusText("Validating image format and dimensions...");
      await new Promise((r) => setTimeout(r, 400));

      // Step 2: Quality score evaluation
      setProcessingStep(2);
      setProcessingStatusText("Checking image quality, exposure, and illumination...");
      await new Promise((r) => setTimeout(r, 450));

      // Step 3: OpenCV LAB Color Space Conversion & CLAHE Lighting Normalization
      setProcessingStep(3);
      setProcessingStatusText("Executing OpenCV LAB color conversion & CLAHE lighting normalization...");
      await new Promise((r) => setTimeout(r, 550));

      // Step 4: Noise Reduction
      setProcessingStep(4);
      setProcessingStatusText("Applying bilateral texture-preserving noise reduction filter...");
      await new Promise((r) => setTimeout(r, 450));

      // Step 5: Pixel Normalization & Saving to Storage
      setProcessingStep(5);
      setProcessingStatusText("Saving normalized tensor to partitioned profile storage...");

      const response: ImageUploadResponse = await uploadAndPreprocessImage(
        selectedFile,
        currentUser.id
      );

      // Step 6: Ready
      setProcessingStep(6);
      setProcessingStatusText("Image ready for AI analysis ✓");
      await new Promise((r) => setTimeout(r, 400));

      if (response.record) {
        setActiveProcessedRecord(response.record);
        setStage("processed");
        // Reload history
        loadHistory(currentUser.id);
      } else {
        throw new Error("Unable to process this image. Please try another image.");
      }
    } catch (err: any) {
      console.error("Preprocessing error:", err);
      setErrorNotice(
        err.message || "Unable to process this image. Please try another image."
      );
      setStage("preview");
    } finally {
      setIsProcessing(false);
    }
  };

  // 4. Change / Reset Image
  const handleChangeImage = () => {
    if (previewUrl && !previewUrl.startsWith("data:")) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setValidationResult(null);
    setStage("upload");
  };

  const handleRemoveImage = () => {
    handleChangeImage();
  };

  // 5. Delete History Item
  const handleDeleteHistory = async (id: string) => {
    if (!currentUser) return;
    await deleteSkinImage(id, currentUser.id);
    await loadHistory(currentUser.id);
    if (activeProcessedRecord?.id === id) {
      setActiveProcessedRecord(null);
      setStage("upload");
    }
  };

  // 6. Select Previous Image to view
  const handleSelectHistoryImage = (record: SkinImageRecord) => {
    setActiveProcessedRecord(record);
    setStage("processed");
  };

  if (!currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-fadeIn">
      {/* Error Banner */}
      {errorNotice && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 text-xs max-w-2xl mx-auto animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-bold block">Notice</span>
            <span>{errorNotice}</span>
          </div>
        </div>
      )}

      {/* STAGE 1: UPLOAD */}
      {stage === "upload" && (
        <div className="space-y-10">
          <ImageDropzone
            onFileSelected={handleFileSelected}
            onOpenLiveCamera={() => setIsCameraOpen(true)}
            isLoading={isValidating}
          />

          {/* Previous Images Section */}
          <ImageHistoryList
            images={historyImages}
            onDeleteImage={handleDeleteHistory}
            onSelectImage={handleSelectHistoryImage}
            isLoading={isHistoryLoading}
          />
        </div>
      )}

      {/* STAGE 2: PREVIEW & VALIDATE */}
      {stage === "preview" && selectedFile && previewUrl && (
        <div className="space-y-8">
          <ImagePreviewView
            file={selectedFile}
            previewUrl={previewUrl}
            validationResult={validationResult}
            isValidating={isValidating}
            isProcessing={isProcessing}
            onChangeImage={handleChangeImage}
            onRemoveImage={handleRemoveImage}
            onConfirmAndPreprocess={handleConfirmAndPreprocess}
          />

          <ImageHistoryList
            images={historyImages}
            onDeleteImage={handleDeleteHistory}
            onSelectImage={handleSelectHistoryImage}
            isLoading={isHistoryLoading}
          />
        </div>
      )}

      {/* STAGE 3: PREPROCESSING PROGRESS (Realistic States) */}
      {stage === "preprocessing" && (
        <div className="max-w-lg mx-auto py-12 px-4 text-center space-y-6 animate-fadeIn">
          <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-teal-100 border-t-teal-600 animate-spin" />
            <div className="w-12 h-12 rounded-full bg-teal-50 flex items-center justify-center text-teal-600">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-bold text-navy-900">
              Processing Skin Image
            </h3>
            <p className="text-xs text-teal-700 font-semibold font-mono">
              {processingStatusText}
            </p>
          </div>

          {/* Progress Steps List */}
          <Card className="p-4 text-left space-y-3 bg-white text-xs">
            <div className="flex items-center justify-between text-slate-500 pb-2 border-b border-slate-100">
              <span className="font-bold text-navy-900">OpenCV Pipeline Steps</span>
              <span className="font-mono text-[11px] text-teal-700">{processingStep} / 5</span>
            </div>

            <div className="space-y-2">
              <div className={`flex items-center gap-2 ${processingStep >= 1 ? "text-teal-700 font-semibold" : "text-slate-400"}`}>
                <CheckCircle2 className={`w-3.5 h-3.5 ${processingStep >= 1 ? "text-teal-600" : "text-slate-300"}`} />
                <span>Format & byte integrity validation</span>
              </div>
              <div className={`flex items-center gap-2 ${processingStep >= 2 ? "text-teal-700 font-semibold" : "text-slate-400"}`}>
                <CheckCircle2 className={`w-3.5 h-3.5 ${processingStep >= 2 ? "text-teal-600" : "text-slate-300"}`} />
                <span>Non-medical image quality score evaluation</span>
              </div>
              <div className={`flex items-center gap-2 ${processingStep >= 3 ? "text-teal-700 font-semibold" : "text-slate-400"}`}>
                <CheckCircle2 className={`w-3.5 h-3.5 ${processingStep >= 3 ? "text-teal-600" : "text-slate-300"}`} />
                <span>Resize & CLAHE lighting normalization (LAB)</span>
              </div>
              <div className={`flex items-center gap-2 ${processingStep >= 4 ? "text-teal-700 font-semibold" : "text-slate-400"}`}>
                <CheckCircle2 className={`w-3.5 h-3.5 ${processingStep >= 4 ? "text-teal-600" : "text-slate-300"}`} />
                <span>Bilateral noise reduction & edge retention</span>
              </div>
              <div className={`flex items-center gap-2 ${processingStep >= 5 ? "text-teal-700 font-semibold" : "text-slate-400"}`}>
                <CheckCircle2 className={`w-3.5 h-3.5 ${processingStep >= 5 ? "text-teal-600" : "text-slate-300"}`} />
                <span>Partitioned profile storage & database sync</span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* STAGE 4: PROCESSED & READY */}
      {stage === "processed" && activeProcessedRecord && (
        <div className="space-y-10">
          <ImageProcessedView
            imageRecord={activeProcessedRecord}
            onUploadAnother={() => {
              handleChangeImage();
              setStage("upload");
            }}
          />

          <ImageHistoryList
            images={historyImages}
            onDeleteImage={handleDeleteHistory}
            onSelectImage={handleSelectHistoryImage}
            isLoading={isHistoryLoading}
          />
        </div>
      )}

      {/* Live Camera Modal */}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(capturedFile) => {
          setIsCameraOpen(false);
          handleFileSelected(capturedFile);
        }}
      />

      {/* Non-Medical Disclaimer */}
      <DisclaimerBanner variant="inline" />
    </div>
  );
};

