"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Sparkles,
  Cpu,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  SlidersHorizontal,
  Flame,
  Info,
  Calendar,
  Layers,
  Eye,
  RefreshCw,
  RotateCcw,
  Check,
  ChevronRight,
  UserCheck,
  Activity,
  History,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { getUserProfile } from "@/lib/api/profile-service";
import { getUserSkinImages } from "@/lib/api/image-service";
import {
  startSkinAnalysis,
  getUserSkinAnalyses,
  deleteSkinAnalysis,
  submitAnalysisFeedback,
} from "@/lib/api/analysis-service";
import { SkinAnalysisRecord, CharacteristicDetail } from "@/types/analysis";
import { SkinImageRecord } from "@/types/image";
import { User } from "@/types/user";
import { UserProfile } from "@/types/profile";
import { formatSkinType, formatConcern, cn } from "@/lib/utils";

export const AiAnalysisDashboard: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryImageId = searchParams.get("imageId");

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [availableImages, setAvailableImages] = useState<SkinImageRecord[]>([]);
  const [selectedImage, setSelectedImage] = useState<SkinImageRecord | null>(null);

  // Analysis State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState<string>("Ready");
  const [currentAnalysis, setCurrentAnalysis] = useState<SkinAnalysisRecord | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Heatmap View Mode & Developer Debug Mode (disabled for normal users)
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const queryDebug = searchParams.get("debug") === "1";
  const isDevEnvironment = process.env.NODE_ENV !== "production";
  const [debugMode, setDebugMode] = useState<boolean>(queryDebug);

  // User Feedback Loop State
  const [showFeedbackForm, setShowFeedbackForm] = useState<boolean>(false);
  const [feedbackSubmitting, setFeedbackSubmitting] = useState<boolean>(false);
  const [feedbackSkinType, setFeedbackSkinType] = useState<string>("");
  const [feedbackSensitivity, setFeedbackSensitivity] = useState<string>("");
  const [feedbackConcern, setFeedbackConcern] = useState<string>("");
  const [feedbackGoal, setFeedbackGoal] = useState<string>("");

  // History State
  const [historyList, setHistoryList] = useState<SkinAnalysisRecord[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);

  // 1. Initial Load & Setup
  useEffect(() => {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      router.push("/login");
      return;
    }
    setUser(currentUser);
    setProfile(getUserProfile());

    loadUserData(currentUser.id);
  }, [router]);

  const loadUserData = async (userId: string) => {
    try {
      const images = await getUserSkinImages(userId);
      setAvailableImages(images);

      if (images.length > 0) {
        if (queryImageId) {
          const match = images.find((img) => img.id === queryImageId);
          setSelectedImage(match || images[0]);
        } else {
          setSelectedImage(images[0]);
        }
      }

      loadHistory(userId);
    } catch (err) {
      console.warn("Could not load user images:", err);
    }
  };

  const loadHistory = async (userId: string) => {
    setIsHistoryLoading(true);
    try {
      const records = await getUserSkinAnalyses(userId);
      setHistoryList(records);
      if (records.length > 0 && !currentAnalysis && !queryImageId) {
        // Show most recent analysis if available
        setCurrentAnalysis(records[0]);
      }
    } finally {
      setIsHistoryLoading(false);
    }
  };

  // 2. Start AI Analysis Trigger
  const handleStartAnalysis = async () => {
    if (!selectedImage || !user) return;

    setIsAnalyzing(true);
    setErrorNotice(null);

    try {
      // Stage 1: Face detection & quality validation
      setAnalysisStage("Detecting face boundaries & validating image quality...");
      await new Promise((r) => setTimeout(r, 350));

      // Stage 2: Landmark & skin mask extraction
      setAnalysisStage("Segmenting facial skin & excluding hair/eyes/lips/neck/background...");
      await new Promise((r) => setTimeout(r, 400));

      // Stage 3: Skin-only feature extraction & regional scoring
      setAnalysisStage("Extracting regional skin features across 5 facial zones...");
      await new Promise((r) => setTimeout(r, 450));

      // Stage 4: Masked Grad-CAM
      setAnalysisStage("Generating skin-masked Grad-CAM attention overlay...");
      await new Promise((r) => setTimeout(r, 350));

      // Stage 5: Generating analysis
      setAnalysisStage("Finalizing clinical summary and cross-referencing questionnaire...");

      const record = await startSkinAnalysis(selectedImage.id, user.id, profile, debugMode);
      setCurrentAnalysis(record);
      await loadHistory(user.id);
    } catch (err: any) {
      console.error("AI Analysis failed:", err);
      setErrorNotice(err.message || "We couldn't complete the AI analysis. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Delete analysis
  const handleDeleteAnalysis = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm("Delete this analysis record from your history?")) return;
    if (!user) return;
    await deleteSkinAnalysis(id);
    await loadHistory(user.id);
    if (currentAnalysis?.id === id) {
      setCurrentAnalysis(null);
    }
  };

  const handleFeedbackSubmit = async (isAccurate: boolean) => {
    if (!currentAnalysis || !user) return;
    setFeedbackSubmitting(true);
    try {
      const updated = await submitAnalysisFeedback(currentAnalysis.id, user.id, {
        isAccurate,
        adjustedSkinType: isAccurate ? undefined : feedbackSkinType || undefined,
        adjustedConcerns: !isAccurate && feedbackConcern ? [feedbackConcern] : [],
        adjustedSensitivity: isAccurate ? undefined : feedbackSensitivity || undefined,
        adjustedGoal: isAccurate ? undefined : feedbackGoal || undefined,
      });
      if (updated) {
        setCurrentAnalysis(updated);
      }
      setShowFeedbackForm(false);
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 animate-fadeIn">
      {/* Top Banner / Header */}
      <div className="bg-gradient-to-r from-navy-900 via-navy-800 to-indigo-950 text-white p-6 sm:p-8 rounded-3xl shadow-card relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-80 h-80 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-400/30 text-teal-300 text-xs font-semibold uppercase tracking-wider">
            <Cpu className="w-3.5 h-3.5" />
            <span>Phase 3 • CNN Transfer Learning Inference</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            AI Skin Analysis
          </h1>
          <p className="text-sm text-teal-100 max-w-2xl leading-relaxed">
            Our AI analyzes visible skin characteristics to provide personalized skincare guidance. Evaluates cutaneous features using an EfficientNet vision backbone.
          </p>
        </div>
      </div>

      {/* Error Alert */}
      {errorNotice && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 text-xs">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-bold block">Analysis Notice</span>
            <span>{errorNotice}</span>
          </div>
        </div>
      )}

      {/* Case 1: No Images Uploaded Yet */}
      {availableImages.length === 0 && (
        <Card className="p-10 text-center space-y-5 bg-white border border-slate-200">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto">
            <Cpu className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-navy-900">No Preprocessed Images Available</h3>
            <p className="text-xs text-slate-500">
              Please complete Phase 2 image upload and OpenCV preprocessing before initiating AI skin analysis.
            </p>
          </div>
          <Link href="/skin-analysis">
            <Button variant="teal" size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Go to Skin Image Upload (Phase 2)
            </Button>
          </Link>
        </Card>
      )}

      {/* Case 2: Images Available — Show Image Status Card & Trigger */}
      {availableImages.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Image Selection & Status */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="p-5 space-y-4 bg-white border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-sm text-navy-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600" />
                  <span>Target Skin Scan</span>
                </h3>
                {availableImages.length > 1 && (
                  <select
                    className="text-xs border border-slate-200 rounded-lg p-1 text-slate-700 bg-slate-50"
                    value={selectedImage?.id}
                    onChange={(e) => {
                      const found = availableImages.find((img) => img.id === e.target.value);
                      if (found) setSelectedImage(found);
                    }}
                  >
                    {availableImages.map((img) => (
                      <option key={img.id} value={img.id}>
                        {img.fileName} (Score: {img.qualityScore})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Image Preview Box */}
              {selectedImage && (
                <div className="space-y-3">
                  <div className="relative aspect-square rounded-2xl bg-slate-900 overflow-hidden border border-slate-200 shadow-xs">
                    <img
                      src={selectedImage.processedImageUrl || selectedImage.originalImageUrl}
                      alt={selectedImage.fileName}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2">
                      <span className="px-2.5 py-1 rounded-md bg-navy-950/80 text-white text-[10px] font-bold backdrop-blur-xs">
                        Quality: {selectedImage.qualityScore} / 100
                      </span>
                    </div>
                  </div>

                  {/* 3 Explicit Image Status Items */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Image Verification Status
                    </span>
                    <div className="flex items-center gap-2 text-teal-700 font-medium text-xs">
                      <Check className="w-3.5 h-3.5 text-teal-600" />
                      <span>Image validated</span>
                    </div>
                    <div className="flex items-center gap-2 text-teal-700 font-medium text-xs">
                      <Check className="w-3.5 h-3.5 text-teal-600" />
                      <span>Image preprocessed (OpenCV CLAHE 512×512)</span>
                    </div>
                    <div className="flex items-center gap-2 text-teal-700 font-medium text-xs">
                      <Check className="w-3.5 h-3.5 text-teal-600" />
                      <span>Ready for AI analysis</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Primary Action Button: "Analyze My Skin" */}
              <div className="pt-2 space-y-2.5">
                {(isDevEnvironment || queryDebug) && (
                  <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 cursor-pointer">
                    <span className="font-medium">Developer CV Debug Stages (Mask &amp; Grad-CAM)</span>
                    <input
                      type="checkbox"
                      checked={debugMode}
                      onChange={(e) => setDebugMode(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                  </label>
                )}
                <Button
                  variant="teal"
                  size="lg"
                  className="w-full shadow-md text-sm font-bold"
                  onClick={handleStartAnalysis}
                  disabled={isAnalyzing}
                  isLoading={isAnalyzing}
                  rightIcon={<Sparkles className="w-4 h-4" />}
                >
                  {isAnalyzing ? "Analyzing Skin Features..." : "Analyze My Skin"}
                </Button>

                {isAnalyzing && (
                  <div className="pt-3 text-center space-y-2">
                    <p className="text-xs font-mono text-teal-700 font-semibold animate-pulse">
                      {analysisStage}
                    </p>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-teal-500 rounded-full animate-indeterminate" />
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Right Column: AI Analysis Results Dashboard */}
          <div className="lg:col-span-7 space-y-6">
            {currentAnalysis ? (
              <div className="space-y-6 animate-fadeIn">
                {/* Header Row: Title & Model Mode Badge */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200">
                  <div>
                    <h2 className="text-lg font-bold text-navy-900">
                      Your AI Skin Analysis
                    </h2>
                    <p className="text-xs text-slate-500">
                      Detected visual characteristics and estimated model probabilities.
                    </p>
                  </div>

                  {/* Mode Badge & Feature Availability */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5",
                        currentAnalysis.analysisStatus === "INVALID_IMAGE"
                          ? "bg-rose-100 text-rose-800 border border-rose-200"
                          : currentAnalysis.modelInfo.isDemoMode
                          ? "bg-amber-100 text-amber-800 border border-amber-200"
                          : "bg-teal-100 text-teal-800 border border-teal-200"
                      )}
                    >
                      <span
                        className={cn(
                          "w-2 h-2 rounded-full",
                          currentAnalysis.analysisStatus === "INVALID_IMAGE"
                            ? "bg-rose-500"
                            : currentAnalysis.modelInfo.isDemoMode
                            ? "bg-amber-500"
                            : "bg-teal-500"
                        )}
                      />
                      <span>{currentAnalysis.modelInfo.statusLabel}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                      {currentAnalysis.modelInfo.name} • {currentAnalysis.analysisVersion || "cv_v2"}
                    </span>
                  </div>
                </div>

                {/* Feature Availability & Skin-Mask Validation Status */}
                {currentAnalysis.featureAvailability && (
                  <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-[11px]">
                    <span className="font-bold text-navy-900 mr-1">Pipeline Modules:</span>
                    {[
                      ["Face Detection", currentAnalysis.faceDetected ?? currentAnalysis.featureAvailability.face_detection],
                      [
                        `Skin Mask${
                          typeof currentAnalysis.skinCoverage === "number" && currentAnalysis.skinCoverage > 0
                            ? ` (${Math.round(currentAnalysis.skinCoverage * 100)}%)`
                            : ""
                        }`,
                        currentAnalysis.skinMaskValid ?? currentAnalysis.featureAvailability.skin_segmentation,
                      ],
                      ["Regional Analysis", currentAnalysis.featureAvailability.regional_analysis],
                      ["Masked Grad-CAM", currentAnalysis.gradcamStatus === "generated"],
                      ["ML Weights", currentAnalysis.featureAvailability.ml_skin_type_model],
                    ].map(([label, ok]) => (
                      <span
                        key={String(label)}
                        className={cn(
                          "px-2 py-0.5 rounded-md font-semibold border",
                          ok
                            ? "bg-teal-50 text-teal-800 border-teal-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        )}
                      >
                        {ok ? "✓" : "✕"} {label}
                      </span>
                    ))}
                  </div>
                )}

                {/* Insufficient Quality / Missing Face / Low-Confidence Warnings */}
                {(currentAnalysis.analysisStatus === "LOW_CONFIDENCE" ||
                  currentAnalysis.analysisStatus === "MODEL_UNAVAILABLE") && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">
                        {currentAnalysis.analysisStatus === "MODEL_UNAVAILABLE"
                          ? "ML Model Unavailable — Heuristic CV Estimation"
                          : "Low Analysis Confidence"}
                      </span>
                      <span>
                        {currentAnalysis.fallbackReason ||
                          "Confidence is reduced by lighting or smoothing. Consider uploading a sharper, evenly lit front-facing photo."}
                      </span>
                    </div>
                  </div>
                )}

                {/* Insufficient Quality Rejection Banner */}
                {currentAnalysis.analysisStatus === "INVALID_IMAGE" ? (
                  <Card className="p-6 bg-rose-50 border border-rose-200 text-rose-900 space-y-3">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="font-bold text-sm">
                          {currentAnalysis.fallbackCode === "NO_FACE"
                            ? "No Clear Face Detected"
                            : currentAnalysis.fallbackCode === "MULTIPLE_FACES"
                            ? "Multiple Faces Detected"
                            : currentAnalysis.fallbackCode === "INSUFFICIENT_SKIN_REGION"
                            ? "Insufficient Visible Facial Skin"
                            : "Insufficient Visual Quality for Reliable Analysis"}
                        </h3>
                        <p className="text-xs leading-relaxed">
                          {currentAnalysis.summary ||
                            "The image quality is insufficient for reliable analysis. Please upload a clear, front-facing image in natural lighting."}
                        </p>
                      </div>
                    </div>
                    <Link href="/skin-analysis" className="inline-block">
                      <Button variant="teal" size="sm">Upload a Clearer Front-Facing Photo</Button>
                    </Link>
                  </Card>
                ) : (
                  <>
                    {/* Skin Type Classification + Image Quality Summary */}
                    {currentAnalysis.skinTypeResult && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Card className="p-4 bg-white border border-slate-200 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Estimated Skin Type
                          </span>
                          <div className="flex items-baseline justify-between">
                            <span className="text-lg font-extrabold text-navy-900">
                              {currentAnalysis.skinTypeResult.label}
                            </span>
                            <Badge variant="teal" size="sm">
                              {currentAnalysis.skinTypeResult.confidence !== null
                                ? `Confidence: ${currentAnalysis.skinTypeResult.confidence}%`
                                : "Confidence: Not available"}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            {currentAnalysis.skinTypeResult.evidence}
                          </p>
                        </Card>

                        <Card className="p-4 bg-white border border-slate-200 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Analysis Method & Limitations
                          </span>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-navy-900">
                              {currentAnalysis.analysisMethod === "ML_MODEL"
                                ? "Trained Vision Model"
                                : "AI-Assisted Visual Estimation"}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500">
                              {currentAnalysis.analysisStatus}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            {currentAnalysis.fallbackReason ||
                              "This is an AI-assisted visual estimation and not a medical diagnosis."}
                          </p>
                        </Card>
                      </div>
                    )}

                    {/* Multi-Region Facial Analysis Grid */}
                    {currentAnalysis.regionalAnalysis &&
                      Object.keys(currentAnalysis.regionalAnalysis).length > 0 && (
                        <Card className="p-5 bg-white border border-slate-200 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h3 className="font-bold text-xs uppercase tracking-wider text-navy-900">
                              Regional Facial Analysis (5 Zones)
                            </h3>
                            <span className="text-[11px] text-slate-400">Skin-Masked Only</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            {Object.entries(currentAnalysis.regionalAnalysis).map(([rkey, rinfo]) => (
                              <div
                                key={rkey}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1 text-xs"
                              >
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                  {rinfo.region}
                                </span>
                                <span className="font-bold text-navy-900 block truncate">
                                  {rinfo.dominantSignal}
                                </span>
                                <span className="text-[11px] font-semibold text-teal-700 block">
                                  {rinfo.dominantLevel} ({Math.round((rinfo.dominantScore || 0) * 100)}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        </Card>
                      )}
                  </>
                )}

                {/* Detected Visual Characteristics Cards */}
                {currentAnalysis.analysisStatus !== "INVALID_IMAGE" && (
                <Card className="p-6 space-y-5 bg-white border border-slate-200 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-teal-600" />
                      <h3 className="font-bold text-sm text-navy-900 uppercase tracking-wider">
                        Detected Visual Characteristics
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Evidence-based detection
                    </span>
                  </div>

                  {/* Characteristic Progress Cards */}
                  <div className="space-y-3.5">
                    {currentAnalysis.characteristicDetails.map((detail) => {
                      const isHigh = detail.status === "detected" || detail.score >= 0.45;
                      const isInsufficient = detail.status === "insufficient_evidence";
                      return (
                        <div
                          key={String(detail.key)}
                          className={cn(
                            "p-3 rounded-xl border transition-all space-y-1.5",
                            isHigh
                              ? "bg-teal-50/40 border-teal-200/80"
                              : "bg-slate-50/60 border-slate-100"
                          )}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={cn("font-bold", isHigh ? "text-navy-900" : "text-slate-700")}>
                                {detail.name}
                              </span>
                              <Badge variant={isHigh ? "teal" : "slate"} size="sm">
                                {detail.signalStrength || detail.level}
                              </Badge>
                              {detail.affectedRegions && detail.affectedRegions.length > 0 && !isInsufficient && (
                                <span className="text-[10px] text-slate-500 font-medium">
                                  Region: {detail.affectedRegions.join(" + ")}
                                </span>
                              )}
                            </div>
                            <div className="flex items-baseline gap-1 font-mono">
                              <span className={cn("text-sm font-extrabold", isHigh ? "text-teal-700" : "text-slate-600")}>
                                {isInsufficient ? "Low" : `${detail.confidence ?? detail.percentage}%`}
                              </span>
                              <span className="text-[10px] text-slate-400">conf.</span>
                            </div>
                          </div>

                          {/* Visual Progress Bar */}
                          <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all duration-700",
                                isHigh ? "bg-teal-600" : "bg-slate-400"
                              )}
                              style={{ width: `${detail.percentage}%` }}
                            />
                          </div>

                          <p className="text-[11px] text-slate-500 leading-normal">
                            {detail.evidence || detail.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Confidence Explanation */}
                  <div className="p-3 rounded-xl bg-slate-50 text-[11px] text-slate-500 flex items-start gap-2 border border-slate-100">
                    <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <span>
                      Confidence reflects image quality, face skin-region coverage, and regional signal consistency. This is an AI-assisted visual estimation and not a medical diagnosis.
                    </span>
                  </div>
                </Card>
                )}

                {/* Feature Summary (Requirement 9) */}
                <Card className="p-5 space-y-2.5 bg-gradient-to-br from-white to-slate-50 border border-slate-200">
                  <h4 className="font-bold text-xs uppercase tracking-wider text-navy-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-teal-600" />
                    <span>AI Analysis Summary</span>
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed font-medium">
                    {currentAnalysis.summary}
                  </p>
                </Card>

                {/* Questionnaire Integration Card (Requirement 10) */}
                {profile && (
                  <Card className="p-5 space-y-3 bg-white border border-teal-200/90 shadow-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-navy-900 flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-teal-600" />
                        <span>Clinical Correlation: Image Analysis + User Questionnaire</span>
                      </h4>
                      <Badge variant="navy" size="sm">
                        Phase 1 Integrated
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 space-y-1">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                          Phase 1 Baseline Profile
                        </span>
                        <div className="font-medium text-navy-900">
                          <span>Skin Type: </span>
                          <span className="font-bold">{formatSkinType(profile.skinType)}</span>
                        </div>
                        <div className="text-slate-600">
                          <span>Sensitivity: </span>
                          <span className="capitalize">{profile.sensitivity}</span>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg bg-teal-50/60 border border-teal-100 space-y-1">
                        <span className="text-[10px] text-teal-800 uppercase font-semibold block">
                          Strong Visual Signals Detected
                        </span>
                        <div className="font-bold text-teal-900">
                          {currentAnalysis.strongFindings.map((f) => f.name).join(", ") || "Balanced Profile"}
                        </div>
                        <p className="text-[10px] text-teal-700">
                          Both datasets are combined for Phase 4 personalization.
                        </p>
                      </div>
                    </div>
                  </Card>
                )}

                {/* Model Explainability & Grad-CAM Heatmap (Requirement 14 & 15) */}
                <Card className="p-6 space-y-4 bg-white border border-slate-200">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h4 className="font-bold text-sm text-navy-900 flex items-center gap-2">
                        <Flame className="w-4 h-4 text-amber-500" />
                        <span>Why did the AI identify these characteristics?</span>
                      </h4>
                      <span className="text-[11px] text-slate-400">
                        Model Attention Visualization (Grad-CAM Spatial Focus)
                      </span>
                    </div>

                    {currentAnalysis.explainability.heatmapDataUrl && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowHeatmap(!showHeatmap)}
                        leftIcon={<Eye className="w-3.5 h-3.5 text-teal-600" />}
                      >
                        {showHeatmap ? "Hide Heatmap" : "View Heatmap"}
                      </Button>
                    )}
                  </div>

                  {/* Heatmap Visualizer */}
                  {showHeatmap && currentAnalysis.explainability.heatmapDataUrl && (
                    <div className="space-y-2">
                      <div className="max-w-xs mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-teal-500 shadow-soft bg-black">
                        <img
                          src={currentAnalysis.explainability.heatmapDataUrl}
                          alt="Model Attention Visualization"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="text-[10px] text-center text-slate-400 font-semibold uppercase tracking-wider">
                        Model Attention Visualization • Warm zones indicate highest feature activation
                      </p>
                    </div>
                  )}

                  {/* Feature-Level Explanations */}
                  <div className="space-y-2 pt-2">
                    {currentAnalysis.explainability.featureExplanations.map((exp, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                        <span>{exp}</span>
                      </div>
                    ))}
                  </div>

                  {/* Non-Medical Explainability Disclaimer */}
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{currentAnalysis.explainability.disclaimer}</span>
                  </div>

                  {/* Developer-Only Visual Pipeline Debug Panel (disabled for production users) */}
                  {(isDevEnvironment || queryDebug) && debugMode && currentAnalysis.debugVisuals && (
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-navy-900">
                          Developer CV Pipeline Debug Stages
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          Skin Coverage: {Math.round((currentAnalysis.skinCoverage ?? 0) * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          ["Original", currentAnalysis.debugVisuals.original],
                          ["Detected Face", currentAnalysis.debugVisuals.detected_face],
                          ["Facial Landmarks", currentAnalysis.debugVisuals.facial_landmarks],
                          ["Skin Mask", currentAnalysis.debugVisuals.skin_mask],
                          ["Excluded Regions", currentAnalysis.debugVisuals.excluded_regions],
                          ["Skin-Only Image", currentAnalysis.debugVisuals.skin_only_image],
                          ["Grad-CAM", currentAnalysis.debugVisuals.gradcam],
                          ["Masked Grad-CAM", currentAnalysis.debugVisuals.masked_gradcam],
                        ]
                          .filter(([, src]) => Boolean(src))
                          .map(([title, src]) => (
                            <div key={String(title)} className="space-y-1 text-center">
                              <div className="aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                                <img src={src} alt={String(title)} className="w-full h-full object-cover" />
                              </div>
                              <span className="text-[10px] font-semibold text-slate-700 block">
                                {title}
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </Card>

                {/* User Feedback Loop ("Does this analysis look correct?") */}
                {currentAnalysis.analysisStatus !== "INVALID_IMAGE" && (
                  <Card className="p-5 space-y-3 bg-white border border-slate-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-xs uppercase tracking-wider text-navy-900">
                          Does this analysis look correct?
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Your confirmation helps refine future personalization without altering visual measurements.
                        </p>
                      </div>
                      {currentAnalysis.userFeedback ? (
                        <Badge variant="teal" size="sm">
                          {currentAnalysis.userFeedback.is_accurate
                            ? "Confirmed Accurate"
                            : "Feedback Saved"}
                        </Badge>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={feedbackSubmitting}
                            onClick={() => handleFeedbackSubmit(true)}
                          >
                            Yes
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={feedbackSubmitting}
                            onClick={() => setShowFeedbackForm((prev) => !prev)}
                          >
                            Not quite
                          </Button>
                        </div>
                      )}
                    </div>

                    {showFeedbackForm && !currentAnalysis.userFeedback && (
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <select
                          className="border border-slate-200 rounded-lg p-2 bg-slate-50"
                          value={feedbackSkinType}
                          onChange={(e) => setFeedbackSkinType(e.target.value)}
                        >
                          <option value="">Adjust Skin Type (optional)</option>
                          <option value="normal">Normal</option>
                          <option value="dry">Dry</option>
                          <option value="oily">Oily</option>
                          <option value="combination">Combination</option>
                          <option value="sensitive">Sensitive</option>
                        </select>
                        <select
                          className="border border-slate-200 rounded-lg p-2 bg-slate-50"
                          value={feedbackConcern}
                          onChange={(e) => setFeedbackConcern(e.target.value)}
                        >
                          <option value="">Primary Concern Focus (optional)</option>
                          <option value="oiliness">Oiliness</option>
                          <option value="dryness">Dryness</option>
                          <option value="redness">Redness</option>
                          <option value="pigmentation">Pigmentation</option>
                          <option value="dark_spots">Dark Spots</option>
                          <option value="uneven_texture">Uneven Texture</option>
                          <option value="acne_like">Acne-like Appearance</option>
                        </select>
                        <select
                          className="border border-slate-200 rounded-lg p-2 bg-slate-50"
                          value={feedbackSensitivity}
                          onChange={(e) => setFeedbackSensitivity(e.target.value)}
                        >
                          <option value="">Sensitivity Level (optional)</option>
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Primary Goal (e.g., Hydration, Tone Balance)"
                          className="border border-slate-200 rounded-lg p-2 bg-slate-50"
                          value={feedbackGoal}
                          onChange={(e) => setFeedbackGoal(e.target.value)}
                        />
                        <div className="sm:col-span-2 flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="teal"
                            isLoading={feedbackSubmitting}
                            onClick={() => handleFeedbackSubmit(false)}
                          >
                            Save Adjustments
                          </Button>
                        </div>
                      </div>
                    )}
                  </Card>
                )}

                {/* Primary CTA Button to Phase 4 (Requirement 1) */}
                <div className="p-6 rounded-3xl bg-gradient-to-r from-teal-50 via-white to-teal-50/60 border border-teal-200 text-center space-y-4">
                  <div className="space-y-1">
                    <h4 className="font-bold text-base text-navy-900">
                      Phase 3 AI Analysis Complete
                    </h4>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      Ready to synthesize visual findings with your clinical questionnaire to construct your personalized skincare protocol.
                    </p>
                  </div>

                  <Link href="/personalization">
                    <Button
                      variant="teal"
                      size="lg"
                      className="px-8 shadow-md text-sm font-bold"
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      Continue to Personalized Analysis →
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-12 text-center bg-white rounded-3xl border border-dashed border-slate-300 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-base text-navy-900">
                  Ready to Analyze
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Click <strong>“Analyze My Skin”</strong> to extract visual characteristics using the CNN transfer-learning pipeline.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Analysis History Section (Requirement 13) */}
      <div className="pt-6 border-t border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold text-navy-900">
              Analysis History
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-medium">
            {historyList.length} {historyList.length === 1 ? "Record" : "Records"}
          </span>
        </div>

        {isHistoryLoading ? (
          <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
            Loading analysis records...
          </div>
        ) : historyList.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
            No previous analysis records found. Click “Analyze My Skin” above to generate your first analysis.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {historyList.map((item) => (
              <Card
                key={item.id}
                className={cn(
                  "p-4 bg-white hover:shadow-card transition-all cursor-pointer flex flex-col justify-between space-y-3",
                  currentAnalysis?.id === item.id ? "border-2 border-teal-500 shadow-soft" : "border-slate-200"
                )}
                onClick={() => setCurrentAnalysis(item)}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                    </span>
                    <Badge variant={item.modelInfo.isDemoMode ? "slate" : "teal"} size="sm">
                      {item.modelInfo.isDemoMode ? "Demo" : "AI"}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <span className="font-bold text-sm text-navy-900 block truncate">
                      {item.strongFindings.map((f) => f.name).slice(0, 3).join(" • ") || "Balanced Profile"}
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Model: {item.modelInfo.name} ({item.modelInfo.version})
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
                  <span className="font-semibold text-teal-700 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                    <span>Completed</span>
                  </span>
                  <button
                    onClick={(e) => handleDeleteAnalysis(item.id, e)}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    title="Delete record"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Safety & Clinical Disclaimer (Requirement 16) */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 text-xs text-slate-600 space-y-1">
        <div className="flex items-center gap-2 font-bold text-navy-900">
          <ShieldAlert className="w-4 h-4 text-teal-600" />
          <span>Safety & Clinical Guidance Notice</span>
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          SkinSense AI provides AI-assisted visual skincare guidance. Results are estimates based on the uploaded image and should not be considered a medical diagnosis. For persistent or severe skin concerns, consult a qualified dermatologist.
        </p>
      </div>

      <DisclaimerBanner variant="inline" />
    </div>
  );
};
