"""
SkinSense AI - Computer Vision & Image Preprocessing Pipeline (Phase 2 -> cv_v2)
Uses OpenCV face detection, face alignment/cropping, skin-region segmentation,
controlled lighting normalization, and bilateral denoising.
"""

import base64
import io
from typing import Any, Dict, Optional, Tuple

import numpy as np
from PIL import Image, ImageFilter, ImageOps

try:
    import cv2
    HAS_OPENCV = True
except ImportError:
    HAS_OPENCV = False

from cv_pipeline import (
    CV_PIPELINE_VERSION,
    INSUFFICIENT_QUALITY_MESSAGE,
    align_and_crop_face,
    detect_faces_and_quality,
    normalize_skin_lighting,
    segment_skin_and_regions,
)

# Configuration constants
MAX_ALLOWED_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
MIN_ALLOWED_DIMENSION = 250
RECOMMENDED_MIN_DIMENSION = 480
TARGET_PREPROCESS_SIZE = (512, 512)


def validate_image(image_bytes: bytes) -> Tuple[bool, Optional[str], Optional[np.ndarray]]:
    """
    Validates uploaded raw image bytes, checking format, corruption, and dimensions.
    Returns (is_valid, error_message, decoded_bgr_image).
    """
    if not image_bytes or len(image_bytes) == 0:
        return False, "Empty image file received.", None

    if len(image_bytes) > MAX_ALLOWED_FILE_SIZE:
        size_mb = round(len(image_bytes) / (1024 * 1024), 2)
        return False, f"File size ({size_mb} MB) exceeds maximum allowed 10 MB.", None

    try:
        if HAS_OPENCV:
            np_arr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img is None:
                return False, "Failed to decode image. Corrupted or unsupported image file.", None
            h, w, c = img.shape
            if c != 3:
                return False, f"Expected 3-channel color image, got {c} channels.", None
            if h < MIN_ALLOWED_DIMENSION or w < MIN_ALLOWED_DIMENSION:
                return (
                    False,
                    f"Image resolution too low ({w}x{h}px). Minimum required is {MIN_ALLOWED_DIMENSION}x{MIN_ALLOWED_DIMENSION}px.",
                    None,
                )
            return True, None, img
        else:
            with Image.open(io.BytesIO(image_bytes)) as pil_img:
                pil_img.verify()
            with Image.open(io.BytesIO(image_bytes)) as pil_img:
                rgb_img = pil_img.convert("RGB")
                w, h = rgb_img.size
                if h < MIN_ALLOWED_DIMENSION or w < MIN_ALLOWED_DIMENSION:
                    return (
                        False,
                        f"Image resolution too low ({w}x{h}px). Minimum required is {MIN_ALLOWED_DIMENSION}x{MIN_ALLOWED_DIMENSION}px.",
                        None,
                    )
                arr = np.array(rgb_img)
                bgr = arr[:, :, ::-1].copy()
                return True, None, bgr
    except Exception as e:
        return False, f"Error validating image: {str(e)}", None


def calculate_image_quality(image: np.ndarray) -> Dict[str, Any]:
    """
    Delegates objective quality + face visibility evaluation to cv_pipeline.
    Rejects blurry, underexposed, overexposed, no-face, multi-face, small-face,
    and side-profile images instead of returning false confidence.
    """
    return detect_faces_and_quality(image)


def resize_image(image: np.ndarray, target_size: Tuple[int, int] = TARGET_PREPROCESS_SIZE) -> np.ndarray:
    """Resizes image to standard model dimensions."""
    if HAS_OPENCV:
        h, w = image.shape[:2]
        target_w, target_h = target_size
        interp = cv2.INTER_AREA if (w > target_w or h > target_h) else cv2.INTER_CUBIC
        return cv2.resize(image, target_size, interpolation=interp)
    else:
        rgb = image[:, :, ::-1]
        pil_img = Image.fromarray(rgb).resize(target_size, Image.Resampling.LANCZOS)
        return np.array(pil_img)[:, :, ::-1].copy()


def normalize_lighting(image: np.ndarray) -> np.ndarray:
    """Controlled lighting normalization preserving true facial skin tone."""
    if HAS_OPENCV:
        skin_mask, _ = segment_skin_and_regions(image)
        _, norm = normalize_skin_lighting(image, skin_mask)
        return norm
    else:
        rgb = image[:, :, ::-1]
        pil_img = Image.fromarray(rgb)
        eq_img = ImageOps.equalize(pil_img)
        blended = Image.blend(pil_img, eq_img, 0.25)
        return np.array(blended)[:, :, ::-1].copy()


def reduce_noise(image: np.ndarray) -> np.ndarray:
    """Applies edge-preserving noise reduction."""
    if HAS_OPENCV:
        return cv2.bilateralFilter(image, d=3, sigmaColor=14, sigmaSpace=14)
    else:
        rgb = image[:, :, ::-1]
        pil_img = Image.fromarray(rgb).filter(ImageFilter.SMOOTH)
        return np.array(pil_img)[:, :, ::-1].copy()


def normalize_image(image: np.ndarray) -> np.ndarray:
    """Normalizes pixel values to [0.0, 1.0] float32 for AI tensor inputs."""
    return (image.astype(np.float32) / 255.0).clip(0.0, 1.0)


def encode_image_to_jpeg_bytes(image: np.ndarray, quality: int = 92) -> bytes:
    """Encodes BGR numpy image to JPEG bytes."""
    if HAS_OPENCV:
        success, buffer = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
        if not success:
            raise ValueError("Failed to encode image to JPEG format.")
        return buffer.tobytes()
    else:
        rgb = image[:, :, ::-1]
        pil_img = Image.fromarray(rgb)
        buf = io.BytesIO()
        pil_img.save(buf, format="JPEG", quality=quality)
        return buf.getvalue()


def encode_image_to_base64_data_url(image: np.ndarray, quality: int = 90) -> str:
    """Encodes BGR numpy image to base64 data URL."""
    jpg_bytes = encode_image_to_jpeg_bytes(image, quality)
    b64 = base64.b64encode(jpg_bytes).decode("utf-8")
    return f"data:image/jpeg;base64,{b64}"


def preprocess_image(
    image_bytes: bytes,
    target_size: Tuple[int, int] = TARGET_PREPROCESS_SIZE,
    require_valid_face: bool = True,
) -> Dict[str, Any]:
    """
    Complete CV Image Preprocessing Pipeline:
    Original -> Validation -> Quality & Face Detection -> Face Alignment & Cropping
    -> Skin Segmentation -> Controlled Lighting Normalization -> Noise Reduction
    """
    is_valid, error_msg, original_img = validate_image(image_bytes)
    if not is_valid or original_img is None:
        raise ValueError(error_msg or "Image validation failed.")

    quality_result = calculate_image_quality(original_img)

    if require_valid_face and not quality_result["is_valid"]:
        err_detail = quality_result["errors"][0] if quality_result.get("errors") else INSUFFICIENT_QUALITY_MESSAGE
        raise ValueError(err_detail)

    aligned_face = align_and_crop_face(original_img, quality_result, target_size=target_size)
    skin_mask, _ = segment_skin_and_regions(aligned_face)
    wb_face, denoised_img = normalize_skin_lighting(aligned_face, skin_mask)
    _ = normalize_image(denoised_img)

    processed_jpeg_bytes = encode_image_to_jpeg_bytes(denoised_img, quality=92)
    processed_data_url = encode_image_to_base64_data_url(denoised_img, quality=90)
    original_data_url = encode_image_to_base64_data_url(original_img, quality=88)

    skin_coverage_pct = round(float(np.sum(skin_mask > 0) / max(skin_mask.size, 1)) * 100, 1)

    return {
        "success": True,
        "quality_score": quality_result["score"],
        "quality_breakdown": quality_result["breakdown"],
        "quality_status": quality_result["status"],
        "is_valid": quality_result["is_valid"],
        "face_detected": quality_result.get("face_detected", False),
        "face_status": quality_result.get("face_status", "unknown"),
        "face_count": quality_result.get("face_count", 0),
        "tilt_angle_deg": quality_result.get("tilt_angle_deg", 0.0),
        "skin_coverage_pct": skin_coverage_pct,
        "pipeline_version": CV_PIPELINE_VERSION,
        "messages": quality_result["messages"],
        "warnings": quality_result["warnings"],
        "errors": quality_result["errors"],
        "dimensions": {
            "original_width": original_img.shape[1],
            "original_height": original_img.shape[0],
            "processed_width": denoised_img.shape[1],
            "processed_height": denoised_img.shape[0],
        },
        "processed_bytes": processed_jpeg_bytes,
        "processed_data_url": processed_data_url,
        "original_data_url": original_data_url,
        "status": "ready_for_analysis" if quality_result["is_valid"] else "insufficient_quality",
    }
