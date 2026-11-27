"""
SkinSense AI - Computer Vision & Image Preprocessing Pipeline (Phase 2)
Reusable dermatological image validation, quality scoring, and OpenCV preprocessing.
Supports OpenCV with Pillow+NumPy fallback.
"""

import numpy as np
from typing import Tuple, Dict, Any, Optional
import io
import base64

try:
    import cv2
    HAS_OPENCV = True
except ImportError:
    HAS_OPENCV = False

from PIL import Image, ImageOps, ImageFilter

# Configuration constants
MAX_ALLOWED_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
MIN_ALLOWED_DIMENSION = 250
RECOMMENDED_MIN_DIMENSION = 480
TARGET_PREPROCESS_SIZE = (512, 512)


def validate_image(image_bytes: bytes) -> Tuple[bool, Optional[str], Optional[np.ndarray]]:
    """
    Validates uploaded raw image bytes, checking format, corruption, and dimensions.
    Returns (is_valid, error_message, decoded_bgr_or_rgb_image).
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
            # Pillow validation fallback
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
                # Convert to BGR array for uniform internal format
                arr = np.array(rgb_img)
                bgr = arr[:, :, ::-1].copy()
                return True, None, bgr
    except Exception as e:
        return False, f"Error validating image: {str(e)}", None


def calculate_image_quality(image: np.ndarray) -> Dict[str, Any]:
    """
    Computes a non-medical objective image-quality score (0-100) and metric breakdown.
    Metrics: Resolution, Brightness, Sharpness (Laplacian variance), Exposure.
    """
    h, w = image.shape[:2]

    # Convert BGR to Grayscale
    if HAS_OPENCV:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        # Standard ITU-R BT.601 perceptual luminance weights
        gray = (0.114 * image[:, :, 0] + 0.587 * image[:, :, 1] + 0.299 * image[:, :, 2]).astype(np.uint8)

    # 1. Resolution score
    res_score = 100
    res_label = "Good"
    if w < MIN_ALLOWED_DIMENSION or h < MIN_ALLOWED_DIMENSION:
        res_score = 20
        res_label = "Low"
    elif w < RECOMMENDED_MIN_DIMENSION or h < RECOMMENDED_MIN_DIMENSION:
        res_score = 65
        res_label = "Sufficient"
    else:
        res_score = 100
        res_label = "Good"

    # 2. Brightness evaluation (0-255)
    mean_brightness = float(np.mean(gray))
    bright_score = 100
    bright_label = "Good"
    warnings = []
    messages = []
    errors = []

    if mean_brightness < 45:
        bright_score = 25
        bright_label = "Extreme"
        errors.append("Image appears extremely dark. Please upload an image with better lighting.")
    elif mean_brightness < 75:
        bright_score = 65
        bright_label = "Slightly Dark"
        warnings.append("Image appears slightly dark. Try uploading an image with better lighting.")
    elif mean_brightness > 220:
        bright_score = 25
        bright_label = "Extreme"
        errors.append("Image is overexposed and washed out. Avoid harsh direct flash.")
    elif mean_brightness > 185:
        bright_score = 70
        bright_label = "Slightly Bright"
        warnings.append("Image appears slightly bright. Avoid strong direct glare.")
    else:
        bright_score = 95
        bright_label = "Good"
        messages.append("Lighting appears acceptable")

    # 3. Sharpness / Blur score using Laplacian variance
    if HAS_OPENCV:
        laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    else:
        # 2D Laplacian kernel: [[0, 1, 0], [1, -4, 1], [0, 1, 0]]
        g_float = gray.astype(np.float64)
        lap = (
            np.roll(g_float, 1, axis=0)
            + np.roll(g_float, -1, axis=0)
            + np.roll(g_float, 1, axis=1)
            + np.roll(g_float, -1, axis=1)
            - 4.0 * g_float
        )
        laplacian_var = float(np.var(lap[1:-1, 1:-1]))

    sharp_score = 100
    sharp_label = "Sharp"

    if laplacian_var < 20.0:
        sharp_score = 25
        sharp_label = "Blurry"
        errors.append("Image quality is too low or blurry. Please upload a clearer image.")
    elif laplacian_var < 50.0:
        sharp_score = 68
        sharp_label = "Acceptable"
        warnings.append("Image has slight motion blur. Hold camera steady for best results.")
    else:
        sharp_score = 95
        sharp_label = "Sharp"

    # 4. Exposure & Contrast Balance
    dark_ratio = float(np.sum(gray < 25) / gray.size)
    bright_ratio = float(np.sum(gray > 235) / gray.size)
    exp_score = 90
    exp_label = "Balanced"

    if dark_ratio > 0.35 and bright_ratio > 0.25:
        exp_score = 60
        exp_label = "High Contrast"
        warnings.append("High contrast with deep shadows detected. Use natural, even lighting.")
    elif dark_ratio > 0.35 or bright_ratio > 0.3:
        exp_score = 70
        exp_label = "Uneven Lighting"
    else:
        exp_score = 95
        exp_label = "Balanced"

    # Weighted Image Quality Score (0 to 100)
    composite_score = int(
        round(
            res_score * 0.25
            + bright_score * 0.35
            + sharp_score * 0.30
            + exp_score * 0.10
        )
    )
    composite_score = max(15, min(99, composite_score))

    is_valid = len(errors) == 0 and composite_score >= 45

    if is_valid and not messages:
        messages.append("Image quality looks suitable")
        messages.append("Resolution is sufficient")

    status = "good"
    if len(errors) > 0 or composite_score < 50:
        status = "error"
    elif len(warnings) > 0 or composite_score < 75:
        status = "warning"
    else:
        status = "good"

    return {
        "score": composite_score,
        "is_valid": is_valid,
        "status": status,
        "breakdown": {
            "resolution": res_label,
            "brightness": bright_label,
            "sharpness": sharp_label,
            "exposure": exp_label,
            "average_luminance": round(mean_brightness, 1),
            "laplacian_variance": round(laplacian_var, 1),
            "width": w,
            "height": h,
        },
        "messages": messages,
        "warnings": warnings,
        "errors": errors,
    }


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
    """
    Normalizes uneven lighting using CLAHE (in OpenCV) or adaptive histogram equalization.
    """
    if HAS_OPENCV:
        lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        cl = clahe.apply(l)
        merged_lab = cv2.merge((cl, a, b))
        return cv2.cvtColor(merged_lab, cv2.COLOR_LAB2BGR)
    else:
        rgb = image[:, :, ::-1]
        pil_img = Image.fromarray(rgb)
        eq_img = ImageOps.equalize(pil_img)
        # Blend equalized with original for subtle natural lighting
        blended = Image.blend(pil_img, eq_img, 0.35)
        return np.array(blended)[:, :, ::-1].copy()


def reduce_noise(image: np.ndarray) -> np.ndarray:
    """Applies edge-preserving noise reduction."""
    if HAS_OPENCV:
        return cv2.bilateralFilter(image, d=5, sigmaColor=40, sigmaSpace=40)
    else:
        rgb = image[:, :, ::-1]
        pil_img = Image.fromarray(rgb).filter(ImageFilter.SMOOTH_MORE)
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
    image_bytes: bytes, target_size: Tuple[int, int] = TARGET_PREPROCESS_SIZE
) -> Dict[str, Any]:
    """
    Complete Phase 2 Image Preprocessing Pipeline:
    Original Image -> Format Validation -> Resize -> Lighting Normalization -> Noise Reduction -> Pixel Normalization
    """
    is_valid, error_msg, original_img = validate_image(image_bytes)
    if not is_valid or original_img is None:
        raise ValueError(error_msg or "Image validation failed.")

    quality_result = calculate_image_quality(original_img)
    resized_img = resize_image(original_img, target_size=target_size)
    lit_norm_img = normalize_lighting(resized_img)
    denoised_img = reduce_noise(lit_norm_img)
    normalized_tensor = normalize_image(denoised_img)

    processed_jpeg_bytes = encode_image_to_jpeg_bytes(denoised_img, quality=92)
    processed_data_url = encode_image_to_base64_data_url(denoised_img, quality=90)
    original_data_url = encode_image_to_base64_data_url(original_img, quality=88)

    return {
        "success": True,
        "quality_score": quality_result["score"],
        "quality_breakdown": quality_result["breakdown"],
        "quality_status": quality_result["status"],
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
        "status": "ready_for_analysis",
    }
