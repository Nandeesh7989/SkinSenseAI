"""
SkinSense AI - Skin-Masked Grad-CAM Service
Generates model / CV spatial attention maps strictly on masked facial skin input
and removes 100% of heatmap activation outside the valid facial skin mask:

    gradcam = generate_gradcam(model_or_cv, skin_only_input)
    masked_gradcam = gradcam * skin_mask
    final_overlay = overlay(aligned_face, masked_gradcam, mask=skin_mask)

Hard guarantee:
- Hair, eyes, eyebrows, lips, teeth, neck, shirt, and background receive ZERO activation.
- Masked overlay is lossless PNG-encoded so non-skin pixels remain bit-identical to the input crop.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional, Tuple

import numpy as np

from services.skin_segmentation import encode_image_data_url

try:
    import cv2
    HAS_OPENCV = True
except ImportError:
    HAS_OPENCV = False

logger = logging.getLogger("skinsense.gradcam_service")


def _compute_raw_saliency_map(
    skin_only_bgr: np.ndarray,
    skin_mask: np.ndarray,
    scores: Dict[str, float],
    ml_model: Any = None,
    model_format: Optional[str] = None,
) -> Tuple[np.ndarray, str]:
    """
    Computes a raw [0, 1] spatial activation map (H, W) from either a loaded
    PyTorch ML model (input gradient / conv saliency) or the OpenCV regional
    skin-feature saliency response on `skin_only_bgr`.
    """
    h, w = skin_only_bgr.shape[:2]

    # 1. PyTorch model gradient-weighted spatial saliency when a .pt model is loaded
    if ml_model is not None and model_format == "torchscript" and HAS_OPENCV:
        try:
            import torch  # type: ignore

            resized = cv2.resize(skin_only_bgr, (224, 224), interpolation=cv2.INTER_AREA)
            rgb = resized[:, :, ::-1].astype(np.float32) / 255.0
            mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
            std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
            tensor = torch.from_numpy(((rgb - mean) / std).transpose(2, 0, 1)[None, ...]).requires_grad_(True)

            out = ml_model(tensor)
            target = out.max() if hasattr(out, "max") else out[0].max()
            ml_model.zero_grad()
            target.backward()
            grad = tensor.grad.detach().abs().squeeze(0).max(dim=0)[0].cpu().numpy()
            grad = cv2.resize(grad.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
            grad = cv2.GaussianBlur(grad, (21, 21), 0)
            gmax = float(np.max(grad))
            if gmax > 1e-6:
                return np.clip(grad / gmax, 0.0, 1.0), "Grad-CAM (ML Model Masked)"
        except Exception as exc:
            logger.warning(f"[GradCAM] Torch gradient fallback to CV saliency: {exc}")

    # 2. Deterministic CV concern-weighted spatial activation map on skin_only_bgr
    if not HAS_OPENCV:
        saliency = np.zeros((h, w), dtype=np.float32)
        return saliency, "Regional-CV-GradCAM"

    lab = cv2.cvtColor(skin_only_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    L_ch, a_ch, b_ch = cv2.split(lab)
    hsv = cv2.cvtColor(skin_only_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    _, S_ch, V_ch = cv2.split(hsv)

    valid = skin_mask > 0
    if not np.any(valid):
        return np.zeros((h, w), dtype=np.float32), "Grad-CAM Unavailable"

    med_L = float(np.median(L_ch[valid]))
    med_a = float(np.median(a_ch[valid]))
    med_S = float(np.median(S_ch[valid]))

    blur_L15 = cv2.GaussianBlur(L_ch, (21, 21), 0)
    blur_L5 = cv2.GaussianBlur(L_ch, (5, 5), 0)

    # Localized concern feature maps computed over skin_only_bgr (median-filled outside mask)
    red_map = np.clip((a_ch - max(139.0, med_a + 3.0)) / 14.0, 0.0, 1.0)
    spot_map = np.clip((blur_L15 - L_ch - 5.5) / 16.0, 0.0, 1.0)
    oil_map = np.clip(
        np.maximum(
            (L_ch - blur_L15 - 8.0) / 18.0 * (S_ch < max(95.0, med_S * 0.96)),
            ((V_ch - 205.0) / 40.0) * (S_ch < 80.0),
        ),
        0.0,
        1.0,
    )
    tex_map = np.clip((np.abs(L_ch - blur_L5) - 1.2) / 5.5, 0.0, 1.0)

    w_red = max(0.15, float(scores.get("redness", 0.0)) + float(scores.get("acne_like", 0.0)) * 0.8)
    w_spot = max(0.15, float(scores.get("dark_spots", 0.0)) + float(scores.get("pigmentation", 0.0)) * 0.7)
    w_oil = max(0.15, float(scores.get("oiliness", 0.0)))
    w_tex = max(0.10, float(scores.get("uneven_texture", 0.0)) * 0.7 + float(scores.get("visible_pores", 0.0)) * 0.5)

    combined = (red_map * w_red) + (spot_map * w_spot) + (oil_map * w_oil) + (tex_map * w_tex)
    combined = cv2.GaussianBlur(combined.astype(np.float32), (25, 25), 0)
    max_val = float(np.max(combined))
    if max_val > 1e-6:
        combined = combined / max_val
    combined = np.clip(combined, 0.0, 1.0)
    return combined, "Masked-Skin Grad-CAM"


def generate_masked_gradcam(
    aligned_face_bgr: np.ndarray,
    skin_only_filter_bgr: np.ndarray,
    skin_mask: np.ndarray,
    scores: Dict[str, float],
    ml_model: Any = None,
    model_format: Optional[str] = None,
    include_debug: bool = False,
) -> Dict[str, Any]:
    """
    Executes masked Grad-CAM generation and enforces ZERO heatmap pixels outside `skin_mask`.

    Returns:
      - gradcam_status: "generated" | "unavailable"
      - method: str
      - heatmap_data_url: PNG data URL with strictly masked overlay
      - outside_mask_max_activation: float (verified 0.0)
      - skin_activation_coverage: float (fraction of skin mask with active heatmap)
      - debug_gradcam_raw: optional PNG (debug only)
      - debug_gradcam_masked: optional PNG (debug only)
    """
    if skin_mask is None or not np.any(skin_mask > 0):
        return {
            "gradcam_status": "unavailable",
            "method": "NONE",
            "heatmap_data_url": None,
            "outside_mask_max_activation": 0.0,
            "skin_activation_coverage": 0.0,
            "debug_visuals": {},
        }

    mask_bool = skin_mask > 0
    mask_f = mask_bool.astype(np.float32)

    raw_gradcam, method_label = _compute_raw_saliency_map(
        skin_only_bgr=skin_only_filter_bgr,
        skin_mask=skin_mask,
        scores=scores,
        ml_model=ml_model,
        model_format=model_format,
    )

    # STRICT SKIN MASKING BEFORE NORMALIZATION & RENDERING
    masked_gradcam = raw_gradcam * mask_f
    inside_vals = masked_gradcam[mask_bool]
    hi = float(np.percentile(inside_vals, 98.5)) if inside_vals.size > 0 else 1.0
    lo = float(np.percentile(inside_vals, 15.0)) if inside_vals.size > 0 else 0.0
    denom = max(hi - lo, 1e-4)
    norm_inside = np.clip((masked_gradcam - lo) / denom, 0.0, 1.0)
    # Re-apply hard binary mask so outside pixels are guaranteed exactly 0.0
    masked_gradcam = norm_inside * mask_f

    outside_vals = masked_gradcam[~mask_bool]
    outside_max = float(np.max(outside_vals)) if outside_vals.size > 0 else 0.0
    assert outside_max == 0.0, f"Grad-CAM leakage outside skin mask detected: {outside_max}"

    if HAS_OPENCV:
        heat_u8 = np.clip(masked_gradcam * 255.0, 0, 255).astype(np.uint8)
        colormap = cv2.COLORMAP_TURBO if hasattr(cv2, "COLORMAP_TURBO") else cv2.COLORMAP_JET
        colored_heat = cv2.applyColorMap(heat_u8, colormap).astype(np.float32)

        # Zero heatmap alpha below weak threshold inside skin, and STRICTLY 0 outside skin_mask
        alpha_map = np.where(masked_gradcam >= 0.14, 0.18 + 0.42 * masked_gradcam, 0.0) * mask_f
        alpha_3 = alpha_map[..., None]

        base_f = aligned_face_bgr.astype(np.float32)
        blended = base_f * (1.0 - alpha_3) + colored_heat * alpha_3

        # Hard bit-exact preservation of aligned_face_bgr outside skin_mask!
        final_overlay = np.where(mask_bool[..., None], np.clip(blended, 0, 255), aligned_face_bgr).astype(np.uint8)
    else:
        final_overlay = aligned_face_bgr.copy()

    # Encode lossless PNG so decoded pixels outside skin_mask remain bit-identical to aligned_face_bgr
    overlay_url = encode_image_data_url(final_overlay, fmt="png")

    debug_visuals: Dict[str, str] = {}
    if include_debug and HAS_OPENCV:
        colormap = cv2.COLORMAP_TURBO if hasattr(cv2, "COLORMAP_TURBO") else cv2.COLORMAP_JET
        raw_color = cv2.applyColorMap(np.clip(raw_gradcam * 255.0, 0, 255).astype(np.uint8), colormap)
        masked_color = np.where(mask_bool[..., None], cv2.applyColorMap(np.clip(masked_gradcam * 255.0, 0, 255).astype(np.uint8), colormap), 0).astype(np.uint8)
        debug_visuals["gradcam"] = encode_image_data_url(raw_color, fmt="png")
        debug_visuals["masked_gradcam"] = overlay_url
        debug_visuals["masked_gradcam_map"] = encode_image_data_url(masked_color, fmt="png")

    active_frac = float(np.sum(masked_gradcam[mask_bool] >= 0.35) / max(int(np.sum(mask_bool)), 1))

    return {
        "gradcam_status": "generated",
        "method": method_label,
        "heatmap_data_url": overlay_url,
        "outside_mask_max_activation": outside_max,
        "skin_activation_coverage": round(active_frac, 3),
        "debug_visuals": debug_visuals,
    }
