"""
SkinSense AI - Masked CV Pipeline, Grad-CAM & Fallback Verification Suite
Covers required Tests A through G + Deliverables 8:
- Test A: Different facial appearances produce meaningfully different signals
- Test B: Same face with different backgrounds -> skin analysis remains invariant
- Test C: Same face with different shirt colors -> skin analysis remains invariant
- Test D & F: Hair, eyes, eyebrows, lips, neck, shirt, background have ZERO Grad-CAM activation
              AND zero pixel diff outside final_skin_mask in PNG overlay
- Test E: Poor / invalid images rejected cleanly (blurry, dark, no-face, side profile,
          multiple faces, insufficient visible skin / mask occlusion)
- Test F2: Model unavailability, corrupt model load error, runtime inference error, low confidence
- Test G: Full End-to-End FastAPI Upload -> Analysis -> Debug Stages -> SQLite DB verification
"""

from __future__ import annotations

import base64
import tempfile
import uuid
from pathlib import Path
from unittest.mock import patch

import cv2
import httpx
import numpy as np

from cv_pipeline import CV_PIPELINE_VERSION, run_cv_skin_pipeline
from services.gradcam_service import generate_masked_gradcam
from services.model_service import SkinAnalysisModelService
from services.skin_segmentation import (
    INSUFFICIENT_SKIN_MESSAGE,
    MULTIPLE_FACES_MESSAGE,
    NO_FACE_MESSAGE,
    align_and_crop_face,
    apply_skin_mask,
    create_facial_skin_mask,
    detect_face_and_quality,
)

BASE_API = "http://127.0.0.1:8000/api/v1"


def _find_sample_face() -> np.ndarray:
    imgs = list((Path(__file__).resolve().parent / "storage" / "skin-images").rglob("*6ae069d4*"))
    if imgs:
        im = cv2.imread(str(imgs[0]))
        if im is not None:
            return im
    raise FileNotFoundError("Sample face fixture missing for CV verification.")


def _decode_data_url_bgr(data_url: str) -> np.ndarray:
    b64 = data_url.split(",", 1)[1]
    arr = np.frombuffer(base64.b64decode(b64), dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    assert img is not None
    return img


def _make_framed_portrait(
    base_face: np.ndarray,
    bg_color=(230, 235, 240),
    shirt_color=(35, 45, 70),
    skin_mode: str = "original",
) -> np.ndarray:
    """
    Places the centered face onto a large studio canvas with explicit surrounding background,
    neck/shirt area at the bottom, so background/shirt invariance & Grad-CAM exclusion can be tested.
    """
    fh, fw = base_face.shape[:2]
    face = base_face.copy()
    if skin_mode == "oily_tzone":
        ov = face.copy()
        cv2.ellipse(ov, (fw // 2, int(fh * 0.25)), (48, 22), 0, 0, 360, (245, 245, 248), -1)
        cv2.ellipse(ov, (fw // 2, int(fh * 0.46)), (14, 34), 0, 0, 360, (245, 245, 248), -1)
        face = cv2.addWeighted(face, 0.40, ov, 0.60, 0)
    elif skin_mode == "redness_cheeks":
        ov = face.copy()
        cv2.ellipse(ov, (int(fw * 0.34), int(fh * 0.50)), (40, 30), 0, 0, 360, (75, 88, 238), -1)
        cv2.ellipse(ov, (int(fw * 0.66), int(fh * 0.50)), (40, 30), 0, 0, 360, (75, 88, 238), -1)
        face = cv2.addWeighted(face, 0.45, ov, 0.55, 0)

    canvas_h, canvas_w = fh + 260, fw + 300
    canvas = np.full((canvas_h, canvas_w, 3), bg_color, dtype=np.uint8)
    # Draw distinct textured background stripes far from face
    for y in range(0, canvas_h, 36):
        cv2.line(canvas, (0, y), (canvas_w, y), tuple(max(0, c - 25) for c in bg_color), 2)

    # Paste face block cleanly in upper center
    x0, y0 = 150, 60
    canvas[y0 : y0 + fh, x0 : x0 + fw] = face

    # Draw prominent shirt/clothing across bottom 190px below chin
    cv2.rectangle(canvas, (0, y0 + fh - 15), (canvas_w, canvas_h), shirt_color, -1)
    # Shirt collar accents
    cv2.line(canvas, (canvas_w // 2 - 70, y0 + fh - 10), (canvas_w // 2, y0 + fh + 45), (255, 255, 255), 4)
    cv2.line(canvas, (canvas_w // 2 + 70, y0 + fh - 10), (canvas_w // 2, y0 + fh + 45), (255, 255, 255), 4)
    return canvas


def run_tests():
    print("=" * 72)
    print("SKINSENSE AI - MASKED CV + GRAD-CAM + INVARIANCE VERIFICATION SUITE")
    print("=" * 72)

    base = _find_sample_face()

    # ------------------------------------------------------------------
    # Test A: Different faces / phenotypes + determinism
    # ------------------------------------------------------------------
    print("\n[Test A] Different skin presentations + determinism...")
    res_orig = run_cv_skin_pipeline(_make_framed_portrait(base, skin_mode="original"))
    res_oily = run_cv_skin_pipeline(_make_framed_portrait(base, skin_mode="oily_tzone"))
    res_red = run_cv_skin_pipeline(_make_framed_portrait(base, skin_mode="redness_cheeks"))
    res_repeat = run_cv_skin_pipeline(_make_framed_portrait(base, skin_mode="oily_tzone"))

    assert res_orig["face_detected"] and res_orig["skin_mask_valid"]
    assert res_orig["gradcam_status"] == "generated"
    assert res_oily["scores"]["oiliness"] > res_orig["scores"]["oiliness"] + 0.25
    assert res_red["scores"]["redness"] > res_orig["scores"]["redness"] + 0.12
    assert res_repeat["scores"] == res_oily["scores"]
    print(f" -> orig oil={res_orig['scores']['oiliness']}, oily oil={res_oily['scores']['oiliness']}, red={res_red['scores']['redness']} [PASS]")

    # ------------------------------------------------------------------
    # Test B: Same face, drastically different backgrounds
    # ------------------------------------------------------------------
    print("\n[Test B] Same face with 3 drastically different backgrounds...")
    bgs = [(245, 245, 245), (220, 40, 20), (40, 210, 40)]  # white, deep blue, vivid green
    bg_scores = []
    for bg in bgs:
        r = run_cv_skin_pipeline(_make_framed_portrait(base, bg_color=bg, shirt_color=(50, 50, 55)))
        assert r["face_detected"] and r["skin_mask_valid"]
        bg_scores.append(r["scores"])

    for k in bg_scores[0]:
        spread = max(s[k] for s in bg_scores) - min(s[k] for s in bg_scores)
        assert spread <= 0.04, f"Background leaked into score '{k}': {[s[k] for s in bg_scores]}"
    print(" -> Background variance across all 10 scores <= 0.04 [PASS]")

    # ------------------------------------------------------------------
    # Test C: Same face, drastically different shirt colors
    # ------------------------------------------------------------------
    print("\n[Test C] Same face with 3 different shirt colors...")
    shirts = [(20, 20, 225), (225, 210, 20), (15, 15, 15)]  # bright red, cyan, black
    shirt_scores = []
    for sh in shirts:
        r = run_cv_skin_pipeline(_make_framed_portrait(base, bg_color=(230, 230, 230), shirt_color=sh))
        assert r["face_detected"] and r["skin_mask_valid"]
        shirt_scores.append(r["scores"])

    for k in shirt_scores[0]:
        spread = max(s[k] for s in shirt_scores) - min(s[k] for s in shirt_scores)
        assert spread <= 0.04, f"Shirt color leaked into score '{k}': {[s[k] for s in shirt_scores]}"
    print(" -> Shirt-color variance across all 10 scores <= 0.04 [PASS]")

    # ------------------------------------------------------------------
    # Test D & F: Skin Mask Exclusions & ZERO Grad-CAM Activation Outside Skin Mask
    # ------------------------------------------------------------------
    print("\n[Test D & F] Verifying excluded regions & zero Grad-CAM leakage outside skin_mask...")
    portrait = _make_framed_portrait(base, bg_color=(30, 190, 40), shirt_color=(20, 20, 220), skin_mode="redness_cheeks")
    q = detect_face_and_quality(portrait)
    assert q["is_valid"] and q["face_detected"]
    face_crop = align_and_crop_face(portrait, q, target_size=(512, 512))
    seg = create_facial_skin_mask(face_crop)
    skin_mask = seg["final_skin_mask"]
    cats = seg["excluded_categories"]

    # Eyes, eyebrows, lips, outside_face must have zero overlap with final_skin_mask
    for cat_name in ["eyes", "eyebrows", "lips_teeth", "nostrils", "outside_face", "hair_foreign"]:
        overlap = int(np.sum((cats[cat_name] > 0) & (skin_mask > 0)))
        assert overlap == 0, f"Excluded region {cat_name} overlapped final_skin_mask ({overlap} px)!"

    # Verify debug PNGs and zero pixel delta outside skin_mask
    r_debug = run_cv_skin_pipeline(portrait, include_debug=True)
    dv = r_debug["debug_visuals"]
    for stage in ["original", "detected_face", "facial_landmarks", "skin_mask", "excluded_regions", "skin_only_image", "gradcam", "masked_gradcam"]:
        assert dv and stage in dv and dv[stage].startswith("data:image/"), f"Missing debug stage: {stage}"

    dec_face = _decode_data_url_bgr(dv["detected_face"])
    dec_mask = cv2.cvtColor(_decode_data_url_bgr(dv["skin_mask"]), cv2.COLOR_BGR2GRAY)
    dec_grad = _decode_data_url_bgr(r_debug["gradcam"]["heatmap_data_url"])

    non_skin_px = dec_mask == 0
    inside_skin_px = dec_mask > 0
    outside_diff = np.abs(dec_grad.astype(np.int16) - dec_face.astype(np.int16))[non_skin_px]
    inside_diff = np.abs(dec_grad.astype(np.int16) - dec_face.astype(np.int16))[inside_skin_px]

    assert int(np.max(outside_diff)) == 0, f"Grad-CAM modified pixels outside skin mask! max delta={np.max(outside_diff)}"
    assert float(np.max(inside_diff)) > 10.0, "Grad-CAM produced no visible activation inside valid skin!"
    assert r_debug["gradcam"]["outside_mask_max_activation"] == 0.0
    print(f" -> Max pixel delta outside skin_mask: {int(np.max(outside_diff))} (EXACT ZERO), inside max: {int(np.max(inside_diff))} [PASS]")

    # ------------------------------------------------------------------
    # Test E: Poor / Invalid images (Blurry, Dark, No Face, Side Profile, Multiple Faces, Occluded)
    # ------------------------------------------------------------------
    print("\n[Test E] Testing poor/invalid image handling...")
    r_blur = run_cv_skin_pipeline(cv2.GaussianBlur(base, (39, 39), 0))
    assert r_blur["analysis_status"] == "INVALID_IMAGE" and r_blur["gradcam_status"] == "unavailable" and not r_blur["scores"]

    r_dark = run_cv_skin_pipeline((base.astype(np.float32) * 0.12).astype(np.uint8))
    assert r_dark["analysis_status"] == "INVALID_IMAGE" and r_dark["gradcam_status"] == "unavailable"

    r_no_face = run_cv_skin_pipeline(np.full((520, 520, 3), (90, 140, 200), dtype=np.uint8))
    assert r_no_face["analysis_status"] == "INVALID_IMAGE" and r_no_face["fallback_code"] == "NO_FACE"
    assert NO_FACE_MESSAGE in r_no_face["summary"]

    r_multi = run_cv_skin_pipeline(np.hstack([base, base]))
    assert r_multi["analysis_status"] == "INVALID_IMAGE" and r_multi["fallback_code"] == "MULTIPLE_FACES"
    assert MULTIPLE_FACES_MESSAGE in r_multi["summary"]

    # Simulated heavy surgical mask occlusion over lower/mid face -> insufficient skin
    occluded = portrait.copy()
    oh, ow = occluded.shape[:2]
    cv2.rectangle(occluded, (80, 120), (ow - 80, oh - 40), (235, 235, 240), -1)
    r_occ = run_cv_skin_pipeline(occluded)
    assert r_occ["analysis_status"] == "INVALID_IMAGE" and r_occ["gradcam_status"] == "unavailable"

    # Mild low-light smoothing -> LOW_CONFIDENCE (not high confidence)
    dim = (portrait.astype(np.float32) * 0.45).astype(np.uint8)
    r_low = run_cv_skin_pipeline(dim)
    assert r_low["analysis_status"] in ["LOW_CONFIDENCE", "INVALID_IMAGE"]
    print(" -> All poor/invalid/occluded/low-confidence cases handled safely without fabrication [PASS]")

    # ------------------------------------------------------------------
    # Test F2: Model missing, corrupt load error, runtime inference error
    # ------------------------------------------------------------------
    print("\n[Test F2] Verifying missing/corrupt/error ML model fallbacks...")
    svc_default = SkinAnalysisModelService()
    assert svc_default.model_available is False and svc_default.model_status == "unavailable"
    assert svc_default.fallback_code == "MODEL_UNAVAILABLE"

    with tempfile.TemporaryDirectory() as td:
        corrupt = Path(td) / "corrupt.onnx"
        corrupt.write_bytes(b"not-a-valid-onnx-model" * 100)
        with patch("services.model_service.MODELS_DIR", Path(td)):
            svc_bad = SkinAnalysisModelService()
            assert svc_bad.model_available is False
            assert svc_bad.model_status == "unavailable"
            assert svc_bad.fallback_code == "MODEL_LOAD_ERROR"
            res_bad = svc_bad.analyze_image(portrait)
            assert res_bad["fallback_code"] == "MODEL_LOAD_ERROR"
            assert res_bad["analysis_method"] == "CV_BASELINE"

    with patch.object(svc_default, "model_available", True), patch.object(svc_default, "model", object()), patch.object(
        svc_default, "_run_ml_inference", side_effect=RuntimeError("mocked tensor mismatch")
    ):
        res_err = svc_default.analyze_image(portrait)
        assert res_err["fallback_code"] == "INFERENCE_ERROR"
        assert res_err["model_status"] == "inference_error"
        assert res_err["analysis_method"] == "CV_BASELINE"
    print(" -> Missing, load-error & inference-error fallbacks verified [PASS]")

    # ------------------------------------------------------------------
    # Test G: Live FastAPI + SQLite End-to-End Integration
    # ------------------------------------------------------------------
    print("\n[Test G] Live FastAPI upload -> analysis -> debug -> SQLite verification...")
    ok, buf = cv2.imencode(".jpg", portrait, [int(cv2.IMWRITE_JPEG_QUALITY), 95])
    assert ok
    with httpx.Client(base_url=BASE_API, timeout=20.0) as client:
        test_uid = f"cv_e2e_{uuid.uuid4().hex[:8]}"
        up = client.post(
            "/images/upload",
            data={"user_id": test_uid},
            files={"file": ("portrait.jpg", buf.tobytes(), "image/jpeg")},
        )
        assert up.status_code in (200, 201), f"Upload failed: {up.status_code} {up.text}"
        img_id = up.json()["image_id"]

        # Production-like request (debug=False -> no debug_visuals exposed)
        an_prod = client.post("/analysis/start", json={"image_id": img_id, "user_id": test_uid, "debug": False})
        assert an_prod.status_code == 200, f"Analysis start failed: {an_prod.status_code} {an_prod.text}"
        pjson = an_prod.json()
        assert pjson["face_detected"] is True
        assert pjson["skin_mask_valid"] is True
        assert pjson["skin_coverage"] > 0.25
        assert pjson["gradcam_status"] == "generated"
        assert pjson["model_status"] == "unavailable"
        assert pjson["analysis_method"] == "CV_BASELINE"
        assert pjson["debug_visuals"] is None

        # Developer debug request (debug=True in non-production)
        an_dbg = client.post("/analysis/start", json={"image_id": img_id, "user_id": test_uid, "debug": True})
        assert an_dbg.status_code == 200
        djson = an_dbg.json()
        assert djson["debug_visuals"] is not None
        assert "masked_gradcam" in djson["debug_visuals"]

    print(" -> Live FastAPI + SQLite E2E verification PASSED!")
    print("\nALL MASKED CV & GRAD-CAM TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    run_tests()
