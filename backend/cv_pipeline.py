"""
SkinSense AI - Real Computer Vision Skin Analysis Pipeline (cv_v2)
Implements multi-stage OpenCV processing:
1. Image Validation & Comprehensive Quality Assessment
2. Face Detection (Frontal + Profile + Eye Validation)
3. Face Alignment & Anatomical Cropping
4. Adaptive Skin Region Segmentation (Excluding Eyes, Eyebrows, Lips, Hair, Background)
5. Controlled Lighting / Color Normalization & Bilateral Noise Reduction
6. Multi-Region Analysis (Forehead, Left Cheek, Right Cheek, Nose, Chin)
7. Measurable Feature Extraction (Oiliness, Dryness, Redness, Pigmentation, Dark Spots,
   Uneven Tone, Texture, Visible Pores, Acne-Like Appearance, Dullness)
8. Evidence-Based Skin Type Classification, Concern Detection, Confidence & Visual Overlays
"""

from __future__ import annotations

import base64
import io
import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

try:
    import cv2
    HAS_OPENCV = True
except ImportError:
    HAS_OPENCV = False

CV_PIPELINE_VERSION = "cv_v2"
INSUFFICIENT_QUALITY_MESSAGE = (
    "The image quality is insufficient for reliable analysis. "
    "Please upload a clear, front-facing image in natural lighting."
)

# Load Haar cascades once if OpenCV is available
_CASCADE_CACHE: Dict[str, Any] = {}


def _get_cascade(filename: str):
    if not HAS_OPENCV:
        return None
    if filename in _CASCADE_CACHE:
        return _CASCADE_CACHE[filename]
    try:
        cascade_dir = getattr(cv2.data, "haarcascades", "")
        path = f"{cascade_dir}{filename}"
        clf = cv2.CascadeClassifier(path)
        if clf.empty():
            _CASCADE_CACHE[filename] = None
        else:
            _CASCADE_CACHE[filename] = clf
    except Exception:
        _CASCADE_CACHE[filename] = None
    return _CASCADE_CACHE[filename]


def _encode_bgr_to_data_url(image: np.ndarray, quality: int = 90) -> str:
    if HAS_OPENCV:
        ok, buf = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
        if ok:
            return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("utf-8")
    pil_img = Image.fromarray(image[:, :, ::-1])
    bio = io.BytesIO()
    pil_img.save(bio, format="JPEG", quality=quality)
    return "data:image/jpeg;base64," + base64.b64encode(bio.getvalue()).decode("utf-8")


def _compute_inclusive_skin_mask_ycrcb_hsv(bgr: np.ndarray) -> np.ndarray:
    """Broad inclusive skin candidate mask supporting Fitzpatrick I-VI skin tones."""
    if not HAS_OPENCV:
        b = bgr[:, :, 0].astype(np.float32)
        g = bgr[:, :, 1].astype(np.float32)
        r = bgr[:, :, 2].astype(np.float32)
        mask = (r > 45) & (g > 30) & (b > 20) & (r >= g * 0.92) & (r >= b * 1.02) & ((np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)) > 10)
        return (mask.astype(np.uint8) * 255)

    ycrcb = cv2.cvtColor(bgr, cv2.COLOR_BGR2YCrCb)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)

    # Broad YCrCb skin range (inclusive across light to deep skin tones)
    y, cr, cb = cv2.split(ycrcb)
    mask_ycrcb = (y > 28) & (cr >= 126) & (cr <= 185) & (cb >= 72) & (cb <= 138)

    # Broad HSV skin range (warm reds/oranges/browns, avoiding vivid blue/green backgrounds)
    h, s, v = cv2.split(hsv)
    mask_hsv = ((h <= 28) | (h >= 162)) & (s >= 14) & (s <= 215) & (v >= 35)

    combined = (mask_ycrcb & mask_hsv).astype(np.uint8) * 255
    return combined


def _iou(box_a: Tuple[int, int, int, int], box_b: Tuple[int, int, int, int]) -> float:
    ax, ay, aw, ah = box_a
    bx, by, bw, bh = box_b
    x1 = max(ax, bx)
    y1 = max(ay, by)
    x2 = min(ax + aw, bx + bw)
    y2 = min(ay + ah, by + bh)
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    if inter == 0:
        return 0.0
    union = aw * ah + bw * bh - inter
    return inter / max(union, 1)


def _deduplicate_boxes(boxes: List[Tuple[int, int, int, int]], iou_thresh: float = 0.35) -> List[Tuple[int, int, int, int]]:
    if not boxes:
        return []
    sorted_boxes = sorted(boxes, key=lambda b: b[2] * b[3], reverse=True)
    kept: List[Tuple[int, int, int, int]] = []
    for box in sorted_boxes:
        if all(_iou(box, k) < iou_thresh for k in kept):
            kept.append(box)
    return kept


def detect_faces_and_quality(image: np.ndarray) -> Dict[str, Any]:
    """
    Runs comprehensive image quality and face-detection evaluation:
    - Resolution, blur (Laplacian variance), brightness, contrast, shadows, exposure, smoothing filters
    - Frontal face detection, profile detection, eye detection, multiple-face check,
      face size, partial/edge clipping, head tilt angle, and skin-coverage validation.
    """
    h, w = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if HAS_OPENCV else (
        0.114 * image[:, :, 0] + 0.587 * image[:, :, 1] + 0.299 * image[:, :, 2]
    ).astype(np.uint8)

    errors: List[str] = []
    warnings: List[str] = []
    messages: List[str] = []

    # 1. Resolution check
    if w < 250 or h < 250:
        res_score, res_label = 15, "Low"
        errors.append(f"Image resolution is too low ({w}x{h}px). Minimum required is 250x250px.")
    elif w < 480 or h < 480:
        res_score, res_label = 68, "Sufficient"
        warnings.append("Image resolution is moderate; a higher-resolution photo improves fine texture analysis.")
    else:
        res_score, res_label = 100, "Good"
        messages.append("Resolution is sufficient")

    # 2. Brightness, exposure & contrast
    mean_lum = float(np.mean(gray))
    std_lum = float(np.std(gray))
    dark_ratio = float(np.sum(gray < 28) / gray.size)
    bright_ratio = float(np.sum(gray > 238) / gray.size)

    if mean_lum < 42 or dark_ratio > 0.52:
        bright_score, bright_label = 20, "Extreme"
        errors.append("Image is too dark / underexposed for reliable skin evaluation.")
    elif mean_lum < 72 or dark_ratio > 0.35:
        bright_score, bright_label = 64, "Slightly Dark"
        warnings.append("Lighting appears slightly dark; natural daylight gives cleaner color signals.")
    elif mean_lum > 222 or bright_ratio > 0.45:
        bright_score, bright_label = 20, "Extreme"
        errors.append("Image is overexposed or washed out; reduce direct flash or glare.")
    elif mean_lum > 192 or bright_ratio > 0.28:
        bright_score, bright_label = 68, "Slightly Bright"
        warnings.append("Image appears slightly bright with minor highlight clipping.")
    else:
        bright_score, bright_label = 95, "Good"
        messages.append("Lighting appears acceptable")

    if std_lum < 14.0:
        exp_score, exp_label = 35, "Low Contrast"
        errors.append("Image has extremely low contrast or appears obscured.")
    elif dark_ratio > 0.30 and bright_ratio > 0.22:
        exp_score, exp_label = 58, "High Contrast"
        warnings.append("Harsh shadows and bright highlights detected; softer even lighting is recommended.")
    else:
        exp_score, exp_label = 94, "Balanced"

    # 3. Sharpness / blur (global + central region)
    if HAS_OPENCV:
        lap_global = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    else:
        gf = gray.astype(np.float64)
        lap = np.roll(gf, 1, 0) + np.roll(gf, -1, 0) + np.roll(gf, 1, 1) + np.roll(gf, -1, 1) - 4.0 * gf
        lap_global = float(np.var(lap[1:-1, 1:-1]))

    if lap_global < 22.0:
        sharp_score, sharp_label = 22, "Blurry"
        errors.append("Image is blurry or out of focus. Please capture a sharp, steady image.")
    elif lap_global < 52.0:
        sharp_score, sharp_label = 68, "Acceptable"
        warnings.append("Slight motion blur detected; texture confidence may be reduced.")
    else:
        sharp_score, sharp_label = 96, "Sharp"

    # 4. Face Detection (OpenCV Haar Cascades + Skin Verification)
    face_detected = False
    face_status = "not_found"
    face_count = 0
    primary_face: Optional[Tuple[int, int, int, int]] = None
    eyes_detected: List[Tuple[int, int, int, int]] = []
    tilt_angle_deg = 0.0
    face_coverage_ratio = 0.0
    face_skin_ratio = 0.0
    shadow_asymmetry = 0.0
    filter_smoothing_suspected = False
    face_detection_confidence = 0.0

    if HAS_OPENCV:
        # Scale down for consistent fast Haar detection
        det_scale = min(1.0, 640.0 / max(w, h))
        det_gray = cv2.resize(gray, (int(w * det_scale), int(h * det_scale))) if det_scale < 1.0 else gray
        det_bgr = cv2.resize(image, (int(w * det_scale), int(h * det_scale))) if det_scale < 1.0 else image
        det_gray_eq = cv2.equalizeHist(det_gray)

        skin_cand = _compute_inclusive_skin_mask_ycrcb_hsv(det_bgr)
        min_dim = max(48, int(min(det_gray.shape[:2]) * 0.14))

        frontal_boxes: List[Tuple[int, int, int, int]] = []
        for cascade_name in ["haarcascade_frontalface_default.xml", "haarcascade_frontalface_alt2.xml"]:
            clf = _get_cascade(cascade_name)
            if clf is not None:
                raw = clf.detectMultiScale(det_gray_eq, scaleFactor=1.1, minNeighbors=5, minSize=(min_dim, min_dim))
                for (fx, fy, fw, fh) in raw:
                    roi_skin = skin_cand[fy : fy + fh, fx : fx + fw]
                    s_ratio = float(np.sum(roi_skin > 0) / max(roi_skin.size, 1))
                    if s_ratio >= 0.16:
                        frontal_boxes.append((int(fx / det_scale), int(fy / det_scale), int(fw / det_scale), int(fh / det_scale)))

        frontal_boxes = _deduplicate_boxes(frontal_boxes, iou_thresh=0.35)

        # Check profile face if no frontal face found
        profile_boxes: List[Tuple[int, int, int, int]] = []
        if not frontal_boxes:
            prof_clf = _get_cascade("haarcascade_profileface.xml")
            if prof_clf is not None:
                for flipped in [False, True]:
                    test_g = cv2.flip(det_gray_eq, 1) if flipped else det_gray_eq
                    test_skin = cv2.flip(skin_cand, 1) if flipped else skin_cand
                    raw_p = prof_clf.detectMultiScale(test_g, scaleFactor=1.1, minNeighbors=5, minSize=(min_dim, min_dim))
                    for (px, py, pw, ph) in raw_p:
                        roi_skin = test_skin[py : py + ph, px : px + pw]
                        if float(np.sum(roi_skin > 0) / max(roi_skin.size, 1)) >= 0.16:
                            real_px = (det_gray.shape[1] - px - pw) if flipped else px
                            profile_boxes.append((int(real_px / det_scale), int(py / det_scale), int(pw / det_scale), int(ph / det_scale)))
                profile_boxes = _deduplicate_boxes(profile_boxes, iou_thresh=0.35)

        if len(frontal_boxes) > 1:
            face_count = len(frontal_boxes)
            face_status = "multiple_faces"
            errors.append(f"Multiple faces detected ({face_count}). Please upload an image showing only one face.")
        elif len(frontal_boxes) == 1:
            primary_face = frontal_boxes[0]
            face_count = 1
            fx, fy, fw, fh = primary_face
            face_coverage_ratio = (fw * fh) / float(max(w * h, 1))

            # Check face size in frame
            if fw / float(w) < 0.18 and fh / float(h) < 0.18:
                face_status = "too_small"
                errors.append("Detected face is too small in the frame. Please move closer to the camera.")
            else:
                # Check partial clipping against image borders
                clipped_left = fx <= 2
                clipped_right = (fx + fw) >= (w - 2)
                clipped_top = fy <= 2
                clipped_bottom = (fy + fh) >= (h - 2)
                aspect_ratio = fw / float(max(fh, 1))
                if (sum([clipped_left, clipped_right, clipped_top, clipped_bottom]) >= 2) or aspect_ratio < 0.62 or aspect_ratio > 1.45:
                    face_status = "partial_face"
                    errors.append("Only a partial face is visible. Please center your full face inside the frame.")
                else:
                    face_detected = True
                    face_status = "ok"

            # Inspect face ROI: skin ratio, local sharpness, shadow symmetry, eyes & angle
            roi_bgr = image[max(0, fy) : min(h, fy + fh), max(0, fx) : min(w, fx + fw)]
            roi_gray = gray[max(0, fy) : min(h, fy + fh), max(0, fx) : min(w, fx + fw)]
            if roi_bgr.size > 0:
                roi_skin_mask = _compute_inclusive_skin_mask_ycrcb_hsv(roi_bgr)
                face_skin_ratio = float(np.sum(roi_skin_mask > 0) / max(roi_skin_mask.size, 1))

                # Face-level sharpness check (overrides background-only sharpness)
                lap_face = float(cv2.Laplacian(roi_gray, cv2.CV_64F).var())
                if lap_face < 20.0 and sharp_label != "Blurry":
                    sharp_score, sharp_label = 25, "Blurry"
                    errors.append("Facial region appears out of focus. Please upload a clearer photo.")
                elif lap_face < 42.0 and sharp_label == "Sharp":
                    sharp_score, sharp_label = 70, "Acceptable"
                    warnings.append("Facial region has mild softness; ensure steady camera focus.")

                # Excessive smoothing / heavy filter check: very low high-pass noise variance despite sharp edges
                skin_pixels_gray = roi_gray[roi_skin_mask > 0]
                if skin_pixels_gray.size > 200:
                    blurred_roi = cv2.GaussianBlur(roi_gray, (5, 5), 0)
                    hp_res = np.abs(roi_gray.astype(np.float32) - blurred_roi.astype(np.float32))
                    skin_hp_mean = float(np.mean(hp_res[roi_skin_mask > 0]))
                    if skin_hp_mean < 0.85 and lap_face < 48.0:
                        filter_smoothing_suspected = True
                        warnings.append("Heavy smoothing or filter effect detected; micro-texture signals may be understated.")

                # Left vs right cheek shadow asymmetry
                mid_x = roi_gray.shape[1] // 2
                left_mean = float(np.mean(roi_gray[:, :mid_x])) if mid_x > 0 else mean_lum
                right_mean = float(np.mean(roi_gray[:, mid_x:])) if mid_x > 0 else mean_lum
                shadow_asymmetry = abs(left_mean - right_mean) / max(left_mean, right_mean, 1.0)
                if shadow_asymmetry > 0.36:
                    exp_score = min(exp_score, 55)
                    exp_label = "Uneven Shadows"
                    warnings.append("Strong directional shadow across one side of the face detected. Use front-facing even lighting.")

                # Occlusion check (e.g. mask/sunglasses/hand covering > 78% of face)
                if face_skin_ratio < 0.22:
                    face_status = "occluded"
                    face_detected = False
                    errors.append("Large facial occlusion detected (e.g., mask, sunglasses, or hand). Keep skin unobstructed.")

                # Eye detection in upper 55% of face ROI for roll alignment & frontal confirmation
                eye_clf = _get_cascade("haarcascade_eye.xml")
                if eye_clf is not None and roi_gray.shape[0] > 40 and roi_gray.shape[1] > 40:
                    upper_h = int(roi_gray.shape[0] * 0.58)
                    upper_gray = cv2.equalizeHist(roi_gray[:upper_h, :])
                    raw_eyes = eye_clf.detectMultiScale(
                        upper_gray,
                        scaleFactor=1.1,
                        minNeighbors=5,
                        minSize=(max(16, int(fw * 0.10)), max(14, int(fh * 0.08))),
                    )
                    cand_eyes = _deduplicate_boxes([(int(ex), int(ey), int(ew), int(eh)) for (ex, ey, ew, eh) in raw_eyes], 0.3)
                    # Filter plausible eyes (left and right sides)
                    cand_eyes = [e for e in cand_eyes if e[1] + e[3] // 2 < upper_h and e[2] < fw * 0.42]
                    eyes_detected = sorted(cand_eyes, key=lambda b: b[0])[:2]
                    if len(eyes_detected) == 2:
                        e1, e2 = eyes_detected[0], eyes_detected[1]
                        c1x, c1y = e1[0] + e1[2] / 2.0, e1[1] + e1[3] / 2.0
                        c2x, c2y = e2[0] + e2[2] / 2.0, e2[1] + e2[3] / 2.0
                        if abs(c2x - c1x) > fw * 0.16:
                            tilt_angle_deg = float(math.degrees(math.atan2(c2y - c1y, c2x - c1x)))
                            if abs(tilt_angle_deg) > 25.0:
                                warnings.append(f"Noticeable head tilt ({round(abs(tilt_angle_deg), 1)}°) detected; face will be aligned.")

                face_detection_confidence = round(
                    min(0.96, 0.52 + (min(face_skin_ratio, 0.70) * 0.40) + (0.15 if len(eyes_detected) >= 2 else 0.05)),
                    2,
                )
        elif len(profile_boxes) > 0:
            face_count = len(profile_boxes)
            face_status = "side_profile"
            errors.append("Side profile detected. Please upload a clear, front-facing photo looking directly at the camera.")
        else:
            face_status = "not_found"
            errors.append("No clear front-facing human face detected in the image.")
    else:
        # Pure NumPy/PIL fallback when OpenCV is absent (should not occur when opencv-python-headless is installed)
        skin_cand = _compute_inclusive_skin_mask_ycrcb_hsv(image)
        face_skin_ratio = float(np.sum(skin_cand > 0) / max(skin_cand.size, 1))
        if face_skin_ratio >= 0.25:
            face_detected = True
            face_status = "ok_fallback"
            primary_face = (int(w * 0.15), int(h * 0.10), int(w * 0.70), int(h * 0.80))
            face_coverage_ratio = 0.56
            face_detection_confidence = 0.55
            warnings.append("OpenCV face cascade unavailable; using central skin-region estimation.")
        else:
            errors.append("No clear skin/facial region detected.")

    # Composite quality score (0-100)
    face_score = 96 if face_detected else 15
    if filter_smoothing_suspected:
        sharp_score = min(sharp_score, 62)

    composite = int(
        round(
            res_score * 0.18
            + bright_score * 0.24
            + sharp_score * 0.24
            + exp_score * 0.12
            + face_score * 0.22
        )
    )
    composite = max(12, min(98, composite))

    is_valid = (len(errors) == 0) and face_detected and (composite >= 50)
    if not is_valid:
        composite = min(composite, 44)
        if INSUFFICIENT_QUALITY_MESSAGE not in errors:
            errors.insert(0, INSUFFICIENT_QUALITY_MESSAGE)

    status = "good"
    if not is_valid or composite < 50:
        status = "error"
    elif len(warnings) > 0 or composite < 75:
        status = "warning"

    return {
        "score": composite,
        "is_valid": is_valid,
        "status": status,
        "face_detected": face_detected,
        "face_status": face_status,
        "face_count": face_count,
        "primary_face_box": list(primary_face) if primary_face else None,
        "eyes_detected_local": [list(e) for e in eyes_detected],
        "tilt_angle_deg": round(tilt_angle_deg, 1),
        "face_coverage_ratio": round(face_coverage_ratio, 3),
        "face_skin_ratio": round(face_skin_ratio, 3),
        "face_detection_confidence": face_detection_confidence,
        "shadow_asymmetry": round(shadow_asymmetry, 3),
        "filter_smoothing_suspected": filter_smoothing_suspected,
        "breakdown": {
            "resolution": res_label,
            "brightness": bright_label,
            "sharpness": sharp_label,
            "exposure": exp_label,
            "face_visibility": "Front-Facing Clear" if face_detected else face_status.replace("_", " ").title(),
            "average_luminance": round(mean_lum, 1),
            "contrast_std": round(std_lum, 1),
            "laplacian_variance": round(lap_global, 1),
            "width": w,
            "height": h,
        },
        "messages": messages if is_valid else [],
        "warnings": warnings,
        "errors": errors,
    }


def align_and_crop_face(image: np.ndarray, quality_info: Dict[str, Any], target_size: Tuple[int, int] = (512, 512)) -> np.ndarray:
    """
    Rotates image to correct roll tilt (if both eyes detected) and crops cleanly to the facial region,
    preserving forehead through chin while eliminating distracting background.
    """
    h, w = image.shape[:2]
    box = quality_info.get("primary_face_box")
    if not box:
        # Center square crop fallback
        side = min(h, w)
        y0 = (h - side) // 2
        x0 = (w - side) // 2
        cropped = image[y0 : y0 + side, x0 : x0 + side]
        return cv2.resize(cropped, target_size, interpolation=cv2.INTER_AREA) if HAS_OPENCV else cropped

    fx, fy, fw, fh = box
    angle = float(quality_info.get("tilt_angle_deg", 0.0))

    working = image
    if HAS_OPENCV and 1.5 <= abs(angle) <= 28.0:
        center = (fx + fw / 2.0, fy + fh / 2.0)
        rot_mat = cv2.getRotationMatrix2D(center, angle, 1.0)
        working = cv2.warpAffine(image, rot_mat, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    # Expand box carefully: include upper forehead (+18%), chin (+10%), cheeks (+6%)
    x1 = max(0, int(fx - fw * 0.06))
    x2 = min(w, int(fx + fw * 1.06))
    y1 = max(0, int(fy - fh * 0.18))
    y2 = min(h, int(fy + fh * 1.10))

    cropped = working[y1:y2, x1:x2]
    if cropped.size == 0:
        cropped = working

    if HAS_OPENCV:
        interp = cv2.INTER_AREA if (cropped.shape[0] > target_size[0] or cropped.shape[1] > target_size[1]) else cv2.INTER_CUBIC
        return cv2.resize(cropped, target_size, interpolation=interp)
    pil_img = Image.fromarray(cropped[:, :, ::-1]).resize(target_size, Image.Resampling.LANCZOS)
    return np.array(pil_img)[:, :, ::-1].copy()


def segment_skin_and_regions(aligned_face: np.ndarray) -> Tuple[np.ndarray, Dict[str, np.ndarray]]:
    """
    Creates an accurate skin mask excluding background, hair, eyes, eyebrows, lips, and shadows,
    then partitions it into 5 anatomical regions: Forehead, Left Cheek, Right Cheek, Nose, Chin.
    """
    h, w = aligned_face.shape[:2]

    # 1. Broad YCrCb + HSV skin candidate
    base_skin = _compute_inclusive_skin_mask_ycrcb_hsv(aligned_face)

    if HAS_OPENCV:
        lab = cv2.cvtColor(aligned_face, cv2.COLOR_BGR2LAB).astype(np.float32)
        L_ch, a_ch, b_ch = cv2.split(lab)

        # Anchor skin tone sample from central cheek/bridge zone so all skin tones (I-VI) match accurately
        anchor_y1, anchor_y2 = int(h * 0.42), int(h * 0.64)
        anchor_x1, anchor_x2 = int(w * 0.24), int(w * 0.76)
        anchor_mask = base_skin[anchor_y1:anchor_y2, anchor_x1:anchor_x2] > 0

        if np.sum(anchor_mask) > 150:
            med_a = float(np.median(a_ch[anchor_y1:anchor_y2, anchor_x1:anchor_x2][anchor_mask]))
            med_b = float(np.median(b_ch[anchor_y1:anchor_y2, anchor_x1:anchor_x2][anchor_mask]))
            med_L = float(np.median(L_ch[anchor_y1:anchor_y2, anchor_x1:anchor_x2][anchor_mask]))
            adaptive_skin = (
                (np.abs(a_ch - med_a) <= 28.0)
                & (np.abs(b_ch - med_b) <= 30.0)
                & (np.abs(L_ch - med_L) <= 95.0)
                & (L_ch >= 22.0)
            )
            raw_mask = ((base_skin > 0) | adaptive_skin).astype(np.uint8) * 255
        else:
            med_a = float(np.median(a_ch))
            raw_mask = base_skin.copy()

        # 2. Face oval boundary (excludes background, ears, hair sides, neck/shirt)
        oval_mask = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(oval_mask, (w // 2, int(h * 0.51)), (int(w * 0.39), int(h * 0.45)), 0, 0, 360, 255, -1)
        skin_mask = cv2.bitwise_and(raw_mask, oval_mask)

        # 3. Exclude eyes & eyebrows (upper-mid bilateral periocular regions)
        cv2.ellipse(skin_mask, (int(w * 0.34), int(h * 0.36)), (int(w * 0.13), int(h * 0.075)), 0, 0, 360, 0, -1)
        cv2.ellipse(skin_mask, (int(w * 0.66), int(h * 0.36)), (int(w * 0.13), int(h * 0.075)), 0, 0, 360, 0, -1)

        # 4. Exclude lips / mouth zone & nostril dark cavities
        cv2.ellipse(skin_mask, (int(w * 0.50), int(h * 0.74)), (int(w * 0.16), int(h * 0.07)), 0, 0, 360, 0, -1)
        cv2.ellipse(skin_mask, (int(w * 0.50), int(h * 0.59)), (int(w * 0.075), int(h * 0.035)), 0, 0, 360, 0, -1)

        # Also remove saturated crimson/purple lip bleed just outside mouth ellipse
        mouth_band = np.zeros((h, w), dtype=bool)
        mouth_band[int(h * 0.65) : int(h * 0.83), int(w * 0.30) : int(w * 0.70)] = True
        lip_pixels = mouth_band & (a_ch > med_a + 14.0)
        skin_mask[lip_pixels] = 0

        # 5. Morphological cleaning (remove tiny hair specks & close micro-gaps)
        kernel_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        kernel_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        skin_mask = cv2.morphologyEx(skin_mask, cv2.MORPH_OPEN, kernel_open)
        skin_mask = cv2.morphologyEx(skin_mask, cv2.MORPH_CLOSE, kernel_close)
    else:
        skin_mask = base_skin

    # 6. Define 5 anatomical facial regions inside aligned 512x512 face crop
    region_boxes = {
        "forehead": (int(w * 0.24), int(h * 0.09), int(w * 0.76), int(h * 0.28)),
        "left_cheek": (int(w * 0.13), int(h * 0.44), int(w * 0.39), int(h * 0.70)),
        "right_cheek": (int(w * 0.61), int(h * 0.44), int(w * 0.87), int(h * 0.70)),
        "nose": (int(w * 0.41), int(h * 0.36), int(w * 0.59), int(h * 0.59)),
        "chin": (int(w * 0.33), int(h * 0.79), int(w * 0.67), int(h * 0.94)),
    }

    regions: Dict[str, np.ndarray] = {}
    for name, (x1, y1, x2, y2) in region_boxes.items():
        rmask = np.zeros((h, w), dtype=np.uint8)
        rmask[y1:y2, x1:x2] = 255
        regions[name] = cv2.bitwise_and(skin_mask, rmask) if HAS_OPENCV else (skin_mask & rmask)

    return skin_mask, regions


def normalize_skin_lighting(aligned_face: np.ndarray, skin_mask: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Returns (white_balanced_face, illumination_normalized_face).
    Preserves true redness/pigmentation signal in white_balanced_face while stabilizing shadows
    and noise in illumination_normalized_face for texture & spot analysis.
    """
    if not HAS_OPENCV:
        return aligned_face.copy(), aligned_face.copy()

    wb = aligned_face.astype(np.float32)
    valid = skin_mask > 0
    if np.sum(valid) > 300:
        # Balanced illuminant normalization (45% gray-world pull, clamped [0.85, 1.15]):
        # Removes warm/cool ambient lighting casts without erasing localized cheek erythema.
        b_mean = float(np.mean(wb[:, :, 0][valid]))
        g_mean = float(np.mean(wb[:, :, 1][valid]))
        r_mean = float(np.mean(wb[:, :, 2][valid]))
        lum_avg = (b_mean + g_mean + r_mean) / 3.0
        # Target natural skin illuminant neutrality (~R:G:B slight warmth 1.06:0.98:0.96 preserved)
        targets = [lum_avg * 0.95, lum_avg * 0.99, lum_avg * 1.06]
        for ch_idx, (ch_mean, tgt) in enumerate(zip([b_mean, g_mean, r_mean], targets)):
            if ch_mean > 10.0:
                gain = 1.0 + 0.55 * ((tgt / ch_mean) - 1.0)
                gain = float(np.clip(gain, 0.84, 1.16))
                wb[:, :, ch_idx] = np.clip(wb[:, :, ch_idx] * gain, 0, 255)
    wb_u8 = wb.astype(np.uint8)

    # Gentle LAB L-channel normalization blended 60/40 + light edge-preserving denoising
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
    dryness_raw = ((max(0.0, fine_contrast - 2.6) / 10.5) * 0.55 + (max(0.0, texture_highpass - 0.95) / 3.2) * 0.45) * matte_factor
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

    tzone_oils = [z.get("oiliness", global_scores["oiliness"]) for z in [fh, ns, ch] if z]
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
        "oily": max(0.0, (global_scores["oiliness"] * 0.55 + tzone_oil * 0.25 + cheek_oil * 0.20) - (0.18 if oil_diff > 0.16 else 0.0)),
        "dry": max(0.0, (global_scores["dryness"] * 0.55 + cheek_dry * 0.35 + (1.0 - global_scores["oiliness"]) * 0.10)),
        "combination": max(0.0, (tzone_oil * 0.45 + max(0.0, oil_diff) * 1.15 + cheek_dry * 0.25)),
        "sensitive": max(0.0, (global_scores["redness"] * 0.55 + cheek_red * 0.45 + (0.14 if reported_sens == "high" else 0.0))),
        "normal": max(0.0, 0.60 - abs(global_scores["oiliness"] - 0.25) * 0.9 - abs(global_scores["dryness"] - 0.20) * 0.9 - max(0.0, max(global_scores["redness"], cheek_red) - 0.30) * 1.1),
    }

    # Explicit regional Combination trigger if T-zone significantly oilier than cheeks
    if oil_diff >= 0.12 and tzone_oil >= 0.40:
        candidates["combination"] += 0.16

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
) -> Dict[str, Any]:
    """
    Executes the complete CV analysis pipeline on a BGR numpy image.
    Returns structured status, quality breakdown, face alignment/segmentation,
    regional features, skin type, concern detections, confidence, and visual overlays.
    """
    quality = detect_faces_and_quality(image_bgr)

    if not quality["is_valid"]:
        return {
            "analysis_status": "INVALID_IMAGE",
            "analysis_method": "NONE",
            "analysis_version": CV_PIPELINE_VERSION,
            "model_status": "unavailable",
            "fallback_reason": "Image quality or face visibility insufficient.",
            "image_quality": quality,
            "feature_availability": {
                "face_detection": quality["face_detected"],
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
                "evidence": INSUFFICIENT_QUALITY_MESSAGE,
            },
            "scores": {},
            "concerns": [],
            "regional_analysis": {},
            "raw_features": {},
            "summary": INSUFFICIENT_QUALITY_MESSAGE,
            "overlay_data_url": None,
        }

    # 1. Align & Crop Face
    aligned_face = align_and_crop_face(image_bgr, quality, target_size=(512, 512))

    # 2. Segment Skin & Anatomical Zones
    skin_mask, regions = segment_skin_and_regions(aligned_face)
    skin_coverage_ratio = float(np.sum(skin_mask > 0) / max(skin_mask.size, 1))

    if skin_coverage_ratio < 0.18:
        return {
            "analysis_status": "INVALID_IMAGE",
            "analysis_method": "NONE",
            "analysis_version": CV_PIPELINE_VERSION,
            "model_status": "unavailable",
            "fallback_reason": "Insufficient unoccluded skin area detected after face alignment.",
            "image_quality": quality,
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
                "evidence": INSUFFICIENT_QUALITY_MESSAGE,
            },
            "scores": {},
            "concerns": [],
            "regional_analysis": {},
            "raw_features": {},
            "summary": INSUFFICIENT_QUALITY_MESSAGE,
            "overlay_data_url": None,
        }

    # 3. Lighting & Noise Normalization
    wb_bgr, norm_bgr = normalize_skin_lighting(aligned_face, skin_mask)

    # 4. Global & Regional Feature Extraction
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

        # Find affected facial regions for this concern
        region_vals = [
            (region_display_names[rk], regional_scores[rk][ckey])
            for rk in region_display_names
            if regional_scores.get(rk) and ckey in regional_scores[rk]
        ]
        region_vals.sort(key=lambda x: x[1], reverse=True)
        affected_regions = [rname for rname, rval in region_vals if rval >= 0.36][:3]

        # Abstention logic: do NOT fabricate concerns with insufficient visual evidence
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

    # 7. Visual Overlay
    overlay_url = _generate_visual_overlay(wb_bgr, skin_mask, regions, global_scores)
    processed_url = _encode_bgr_to_data_url(norm_bgr, quality=90)

    is_low_conf = quality["score"] < 62 or quality["filter_smoothing_suspected"]
    analysis_status = "LOW_CONFIDENCE" if is_low_conf else "PARTIAL"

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
        "analysis_method": "CV_BASELINE",
        "analysis_version": CV_PIPELINE_VERSION,
        "model_status": "unavailable",
        "fallback_reason": "No trained deep-learning weight file loaded; using OpenCV regional visual estimation.",
        "image_quality": quality,
        "skin_coverage_ratio": round(skin_coverage_ratio, 3),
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
    }
