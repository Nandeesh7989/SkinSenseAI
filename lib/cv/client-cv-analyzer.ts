/**
 * SkinSense AI - Client-Side Browser Canvas CV Analyzer (Fallback when FastAPI backend is offline)
 * Inspects REAL pixel values from the uploaded image on HTML5 Canvas:
 * - Quality & skin-region visibility check (rejects dark, washed-out, blurry, or non-skin images)
 * - YCrCb/HSV skin segmentation excluding background, eyes, and lip zone
 * - 5-region facial analysis (Forehead, Left Cheek, Right Cheek, Nose, Chin)
 * - Deterministic visual signal extraction & visual overlay generation
 * NEVER returns fake string-hash or hardcoded scores.
 */
import {
  CharacteristicDetail,
  RegionalSignalSummary,
  SkinAnalysisRecord,
  SkinCharacteristicsScores,
  SkinTypeClassification,
} from "@/types/analysis";
import { SkinImageRecord } from "@/types/image";
import { UserProfile } from "@/types/profile";

const INSUFFICIENT_MSG =
  "The image quality is insufficient for reliable analysis. Please upload a clear, front-facing image in natural lighting.";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  // YCrCb approximation
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const ycrcbOk = y > 32 && cr >= 128 && cr <= 184 && cb >= 74 && cb <= 136;

  // RGB dominance sanity (avoids blue/green walls/clothing)
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const rgbOk = r > 42 && g > 28 && b > 18 && r >= g * 0.90 && r >= b * 1.02 && maxC - minC > 10;
  return ycrcbOk && rgbOk;
}

export async function analyzeImageOnClientCanvas(
  imageRecord: SkinImageRecord,
  userId: string,
  profile?: UserProfile | null
): Promise<SkinAnalysisRecord> {
  const analysisId = "ans_cv_" + Math.random().toString(36).substring(2, 11);
  const now = new Date().toISOString();
  const src = imageRecord.originalImageUrl || imageRecord.processedImageUrl;

  const size = 256;
  const img = await loadImageElement(src);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas context unavailable for visual analysis.");
  }
  ctx.drawImage(img, 0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  const nPx = size * size;

  const gray = new Float32Array(nPx);
  const aEst = new Float32Array(nPx); // approx red-green opponent axis centered near 128
  const skinMask = new Uint8Array(nPx);

  let lumSum = 0;
  let darkCount = 0;
  let brightCount = 0;
  let skinCount = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[idx] = lum;
      lumSum += lum;
      if (lum < 28) darkCount++;
      if (lum > 238) brightCount++;

      // Redness opponent proxy: R - 0.5*(G+B) shifted by 128
      aEst[idx] = 128 + (r - 0.5 * (g + b)) * 0.7;

      // Central face oval boundary + eye/mouth exclusions
      const nx = (x - size * 0.5) / (size * 0.39);
      const ny = (y - size * 0.51) / (size * 0.45);
      const inOval = nx * nx + ny * ny <= 1.0;

      const inLeftEye = ((x - size * 0.34) / (size * 0.12)) ** 2 + ((y - size * 0.36) / (size * 0.075)) ** 2 <= 1.0;
      const inRightEye = ((x - size * 0.66) / (size * 0.12)) ** 2 + ((y - size * 0.36) / (size * 0.075)) ** 2 <= 1.0;
      const inMouth = ((x - size * 0.50) / (size * 0.15)) ** 2 + ((y - size * 0.74) / (size * 0.07)) ** 2 <= 1.0;

      if (inOval && !inLeftEye && !inRightEye && !inMouth && isSkinPixel(r, g, b)) {
        skinMask[idx] = 1;
        skinCount++;
      }
    }
  }

  const meanLum = lumSum / nPx;
  const skinRatio = skinCount / nPx;

  // Compute Laplacian sharpness on grayscale
  let lapSum = 0;
  let lapSq = 0;
  let lapN = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      const lv = gray[i - size] + gray[i + size] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      lapSum += lv;
      lapSq += lv * lv;
      lapN++;
    }
  }
  const lapMean = lapSum / Math.max(lapN, 1);
  const lapVar = lapSq / Math.max(lapN, 1) - lapMean * lapMean;

  const isQualityBad =
    imageRecord.qualityScore < 45 ||
    skinRatio < 0.16 ||
    meanLum < 42 ||
    meanLum > 224 ||
    darkCount / nPx > 0.52 ||
    brightCount / nPx > 0.48 ||
    lapVar < 22;

  if (isQualityBad) {
    return {
      id: analysisId,
      userId,
      imageId: imageRecord.id,
      imageThumbnailUrl: imageRecord.originalImageUrl,
      processedImageUrl: imageRecord.processedImageUrl,
      status: "insufficient_quality",
      analysisStatus: "INVALID_IMAGE",
      analysisMethod: "NONE",
      analysisVersion: "cv_v2_canvas",
      fallbackReason: "Image quality or visible facial skin area is insufficient.",
      modelInfo: {
        name: "Canvas-Regional-CV-v2",
        version: "cv_v2",
        architecture: "Browser-Canvas-CV",
        modelAvailable: false,
        modelStatus: "unavailable",
        isDemoMode: true,
        analysisMethod: "NONE",
        statusLabel: "Insufficient Image Quality",
        fallbackReason: INSUFFICIENT_MSG,
        inferenceDevice: "Browser-Canvas",
      },
      featureAvailability: {
        face_detection: skinRatio >= 0.16,
        skin_segmentation: false,
        texture_analysis: false,
        regional_analysis: false,
        ml_skin_type_model: false,
        ml_concern_model: false,
      },
      skinTypeResult: {
        key: "insufficient_evidence",
        label: "Insufficient visual evidence",
        confidence: null,
        evidence: INSUFFICIENT_MSG,
      },
      scores: {
        acne_like: 0,
        pigmentation: 0,
        dark_spots: 0,
        redness: 0,
        dryness: 0,
        oiliness: 0,
        uneven_texture: 0,
      },
      characteristicDetails: [],
      strongFindings: [],
      regionalAnalysis: {},
      summary: INSUFFICIENT_MSG,
      overallConfidence: 0,
      explainability: {
        method: "Canvas-CV-Validation",
        label: "Image Quality Rejected",
        featureExplanations: [INSUFFICIENT_MSG],
        disclaimer: "SkinSense AI does not fabricate results for unclear or non-facial images.",
      },
      createdAt: now,
      updatedAt: now,
    };
  }

  // Extract regional signals for 5 zones + global skin mask
  const zoneDefs: Record<string, { label: string; x1: number; y1: number; x2: number; y2: number }> = {
    forehead: { label: "Forehead", x1: 0.24, y1: 0.09, x2: 0.76, y2: 0.28 },
    left_cheek: { label: "Left Cheek", x1: 0.13, y1: 0.44, x2: 0.39, y2: 0.70 },
    right_cheek: { label: "Right Cheek", x1: 0.61, y1: 0.44, x2: 0.87, y2: 0.70 },
    nose: { label: "Nose", x1: 0.41, y1: 0.36, x2: 0.59, y2: 0.59 },
    chin: { label: "Chin", x1: 0.33, y1: 0.79, x2: 0.67, y2: 0.94 },
  };

  // Precompute local 9x9 box blur luminance for spot/highlight/detrend contrast
  const localBlur = new Float32Array(nPx);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0;
      let c = 0;
      for (let dy = -4; dy <= 4; dy += 2) {
        const yy = clamp(y + dy, 0, size - 1);
        for (let dx = -4; dx <= 4; dx += 2) {
          const xx = clamp(x + dx, 0, size - 1);
          s += gray[yy * size + xx];
          c++;
        }
      }
      localBlur[y * size + x] = s / c;
    }
  }

  function evalRegion(x1r: number, y1r: number, x2r: number, y2r: number) {
    const x1 = Math.floor(x1r * size);
    const x2 = Math.floor(x2r * size);
    const y1 = Math.floor(y1r * size);
    const y2 = Math.floor(y2r * size);

    const lums: number[] = [];
    const reds: number[] = [];
    let specCount = 0;
    let redCount = 0;
    let spotCount = 0;
    let poreCount = 0;
    let acneCount = 0;
    let texSum = 0;
    let satSum = 0;
    let count = 0;

    for (let y = Math.max(1, y1); y < Math.min(size - 1, y2); y++) {
      for (let x = Math.max(1, x1); x < Math.min(size - 1, x2); x++) {
        const idx = y * size + x;
        if (!skinMask[idx]) continue;
        count++;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const l = gray[idx];
        const lb = localBlur[idx];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

        lums.push(l);
        reds.push(aEst[idx]);
        satSum += sat;

        const micro = Math.abs(l - lb);
        texSum += micro;

        if ((l - lb > 14 && l > 165 && sat < 0.34) || (maxC > 224 && sat < 0.25)) specCount++;
        const redEx = r - 0.5 * (g + b);
        if (redEx > 26) redCount++;
        if (redEx > 24 && micro > 3.2) acneCount++;
        if (lb - l > 11) spotCount++;
        if (lb - l > 4 && lb - l < 13) poreCount++;
      }
    }

    if (count < 40) return null;
    const meanL = lums.reduce((a, b) => a + b, 0) / count;
    const meanR = reds.reduce((a, b) => a + b, 0) / count;
    const meanSat = satSum / count;
    const meanTex = texSum / count;
    const varL = lums.reduce((s, v) => s + (v - meanL) ** 2, 0) / count;
    const stdL = Math.sqrt(varL);

    const oiliness = clamp((specCount / count) * 6.5, 0.06, 0.94);
    const redness = clamp(((meanR - 142) / 22) * 0.45 + (redCount / count) * 1.4, 0.06, 0.94);
    const uneven_texture = clamp((meanTex - 1.5) / 5.5, 0.06, 0.92);
    const dryness = clamp(((meanTex - 1.6) / 4.8) * clamp(1 - oiliness * 0.85, 0.15, 1), 0.06, 0.90);
    const dark_spots = clamp((spotCount / count) * 11.0, 0.06, 0.92);
    const pigmentation = clamp(((stdL - 10) / 36) * 0.65 + dark_spots * 0.35, 0.06, 0.92);
    const uneven_tone = clamp(pigmentation * 0.65 + redness * 0.35, 0.06, 0.92);
    const visible_pores = clamp((poreCount / count) * 5.0, 0.06, 0.90);
    const acne_like = clamp((acneCount / count) * 13.0 + (redness > 0.42 ? 0.12 : 0), 0.06, 0.92);
    const dullness = clamp(((0.30 - meanSat) / 0.25) * 0.5 + ((145 - meanL) / 90) * 0.3, 0.06, 0.88);

    const regionSignals: Record<string, number> = {
      oiliness: Number(oiliness.toFixed(2)),
      dryness: Number(dryness.toFixed(2)),
      redness: Number(redness.toFixed(2)),
      uneven_texture: Number(uneven_texture.toFixed(2)),
      visible_pores: Number(visible_pores.toFixed(2)),
      dark_spots: Number(dark_spots.toFixed(2)),
      pigmentation: Number(pigmentation.toFixed(2)),
      uneven_tone: Number(uneven_tone.toFixed(2)),
      acne_like: Number(acne_like.toFixed(2)),
      dullness: Number(dullness.toFixed(2)),
    };

    return {
      coveragePct: Math.round((count / Math.max(1, (x2 - x1) * (y2 - y1))) * 100),
      signals: regionSignals,
    };
  }

  const globalRes = evalRegion(0, 0, 1, 1);
  const globalSignals = globalRes?.signals || {
    oiliness: 0.2,
    dryness: 0.2,
    redness: 0.2,
    uneven_texture: 0.2,
    visible_pores: 0.2,
    dark_spots: 0.2,
    pigmentation: 0.2,
    uneven_tone: 0.2,
    acne_like: 0.15,
    dullness: 0.2,
  };

  const regionalAnalysis: Record<string, RegionalSignalSummary> = {};
  for (const [key, def] of Object.entries(zoneDefs)) {
    const zr = evalRegion(def.x1, def.y1, def.x2, def.y2);
    if (zr) {
      const sorted = Object.entries(zr.signals).sort((a, b) => b[1] - a[1]);
      const [domKey, domVal] = sorted[0];
      regionalAnalysis[key] = {
        region: def.label,
        coveragePct: zr.coveragePct,
        dominantKey: domKey,
        dominantSignal: domKey.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
        dominantLevel: domVal >= 0.58 ? "High" : domVal >= 0.36 ? "Moderate" : "Low",
        dominantScore: domVal,
        signals: zr.signals,
      };
    }
  }

  // Classify skin type from regional T-zone vs cheek signals
  const tzoneOil =
    ((regionalAnalysis.forehead?.signals.oiliness ?? globalSignals.oiliness) +
      (regionalAnalysis.nose?.signals.oiliness ?? globalSignals.oiliness)) /
    2;
  const cheekOil =
    ((regionalAnalysis.left_cheek?.signals.oiliness ?? globalSignals.oiliness) +
      (regionalAnalysis.right_cheek?.signals.oiliness ?? globalSignals.oiliness)) /
    2;
  const cheekDry =
    ((regionalAnalysis.left_cheek?.signals.dryness ?? globalSignals.dryness) +
      (regionalAnalysis.right_cheek?.signals.dryness ?? globalSignals.dryness)) /
    2;
  const cheekRed =
    ((regionalAnalysis.left_cheek?.signals.redness ?? globalSignals.redness) +
      (regionalAnalysis.right_cheek?.signals.redness ?? globalSignals.redness)) /
    2;

  const oilDiff = tzoneOil - cheekOil;
  const scoresByType: Record<string, number> = {
    oily: globalSignals.oiliness * 0.6 + tzoneOil * 0.25 + cheekOil * 0.15,
    dry: globalSignals.dryness * 0.6 + cheekDry * 0.35,
    combination: tzoneOil * 0.45 + Math.max(0, oilDiff) * 1.2 + cheekDry * 0.2 + (oilDiff >= 0.12 ? 0.15 : 0),
    sensitive: globalSignals.redness * 0.55 + cheekRed * 0.45,
    normal: 0.6 - Math.abs(globalSignals.oiliness - 0.25) * 0.9 - Math.abs(globalSignals.dryness - 0.2) * 0.9 - Math.max(0, globalSignals.redness - 0.3) * 1.1,
  };
  const rankedTypes = Object.entries(scoresByType).sort((a, b) => b[1] - a[1]);
  const topTypeKey = rankedTypes[0][0];
  const margin = rankedTypes[0][1] - rankedTypes[1][1];
  const typeLabelMap: Record<string, string> = {
    normal: "Normal",
    dry: "Dry",
    oily: "Oily",
    combination: "Combination",
    sensitive: "Sensitive / Reactive Tendency",
  };
  const stConf = Math.round(clamp(40 + imageRecord.qualityScore * 0.25 + skinRatio * 20 + margin * 40, 42, 89));

  const skinTypeResult: SkinTypeClassification = {
    key: topTypeKey,
    label: typeLabelMap[topTypeKey] || "Normal",
    confidence: stConf,
    tzoneOiliness: Number(tzoneOil.toFixed(2)),
    cheekOiliness: Number(cheekOil.toFixed(2)),
    cheekDryness: Number(cheekDry.toFixed(2)),
    evidence: `T-zone oiliness (${Math.round(tzoneOil * 100)}%) vs cheek oiliness (${Math.round(cheekOil * 100)}%), cheek dryness (${Math.round(cheekDry * 100)}%), and redness (${Math.round(cheekRed * 100)}%).`,
  };

  // Generate pixel-accurate visual signal overlay on Canvas
  const overlayCanvas = document.createElement("canvas");
  overlayCanvas.width = size;
  overlayCanvas.height = size;
  const octx = overlayCanvas.getContext("2d");
  let overlayUrl: string | undefined;
  if (octx) {
    octx.drawImage(img, 0, 0, size, size);
    const oData = octx.getImageData(0, 0, size, size);
    const px = oData.data;
    for (let i = 0; i < nPx; i++) {
      if (!skinMask[i]) continue;
      const p = i * 4;
      const r = px[p];
      const g = px[p + 1];
      const b = px[p + 2];
      const l = gray[i];
      const lb = localBlur[i];
      if (globalSignals.redness >= 0.34 && r - 0.5 * (g + b) > 26) {
        px[p] = Math.min(255, Math.round(r * 0.55 + 235 * 0.45));
        px[p + 1] = Math.round(g * 0.55 + 65 * 0.45);
        px[p + 2] = Math.round(b * 0.55 + 75 * 0.45);
      } else if ((globalSignals.dark_spots >= 0.34 || globalSignals.pigmentation >= 0.34) && lb - l > 11) {
        px[p] = Math.min(255, Math.round(r * 0.55 + 245 * 0.45));
        px[p + 1] = Math.round(g * 0.55 + 175 * 0.45);
        px[p + 2] = Math.round(b * 0.55 + 40 * 0.45);
      } else if (globalSignals.oiliness >= 0.34 && l - lb > 14 && l > 165) {
        px[p] = Math.round(r * 0.55 + 50 * 0.45);
        px[p + 1] = Math.min(255, Math.round(g * 0.55 + 215 * 0.45));
        px[p + 2] = Math.min(255, Math.round(b * 0.55 + 240 * 0.45));
      }
    }
    octx.putImageData(oData, 0, 0);
    octx.strokeStyle = "rgba(45, 212, 191, 0.7)";
    octx.lineWidth = 1;
    for (const def of Object.values(zoneDefs)) {
      octx.strokeRect(def.x1 * size, def.y1 * size, (def.x2 - def.x1) * size, (def.y2 - def.y1) * size);
    }
    overlayUrl = overlayCanvas.toDataURL("image/jpeg", 0.9);
  }

  const concernLabels: Record<string, [string, string]> = {
    oiliness: ["Oiliness", "Specular reflection and surface shine across evaluated facial zones."],
    dryness: ["Dryness", "Fine-scale surface roughness with reduced lipid sheen."],
    uneven_texture: ["Uneven Texture", "Elevated local skin surface micro-relief variation."],
    redness: ["Redness", "Elevated red chromaticity relative to baseline skin tone."],
    pigmentation: ["Pigmentation", "Regional luminance and melanin variation across facial zones."],
    dark_spots: ["Dark Spots", "Discrete localized spots darker than surrounding skin."],
    uneven_tone: ["Uneven Tone", "Combined regional tone variance and redness shifts."],
    acne_like: ["AI-observed acne-like appearance", "Clustered redness paired with surface texture irregularity."],
    visible_pores: ["Visible Pores", "Micro-pit pore-scale contrast density in central zones."],
    dullness: ["Dullness", "Muted chromatic saturation and compressed luminance vitality."],
  };

  const details: CharacteristicDetail[] = Object.entries(concernLabels).map(([key, [name, desc]]) => {
    const val = globalSignals[key] ?? 0.1;
    const regMatches = Object.values(regionalAnalysis)
      .filter((r) => (r.signals[key] ?? 0) >= 0.36)
      .sort((a, b) => (b.signals[key] ?? 0) - (a.signals[key] ?? 0))
      .slice(0, 3)
      .map((r) => r.region);

    const statusFlag: CharacteristicDetail["status"] =
      val < 0.30 ? "insufficient_evidence" : val < 0.45 ? "low_signal" : "detected";
    const conf =
      statusFlag === "insufficient_evidence"
        ? Math.round(clamp(28 + imageRecord.qualityScore * 0.2, 25, 48))
        : Math.round(clamp(44 + imageRecord.qualityScore * 0.24 + val * 22, 48, 90));

    return {
      key,
      name,
      score: val,
      percentage: Math.round(val * 100),
      level: val >= 0.64 ? "Prominent" : val >= 0.45 ? "Moderate" : "Low",
      signalStrength: val < 0.30 ? "Not clearly detected" : val >= 0.64 ? "Prominent" : val >= 0.45 ? "Moderate" : "Low",
      status: statusFlag,
      confidence: conf,
      affectedRegions: regMatches,
      isStrongFinding: statusFlag === "detected",
      evidence:
        statusFlag === "insufficient_evidence"
          ? `Insufficient visual evidence for ${name.toLowerCase()} in current scan.`
          : `${desc} Peak signal in ${regMatches.join(" + ") || "Evaluated facial skin"}.`,
      description: desc,
    };
  });

  details.sort((a, b) => b.score - a.score);
  const strongFindings = details.filter((d) => d.isStrongFinding);

  const scores: SkinCharacteristicsScores = {
    acne_like: globalSignals.acne_like,
    pigmentation: globalSignals.pigmentation,
    dark_spots: globalSignals.dark_spots,
    redness: globalSignals.redness,
    dryness: globalSignals.dryness,
    oiliness: globalSignals.oiliness,
    uneven_texture: globalSignals.uneven_texture,
    uneven_tone: globalSignals.uneven_tone,
    visible_pores: globalSignals.visible_pores,
    dullness: globalSignals.dullness,
  };

  return {
    id: analysisId,
    userId,
    imageId: imageRecord.id,
    imageThumbnailUrl: imageRecord.originalImageUrl,
    processedImageUrl: imageRecord.processedImageUrl,
    status: "completed",
    analysisStatus: imageRecord.qualityScore < 62 ? "LOW_CONFIDENCE" : "PARTIAL",
    analysisMethod: "CV_BASELINE",
    analysisVersion: "cv_v2_canvas",
    fallbackReason: "FastAPI CV backend unavailable; executed browser Canvas regional CV baseline.",
    modelInfo: {
      name: "Canvas-Regional-CV-v2",
      version: "cv_v2",
      architecture: "Browser-Canvas-CV",
      modelAvailable: false,
      modelStatus: "unavailable",
      isDemoMode: true,
      analysisMethod: "CV_BASELINE",
      statusLabel: "AI-Assisted Visual Estimation (CV Baseline)",
      fallbackReason: "Using browser CV baseline because ML backend service is unreachable.",
      inferenceDevice: "Browser-Canvas",
    },
    featureAvailability: {
      face_detection: true,
      skin_segmentation: true,
      texture_analysis: true,
      regional_analysis: true,
      ml_skin_type_model: false,
      ml_concern_model: false,
    },
    skinTypeResult,
    scores,
    characteristicDetails: details,
    strongFindings,
    regionalAnalysis,
    overallConfidence: stConf,
    summary: `AI-assisted visual estimation (CV Baseline) indicates ${skinTypeResult.label} tendency (${stConf}% confidence). ${strongFindings.length > 0 ? `Primary visual cues: ${strongFindings.slice(0, 3).map((s) => s.name.toLowerCase()).join(", ")}.` : "No prominent concern spikes detected."}`,
    explainability: {
      method: "Canvas-Regional-Mask",
      heatmapDataUrl: overlayUrl,
      label: "Visual Signal & Region Overlay",
      featureExplanations: [
        ...strongFindings.slice(0, 3).map((f) => `${f.name} (${f.signalStrength}, ${f.confidence}%): ${f.evidence}`),
        `Skin Type Estimation (${skinTypeResult.label}): ${skinTypeResult.evidence}`,
      ],
      disclaimer:
        "Visual Signal Overlay highlights actual skin pixels contributing to detected signals. This is an AI-assisted visual estimation, not a medical diagnosis.",
    },
    questionnaireContext: {
      skinType: profile?.skinType,
      sensitivity: profile?.sensitivity,
      currentRoutine: profile?.currentRoutine,
      reportedConcerns: profile?.concerns || [],
      matchedConcerns: strongFindings
        .filter((f) => (profile?.concerns || []).some((c) => f.key.includes(c) || c.includes(f.key as string)))
        .map((f) => f.name),
      additionalVisualFindings: strongFindings
        .filter((f) => !(profile?.concerns || []).some((c) => f.key.includes(c) || c.includes(f.key as string)))
        .map((f) => f.name),
    },
    createdAt: now,
    updatedAt: now,
  };
}
