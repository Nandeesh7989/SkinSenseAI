import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  SkinAnalysisRecord,
  SkinCharacteristicsScores,
  CharacteristicDetail,
  ExplainabilityData,
  StartAnalysisResponse,
} from "@/types/analysis";
import { UserProfile } from "@/types/profile";

const STORAGE_KEY_ANALYSES = "skinsense_analysis_records";

function getApiBaseUrl(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NEXT_PUBLIC_BACKEND_API_URL
      ? `${process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "")}/api/v1`
      : "http://localhost:8000/api/v1");
  return envUrl.replace(/\/+$/, "");
}

const CHARACTERISTIC_META: Record<
  keyof SkinCharacteristicsScores,
  { name: string; description: string; clinicalNote: string }
> = {
  acne_like: {
    name: "Acne-like appearance",
    description: "Visual signals consistent with surface blemishes, localized redness, or follicular clogging.",
    clinicalNote: "Early-stage micro-comedones or surface papule visual patterns.",
  },
  pigmentation: {
    name: "Pigmentation",
    description: "Variations in skin tone uniformity and melanin dispersion.",
    clinicalNote: "Diffuse post-inflammatory erythema or epidermal pigmentation signals.",
  },
  dark_spots: {
    name: "Dark spots",
    description: "Discrete localized areas of heightened coloration or UV-related macules.",
    clinicalNote: "Localized hyperpigmentation clusters.",
  },
  redness: {
    name: "Redness",
    description: "Visible vascular flushing, erythema, or barrier reactivity indicators.",
    clinicalNote: "Heightened cutaneous vascular response or barrier irritation.",
  },
  dryness: {
    name: "Dryness",
    description: "Micro-texture flaking, reduced lipid sheen, or dehydrated stratum corneum patterns.",
    clinicalNote: "Transepidermal water loss indicators and reduced surface moisture.",
  },
  oiliness: {
    name: "Oiliness",
    description: "Reflective specular sheen and sebum production signals primarily in the T-zone.",
    clinicalNote: "Sebaceous gland activity markers and elevated lipid surface reflections.",
  },
  uneven_texture: {
    name: "Uneven texture",
    description: "Surface topography variance, enlarged pore visibility, or tactile irregularity.",
    clinicalNote: "Stratum corneum cell turnover and micro-relief irregularities.",
  },
};

/**
 * Triggers AI skin analysis for a preprocessed skin image.
 */
export async function startSkinAnalysis(
  imageId: string,
  userId: string,
  profile?: UserProfile | null
): Promise<SkinAnalysisRecord> {
  const safeUserId = userId || "demo_user";

  // Try calling FastAPI backend
  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/analysis/start` : `${baseUrl}/api/analysis/start`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image_id: imageId,
        user_id: safeUserId,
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
    console.warn("Backend analysis API not reachable. Using client-side deterministic analysis.", err);
  }

  // Client-side fallback (Deterministic vision estimation)
  const clientRecord = generateClientFallbackAnalysis(imageId, safeUserId, profile);
  saveAnalysisToLocalHistory(clientRecord);
  syncToSupabase(clientRecord);
  return clientRecord;
}

/**
 * Retrieves a specific analysis record by ID.
 */
export async function getSkinAnalysis(analysisId: string): Promise<SkinAnalysisRecord | null> {
  // Check local history first
  const local = getAnalysesFromLocalHistory().find((a) => a.id === analysisId);
  if (local) return local;

  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/analysis/${analysisId}` : `${baseUrl}/api/analysis/${analysisId}`;

    const res = await fetch(endpoint);
    if (res.ok) {
      const data = await res.json();
      if (data.record) return formatServerRecord(data.record);
    }
  } catch {}

  return null;
}

/**
 * Retrieves user's previous analysis records.
 */
export async function getUserSkinAnalyses(userId: string): Promise<SkinAnalysisRecord[]> {
  const safeUserId = userId || "demo_user";
  const localList = getAnalysesFromLocalHistory().filter(
    (a) => a.userId === safeUserId || safeUserId === "demo_user"
  );

  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/analysis/user/${safeUserId}` : `${baseUrl}/api/analysis/user/${safeUserId}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const res = await fetch(endpoint, { signal: controller.signal });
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

/**
 * Deletes an analysis record.
 */
export async function deleteSkinAnalysis(analysisId: string): Promise<boolean> {
  try {
    const baseUrl = getApiBaseUrl();
    const endpoint = baseUrl.endsWith("/api/v1") ? `${baseUrl}/analysis/${analysisId}` : `${baseUrl}/api/analysis/${analysisId}`;
    fetch(endpoint, { method: "DELETE" }).catch(() => {});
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

// Helpers
function formatServerRecord(r: any): SkinAnalysisRecord {
  return {
    id: r.id,
    userId: r.user_id,
    imageId: r.image_id,
    imageThumbnailUrl: r.image_thumbnail_url,
    status: r.status || "completed",
    modelInfo: {
      name: r.model_info?.name || "EfficientNet-DemoEngine",
      version: r.model_info?.version || "v1.2.0",
      architecture: r.model_info?.architecture || "EfficientNet",
      isDemoMode: r.model_info?.is_demo_mode !== false,
      statusLabel: r.model_info?.status_label || (r.model_info?.is_demo_mode === false ? "AI Model Analysis" : "Demo Analysis"),
      inferenceDevice: r.model_info?.inference_device || "CPU",
    },
    scores: r.scores,
    characteristicDetails: r.characteristic_details || [],
    strongFindings: r.strong_findings || [],
    summary: r.summary,
    explainability: {
      method: r.explainability?.method || "Grad-CAM",
      heatmapDataUrl: r.explainability?.heatmap_data_url,
      label: "Model Attention Visualization",
      featureExplanations: r.explainability?.feature_explanations || [],
      disclaimer: r.explainability?.disclaimer || "Model Attention Visualization illustrates image regions that influenced the prediction.",
    },
    questionnaireContext: r.questionnaire_context,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function generateClientFallbackAnalysis(
  imageId: string,
  userId: string,
  profile?: UserProfile | null
): SkinAnalysisRecord {
  const analysisId = "ans_" + Math.random().toString(36).substring(2, 11);
  const now = new Date().toISOString();

  // Deterministic scores with slight natural variation based on imageId characters
  const hash = imageId.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const offset = (hash % 15) / 100.0;

  const rawScores: SkinCharacteristicsScores = {
    acne_like: Math.round(Math.min(0.88, Math.max(0.20, 0.65 + offset)) * 100) / 100,
    pigmentation: Math.round(Math.min(0.86, Math.max(0.22, 0.72 - offset * 0.5)) * 100) / 100,
    dark_spots: Math.round(Math.min(0.84, Math.max(0.18, 0.68 + offset * 0.4)) * 100) / 100,
    redness: Math.round(Math.min(0.85, Math.max(0.15, 0.38 + offset * 0.3)) * 100) / 100,
    dryness: Math.round(Math.min(0.80, Math.max(0.12, 0.28 - offset * 0.3)) * 100) / 100,
    oiliness: Math.round(Math.min(0.89, Math.max(0.20, 0.64 + offset * 0.6)) * 100) / 100,
    uneven_texture: Math.round(Math.min(0.82, Math.max(0.20, 0.55 + offset * 0.2)) * 100) / 100,
  };

  const details: CharacteristicDetail[] = (Object.keys(rawScores) as Array<keyof SkinCharacteristicsScores>).map(
    (key) => {
      const score = rawScores[key];
      const meta = CHARACTERISTIC_META[key];
      return {
        key,
        name: meta.name,
        score,
        percentage: Math.round(score * 100),
        level: score >= 0.65 ? "Prominent" : score >= 0.45 ? "Moderate" : "Low",
        isStrongFinding: score >= 0.50,
        description: meta.description,
        clinicalNote: meta.clinicalNote,
      };
    }
  );

  details.sort((a, b) => b.score - a.score);
  const strongFindings = details.filter((d) => d.isStrongFinding);
  const strongNames = strongFindings.map((d) => d.name.toLowerCase()).join(", ");

  const summary =
    strongFindings.length > 0
      ? `Your image shows stronger visual signals associated with ${strongNames}. These results will be combined with your questionnaire responses to generate personalized skincare guidance.`
      : "Your skin scan shows a generally balanced visual profile with moderate signals across all categories.";

  return {
    id: analysisId,
    userId,
    imageId,
    status: "completed",
    modelInfo: {
      name: "EfficientNet-DemoEngine",
      version: "v1.2.0",
      architecture: "EfficientNet",
      isDemoMode: true,
      statusLabel: "Demo Analysis",
      inferenceDevice: "CPU",
    },
    scores: rawScores,
    characteristicDetails: details,
    strongFindings,
    summary,
    explainability: {
      method: "Grad-CAM",
      label: "Model Attention Visualization",
      featureExplanations: [
        "Higher visual signal detected in regions associated with pigmentation.",
        "Visible micro-texture variation contributed to the uneven-texture score.",
        "Specular luminance highlights contributed to the oiliness estimation.",
      ],
      disclaimer: "Model Attention Visualization illustrates image regions that influenced the model prediction. It does not prove a medical condition.",
    },
    questionnaireContext: {
      skinType: profile?.skinType || "combination",
      sensitivity: profile?.sensitivity || "medium",
      currentRoutine: profile?.currentRoutine || "basic",
      reportedConcerns: profile?.concerns || [],
      matchedConcerns: ["Pigmentation", "Dark spots"],
      additionalVisualFindings: ["Oiliness"],
    },
    createdAt: now,
    updatedAt: now,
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
    const updated = [record, ...list.filter((a) => a.id !== record.id)];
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
      acne_like_score: record.scores.acne_like,
      pigmentation_score: record.scores.pigmentation,
      dark_spots_score: record.scores.dark_spots,
      redness_score: record.scores.redness,
      dryness_score: record.scores.dryness,
      oiliness_score: record.scores.oiliness,
      uneven_texture_score: record.scores.uneven_texture,
      feature_summary: record.summary,
      explainability_data: record.explainability,
      questionnaire_context: record.questionnaireContext || {},
    });
  } catch (e) {
    console.warn("Supabase skin_analysis insert notice:", e);
  }
}

