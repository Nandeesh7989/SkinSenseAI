import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import { getAuthToken } from "@/lib/auth/auth-service";
import { getUserSkinImages } from "@/lib/api/image-service";
import { analyzeImageOnClientCanvas } from "@/lib/cv/client-cv-analyzer";
import {
  AnalysisFeedbackRecord,
  CharacteristicDetail,
  RegionalSignalSummary,
  SkinAnalysisRecord,
  StartAnalysisResponse,
} from "@/types/analysis";
import { UserProfile } from "@/types/profile";

const STORAGE_KEY_ANALYSES = "skinsense_analysis_records";

function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");
  }
  if (process.env.NEXT_PUBLIC_BACKEND_API_URL) {
    const base = process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "");
    return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
  }
  if (typeof window !== "undefined") {
    const origin = window.location.origin;
    if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
      return `${origin}/api/v1`;
    }
  }
  return "http://localhost:8000/api/v1";
}

function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}

/**
 * Triggers AI / Computer Vision skin analysis for a preprocessed skin image.
 * Calls FastAPI OpenCV backend when reachable; if unreachable, executes real
 * HTML5 Canvas pixel-level skin segmentation & regional CV analysis (NEVER fake hashes).
 */
export async function startSkinAnalysis(
  imageId: string,
  userId: string,
  profile?: UserProfile | null,
  debug?: boolean
): Promise<SkinAnalysisRecord> {
  const safeUserId = userId || "demo_user";

  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1")
      ? `${baseUrl}/analysis/start`
      : `${baseUrl}/api/analysis/start`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 18000);

    const res = await fetch(endpoint, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        image_id: imageId,
        user_id: safeUserId,
        debug: Boolean(debug),
        questionnaire_baseline: profile
          ? {
              skin_type: profile.skinType,
              sensitivity: profile.sensitivity,
              current_routine: profile.currentRoutine,
              concerns: profile.concerns,
            }
          : undefined,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data: StartAnalysisResponse = await res.json();
      if (data.record) {
        const record = formatServerRecord(data.record);
        saveAnalysisToLocalHistory(record);
        syncToSupabase(record);
        return record;
      }
    }
  } catch (err) {
    console.warn("Backend CV analysis API unreachable; executing browser Canvas CV pipeline.", err);
  }

  // Real pixel-level Canvas CV fallback
  const userImages = await getUserSkinImages(safeUserId);
  const targetImage = userImages.find((im) => im.id === imageId);
  if (!targetImage) {
    throw new Error("Uploaded skin image could not be loaded for visual analysis.");
  }

  const canvasRecord = await analyzeImageOnClientCanvas(targetImage, safeUserId, profile);
  saveAnalysisToLocalHistory(canvasRecord);
  syncToSupabase(canvasRecord);
  return canvasRecord;
}

/**
 * Submits user confirmation or adjustment feedback on an analysis result.
 */
export async function submitAnalysisFeedback(
  analysisId: string,
  userId: string,
  payload: {
    isAccurate: boolean;
    adjustedSkinType?: string;
    adjustedConcerns?: string[];
    adjustedSensitivity?: string;
    adjustedGoal?: string;
    notes?: string;
  }
): Promise<SkinAnalysisRecord | null> {
  const feedback: AnalysisFeedbackRecord = {
    is_accurate: payload.isAccurate,
    adjusted_skin_type: payload.adjustedSkinType || null,
    adjusted_concerns: payload.adjustedConcerns || [],
    adjusted_sensitivity: payload.adjustedSensitivity || null,
    adjusted_goal: payload.adjustedGoal || null,
    notes: payload.notes || null,
    submitted_at: new Date().toISOString(),
  };

  try {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/analysis/${analysisId}/feedback`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        user_id: userId,
        is_accurate: payload.isAccurate,
        adjusted_skin_type: payload.adjustedSkinType || null,
        adjusted_concerns: payload.adjustedConcerns || [],
        adjusted_sensitivity: payload.adjustedSensitivity || null,
        adjusted_goal: payload.adjustedGoal || null,
        notes: payload.notes || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.record) {
        const formatted = formatServerRecord(data.record);
        saveAnalysisToLocalHistory(formatted);
        return formatted;
      }
    }
  } catch {}

  const local = getAnalysesFromLocalHistory().find((a) => a.id === analysisId);
  if (local) {
    const updated: SkinAnalysisRecord = { ...local, userFeedback: feedback, updatedAt: new Date().toISOString() };
    saveAnalysisToLocalHistory(updated);
    return updated;
  }
  return null;
}

export async function getSkinAnalysis(analysisId: string): Promise<SkinAnalysisRecord | null> {
  const local = getAnalysesFromLocalHistory().find((a) => a.id === analysisId);
  if (local) return local;

  try {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/analysis/${analysisId}`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (data.record) return formatServerRecord(data.record);
    }
  } catch {}
  return null;
}

export async function getUserSkinAnalyses(userId: string): Promise<SkinAnalysisRecord[]> {
  const safeUserId = userId || "demo_user";
  const localList = getAnalysesFromLocalHistory().filter(
    (a) => a.userId === safeUserId || safeUserId === "demo_user"
  );

  try {
    const baseUrl = getApiBaseUrl();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(`${baseUrl}/analysis/user/${safeUserId}`, {
      headers: getAuthHeaders(),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.analyses) && data.analyses.length > 0) {
        const serverList = data.analyses.map(formatServerRecord);
        const map = new Map<string, SkinAnalysisRecord>();
        for (const item of localList) map.set(item.id, item);
        for (const item of serverList) map.set(item.id, item);
        const merged = Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        if (typeof window !== "undefined") {
          localStorage.setItem(STORAGE_KEY_ANALYSES, JSON.stringify(merged));
        }
        return merged;
      }
    }
  } catch {}

  return localList;
}

export async function deleteSkinAnalysis(analysisId: string): Promise<boolean> {
  try {
    const baseUrl = getApiBaseUrl();
    fetch(`${baseUrl}/analysis/${analysisId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    }).catch(() => {});
  } catch {}

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from("skin_analysis").delete().eq("id", analysisId);
    } catch {}
  }

  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ANALYSES);
      if (raw) {
        const list: SkinAnalysisRecord[] = JSON.parse(raw);
        const filtered = list.filter((a) => a.id !== analysisId);
        localStorage.setItem(STORAGE_KEY_ANALYSES, JSON.stringify(filtered));
      }
    } catch {}
  }

  return true;
}

function formatServerRecord(r: any): SkinAnalysisRecord {
  const details: CharacteristicDetail[] = (r.characteristic_details || []).map((d: any) => ({
    key: d.key,
    name: d.name,
    score: d.score,
    percentage: d.percentage,
    level: d.level || "Low",
    signalStrength: d.signal_strength || d.level,
    status: d.status || (d.is_strong_finding ? "detected" : "low_signal"),
    confidence: d.confidence,
    affectedRegions: d.affected_regions || [],
    isStrongFinding: Boolean(d.is_strong_finding),
    description: d.description || "",
    clinicalNote: d.clinical_note,
    evidence: d.evidence,
  }));

  const regional: Record<string, RegionalSignalSummary> = {};
  if (r.regional_analysis && typeof r.regional_analysis === "object") {
    for (const [k, v] of Object.entries<any>(r.regional_analysis)) {
      regional[k] = {
        region: v.region || k,
        coveragePct: v.coverage_pct ?? 0,
        dominantSignal: v.dominant_signal || "Not detected",
        dominantKey: v.dominant_key || "none",
        dominantLevel: v.dominant_level || "Low",
        dominantScore: v.dominant_score ?? 0,
        signals: v.signals || {},
      };
    }
  }

  return {
    id: r.id,
    userId: r.user_id,
    imageId: r.image_id,
    imageThumbnailUrl: r.image_thumbnail_url,
    processedImageUrl: r.processed_image_url,
    status: r.status || "completed",
    analysisStatus: r.analysis_status || "PARTIAL",
    analysisMethod: r.analysis_method || "CV_BASELINE",
    analysisVersion: r.analysis_version || "cv_v3_masked",
    modelStatus: r.model_status || r.model_info?.model_status || "unavailable",
    faceDetected: r.face_detected ?? (r.image_quality?.face_detected ?? r.analysis_status !== "INVALID_IMAGE"),
    skinMaskValid: r.skin_mask_valid ?? (r.analysis_status !== "INVALID_IMAGE"),
    skinCoverage: r.skin_coverage ?? r.skin_coverage_ratio,
    gradcamStatus: r.gradcam_status || r.gradcam?.gradcam_status || r.explainability?.gradcam_status || "unavailable",
    fallbackCode: r.fallback_code || null,
    fallbackReason: r.fallback_reason || null,
    debugVisuals: r.debug_visuals || null,
    modelInfo: {
      name: r.model_info?.name || "OpenCV-Regional-CV-v2",
      version: r.model_info?.version || "cv_v2",
      architecture: r.model_info?.architecture || "OpenCV-Regional-CV",
      modelAvailable: Boolean(r.model_info?.model_available),
      modelStatus: r.model_info?.model_status || "unavailable",
      isDemoMode: r.model_info?.is_demo_mode !== false,
      analysisMethod: r.model_info?.analysis_method || r.analysis_method || "CV_BASELINE",
      statusLabel:
        r.model_info?.status_label ||
        (r.model_info?.is_demo_mode === false
          ? "AI Model Analysis"
          : "AI-Assisted Visual Estimation (CV Baseline)"),
      fallbackReason: r.model_info?.fallback_reason || r.fallback_reason,
      inferenceDevice: r.model_info?.inference_device || "CPU",
    },
    imageQuality: r.image_quality,
    featureAvailability: r.feature_availability,
    skinTypeResult: r.skin_type_result
      ? {
          key: r.skin_type_result.key,
          label: r.skin_type_result.label,
          confidence: r.skin_type_result.confidence ?? null,
          tzoneOiliness: r.skin_type_result.tzone_oiliness,
          cheekOiliness: r.skin_type_result.cheek_oiliness,
          cheekDryness: r.skin_type_result.cheek_dryness,
          evidence: r.skin_type_result.evidence || "",
        }
      : undefined,
    scores: r.scores || {},
    characteristicDetails: details,
    strongFindings: details.filter((d) => d.isStrongFinding),
    regionalAnalysis: regional,
    rawFeatures: r.raw_features,
    overallConfidence: r.overall_confidence,
    summary: r.summary || "",
    explainability: {
      method: r.explainability?.method || "Regional-CV-Mask",
      heatmapDataUrl: r.explainability?.heatmap_data_url,
      label: r.explainability?.label || "Visual Signal & Region Overlay",
      featureExplanations: r.explainability?.feature_explanations || [],
      disclaimer:
        r.explainability?.disclaimer ||
        "Visual Signal Overlay highlights image regions that influenced the analysis. It does not prove a medical condition.",
    },
    questionnaireContext: r.questionnaire_context
      ? {
          skinType: r.questionnaire_context.skin_type,
          sensitivity: r.questionnaire_context.sensitivity,
          currentRoutine: r.questionnaire_context.current_routine,
          reportedConcerns: r.questionnaire_context.reported_concerns || [],
          matchedConcerns: r.questionnaire_context.matched_concerns || [],
          additionalVisualFindings: r.questionnaire_context.additional_visual_findings || [],
        }
      : undefined,
    userFeedback: r.user_feedback || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function getLocalAnalysisRecords(): SkinAnalysisRecord[] {
  return getAnalysesFromLocalHistory();
}

function getAnalysesFromLocalHistory(): SkinAnalysisRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ANALYSES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAnalysisToLocalHistory(record: SkinAnalysisRecord): void {
  if (typeof window === "undefined") return;
  try {
    const list = getAnalysesFromLocalHistory();
    const updated = [record, ...list.filter((a) => a.id !== record.id)].slice(0, 20);
    localStorage.setItem(STORAGE_KEY_ANALYSES, JSON.stringify(updated));
  } catch {}
}

async function syncToSupabase(record: SkinAnalysisRecord): Promise<void> {
  if (!isSupabaseConfigured() || !supabase) return;
  try {
    await supabase.from("skin_analysis").insert({
      id: record.id.includes("-") ? record.id : undefined,
      user_id: record.userId,
      image_id: record.imageId,
      model_name: record.modelInfo.name,
      model_version: record.modelInfo.version,
      status: record.status,
      is_demo_mode: record.modelInfo.isDemoMode,
      acne_like_score: record.scores.acne_like || 0,
      pigmentation_score: record.scores.pigmentation || 0,
      dark_spots_score: record.scores.dark_spots || 0,
      redness_score: record.scores.redness || 0,
      dryness_score: record.scores.dryness || 0,
      oiliness_score: record.scores.oiliness || 0,
      uneven_texture_score: record.scores.uneven_texture || 0,
      feature_summary: record.summary,
      explainability_data: record.explainability,
      questionnaire_context: record.questionnaireContext || {},
    });
  } catch (e) {
    console.warn("Supabase skin_analysis insert notice:", e);
  }
}
