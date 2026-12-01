"""
SkinSense AI - Real Computer Vision Skin Analysis Pipeline (cv_v2 -> Skin-Masked)
Implements multi-stage OpenCV + MediaPipe Facial Landmark processing:
1. Image Validation & Comprehensive Quality Assessment (NO_FACE / MULTIPLE_FACES / LOW_IMAGE_QUALITY)
2. Controlled Face Crop & Roll Alignment
3. Facial Landmark Detection + Facial Skin Region Mask
4. Explicit Non-Skin Exclusion (Hair, Eyes, Eyebrows, Lips, Teeth, Neck, Shirt, Background)
5. Skin-Only Lighting / Color Normalization & Noise Reduction (zero background bleed)
6. Multi-Region Analysis (Forehead, Left Cheek, Right Cheek, Nose, Chin)
7. Masked Skin Feature Extraction, Skin-Type & Concern Classification
8. Masked Grad-CAM Visualization (zero activation outside valid facial skin)
"""

from __future__ import annotations

import logging
import os
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from services.gradcam_service import generate_masked_gradcam
from services.skin_segmentation import (
    HAS_OPENCV,
    INSUFFICIENT_SKIN_MESSAGE,
    LOW_QUALITY_MESSAGE,
    MULTIPLE_FACES_MESSAGE,
    NO_FACE_MESSAGE,
    align_and_crop_face as seg_align_and_crop_face,
    apply_skin_mask,
    build_segmentation_debug_visuals,
    create_facial_skin_mask,
    detect_face_and_quality as seg_detect_face_and_quality,
    encode_image_data_url,
)

if HAS_OPENCV:
    import cv2

logger = logging.getLogger("skinsense.cv_pipeline")

CV_PIPELINE_VERSION = "cv_v3_masked"
INSUFFICIENT_QUALITY_MESSAGE = LOW_QUALITY_MESSAGE


def _encode_bgr_to_data_url(image: np.ndarray, quality: int = 90) -> str:
    return encode_image_data_url(image, fmt="jpg", quality=quality)


def detect_faces_and_quality(image: np.ndarray) -> Dict[str, Any]:
    """Delegates to skin_segmentation.detect_face_and_quality (MediaPipe + OpenCV Haar)."""
    return seg_detect_face_and_quality(image)


def align_and_crop_face(
    image: np.ndarray,
    quality_info: Dict[str, Any],
    target_size: Tuple[int, int] = (512, 512),
) -> np.ndarray:
    """Delegates to tight face crop & roll alignment."""
    return seg_align_and_crop_face(image, quality_info, target_size=target_size)


def segment_skin_and_regions(aligned_face: np.ndarray) -> Tuple[np.ndarray, Dict[str, np.ndarray]]:
    """Backward-compatible wrapper returning `(final_skin_mask, regions)`."""
    seg = create_facial_skin_mask(aligned_face)
    return seg["final_skin_mask"], seg["regions"]


def normalize_skin_lighting(skin_only_filter_bgr: np.ndarray, skin_mask: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Runs white-balance and bilateral smoothing STRICTLY on `skin_only_filter_bgr`
    (where pixels outside `skin_mask` are already replaced by valid-skin median fill),
    preventing non-skin pixels from affecting local illumination or histogram normalization.
    """
    if not HAS_OPENCV:
        return skin_only_filter_bgr.copy(), skin_only_filter_bgr.copy()

    wb = skin_only_filter_bgr.astype(np.float32)
    valid = skin_mask > 0
    if np.sum(valid) > 300:
        b_mean = float(np.mean(wb[:, :, 0][valid]))
        g_mean = float(np.mean(wb[:, :, 1][valid]))
        r_mean = float(np.mean(wb[:, :, 2][valid]))
        lum_avg = (b_mean + g_mean + r_mean) / 3.0
        targets = [lum_avg * 0.95, lum_avg * 0.99, lum_avg * 1.06]
        for ch_idx, (ch_mean, tgt) in enumerate(zip([b_mean, g_mean, r_mean], targets)):
            if ch_mean > 10.0:
                gain = 1.0 + 0.55 * ((tgt / ch_mean) - 1.0)
                gain = float(np.clip(gain, 0.84, 1.16))
                wb[:, :, ch_idx] = np.clip(wb[:, :, ch_idx] * gain, 0, 255)
    wb_u8 = wb.astype(np.uint8)

    lab = cv2.cvtColor(wb_u8, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=1.2, tileGridSize=(8, 8))
    l_eq = clahe.apply(l_ch)
    l_blend = cv2.addWeighted(l_ch, 0.65, l_eq, 0.35, 0)
    norm_bgr = cv2.cvtColor(cv2.merge((l_blend, a_ch, b_ch)), cv2.COLOR_LAB2BGR)
    denoised = cv2.bilateralFilter(norm_bgr, d=3, sigmaColor=14, sigmaSpace=14)

    return wb_u8, denoised


def _extract_zone_features(wb_bgr: np.ndarray, norm_bgr: np.ndarray, zone_mask: np.ndarray) -> Dict[str, float]:
    """Extracts measurable CV features strictly over valid skin pixels inside a facial mask/region."""
    valid = zone_mask > 0
    pixel_count = int(np.sum(valid))
    total_area = max(int(zone_mask.size), 1)
    coverage = pixel_count / float(total_area)

    if pixel_count < 80:
        return {
            "pixel_count": float(pixel_count),
            "coverage": 0.0,
            "specular_ratio": 0.0,
            "shine_index": 0.0,
            "redness_mean_a": 0.0,
            "redness_excess_ratio": 0.0,
            "texture_highpass": 0.0,
            "sobel_energy": 0.0,
            "pore_density": 0.0,
            "dryness_index": 0.0,
            "dark_spot_ratio": 0.0,
            "pigmentation_var": 0.0,
            "acne_hotspot_ratio": 0.0,
            "dullness_index": 0.0,
        }

    lab_wb = cv2.cvtColor(wb_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    hsv_wb = cv2.cvtColor(wb_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    lab_norm = cv2.cvtColor(norm_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)

    L_wb, a_wb, b_wb = cv2.split(lab_wb)
    _, S_hsv, V_hsv = cv2.split(hsv_wb)
    L_norm, _, _ = cv2.split(lab_norm)

    # 1. Oiliness / specular highlights (sharp localized bright peaks with low saturation)
    med_L = float(np.median(L_wb[valid]))
    med_S = float(np.median(S_hsv[valid]))
    blur_L15 = cv2.GaussianBlur(L_wb, (15, 15), 0)
    local_bright_jump = L_wb - blur_L15
    specular_mask = valid & (
        ((local_bright_jump > 14.5) & (L_wb > max(155.0, med_L + 16.0)) & (S_hsv < max(82.0, med_S * 0.88)))
        | ((V_hsv > 224.0) & (S_hsv < 68.0))
    )
    specular_ratio = float(np.sum(specular_mask) / pixel_count)
    p97_L = float(np.percentile(L_wb[valid], 97))
    shine_index = float(np.clip((specular_ratio * 6.5) + max(0.0, (p97_L - med_L - 26.0) / 55.0), 0.0, 1.0))

    # 2. Redness (LAB a* channel + localized erythema skew over user's neutral baseline)
    mean_a = float(np.mean(a_wb[valid]))
    med_a = float(np.median(a_wb[valid]))
    p90_a = float(np.percentile(a_wb[valid], 90))
    b_ch = wb_bgr[:, :, 0].astype(np.float32)
    g_ch = wb_bgr[:, :, 1].astype(np.float32)
    r_ch = wb_bgr[:, :, 2].astype(np.float32)
    red_excess = r_ch - 0.5 * (g_ch + b_ch)
    red_pixels = valid & (a_wb > 140.5) & (red_excess > 20.0)
    redness_excess_ratio = float(np.sum(red_pixels) / pixel_count)
    # Local vascular flushing clusters (pixels noticeably redder than neutral skin median)
    local_red_spike = valid & (a_wb > max(139.0, med_a + 3.0)) & (red_excess > 16.0)
    local_red_ratio = float(np.sum(local_red_spike) / pixel_count)
    a_skew = max(0.0, (p90_a - med_a - 2.2) / 9.0)
    a_elev = max(0.0, (mean_a - 138.5) / 13.0) + max(0.0, (p90_a - 142.0) / 14.0)
    redness_signal = float(np.clip(a_elev * 0.35 + redness_excess_ratio * 1.15 + local_red_ratio * 1.35 + a_skew * 0.30, 0.0, 1.0))

    # 3. Texture & Pores (band-pass micro-relief on white-balanced L* to retain true fine texture)
    blur_L5 = cv2.GaussianBlur(L_wb, (5, 5), 0)
    blur_L11 = cv2.GaussianBlur(L_wb, (11, 11), 0)
    micro_hp = np.abs(L_wb - blur_L5)
    texture_highpass = float(np.mean(micro_hp[valid]))

    gx = cv2.Sobel(L_norm, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(L_norm, cv2.CV_32F, 0, 1, ksize=3)
    grad_mag = np.sqrt(gx * gx + gy * gy)
    sobel_energy = float(np.mean(grad_mag[valid]))

    # Pore-scale tiny dark pits (blur_L11 - L_wb between 3.5 and 14)
    pit_diff = blur_L11 - L_wb
    pore_mask = valid & (pit_diff > 3.5) & (pit_diff < 14.5)
    pore_density = float(np.sum(pore_mask) / pixel_count)

    # 4. Dryness (elevated micro-roughness / matte fine contrast WITHOUT specular oil shine)
    matte_factor = float(np.clip(1.0 - shine_index * 0.80, 0.15, 1.0))
    fine_lap = np.abs(cv2.Laplacian(L_wb, cv2.CV_32F))
    fine_contrast = float(np.mean(fine_lap[valid]))
    dryness_raw = ((max(0.0, fine_contrast - 2.6) / 8.8) * 0.55 + (max(0.0, texture_highpass - 0.95) / 2.75) * 0.45) * matte_factor
    dryness_index = float(np.clip(dryness_raw, 0.0, 1.0))

    # 5. Dark Spots (localized macules noticeably darker than local skin surround)
    spot_diff = blur_L15 - L_wb
    spot_mask = (valid & (spot_diff > 10.5)).astype(np.uint8)
    # Filter noise via connected components (12px to 1600px area)
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(spot_mask, connectivity=8)
    valid_spot_pixels = 0
    spot_count = 0
    for lbl in range(1, num_labels):
        area = int(stats[lbl, cv2.CC_STAT_AREA])
        if 12 <= area <= 1600:
            valid_spot_pixels += area
            spot_count += 1
    dark_spot_ratio = valid_spot_pixels / float(pixel_count)

    # 6. Pigmentation & Uneven Tone (illumination-detrended melanin variation so 3D facial shadows aren't counted as spots)
    blur_L65 = cv2.GaussianBlur(L_wb, (65, 65), 0)
    blur_b65 = cv2.GaussianBlur(b_wb, (65, 65), 0)
    detrend_L = L_wb - blur_L65
    detrend_b = b_wb - blur_b65
    std_detrend_L = float(np.std(detrend_L[valid]))
    std_detrend_b = float(np.std(detrend_b[valid]))
    iqr_detrend_L = float(np.percentile(detrend_L[valid], 85) - np.percentile(detrend_L[valid], 15))
    pigmentation_var = float(
        np.clip(
            (max(0.0, std_detrend_L - 3.0) / 14.0) * 0.45
            + (max(0.0, std_detrend_b - 1.2) / 6.5) * 0.25
            + (max(0.0, iqr_detrend_L - 5.5) / 24.0) * 0.30,
            0.0,
            1.0,
        )
    )

    # 7. Acne-like appearance (clustered local erythema + localized bump/macule contrast)
    med_a = float(np.median(a_wb[valid]))
    inflamed_mask = (valid & (a_wb > max(141.0, med_a + 6.0)) & ((micro_hp > 1.8) | (spot_diff > 4.5))).astype(np.uint8)
    n_acne, _, acne_stats, _ = cv2.connectedComponentsWithStats(inflamed_mask, connectivity=8)
    acne_px = 0
    for lbl in range(1, n_acne):
        area = int(acne_stats[lbl, cv2.CC_STAT_AREA])
        if 8 <= area <= 1100:
            acne_px += area
    acne_hotspot_ratio = acne_px / float(pixel_count)

    # 8. Dullness (muted saturation & flat luminance vitality)
    dullness_index = float(np.clip((max(0.0, 70.0 - med_S) / 55.0) * 0.45 + (max(0.0, 140.0 - med_L) / 85.0) * 0.25 + matte_factor * 0.30, 0.0, 1.0))

    return {
        "pixel_count": float(pixel_count),
        "coverage": round(coverage, 3),
        "specular_ratio": round(specular_ratio, 4),
        "shine_index": round(shine_index, 3),
        "redness_mean_a": round(mean_a, 2),
        "redness_excess_ratio": round(redness_excess_ratio, 4),
        "redness_signal": round(redness_signal, 3),
        "texture_highpass": round(texture_highpass, 3),
        "sobel_energy": round(sobel_energy, 2),
        "pore_density": round(pore_density, 4),
        "dryness_index": round(dryness_index, 3),
        "dark_spot_ratio": round(dark_spot_ratio, 4),
        "pigmentation_var": round(pigmentation_var, 3),
        "acne_hotspot_ratio": round(acne_hotspot_ratio, 4),
        "dullness_index": round(dullness_index, 3),
    }


def _feature_scores_from_zone(zf: Dict[str, float]) -> Dict[str, float]:
    """Converts raw physical CV measurements into calibrated [0.0, 1.0] visual signal scores."""
    if zf.get("pixel_count", 0) < 80:
        return {}

    oiliness = float(np.clip(zf.get("shine_index", 0.0), 0.05, 0.95))
    dryness = float(np.clip(zf.get("dryness_index", 0.0), 0.05, 0.93))
    redness = float(np.clip(zf.get("redness_signal", 0.0), 0.05, 0.95))
    uneven_texture = float(np.clip(((zf.get("texture_highpass", 0.0) - 1.1) / 3.4) * 0.60 + ((zf.get("sobel_energy", 0.0) - 10.0) / 34.0) * 0.40, 0.06, 0.94))
    visible_pores = float(np.clip(zf.get("pore_density", 0.0) * 5.2, 0.05, 0.92))
    dark_spots = float(np.clip(zf.get("dark_spot_ratio", 0.0) * 12.5, 0.05, 0.94))
    pigmentation = float(np.clip(zf.get("pigmentation_var", 0.0) * 0.72 + dark_spots * 0.28, 0.06, 0.94))
    uneven_tone = float(np.clip(pigmentation * 0.65 + redness * 0.35, 0.06, 0.93))
    acne_like = float(np.clip(zf.get("acne_hotspot_ratio", 0.0) * 14.0 + (redness * 0.18 if zf.get("acne_hotspot_ratio", 0.0) > 0.008 else 0.0), 0.05, 0.94))
    dullness = float(np.clip(zf.get("dullness_index", 0.0) * 0.85, 0.06, 0.90))

    return {
        "oiliness": round(oiliness, 3),
        "dryness": round(dryness, 3),
        "redness": round(redness, 3),
        "uneven_texture": round(uneven_texture, 3),
        "visible_pores": round(visible_pores, 3),
        "dark_spots": round(dark_spots, 3),
        "pigmentation": round(pigmentation, 3),
        "uneven_tone": round(uneven_tone, 3),
        "acne_like": round(acne_like, 3),
        "dullness": round(dullness, 3),
    }


def _generate_visual_overlay(
    wb_bgr: np.ndarray,
    skin_mask: np.ndarray,
    regions: Dict[str, np.ndarray],
    global_scores: Dict[str, float],
) -> str:
    """
    Generates an evidence-faithful visual overlay highlighting ONLY actual detected skin regions:
    - Red/coral: localized redness / acne-like hotspots (if redness/acne detected)
    - Amber/gold: dark spot / pigmentation clusters (if spots/pigmentation detected)
    - Cyan: specular shine / oiliness hotspots (if oiliness detected)
    - Soft teal contours: segmented skin mask boundary & anatomical facial zones
    """
    if not HAS_OPENCV:
        return _encode_bgr_to_data_url(wb_bgr)

    overlay = wb_bgr.copy()
    valid = skin_mask > 0
    lab = cv2.cvtColor(wb_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    L_ch, a_ch, _ = cv2.split(lab)
    hsv = cv2.cvtColor(wb_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    _, S_ch, V_ch = cv2.split(hsv)

    med_L = float(np.median(L_ch[valid])) if np.any(valid) else 128.0
    med_a = float(np.median(a_ch[valid])) if np.any(valid) else 135.0
    med_S = float(np.median(S_ch[valid])) if np.any(valid) else 60.0

    blur_L15 = cv2.GaussianBlur(L_ch, (21, 21), 0)

    # Layer color tints strictly on detected active pixels inside skin_mask
    tint_layer = overlay.astype(np.float32)

    if global_scores.get("redness", 0) >= 0.34 or global_scores.get("acne_like", 0) >= 0.34:
        red_px = valid & (a_ch > max(141.0, med_a + 5.5))
        # BGR coral-red highlight
        tint_layer[red_px] = tint_layer[red_px] * 0.55 + np.array([75.0, 65.0, 235.0]) * 0.45

    if global_scores.get("dark_spots", 0) >= 0.34 or global_scores.get("pigmentation", 0) >= 0.34:
        spot_px = valid & ((blur_L15 - L_ch) > 8.5)
        # BGR warm amber highlight
        tint_layer[spot_px] = tint_layer[spot_px] * 0.55 + np.array([40.0, 175.0, 245.0]) * 0.45

    if global_scores.get("oiliness", 0) >= 0.34:
        shine_px = valid & (((L_ch - blur_L15) > 10.5) & (S_ch < max(95.0, med_S * 0.96)) | ((V_ch > 212.0) & (S_ch < 80.0)))
        # BGR cyan shine highlight
        tint_layer[shine_px] = tint_layer[shine_px] * 0.55 + np.array([235.0, 205.0, 50.0]) * 0.45

    out = np.clip(tint_layer, 0, 255).astype(np.uint8)

    # Draw subtle skin boundary contour (teal)
    contours, _ = cv2.findContours(skin_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(out, contours, -1, (166, 184, 20), 1, lineType=cv2.LINE_AA)

    # Draw light region boxes & labels for anatomical zones
    h, w = out.shape[:2]
    zone_coords = {
        "Forehead": (int(w * 0.24), int(h * 0.09), int(w * 0.76), int(h * 0.28)),
        "L.Cheek": (int(w * 0.13), int(h * 0.44), int(w * 0.39), int(h * 0.70)),
        "R.Cheek": (int(w * 0.61), int(h * 0.44), int(w * 0.87), int(h * 0.70)),
        "Nose": (int(w * 0.41), int(h * 0.36), int(w * 0.59), int(h * 0.59)),
        "Chin": (int(w * 0.33), int(h * 0.79), int(w * 0.67), int(h * 0.94)),
    }
    for label, (x1, y1, x2, y2) in zone_coords.items():
        cv2.rectangle(out, (x1, y1), (x2, y2), (180, 200, 120), 1, lineType=cv2.LINE_AA)
        cv2.putText(out, label, (x1 + 4, y1 + 14), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (240, 255, 240), 1, cv2.LINE_AA)

    return _encode_bgr_to_data_url(out, quality=90)


def _classify_skin_type(
    global_scores: Dict[str, float],
    regional_scores: Dict[str, Dict[str, float]],
    quality_score: int,
    skin_coverage_ratio: float,
    questionnaire_data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Classifies skin type (Normal, Dry, Oily, Combination, Sensitive/Reactive tendency)
    primarily from regional T-zone vs cheek image signals, cross-checked with user questionnaire.
    """
    fh = regional_scores.get("forehead", {})
    ns = regional_scores.get("nose", {})
    lc = regional_scores.get("left_cheek", {})
    rc = regional_scores.get("right_cheek", {})
    ch = regional_scores.get("chin", {})

    tzone_oils = [z.get("oiliness", global_scores["oiliness"]) for z in [fh, ns] if z]
    cheek_oils = [z.get("oiliness", global_scores["oiliness"]) for z in [lc, rc] if z]
    cheek_drys = [z.get("dryness", global_scores["dryness"]) for z in [lc, rc] if z]
    cheek_reds = [z.get("redness", global_scores["redness"]) for z in [lc, rc] if z]

    tzone_oil = float(np.mean(tzone_oils)) if tzone_oils else global_scores["oiliness"]
    cheek_oil = float(np.mean(cheek_oils)) if cheek_oils else global_scores["oiliness"]
    cheek_dry = float(np.mean(cheek_drys)) if cheek_drys else global_scores["dryness"]
    cheek_red = float(np.mean(cheek_reds)) if cheek_reds else global_scores["redness"]

    oil_diff = tzone_oil - cheek_oil
    reported_st = (questionnaire_data or {}).get("skin_type", "").lower() if questionnaire_data else ""
    reported_sens = (questionnaire_data or {}).get("sensitivity", "").lower() if questionnaire_data else ""

    # Compute affinity scores for the 5 skin types strictly from measurable signals
    candidates = {
        "oily": max(0.0, (global_scores["oiliness"] * 0.55 + tzone_oil * 0.25 + cheek_oil * 0.20) - (0.20 if oil_diff > 0.12 and cheek_oil < 0.20 else 0.0)),
        "dry": max(0.0, (global_scores["dryness"] * 0.55 + cheek_dry * 0.35 + (1.0 - global_scores["oiliness"]) * 0.10)),
        "combination": max(0.0, (tzone_oil * 0.50 + max(0.0, oil_diff) * 1.35 + cheek_dry * 0.25)),
        "sensitive": max(0.0, (global_scores["redness"] * 0.55 + cheek_red * 0.45 + (0.14 if reported_sens == "high" else 0.0))),
        "normal": max(0.0, 0.60 - abs(global_scores["oiliness"] - 0.25) * 0.9 - abs(global_scores["dryness"] - 0.20) * 0.9 - max(0.0, max(global_scores["redness"], cheek_red) - 0.30) * 1.1),
    }

    # Explicit regional Combination trigger if T-zone significantly oilier than cheeks
    if oil_diff >= 0.12 and tzone_oil >= 0.22:
        candidates["combination"] += 0.18

    ranked = sorted(candidates.items(), key=lambda x: x[1], reverse=True)
    top_type, top_val = ranked[0]
    runner_up_val = ranked[1][1]
    margin = max(0.0, top_val - runner_up_val)

    label_map = {
        "normal": "Normal",
        "dry": "Dry",
        "oily": "Oily",
        "combination": "Combination",
        "sensitive": "Sensitive / Reactive Tendency",
    }

    # Evidence-based confidence (never fixed, reflects quality + coverage + margin + agreement)
    agreement_bonus = 6.0 if reported_st and (reported_st in top_type or top_type in reported_st) else 0.0
    raw_conf = (
        34.0
        + (quality_score * 0.28)
        + (min(skin_coverage_ratio, 0.70) * 20.0)
        + (min(margin, 0.35) * 45.0)
        + agreement_bonus
    )
    confidence = int(round(np.clip(raw_conf, 38, 92)))

    evidence = (
        f"T-zone oiliness ({int(tzone_oil * 100)}%) vs. cheek oiliness ({int(cheek_oil * 100)}%), "
        f"cheek dryness ({int(cheek_dry * 100)}%), and vascular redness ({int(cheek_red * 100)}%)."
    )

    return {
        "key": top_type,
        "label": label_map.get(top_type, top_type.title()),
        "confidence": confidence,
        "tzone_oiliness": round(tzone_oil, 3),
        "cheek_oiliness": round(cheek_oil, 3),
        "cheek_dryness": round(cheek_dry, 3),
        "evidence": evidence,
        "candidate_scores": {k: round(v, 3) for k, v in candidates.items()},
    }


def run_cv_skin_pipeline(
    image_bgr: np.ndarray,
    questionnaire_data: Optional[Dict[str, Any]] = None,
    include_debug: bool = False,
) -> Dict[str, Any]:
    """
    Executes the complete facial-skin-only CV pipeline on a BGR numpy image:
    1. Image Quality Validation & Face Detection (MediaPipe + OpenCV Haar)
    2. Tight Face Crop & Roll Alignment
    3. Facial Landmark Detection + Facial Skin Mask (Excluding hair/eyes/eyebrows/lips/teeth/neck/shirt/bg)
    4. Skin-Only Preprocessing & Regional Analysis (Forehead, Cheeks, Nose, Chin)
    5. Evidence-Based Skin Type & Concern Classification
    6. Strictly Skin-Masked Grad-CAM & Optional Developer Debug Stages
    """
    quality = detect_faces_and_quality(image_bgr)

    if not quality["is_valid"]:
        err_code = quality.get("error_code") or (
            "MULTIPLE_FACES"
            if quality.get("face_status") == "multiple_faces"
            else ("NO_FACE" if not quality.get("face_detected") else "LOW_IMAGE_QUALITY")
        )
        msg = (quality.get("errors") or [INSUFFICIENT_QUALITY_MESSAGE])[0]
        return {
            "analysis_status": "INVALID_IMAGE",
            "fallback_code": err_code,
            "analysis_method": "NONE",
            "analysis_version": CV_PIPELINE_VERSION,
            "model_status": "unavailable",
            "fallback_reason": msg,
            "image_quality": quality,
            "face_detected": bool(quality.get("face_detected", False)),
            "skin_mask_valid": False,
            "skin_coverage": 0.0,
            "skin_coverage_ratio": 0.0,
            "gradcam_status": "unavailable",
            "feature_availability": {
                "face_detection": bool(quality.get("face_detected", False)),
                "skin_segmentation": False,
                "texture_analysis": False,
                "regional_analysis": False,
                "ml_skin_type_model": False,
                "ml_concern_model": False,
            },
            "skin_type_result": {
                "key": "insufficient_evidence",
                "label": "Insufficient visual evidence",
                "confidence": None,
                "evidence": msg,
            },
            "scores": {},
            "concerns": [],
            "regional_analysis": {},
            "raw_features": {},
            "summary": msg,
            "overlay_data_url": None,
            "gradcam": {
                "gradcam_status": "unavailable",
                "method": "NONE",
                "heatmap_data_url": None,
                "outside_mask_max_activation": 0.0,
            },
            "debug_visuals": None,
        }

    # 1. Controlled Face Crop & Roll Alignment
    aligned_face = align_and_crop_face(image_bgr, quality, target_size=(512, 512))

    # 2. Facial Landmarks, Facial Skin Mask & Non-Skin Exclusions
    seg = create_facial_skin_mask(aligned_face)
    skin_mask = seg["final_skin_mask"]
    regions = seg["regions"]
    skin_coverage_ratio = float(seg["skin_coverage"])

    if not seg["skin_mask_valid"]:
        return {
            "analysis_status": "INVALID_IMAGE",
            "fallback_code": "INSUFFICIENT_SKIN_REGION",
            "analysis_method": "NONE",
            "analysis_version": CV_PIPELINE_VERSION,
            "model_status": "unavailable",
            "fallback_reason": INSUFFICIENT_SKIN_MESSAGE,
            "image_quality": quality,
            "face_detected": True,
            "skin_mask_valid": False,
            "skin_coverage": round(skin_coverage_ratio, 3),
            "skin_coverage_ratio": round(skin_coverage_ratio, 3),
            "gradcam_status": "unavailable",
            "feature_availability": {
                "face_detection": True,
                "skin_segmentation": False,
                "texture_analysis": False,
                "regional_analysis": False,
                "ml_skin_type_model": False,
                "ml_concern_model": False,
            },
            "skin_type_result": {
                "key": "insufficient_evidence",
                "label": "Insufficient visual evidence",
                "confidence": None,
                "evidence": INSUFFICIENT_SKIN_MESSAGE,
            },
            "scores": {},
            "concerns": [],
            "regional_analysis": {},
            "raw_features": {},
            "summary": INSUFFICIENT_SKIN_MESSAGE,
            "overlay_data_url": None,
            "gradcam": {
                "gradcam_status": "unavailable",
                "method": "NONE",
                "heatmap_data_url": None,
                "outside_mask_max_activation": 0.0,
            },
            "debug_visuals": (
                build_segmentation_debug_visuals(image_bgr, aligned_face, quality, seg)
                if include_debug
                else None
            ),
        }

    # 3. Skin-Only Tensor Construction + Mask-Normalized Lighting Normalization
    skin_only_visual, skin_only_filter = apply_skin_mask(aligned_face, skin_mask)
    wb_bgr, norm_bgr = normalize_skin_lighting(skin_only_filter, skin_mask)

    # 4. Global & Regional Feature Extraction (strictly inside masked skin pixels)
    global_raw = _extract_zone_features(wb_bgr, norm_bgr, skin_mask)
    global_scores = _feature_scores_from_zone(global_raw)

    region_display_names = {
        "forehead": "Forehead",
        "left_cheek": "Left Cheek",
        "right_cheek": "Right Cheek",
        "nose": "Nose",
        "chin": "Chin",
    }

    regional_raw: Dict[str, Dict[str, float]] = {}
    regional_scores: Dict[str, Dict[str, float]] = {}
    regional_summary: Dict[str, Dict[str, Any]] = {}

    for rkey, rmask in regions.items():
        rf = _extract_zone_features(wb_bgr, norm_bgr, rmask)
        regional_raw[rkey] = rf
        rs = _feature_scores_from_zone(rf)
        regional_scores[rkey] = rs

        if rs:
            top_concern = max(rs.items(), key=lambda kv: kv[1])
            sig_lvl = "High" if top_concern[1] >= 0.58 else ("Moderate" if top_concern[1] >= 0.36 else "Low")
            regional_summary[rkey] = {
                "region": region_display_names[rkey],
                "coverage_pct": int(round(rf["coverage"] * 100)),
                "dominant_signal": top_concern[0].replace("_", " ").title(),
                "dominant_key": top_concern[0],
                "dominant_level": sig_lvl,
                "dominant_score": top_concern[1],
                "signals": rs,
            }
        else:
            regional_summary[rkey] = {
                "region": region_display_names[rkey],
                "coverage_pct": 0,
                "dominant_signal": "Insufficient visual evidence",
                "dominant_key": "none",
                "dominant_level": "Insufficient",
                "dominant_score": 0.0,
                "signals": {},
            }

    # 5. Skin Type Classification
    skin_type_result = _classify_skin_type(
        global_scores=global_scores,
        regional_scores=regional_scores,
        quality_score=quality["score"],
        skin_coverage_ratio=skin_coverage_ratio,
        questionnaire_data=questionnaire_data,
    )

    # 6. Concern Detection with Evidence & Abstention ("Do Not Force Results")
    concern_defs = {
        "oiliness": ("Oiliness", "Specular reflection and surface shine across evaluated facial zones."),
        "dryness": ("Dryness", "Fine-scale surface roughness with reduced lipid sheen."),
        "uneven_texture": ("Uneven Texture", "Elevated local skin surface micro-relief and edge variation."),
        "redness": ("Redness", "Elevated LAB chromatic redness intensity relative to baseline skin tone."),
        "pigmentation": ("Pigmentation", "Regional skin luminance and melanin chroma variation across facial tiles."),
        "dark_spots": ("Dark Spots", "Discrete localized spots darker than surrounding skin."),
        "uneven_tone": ("Uneven Tone", "Combined regional tone variance and localized redness shifts."),
        "acne_like": ("AI-observed acne-like appearance", "Clustered localized redness paired with surface texture irregularity."),
        "visible_pores": ("Visible Pores", "Micro-pit pore-scale contrast density primarily in central facial zones."),
        "dullness": ("Dullness", "Muted chromatic saturation and compressed luminance contrast."),
    }

    concern_details: List[Dict[str, Any]] = []
    for ckey, (cname, base_desc) in concern_defs.items():
        val = float(global_scores.get(ckey, 0.0))

        region_vals = [
            (region_display_names[rk], regional_scores[rk][ckey])
            for rk in region_display_names
            if regional_scores.get(rk) and ckey in regional_scores[rk]
        ]
        region_vals.sort(key=lambda x: x[1], reverse=True)
        affected_regions = [rname for rname, rval in region_vals if rval >= 0.36][:3]

        if val < 0.30:
            sig_level = "Not clearly detected"
            status_flag = "insufficient_evidence"
            conf = int(round(np.clip(28 + quality["score"] * 0.2, 25, 48)))
            evidence_text = f"Insufficient visual evidence for {cname.lower()} in current scan."
        elif val < 0.45:
            sig_level = "Low"
            status_flag = "low_signal"
            conf = int(round(np.clip(42 + quality["score"] * 0.25 + val * 18, 45, 72)))
            region_str = " + ".join(affected_regions) if affected_regions else "Evaluated skin area"
            evidence_text = f"Mild visual cues observed in {region_str}."
        elif val < 0.64:
            sig_level = "Moderate"
            status_flag = "detected"
            conf = int(round(np.clip(48 + quality["score"] * 0.24 + val * 24, 58, 88)))
            region_str = " + ".join(affected_regions) if affected_regions else "Evaluated skin area"
            evidence_text = f"{base_desc} Peak signal in {region_str}."
        else:
            sig_level = "Prominent"
            status_flag = "detected"
            conf = int(round(np.clip(54 + quality["score"] * 0.22 + val * 24, 68, 93)))
            region_str = " + ".join(affected_regions) if affected_regions else "Evaluated skin area"
            evidence_text = f"Clear elevated visual signal in {region_str}. {base_desc}"

        if quality["filter_smoothing_suspected"] and ckey in ["uneven_texture", "visible_pores", "dryness"]:
            conf = max(32, conf - 15)

        concern_details.append({
            "key": ckey,
            "name": cname,
            "score": round(val, 2),
            "percentage": int(round(val * 100)),
            "signal_strength": sig_level,
            "level": "Prominent" if val >= 0.64 else ("Moderate" if val >= 0.45 else "Low"),
            "status": status_flag,
            "confidence": conf,
            "affected_regions": affected_regions,
            "is_strong_finding": status_flag == "detected",
            "evidence": evidence_text,
            "description": base_desc,
        })

    concern_details.sort(key=lambda c: c["score"], reverse=True)

    # 7. Masked Grad-CAM & Skin-Only Processed Visual
    gradcam_res = generate_masked_gradcam(
        aligned_face_bgr=aligned_face,
        skin_only_filter_bgr=skin_only_filter,
        skin_mask=skin_mask,
        scores=global_scores,
        include_debug=include_debug,
    )
    overlay_url = gradcam_res["heatmap_data_url"]
    processed_url = encode_image_data_url(skin_only_visual, fmt="png")

    debug_visuals: Optional[Dict[str, str]] = None
    if include_debug:
        debug_visuals = build_segmentation_debug_visuals(image_bgr, aligned_face, quality, seg)
        debug_visuals.update(gradcam_res.get("debug_visuals") or {})

    is_low_conf = quality["score"] < 62 or quality["filter_smoothing_suspected"]
    analysis_status = "LOW_CONFIDENCE" if is_low_conf else "PARTIAL"
    fallback_code = "LOW_CONFIDENCE" if is_low_conf else "MODEL_UNAVAILABLE"

    detected_names = [c["name"].lower() for c in concern_details if c["status"] == "detected"][:3]
    if detected_names:
        summary = (
            f"AI-assisted visual estimation (CV Baseline) indicates {skin_type_result['label']} skin tendency "
            f"({skin_type_result['confidence']}% confidence) with noticeable visual cues for {', '.join(detected_names)}."
        )
    else:
        summary = (
            f"AI-assisted visual estimation (CV Baseline) indicates a generally balanced profile "
            f"({skin_type_result['label']} tendency, {skin_type_result['confidence']}% confidence) with no prominent concern spikes."
        )

    if is_low_conf:
        summary += " Confidence is reduced due to image lighting or smoothing; a clearer natural-light photo is recommended."

    return {
        "analysis_status": analysis_status,
        "fallback_code": fallback_code,
        "analysis_method": "CV_BASELINE",
        "analysis_version": CV_PIPELINE_VERSION,
        "model_status": "unavailable",
        "fallback_reason": "No trained deep-learning weight file loaded; using OpenCV regional skin-masked estimation.",
        "image_quality": quality,
        "face_detected": True,
        "skin_mask_valid": True,
        "skin_coverage": round(skin_coverage_ratio, 3),
        "skin_coverage_ratio": round(skin_coverage_ratio, 3),
        "segmentation_method": seg["segmentation_method"],
        "gradcam_status": gradcam_res["gradcam_status"],
        "gradcam": {
            "gradcam_status": gradcam_res["gradcam_status"],
            "method": gradcam_res["method"],
            "heatmap_data_url": overlay_url,
            "outside_mask_max_activation": gradcam_res["outside_mask_max_activation"],
            "skin_activation_coverage": gradcam_res["skin_activation_coverage"],
        },
        "feature_availability": {
            "face_detection": True,
            "skin_segmentation": True,
            "texture_analysis": True,
            "regional_analysis": True,
            "ml_skin_type_model": False,
            "ml_concern_model": False,
        },
        "skin_type_result": skin_type_result,
        "scores": {k: round(global_scores[k], 2) for k in global_scores},
        "concerns": concern_details,
        "regional_analysis": regional_summary,
        "raw_features": global_raw,
        "regional_raw_features": regional_raw,
        "summary": summary,
        "processed_data_url": processed_url,
        "overlay_data_url": overlay_url,
        "debug_visuals": debug_visuals,
        # Transient arrays for ML inference / Masked Grad-CAM in model_service (stripped before JSON serialization)
        "_aligned_face_bgr": aligned_face,
        "_skin_only_filter_bgr": skin_only_filter,
        "_skin_only_visual_bgr": skin_only_visual,
        "_skin_mask": skin_mask,
    }
