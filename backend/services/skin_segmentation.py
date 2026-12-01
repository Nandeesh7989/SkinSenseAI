"""
SkinSense AI - Facial Skin Segmentation & Region Extraction Service
Implements the strict facial-skin-only CV preprocessing pipeline:
1. Face detection (MediaPipe FaceLandmarker + OpenCV Haar validation)
   - Rejects NO_FACE, MULTIPLE_FACES, side profiles, occluded/partial/too-small faces
2. Controlled tight face crop & roll alignment
3. 478-point MediaPipe facial landmark detection (with OpenCV anatomical fallback)
4. Facial skin-region mask using landmark polygons (Forehead, Cheeks, Nose, Chin)
5. Explicit non-skin exclusion mask:
   non_skin_mask = hair | eyes | eyebrows | lips | teeth | neck | shirt | background | accessories
   final_skin_mask = skin_mask & ~non_skin_mask
6. Mask-normalized skin-only image construction (neutral median-skin fill outside mask so
   background/hair/shirt pixels have zero mathematical effect on blurs, gradients, or ML input)
7. Developer-only Visual Debug stage generator (Original, Detected Face, Facial Landmarks,
   Skin Mask, Excluded Regions, Skin-Only Image)
"""

from __future__ import annotations

import atexit
import base64
import io
import logging
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

try:
    import cv2
    HAS_OPENCV = True
except ImportError:
    HAS_OPENCV = False

try:
    import mediapipe as mp
    from mediapipe.tasks.python import vision as mp_vision
    HAS_MEDIAPIPE = True
except Exception:
    mp = None  # type: ignore
    mp_vision = None  # type: ignore
    HAS_MEDIAPIPE = False

logger = logging.getLogger("skinsense.skin_segmentation")

NO_FACE_MESSAGE = "No clear face detected. Please upload a clear front-facing facial image."
MULTIPLE_FACES_MESSAGE = "Multiple faces detected. Please upload an image showing only one clear front-facing face."
INSUFFICIENT_SKIN_MESSAGE = (
    "There is not enough visible facial skin for reliable analysis. "
    "Please upload a clearer front-facing image."
)
LOW_QUALITY_MESSAGE = (
    "The image quality is insufficient for reliable analysis. "
    "Please upload a clear, front-facing image in natural lighting."
)

MODELS_ROOT = Path(__file__).resolve().parent.parent / "models"
FACE_LANDMARKER_MODEL = MODELS_ROOT / "face_landmarker.task"

_CASCADE_CACHE: Dict[str, Any] = {}
_LANDMARKER_SINGLETON = None


def _get_cascade(filename: str):
    if not HAS_OPENCV:
        return None
    if filename in _CASCADE_CACHE:
        return _CASCADE_CACHE[filename]
    try:
        cascade_dir = getattr(cv2.data, "haarcascades", "")
        clf = cv2.CascadeClassifier(f"{cascade_dir}{filename}")
        _CASCADE_CACHE[filename] = None if clf.empty() else clf
    except Exception:
        _CASCADE_CACHE[filename] = None
    return _CASCADE_CACHE[filename]


def _get_face_landmarker():
    """Returns a cached MediaPipe FaceLandmarker instance when model file is available."""
    global _LANDMARKER_SINGLETON
    if _LANDMARKER_SINGLETON is not None:
        return _LANDMARKER_SINGLETON
    if not HAS_MEDIAPIPE or not FACE_LANDMARKER_MODEL.exists():
        return None
    try:
        opts = mp_vision.FaceLandmarkerOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(FACE_LANDMARKER_MODEL)),
            running_mode=mp_vision.RunningMode.IMAGE,
            num_faces=5,
            min_face_detection_confidence=0.45,
            min_face_presence_confidence=0.45,
        )
        _LANDMARKER_SINGLETON = mp_vision.FaceLandmarker.create_from_options(opts)
        return _LANDMARKER_SINGLETON
    except Exception as exc:
        logger.warning(f"[SkinSegmentation] MediaPipe FaceLandmarker init failed: {exc}")
        return None


def _close_landmarker() -> None:
    global _LANDMARKER_SINGLETON
    if _LANDMARKER_SINGLETON is not None:
        try:
            _LANDMARKER_SINGLETON.close()
        except Exception:
            pass
        try:
            _LANDMARKER_SINGLETON._handle = None  # prevent post-shutdown __del__ threadpool error
        except Exception:
            pass
        _LANDMARKER_SINGLETON = None


atexit.register(_close_landmarker)


def encode_image_data_url(image_bgr: np.ndarray, fmt: str = "png", quality: int = 92) -> str:
    """Encodes a BGR ndarray to base64 data URL (lossless PNG by default for exact masks/overlays)."""
    if HAS_OPENCV:
        if fmt.lower() == "jpg" or fmt.lower() == "jpeg":
            ok, buf = cv2.imencode(".jpg", image_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
            mime = "image/jpeg"
        else:
            ok, buf = cv2.imencode(".png", image_bgr)
            mime = "image/png"
        if ok:
            return f"data:{mime};base64," + base64.b64encode(buf.tobytes()).decode("utf-8")
    pil_img = Image.fromarray(image_bgr[:, :, ::-1])
    bio = io.BytesIO()
    if fmt.lower() in ("jpg", "jpeg"):
        pil_img.save(bio, format="JPEG", quality=quality)
        mime = "image/jpeg"
    else:
        pil_img.save(bio, format="PNG")
        mime = "image/png"
    return f"data:{mime};base64," + base64.b64encode(bio.getvalue()).decode("utf-8")


def _compute_inclusive_skin_mask_ycrcb_hsv(bgr: np.ndarray) -> np.ndarray:
    """Broad inclusive skin candidate mask supporting Fitzpatrick I-VI skin tones."""
    if not HAS_OPENCV:
        b = bgr[:, :, 0].astype(np.float32)
        g = bgr[:, :, 1].astype(np.float32)
        r = bgr[:, :, 2].astype(np.float32)
        mask = (
            (r > 40)
            & (g > 25)
            & (b > 16)
            & (r >= g * 0.90)
            & (r >= b * 1.01)
            & ((np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)) > 8)
        )
        return mask.astype(np.uint8) * 255

    ycrcb = cv2.cvtColor(bgr, cv2.COLOR_BGR2YCrCb)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    y, cr, cb = cv2.split(ycrcb)
    h, s, v = cv2.split(hsv)

    mask_ycrcb = (y > 24) & (cr >= 125) & (cr <= 186) & (cb >= 70) & (cb <= 139)
    mask_hsv = ((h <= 29) | (h >= 160)) & (s >= 12) & (s <= 220) & (v >= 32)
    return (mask_ycrcb & mask_hsv).astype(np.uint8) * 255


def _iou(box_a: Tuple[int, int, int, int], box_b: Tuple[int, int, int, int]) -> float:
    ax, ay, aw, ah = box_a
    bx, by, bw, bh = box_b
    x1, y1 = max(ax, bx), max(ay, by)
    x2, y2 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    if inter == 0:
        return 0.0
    return inter / max(aw * ah + bw * bh - inter, 1)


def _deduplicate_boxes(boxes: List[Tuple[int, int, int, int]], iou_thresh: float = 0.35) -> List[Tuple[int, int, int, int]]:
    if not boxes:
        return []
    kept: List[Tuple[int, int, int, int]] = []
    for box in sorted(boxes, key=lambda b: b[2] * b[3], reverse=True):
        if all(_iou(box, k) < iou_thresh for k in kept):
            kept.append(box)
    return kept


def _ordered_ring_from_connections(connections) -> List[int]:
    """Converts an unordered list of MediaPipe Connection edges into an ordered polygon vertex index list."""
    adj: Dict[int, List[int]] = {}
    for c in connections:
        adj.setdefault(c.start, []).append(c.end)
        adj.setdefault(c.end, []).append(c.start)
    if not adj:
        return []
    start = next(iter(adj))
    ring = [start]
    visited = {start}
    cur = start
    while True:
        nbrs = [n for n in adj.get(cur, []) if n not in visited]
        if not nbrs:
            break
        nxt = nbrs[0]
        ring.append(nxt)
        visited.add(nxt)
        cur = nxt
    return ring


def _detect_mediapipe_landmarks(image_bgr: np.ndarray) -> List[np.ndarray]:
    """Runs MediaPipe FaceLandmarker on a BGR image and returns list of (478, 2) pixel coord arrays."""
    lm = _get_face_landmarker()
    if lm is None or not HAS_OPENCV:
        return []
    h, w = image_bgr.shape[:2]
    rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
    res = lm.detect(mp_img)
    faces: List[np.ndarray] = []
    for face_lm in (res.face_landmarks or []):
        pts = np.array([[p.x * w, p.y * h] for p in face_lm], dtype=np.float32)
        faces.append(pts)
    return faces


def _points_to_box(pts: np.ndarray, w: int, h: int) -> Tuple[int, int, int, int]:
    xs = np.clip(pts[:, 0], 0, w - 1)
    ys = np.clip(pts[:, 1], 0, h - 1)
    x1, y1 = int(np.floor(np.min(xs))), int(np.floor(np.min(ys)))
    x2, y2 = int(np.ceil(np.max(xs))), int(np.ceil(np.max(ys)))
    return (x1, y1, max(1, x2 - x1), max(1, y2 - y1))


def detect_face_and_quality(image_bgr: np.ndarray) -> Dict[str, Any]:
    """
    Validates image quality and detects face(s) using MediaPipe FaceLandmarker
    reinforced by OpenCV Haar Cascades (frontal, profile, eyes).
    Explicitly distinguishes NO_FACE, MULTIPLE_FACES, side_profile, partial_face,
    too_small, occluded, and LOW_IMAGE_QUALITY.
    """
    h, w = image_bgr.shape[:2]
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY) if HAS_OPENCV else (
        0.114 * image_bgr[:, :, 0] + 0.587 * image_bgr[:, :, 1] + 0.299 * image_bgr[:, :, 2]
    ).astype(np.uint8)

    errors: List[str] = []
    warnings: List[str] = []
    messages: List[str] = []
    error_code: Optional[str] = None

    # 1. Resolution check
    if w < 250 or h < 250:
        res_score, res_label = 15, "Low"
        errors.append(f"Image resolution is too low ({w}x{h}px). Minimum required is 250x250px.")
        error_code = error_code or "LOW_IMAGE_QUALITY"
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
        error_code = error_code or "LOW_IMAGE_QUALITY"
    elif mean_lum < 72 or dark_ratio > 0.35:
        bright_score, bright_label = 64, "Slightly Dark"
        warnings.append("Lighting appears slightly dark; natural daylight gives cleaner color signals.")
    elif mean_lum > 222 or bright_ratio > 0.45:
        bright_score, bright_label = 20, "Extreme"
        errors.append("Image is overexposed or washed out; reduce direct flash or glare.")
        error_code = error_code or "LOW_IMAGE_QUALITY"
    elif mean_lum > 192 or bright_ratio > 0.28:
        bright_score, bright_label = 68, "Slightly Bright"
        warnings.append("Image appears slightly bright with minor highlight clipping.")
    else:
        bright_score, bright_label = 95, "Good"
        messages.append("Lighting appears acceptable")

    if std_lum < 14.0:
        exp_score, exp_label = 35, "Low Contrast"
        errors.append("Image has extremely low contrast or appears obscured.")
        error_code = error_code or "LOW_IMAGE_QUALITY"
    elif dark_ratio > 0.30 and bright_ratio > 0.22:
        exp_score, exp_label = 58, "High Contrast"
        warnings.append("Harsh shadows and bright highlights detected; softer even lighting is recommended.")
    else:
        exp_score, exp_label = 94, "Balanced"

    # 3. Sharpness / blur
    if HAS_OPENCV:
        lap_global = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    else:
        gf = gray.astype(np.float64)
        lap = np.roll(gf, 1, 0) + np.roll(gf, -1, 0) + np.roll(gf, 1, 1) + np.roll(gf, -1, 1) - 4.0 * gf
        lap_global = float(np.var(lap[1:-1, 1:-1]))

    if lap_global < 22.0:
        sharp_score, sharp_label = 22, "Blurry"
        errors.append("Image is blurry or out of focus. Please capture a sharp, steady image.")
        error_code = error_code or "LOW_IMAGE_QUALITY"
    elif lap_global < 52.0:
        sharp_score, sharp_label = 68, "Acceptable"
        warnings.append("Slight motion blur detected; texture confidence may be reduced.")
    else:
        sharp_score, sharp_label = 96, "Sharp"

    # 4. Face Detection (MediaPipe FaceLandmarker + OpenCV Haar Cascades)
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
    detector_backend = "haar"
    mp_landmarks: Optional[np.ndarray] = None

    mp_faces = _detect_mediapipe_landmarks(image_bgr)
    if len(mp_faces) > 1:
        face_count = len(mp_faces)
        face_status = "multiple_faces"
        detector_backend = "mediapipe_face_landmarker"
        error_code = "MULTIPLE_FACES"
        errors.insert(0, MULTIPLE_FACES_MESSAGE)
    elif len(mp_faces) == 1:
        detector_backend = "mediapipe_face_landmarker"
        mp_landmarks = mp_faces[0]
        box = _points_to_box(mp_landmarks, w, h)
        # Validate yaw/profile check using left/right cheek vs nose tip landmarks (234, 454, 1)
        nose_x = float(mp_landmarks[1, 0])
        left_x = float(mp_landmarks[234, 0])
        right_x = float(mp_landmarks[454, 0])
        left_span = abs(nose_x - left_x)
        right_span = abs(right_x - nose_x)
        yaw_ratio = min(left_span, right_span) / max(left_span, right_span, 1.0)

        # Eye center angle from outer eye corners (33 and 263)
        c1x, c1y = float(mp_landmarks[33, 0]), float(mp_landmarks[33, 1])
        c2x, c2y = float(mp_landmarks[263, 0]), float(mp_landmarks[263, 1])
        tilt_angle_deg = float(math.degrees(math.atan2(c2y - c1y, c2x - c1x)))

        primary_face = box
        face_count = 1
        fx, fy, fw, fh = box
        face_coverage_ratio = (fw * fh) / float(max(w * h, 1))

        if yaw_ratio < 0.34:
            face_status = "side_profile"
            error_code = "NO_FACE"
            errors.insert(0, "Side profile detected. Please upload a clear front-facing facial image.")
        elif fw / float(w) < 0.16 and fh / float(h) < 0.16:
            face_status = "too_small"
            error_code = "INSUFFICIENT_SKIN_REGION"
            errors.insert(0, INSUFFICIENT_SKIN_MESSAGE)
        else:
            clipped_edges = sum([fx <= 1, (fx + fw) >= (w - 1), fy <= 1, (fy + fh) >= (h - 1)])
            aspect_ratio = fw / float(max(fh, 1))
            if clipped_edges >= 2 or aspect_ratio < 0.55 or aspect_ratio > 1.45:
                face_status = "partial_face"
                error_code = "INSUFFICIENT_SKIN_REGION"
                errors.insert(0, INSUFFICIENT_SKIN_MESSAGE)
            else:
                face_detected = True
                face_status = "ok"

    # If MediaPipe didn't resolve a clear face (e.g. non-human image or model absent), check Haar Cascades
    if not mp_faces and HAS_OPENCV:
        det_scale = min(1.0, 640.0 / max(w, h))
        det_gray = cv2.resize(gray, (int(w * det_scale), int(h * det_scale))) if det_scale < 1.0 else gray
        det_bgr = cv2.resize(image_bgr, (int(w * det_scale), int(h * det_scale))) if det_scale < 1.0 else image_bgr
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
                    if float(np.sum(roi_skin > 0) / max(roi_skin.size, 1)) >= 0.16:
                        frontal_boxes.append((int(fx / det_scale), int(fy / det_scale), int(fw / det_scale), int(fh / det_scale)))
        frontal_boxes = _deduplicate_boxes(frontal_boxes, iou_thresh=0.35)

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
            error_code = "MULTIPLE_FACES"
            errors.insert(0, MULTIPLE_FACES_MESSAGE)
        elif len(frontal_boxes) == 1:
            primary_face = frontal_boxes[0]
            face_count = 1
            fx, fy, fw, fh = primary_face
            face_coverage_ratio = (fw * fh) / float(max(w * h, 1))
            if fw / float(w) < 0.18 and fh / float(h) < 0.18:
                face_status = "too_small"
                error_code = "INSUFFICIENT_SKIN_REGION"
                errors.insert(0, INSUFFICIENT_SKIN_MESSAGE)
            else:
                clipped = sum([fx <= 2, (fx + fw) >= (w - 2), fy <= 2, (fy + fh) >= (h - 2)])
                aspect_ratio = fw / float(max(fh, 1))
                if clipped >= 2 or aspect_ratio < 0.62 or aspect_ratio > 1.45:
                    face_status = "partial_face"
                    error_code = "INSUFFICIENT_SKIN_REGION"
                    errors.insert(0, INSUFFICIENT_SKIN_MESSAGE)
                else:
                    face_detected = True
                    face_status = "ok"
        elif len(profile_boxes) > 0:
            face_count = len(profile_boxes)
            face_status = "side_profile"
            error_code = "NO_FACE"
            errors.insert(0, "Side profile detected. Please upload a clear, front-facing photo looking directly at the camera.")
        else:
            face_status = "not_found"
            error_code = "NO_FACE"
            errors.insert(0, NO_FACE_MESSAGE)

    # Evaluate ROI quality metrics when a primary face box exists
    if primary_face is not None and HAS_OPENCV:
        fx, fy, fw, fh = primary_face
        roi_bgr = image_bgr[max(0, fy) : min(h, fy + fh), max(0, fx) : min(w, fx + fw)]
        roi_gray = gray[max(0, fy) : min(h, fy + fh), max(0, fx) : min(w, fx + fw)]
        if roi_bgr.size > 0:
            roi_skin_mask = _compute_inclusive_skin_mask_ycrcb_hsv(roi_bgr)
            face_skin_ratio = float(np.sum(roi_skin_mask > 0) / max(roi_skin_mask.size, 1))

            lap_face = float(cv2.Laplacian(roi_gray, cv2.CV_64F).var())
            if lap_face < 20.0 and sharp_label != "Blurry":
                sharp_score, sharp_label = 25, "Blurry"
                error_code = error_code or "LOW_IMAGE_QUALITY"
                errors.append("Facial region appears out of focus. Please upload a clearer photo.")
            elif lap_face < 42.0 and sharp_label == "Sharp":
                sharp_score, sharp_label = 70, "Acceptable"
                warnings.append("Facial region has mild softness; ensure steady camera focus.")

            skin_pixels_gray = roi_gray[roi_skin_mask > 0]
            if skin_pixels_gray.size > 200:
                blurred_roi = cv2.GaussianBlur(roi_gray, (5, 5), 0)
                hp_res = np.abs(roi_gray.astype(np.float32) - blurred_roi.astype(np.float32))
                if float(np.mean(hp_res[roi_skin_mask > 0])) < 0.85 and lap_face < 48.0:
                    filter_smoothing_suspected = True
                    warnings.append("Heavy smoothing or filter effect detected; micro-texture signals may be understated.")

            mid_x = roi_gray.shape[1] // 2
            left_mean = float(np.mean(roi_gray[:, :mid_x])) if mid_x > 0 else mean_lum
            right_mean = float(np.mean(roi_gray[:, mid_x:])) if mid_x > 0 else mean_lum
            shadow_asymmetry = abs(left_mean - right_mean) / max(left_mean, right_mean, 1.0)
            if shadow_asymmetry > 0.36:
                exp_score = min(exp_score, 55)
                exp_label = "Uneven Shadows"
                warnings.append("Strong directional shadow across one side of the face detected. Use front-facing even lighting.")

            if face_skin_ratio < 0.22:
                face_status = "occluded"
                face_detected = False
                error_code = "INSUFFICIENT_SKIN_REGION"
                errors.insert(0, INSUFFICIENT_SKIN_MESSAGE)

            if detector_backend == "haar":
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
                    cand_eyes = [e for e in cand_eyes if e[1] + e[3] // 2 < upper_h and e[2] < fw * 0.42]
                    eyes_detected = sorted(cand_eyes, key=lambda b: b[0])[:2]
                    if len(eyes_detected) == 2:
                        e1, e2 = eyes_detected[0], eyes_detected[1]
                        c1x, c1y = e1[0] + e1[2] / 2.0, e1[1] + e1[3] / 2.0
                        c2x, c2y = e2[0] + e2[2] / 2.0, e2[1] + e2[3] / 2.0
                        if abs(c2x - c1x) > fw * 0.16:
                            tilt_angle_deg = float(math.degrees(math.atan2(c2y - c1y, c2x - c1x)))

            if abs(tilt_angle_deg) > 25.0:
                warnings.append(f"Noticeable head tilt ({round(abs(tilt_angle_deg), 1)} deg) detected; face will be aligned.")

            face_detection_confidence = round(
                min(
                    0.98,
                    (0.70 if detector_backend == "mediapipe_face_landmarker" else 0.52)
                    + (min(face_skin_ratio, 0.70) * 0.32)
                    + (0.12 if (detector_backend == "mediapipe_face_landmarker" or len(eyes_detected) >= 2) else 0.04),
                ),
                2,
            )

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
        if not error_code:
            error_code = "NO_FACE" if not face_detected else "LOW_IMAGE_QUALITY"
        if not errors:
            errors.insert(0, NO_FACE_MESSAGE if error_code == "NO_FACE" else LOW_QUALITY_MESSAGE)
        if LOW_QUALITY_MESSAGE not in errors:
            errors.append(LOW_QUALITY_MESSAGE)

    status = "good"
    if not is_valid or composite < 50:
        status = "error"
    elif len(warnings) > 0 or composite < 75:
        status = "warning"

    return {
        "score": composite,
        "is_valid": is_valid,
        "status": status,
        "error_code": None if is_valid else error_code,
        "face_detected": face_detected,
        "face_status": face_status,
        "face_count": face_count,
        "detector_backend": detector_backend,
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


def align_and_crop_face(
    image_bgr: np.ndarray,
    quality_info: Dict[str, Any],
    target_size: Tuple[int, int] = (512, 512),
) -> np.ndarray:
    """
    Rotates image to correct eye roll tilt and crops tightly to the detected face
    (forehead through chin, minimal margin so neck/shirt/background are excluded).
    """
    h, w = image_bgr.shape[:2]
    box = quality_info.get("primary_face_box")
    if not box:
        side = min(h, w)
        y0, x0 = (h - side) // 2, (w - side) // 2
        cropped = image_bgr[y0 : y0 + side, x0 : x0 + side]
        return cv2.resize(cropped, target_size, interpolation=cv2.INTER_AREA) if HAS_OPENCV else cropped

    fx, fy, fw, fh = box
    angle = float(quality_info.get("tilt_angle_deg", 0.0))

    working = image_bgr
    if HAS_OPENCV and 1.2 <= abs(angle) <= 28.0:
        center = (fx + fw / 2.0, fy + fh / 2.0)
        rot_mat = cv2.getRotationMatrix2D(center, angle, 1.0)
        working = cv2.warpAffine(image_bgr, rot_mat, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    # Controlled face-only margin (slightly tighter bottom to exclude neck/shirt)
    x1 = max(0, int(fx - fw * 0.08))
    x2 = min(w, int(fx + fw * 1.08))
    y1 = max(0, int(fy - fh * 0.14))
    y2 = min(h, int(fy + fh * 1.05))

    cropped = working[y1:y2, x1:x2]
    if cropped.size == 0:
        cropped = working

    if HAS_OPENCV:
        interp = cv2.INTER_AREA if (cropped.shape[0] > target_size[0] or cropped.shape[1] > target_size[1]) else cv2.INTER_CUBIC
        return cv2.resize(cropped, target_size, interpolation=interp)
    pil_img = Image.fromarray(cropped[:, :, ::-1]).resize(target_size, Image.Resampling.LANCZOS)
    return np.array(pil_img)[:, :, ::-1].copy()


def _hull_mask(shape: Tuple[int, int], pts: np.ndarray, dilate_px: int = 0) -> np.ndarray:
    mask = np.zeros(shape, dtype=np.uint8)
    if len(pts) >= 3:
        hull = cv2.convexHull(pts.astype(np.int32))
        cv2.fillConvexPoly(mask, hull, 255)
        if dilate_px > 0:
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (dilate_px * 2 + 1, dilate_px * 2 + 1))
            mask = cv2.dilate(mask, k)
    return mask


def create_facial_skin_mask(
    aligned_face_bgr: np.ndarray,
) -> Dict[str, Any]:
    """
    Detects facial landmarks on the aligned face crop and produces:
    - final_skin_mask: uint8 (0 or 255) covering ONLY clean facial skin
    - excluded_mask: uint8 (0 or 255) of explicitly excluded regions (hair, eyes, eyebrows,
      lips/teeth, nostrils, neck/shirt/background)
    - excluded_categories: per-category masks for audit/testing & visual debug
    - regions: dict of 5 masked sub-regions (forehead, left_cheek, right_cheek, nose, chin)
    - landmarks: optional (N, 2) array used for overlay
    - skin_coverage: fraction of face boundary area with valid unobstructed skin
    """
    h, w = aligned_face_bgr.shape[:2]
    base_skin = _compute_inclusive_skin_mask_ycrcb_hsv(aligned_face_bgr)
    lab = cv2.cvtColor(aligned_face_bgr, cv2.COLOR_BGR2LAB).astype(np.float32) if HAS_OPENCV else None
    if lab is not None:
        L_ch, a_ch, b_ch = cv2.split(lab)
    else:
        L_ch = a_ch = b_ch = None

    mp_faces = _detect_mediapipe_landmarks(aligned_face_bgr)
    landmarks: Optional[np.ndarray] = mp_faces[0] if mp_faces else None
    segmentation_method = "mediapipe_landmarks" if landmarks is not None else "opencv_anatomical"

    # 1. Facial outer boundary mask (excludes neck below chin, shirt, ears, background)
    face_boundary = np.zeros((h, w), dtype=np.uint8)
    non_skin_eyes = np.zeros((h, w), dtype=np.uint8)
    non_skin_brows = np.zeros((h, w), dtype=np.uint8)
    non_skin_lips = np.zeros((h, w), dtype=np.uint8)
    non_skin_nostrils = np.zeros((h, w), dtype=np.uint8)
    non_skin_hair = np.zeros((h, w), dtype=np.uint8)

    if landmarks is not None and HAS_OPENCV:
        flc = mp_vision.FaceLandmarksConnections
        oval_indices = sorted({c.start for c in flc.FACE_LANDMARKS_FACE_OVAL} | {c.end for c in flc.FACE_LANDMARKS_FACE_OVAL})
        oval_pts = landmarks[oval_indices].copy()
        # Slightly contract chin/jaw inward by 2% to avoid jawline shadow/neck/shirt border
        oval_center = np.mean(oval_pts, axis=0)
        oval_pts = oval_center + (oval_pts - oval_center) * 0.96
        face_boundary = _hull_mask((h, w), oval_pts)

        # Strict lower chin cutoff: nothing below landmark 152 (chin tip) is analyzed
        chin_y = int(round(float(landmarks[152, 1])))
        if 0 < chin_y < h:
            face_boundary[chin_y:, :] = 0

        # Non-skin landmark exclusions from official MediaPipe topology
        l_eye_idx = sorted({c.start for c in flc.FACE_LANDMARKS_LEFT_EYE} | {c.end for c in flc.FACE_LANDMARKS_LEFT_EYE})
        r_eye_idx = sorted({c.start for c in flc.FACE_LANDMARKS_RIGHT_EYE} | {c.end for c in flc.FACE_LANDMARKS_RIGHT_EYE})
        l_brow_idx = sorted({c.start for c in flc.FACE_LANDMARKS_LEFT_EYEBROW} | {c.end for c in flc.FACE_LANDMARKS_LEFT_EYEBROW})
        r_brow_idx = sorted({c.start for c in flc.FACE_LANDMARKS_RIGHT_EYEBROW} | {c.end for c in flc.FACE_LANDMARKS_RIGHT_EYEBROW})
        lips_idx = sorted({c.start for c in flc.FACE_LANDMARKS_LIPS} | {c.end for c in flc.FACE_LANDMARKS_LIPS})

        cv2.bitwise_or(_hull_mask((h, w), landmarks[l_eye_idx], dilate_px=7), _hull_mask((h, w), landmarks[r_eye_idx], dilate_px=7), non_skin_eyes)
        cv2.bitwise_or(_hull_mask((h, w), landmarks[l_brow_idx], dilate_px=6), _hull_mask((h, w), landmarks[r_brow_idx], dilate_px=6), non_skin_brows)
        non_skin_lips = _hull_mask((h, w), landmarks[lips_idx], dilate_px=5)

        # Nostrils exclusion around base of nose landmarks (2, 98, 327, 94)
        nostril_pts = landmarks[[2, 98, 327, 94, 4]]
        non_skin_nostrils = _hull_mask((h, w), nostril_pts, dilate_px=4)

        # Anchor median skin color from bilateral cheeks + nose bridge landmarks
        anchor_pts = landmarks[[234, 93, 132, 58, 123, 50, 101, 100, 47, 114, 188, 6, 351, 412, 343, 277, 329, 330, 280, 352, 454]]
        ax1, ay1, aw, ah = _points_to_box(anchor_pts, w, h)
        anchor_roi = (face_boundary[ay1 : ay1 + ah, ax1 : ax1 + aw] > 0) & (base_skin[ay1 : ay1 + ah, ax1 : ax1 + aw] > 0)
    else:
        # Anatomical fallback when MediaPipe FaceLandmarker is unavailable
        if HAS_OPENCV:
            cv2.ellipse(face_boundary, (w // 2, int(h * 0.50)), (int(w * 0.37), int(h * 0.42)), 0, 0, 360, 255, -1)
            cv2.ellipse(non_skin_eyes, (int(w * 0.34), int(h * 0.36)), (int(w * 0.13), int(h * 0.065)), 0, 0, 360, 255, -1)
            cv2.ellipse(non_skin_eyes, (int(w * 0.66), int(h * 0.36)), (int(w * 0.13), int(h * 0.065)), 0, 0, 360, 255, -1)
            cv2.ellipse(non_skin_brows, (int(w * 0.34), int(h * 0.29)), (int(w * 0.14), int(h * 0.04)), 0, 0, 360, 255, -1)
            cv2.ellipse(non_skin_brows, (int(w * 0.66), int(h * 0.29)), (int(w * 0.14), int(h * 0.04)), 0, 0, 360, 255, -1)
            cv2.ellipse(non_skin_lips, (int(w * 0.50), int(h * 0.74)), (int(w * 0.16), int(h * 0.065)), 0, 0, 360, 255, -1)
            cv2.ellipse(non_skin_nostrils, (int(w * 0.50), int(h * 0.59)), (int(w * 0.075), int(h * 0.035)), 0, 0, 360, 255, -1)
        ax1, ay1, aw, ah = int(w * 0.24), int(h * 0.42), int(w * 0.52), int(h * 0.22)
        anchor_roi = base_skin[ay1 : ay1 + ah, ax1 : ax1 + aw] > 0

    # 2. Hair, glasses & non-skin artifact rejection inside face_boundary using anchored LAB & HSV skin distance
    if HAS_OPENCV and L_ch is not None:
        if np.sum(anchor_roi) > 120:
            med_L = float(np.median(L_ch[ay1 : ay1 + ah, ax1 : ax1 + aw][anchor_roi]))
            med_a = float(np.median(a_ch[ay1 : ay1 + ah, ax1 : ax1 + aw][anchor_roi]))
            med_b = float(np.median(b_ch[ay1 : ay1 + ah, ax1 : ax1 + aw][anchor_roi]))
        else:
            valid_fallback = base_skin > 0
            if np.any(valid_fallback):
                med_L = float(np.median(L_ch[valid_fallback]))
                med_a = float(np.median(a_ch[valid_fallback]))
                med_b = float(np.median(b_ch[valid_fallback]))
            else:
                med_L, med_a, med_b = 140.0, 138.0, 140.0

        # Perimeter hairline / temple band (eroded inner core preserves genuine interior erythema, spots, and shine)
        k_perim = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (33, 33))
        interior_core = cv2.erode(face_boundary, k_perim) > 0
        # Hair, bangs, hats & glasses frames along perimeter or dark strands must be excluded
        is_dark_hair_or_shadow = (L_ch < max(26.0, med_L * 0.44)) | ((base_skin == 0) & (L_ch < med_L * 0.65))
        # Interior allows wider redness (+42 LAB a* for erythema/rosacea), melanin spots, and bright specular shine
        adaptive_interior = (
            ((a_ch - med_a) <= 44.0)
            & ((med_a - a_ch) <= 22.0)
            & (np.abs(b_ch - med_b) <= 32.0)
            & (L_ch >= max(24.0, med_L * 0.36))
        )
        adaptive_perimeter = (
            (base_skin > 0)
            & (np.abs(a_ch - med_a) <= 26.0)
            & (np.abs(b_ch - med_b) <= 26.0)
            & (L_ch >= max(30.0, med_L * 0.52))
        )
        skin_color_ok = (
            np.where(interior_core, adaptive_interior & ~is_dark_hair_or_shadow, adaptive_perimeter)
        ).astype(np.uint8) * 255

        # Explicitly flag pixels inside face_boundary that failed skin_color_ok as hair/accessory
        inside_boundary = face_boundary > 0
        hair_or_foreign = inside_boundary & (skin_color_ok == 0)
        non_skin_hair[hair_or_foreign] = 255

        # Also clean bright crimson lip bleed near mouth
        mouth_y1, mouth_y2 = int(h * 0.64), int(h * 0.84)
        mouth_x1, mouth_x2 = int(w * 0.30), int(w * 0.70)
        mouth_zone = np.zeros((h, w), dtype=bool)
        mouth_zone[mouth_y1:mouth_y2, mouth_x1:mouth_x2] = True
        non_skin_lips[mouth_zone & (a_ch > med_a + 14.0)] = 255

        # Build unified non-skin mask: everything outside face_boundary OR any excluded region
        explicit_excluded = cv2.bitwise_or(non_skin_eyes, non_skin_brows)
        explicit_excluded = cv2.bitwise_or(explicit_excluded, non_skin_lips)
        explicit_excluded = cv2.bitwise_or(explicit_excluded, non_skin_nostrils)
        explicit_excluded = cv2.bitwise_or(explicit_excluded, non_skin_hair)
        outside_face = cv2.bitwise_not(face_boundary)
        full_excluded = cv2.bitwise_or(explicit_excluded, outside_face)

        # final_skin_mask = (face_boundary & skin_color_ok) & ~full_excluded
        raw_final = cv2.bitwise_and(face_boundary, skin_color_ok)
        raw_final = cv2.bitwise_and(raw_final, cv2.bitwise_not(full_excluded))

        # Smooth tiny pinholes ONLY, then re-enforce strict exclusion so eyes/lips/hair/neck stay 0
        k_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        final_skin_mask = cv2.morphologyEx(raw_final, cv2.MORPH_OPEN, k_open)
        final_skin_mask = cv2.morphologyEx(final_skin_mask, cv2.MORPH_CLOSE, k_close)
        final_skin_mask[full_excluded > 0] = 0
    else:
        full_excluded = cv2.bitwise_not(base_skin) if HAS_OPENCV else (255 - base_skin)
        final_skin_mask = base_skin

    boundary_area = max(int(np.sum(face_boundary > 0)), 1)
    skin_pixels = int(np.sum(final_skin_mask > 0))
    skin_coverage = round(float(skin_pixels / boundary_area), 3)
    crop_skin_ratio = float(skin_pixels / max(h * w, 1))

    # 3. Partition valid facial skin into 5 anatomical regions using landmarks when available
    if landmarks is not None:
        brow_top_y = int(round(float(min(np.min(landmarks[[70, 63, 105, 66, 107, 336, 296, 334, 293, 300], 1]), h * 0.34))))
        eye_mid_y = int(round(float(np.mean(landmarks[[33, 133, 362, 263], 1]))))
        nose_top_y = int(round(float(landmarks[168, 1])))
        nose_bot_y = int(round(float(landmarks[2, 1])))
        mouth_bot_y = int(round(float(np.max(landmarks[[17, 84, 314, 146, 375], 1]))))
        chin_bot_y = int(round(float(landmarks[152, 1])))
        nose_cx = int(round(float(landmarks[1, 0])))
        l_cheek_x1 = int(round(float(landmarks[234, 0])))
        l_cheek_x2 = int(round(float(landmarks[36, 0])))
        r_cheek_x1 = int(round(float(landmarks[266, 0])))
        r_cheek_x2 = int(round(float(landmarks[454, 0])))

        # Forehead sits above eyebrows; nose sits along center; cheeks flank nose; chin below mouth
        region_boxes = {
            "forehead": (
                int(round(float(landmarks[54, 0]))),
                max(0, int(round(float(landmarks[10, 1])))),
                int(round(float(landmarks[284, 0]))),
                max(int(h * 0.14), brow_top_y - 4),
            ),
            "left_cheek": (
                min(l_cheek_x1, l_cheek_x2),
                max(eye_mid_y + 8, int(h * 0.36)),
                max(l_cheek_x1, l_cheek_x2),
                min(mouth_bot_y, int(h * 0.76)),
            ),
            "right_cheek": (
                min(r_cheek_x1, r_cheek_x2),
                max(eye_mid_y + 8, int(h * 0.36)),
                max(r_cheek_x1, r_cheek_x2),
                min(mouth_bot_y, int(h * 0.76)),
            ),
            "nose": (
                max(0, nose_cx - int(w * 0.085)),
                max(0, nose_top_y),
                min(w, nose_cx + int(w * 0.085)),
                min(h, nose_bot_y + 4),
            ),
            "chin": (
                int(round(float(landmarks[172, 0]))),
                min(h - 2, mouth_bot_y + 4),
                int(round(float(landmarks[397, 0]))),
                min(h, chin_bot_y),
            ),
        }
    else:
        region_boxes = {
            "forehead": (int(w * 0.24), int(h * 0.10), int(w * 0.76), int(h * 0.26)),
            "left_cheek": (int(w * 0.14), int(h * 0.44), int(w * 0.39), int(h * 0.70)),
            "right_cheek": (int(w * 0.61), int(h * 0.44), int(w * 0.86), int(h * 0.70)),
            "nose": (int(w * 0.41), int(h * 0.36), int(w * 0.59), int(h * 0.58)),
            "chin": (int(w * 0.34), int(h * 0.80), int(w * 0.66), int(h * 0.92)),
        }

    regions: Dict[str, np.ndarray] = {}
    clean_boxes: Dict[str, Tuple[int, int, int, int]] = {}
    for name, (rx1, ry1, rx2, ry2) in region_boxes.items():
        x1, y1 = max(0, min(rx1, rx2)), max(0, min(ry1, ry2))
        x2, y2 = min(w, max(rx1, rx2)), min(h, max(ry1, ry2))
        rmask = np.zeros((h, w), dtype=np.uint8)
        if x2 > x1 + 4 and y2 > y1 + 4:
            rmask[y1:y2, x1:x2] = 255
        regions[name] = cv2.bitwise_and(final_skin_mask, rmask) if HAS_OPENCV else (final_skin_mask & rmask)
        clean_boxes[name] = (x1, y1, x2, y2)

    skin_mask_valid = (skin_coverage >= 0.28) and (crop_skin_ratio >= 0.14) and (skin_pixels >= 12000)

    return {
        "final_skin_mask": final_skin_mask,
        "face_boundary_mask": face_boundary,
        "excluded_mask": full_excluded,
        "excluded_categories": {
            "eyes": non_skin_eyes,
            "eyebrows": non_skin_brows,
            "lips_teeth": non_skin_lips,
            "nostrils": non_skin_nostrils,
            "hair_foreign": non_skin_hair,
            "outside_face": cv2.bitwise_not(face_boundary) if HAS_OPENCV else (255 - face_boundary),
        },
        "regions": regions,
        "region_boxes": clean_boxes,
        "landmarks": landmarks,
        "segmentation_method": segmentation_method,
        "skin_coverage": skin_coverage,
        "crop_skin_ratio": round(crop_skin_ratio, 3),
        "skin_pixel_count": skin_pixels,
        "skin_mask_valid": skin_mask_valid,
    }


def apply_skin_mask(
    face_bgr: np.ndarray,
    skin_mask: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Constructs two strict skin-only tensors from `face_bgr` using `skin_mask`:
    1. `skin_only_visual_bgr`: excluded pixels are zeroed (pure black background) for display & ML background neutral visualization.
    2. `skin_only_filter_bgr`: excluded pixels are filled with the median color of VALID skin pixels ONLY,
       so convolutional / Gaussian blurs (L5, L15, L65, Sobel, Laplacian) inside the skin region
       experience zero dark-edge haloing and mathematically zero contribution from hair/neck/shirt/background.
    """
    valid = skin_mask > 0
    visual = np.zeros_like(face_bgr)
    visual[valid] = face_bgr[valid]

    if np.any(valid):
        med_color = np.median(face_bgr[valid], axis=0).astype(np.uint8)
    else:
        med_color = np.array([128, 140, 160], dtype=np.uint8)

    filter_safe = np.empty_like(face_bgr)
    filter_safe[:, :] = med_color
    filter_safe[valid] = face_bgr[valid]
    return visual, filter_safe


def build_segmentation_debug_visuals(
    original_bgr: np.ndarray,
    aligned_face_bgr: np.ndarray,
    quality_info: Dict[str, Any],
    seg_result: Dict[str, Any],
) -> Dict[str, str]:
    """
    Generates developer Visual Debug stage images:
    - original_image
    - detected_face
    - facial_landmarks
    - skin_mask
    - excluded_regions
    - skin_only_image
    """
    h, w = aligned_face_bgr.shape[:2]
    skin_mask = seg_result["final_skin_mask"]
    excluded_mask = seg_result["excluded_mask"]
    cats = seg_result["excluded_categories"]
    skin_only_visual, _ = apply_skin_mask(aligned_face_bgr, skin_mask)

    # Original (resized preview <= 640px for compact payload)
    orig_h, orig_w = original_bgr.shape[:2]
    scale = min(1.0, 512.0 / max(orig_h, orig_w))
    orig_preview = cv2.resize(original_bgr, (int(orig_w * scale), int(orig_h * scale))) if (HAS_OPENCV and scale < 1.0) else original_bgr.copy()

    # Landmarks preview on aligned face
    landmark_vis = aligned_face_bgr.copy()
    lms = seg_result.get("landmarks")
    if HAS_OPENCV and lms is not None:
        for pt in lms:
            cv2.circle(landmark_vis, (int(round(pt[0])), int(round(pt[1]))), 1, (80, 235, 190), -1)
    elif HAS_OPENCV:
        for _, (rx1, ry1, rx2, ry2) in seg_result.get("region_boxes", {}).items():
            cv2.rectangle(landmark_vis, (rx1, ry1), (rx2, ry2), (80, 235, 190), 1)

    # Color-coded excluded regions preview on aligned face
    excluded_vis = np.zeros_like(aligned_face_bgr)
    excluded_vis[cats["outside_face"] > 0] = [55, 55, 70]     # neck / shirt / bg -> slate
    excluded_vis[cats["hair_foreign"] > 0] = [180, 90, 220]   # hair -> magenta
    excluded_vis[cats["eyes"] > 0] = [235, 140, 40]           # eyes -> blue
    excluded_vis[cats["eyebrows"] > 0] = [235, 190, 60]       # brows -> cyan
    excluded_vis[cats["lips_teeth"] > 0] = [60, 70, 235]      # lips/teeth -> red
    excluded_vis[cats["nostrils"] > 0] = [60, 170, 235]       # nostrils -> amber
    excluded_vis[skin_mask > 0] = (aligned_face_bgr[skin_mask > 0] * 0.25).astype(np.uint8)

    skin_mask_rgb = np.stack([skin_mask, skin_mask, skin_mask], axis=-1)

    return {
        "original": encode_image_data_url(orig_preview, fmt="jpg", quality=85),
        "detected_face": encode_image_data_url(aligned_face_bgr, fmt="png"),
        "facial_landmarks": encode_image_data_url(landmark_vis, fmt="jpg", quality=88),
        "skin_mask": encode_image_data_url(skin_mask_rgb, fmt="png"),
        "excluded_regions": encode_image_data_url(excluded_vis, fmt="jpg", quality=88),
        "skin_only_image": encode_image_data_url(skin_only_visual, fmt="png"),
    }
