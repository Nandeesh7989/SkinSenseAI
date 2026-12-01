"""
SkinSense AI - Comprehensive cv_v2 & Dynamic Recommendation Verification Suite
Tests:
1. Diverse skin appearances (Normal, Oily T-zone, Dry textured, Redness cheeks, Pigmentation/Spots)
2. Determinism (same image -> identical scores)
3. Bad image rejection (Blurry, Dark, Overexposed, No face, Multiple faces, Low resolution)
4. Model fallback behavior (Missing model -> CV_BASELINE; Corrupt ONNX -> safe fallback without crash)
5. Dynamic product recommendations, hard filters, feedback exclusion & conservative fallback
6. Live FastAPI + SQLite persistence & multi-tenant user isolation (403 on cross-user access)
"""

import io
import os
import sqlite3
import tempfile
import uuid
from pathlib import Path

import cv2
import httpx
import numpy as np

from cv_pipeline import CV_PIPELINE_VERSION, INSUFFICIENT_QUALITY_MESSAGE, run_cv_skin_pipeline
from services.model_service import SkinAnalysisModelService
from services.personalization_service import generate_personalized_profile
from services.ingredient_matching_service import execute_ingredient_matching
from services.product_recommendation_service import (
    execute_product_recommendation,
    record_product_feedback,
)

BASE_API = "http://127.0.0.1:8000/api/v1"
DB_PATH = Path(__file__).resolve().parent / "skinsense.db"


def _find_sample_face() -> np.ndarray:
    imgs = list((Path(__file__).resolve().parent / "storage" / "skin-images").rglob("*6ae069d4*"))
    if imgs:
        im = cv2.imread(str(imgs[0]))
        if im is not None:
            return im
    raise FileNotFoundError("Sample face fixture missing for CV test.")


def _make_skin_variant(base: np.ndarray, mode: str) -> np.ndarray:
    out = base.copy()
    h, w = out.shape[:2]
    if mode == "oily_tzone":
        ov = out.copy()
        cv2.ellipse(ov, (w // 2, int(h * 0.25)), (48, 22), 0, 0, 360, (245, 245, 248), -1)
        cv2.ellipse(ov, (w // 2, int(h * 0.45)), (14, 34), 0, 0, 360, (245, 245, 248), -1)
        out = cv2.addWeighted(out, 0.40, ov, 0.60, 0)
    elif mode == "redness_cheeks":
        ov = out.copy()
        cv2.ellipse(ov, (int(w * 0.34), int(h * 0.50)), (44, 34), 0, 0, 360, (75, 88, 238), -1)
        cv2.ellipse(ov, (int(w * 0.66), int(h * 0.50)), (44, 34), 0, 0, 360, (75, 88, 238), -1)
        out = cv2.addWeighted(out, 0.45, ov, 0.55, 0)
    elif mode == "pigmentation_spots":
        for cx, cy, r in [(0.32, 0.48, 12), (0.37, 0.54, 9), (0.65, 0.49, 13), (0.62, 0.56, 10), (0.45, 0.26, 11)]:
            cv2.circle(out, (int(w * cx), int(h * cy)), r, (65, 88, 135), -1)
        out = cv2.GaussianBlur(out, (3, 3), 0)
    elif mode == "dry_textured":
        lab = cv2.cvtColor(out, cv2.COLOR_BGR2LAB).astype(np.float32)
        rng = np.random.default_rng(11)
        flaking = rng.normal(0, 7.5, lab[:, :, 0].shape).astype(np.float32)
        lab[:, :, 0] = np.clip(lab[:, :, 0] * 0.88 + 10 + flaking, 0, 255)
        out = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR)
    return out


def _encode_jpg_bytes(img: np.ndarray) -> bytes:
    ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 94])
    assert ok
    return buf.tobytes()


def run_all_tests():
    print("=" * 68)
    print("SKINSENSE AI - CV_V2 + RECOMMENDATION + FALLBACK VERIFICATION")
    print("=" * 68)

    base = _find_sample_face()

    # ------------------------------------------------------------------
    # 1. Diverse skin images -> meaningfully different results
    # ------------------------------------------------------------------
    print("\n[1] Testing 5 distinct facial skin profiles...")
    results = {}
    for mode in ["original", "oily_tzone", "dry_textured", "redness_cheeks", "pigmentation_spots"]:
        im = base if mode == "original" else _make_skin_variant(base, mode)
        res = run_cv_skin_pipeline(im)
        assert res["analysis_status"] in ["PARTIAL", "LOW_CONFIDENCE", "SUCCESS"], f"Unexpected status for {mode}: {res}"
        assert res["analysis_method"] == "CV_BASELINE"
        assert res["analysis_version"] == CV_PIPELINE_VERSION
        assert len(res["regional_analysis"]) == 5
        results[mode] = res
        st = res["skin_type_result"]
        print(f" -> {mode:18s} | Skin: {st['label']:28s} ({st['confidence']}%) | Scores: {res['scores']}")

    assert results["oily_tzone"]["scores"]["oiliness"] > results["original"]["scores"]["oiliness"] + 0.30
    assert results["oily_tzone"]["skin_type_result"]["key"] == "combination"
    assert results["dry_textured"]["scores"]["dryness"] > results["original"]["scores"]["dryness"] + 0.40
    assert results["dry_textured"]["skin_type_result"]["key"] == "dry"
    assert results["redness_cheeks"]["scores"]["redness"] > results["original"]["scores"]["redness"] + 0.15
    assert results["pigmentation_spots"]["scores"]["pigmentation"] >= results["original"]["scores"]["pigmentation"]
    print(" -> PASS: Diverse images produce meaningfully distinct skin types, concerns, and regional signals.")

    # ------------------------------------------------------------------
    # 2. Determinism check
    # ------------------------------------------------------------------
    print("\n[2] Testing deterministic stability...")
    repeat_res = run_cv_skin_pipeline(_make_skin_variant(base, "oily_tzone"))
    assert repeat_res["scores"] == results["oily_tzone"]["scores"]
    assert repeat_res["skin_type_result"] == results["oily_tzone"]["skin_type_result"]
    print(" -> PASS: Repeated analysis produces identical deterministic output.")

    # ------------------------------------------------------------------
    # 3. Bad images rejection
    # ------------------------------------------------------------------
    print("\n[3] Testing bad-image quality rejection...")
    bad_cases = {
        "blurry": cv2.GaussianBlur(base, (35, 35), 0),
        "dark": (base.astype(np.float32) * 0.14).astype(np.uint8),
        "overexposed": np.clip(base.astype(np.float32) + 125, 0, 255).astype(np.uint8),
        "multiple_faces": np.hstack([base, base]),
        "low_res": cv2.resize(base, (180, 180)),
        "no_face": np.full((600, 600, 3), (120, 175, 110), dtype=np.uint8),
    }
    for name, bad_im in bad_cases.items():
        bad_res = run_cv_skin_pipeline(bad_im)
        assert bad_res["analysis_status"] == "INVALID_IMAGE", f"{name} was not rejected!"
        assert bad_res["analysis_method"] == "NONE"
        assert bad_res["skin_type_result"]["confidence"] is None
        assert bad_res["scores"] == {}
        assert INSUFFICIENT_QUALITY_MESSAGE in bad_res["image_quality"]["errors"]
        print(f" -> Rejected {name:14s}: face_status={bad_res['image_quality']['face_status']}, score={bad_res['image_quality']['score']}")
    print(" -> PASS: All bad/non-face/multi-face images cleanly rejected without fabricated results.")

    # ------------------------------------------------------------------
    # 4. Model missing + corrupted model file fallback tests
    # ------------------------------------------------------------------
    print("\n[4] Testing model unavailable & corrupt model fallback...")
    svc = SkinAnalysisModelService()
    assert svc.model_status == "unavailable"
    assert svc.get_model_info()["analysis_method"] == "CV_BASELINE"

    # Simulate corrupt .onnx file load failure
    corrupt_model_path = Path(__file__).resolve().parent / "models" / "skin_model" / "corrupt_test.onnx"
    try:
        corrupt_model_path.write_bytes(b"NOT_A_VALID_ONNX_FILE_AT_ALL" * 100)
        svc_corrupt = SkinAnalysisModelService()
        assert svc_corrupt.model_status == "unavailable"
        assert svc_corrupt.model_available is False
        assert "OpenCV" in (svc_corrupt.fallback_reason or "")
        safe_out = svc_corrupt.analyze_image(base)
        assert safe_out["analysis_method"] == "CV_BASELINE"
        print(" -> PASS: Corrupt ONNX file caught cleanly -> safe CV_BASELINE fallback without stack traces.")
    finally:
        if corrupt_model_path.exists():
            corrupt_model_path.unlink()

    # ------------------------------------------------------------------
    # 5. Dynamic Product Recommendations, Hard Filters & Conservative Fallback
    # ------------------------------------------------------------------
    print("\n[5] Testing dynamic product recommendations, hard filters, diversity & fallback...")
    oily_rec = execute_product_recommendation(
        user_id="test_oily",
        personalization_profile=generate_personalized_profile("test_oily", analysis_record=results["oily_tzone"], user_profile={"skin_type": "oily", "sensitivity": "low", "concerns": ["oiliness", "acne_like"]}),
        ingredient_match_session=execute_ingredient_matching(generate_personalized_profile("test_oily", analysis_record=results["oily_tzone"], user_profile={"skin_type": "oily", "sensitivity": "low", "concerns": ["oiliness", "acne_like"]}), "test_oily"),
        analysis_record=results["oily_tzone"],
    )
    dry_rec = execute_product_recommendation(
        user_id="test_dry",
        personalization_profile=generate_personalized_profile("test_dry", analysis_record=results["dry_textured"], user_profile={"skin_type": "dry", "sensitivity": "high", "concerns": ["dryness"]}),
        ingredient_match_session=execute_ingredient_matching(generate_personalized_profile("test_dry", analysis_record=results["dry_textured"], user_profile={"skin_type": "dry", "sensitivity": "high", "concerns": ["dryness"]}), "test_dry"),
        analysis_record=results["dry_textured"],
    )

    oily_top_ids = [p["id"] for p in oily_rec["top_recommendations"][:4]]
    dry_top_ids = [p["id"] for p in dry_rec["top_recommendations"][:4]]
    print(" -> Oily Top 4:", oily_top_ids)
    print(" -> Dry  Top 4:", dry_top_ids)
    assert oily_top_ids != dry_top_ids, "Oily and Dry top recommendations must differ!"
    assert "prod_minimalist_squalane_oil" not in [p["id"] for p in oily_rec["all_products_ranked"]], "Facial oil must be filtered out for oily skin!"
    assert "prod_minimalist_salicylic_2" not in [p["id"] for p in dry_rec["all_products_ranked"]], "High-sensitivity dry skin must filter out harsh 2% BHA!"

    # Test budget hard filter & negative feedback exclusion
    budget_rec = execute_product_recommendation(
        user_id="test_oily",
        filters={"max_price": 450},
        analysis_record=results["oily_tzone"],
    )
    assert all(p["price"] <= 450 for p in budget_rec["all_products_ranked"])

    # Negative feedback removes item on next run
    if oily_top_ids:
        record_product_feedback(oily_top_ids[0], "test_oily", "not_relevant")
        after_fb = execute_product_recommendation(user_id="test_oily", analysis_record=results["oily_tzone"])
        assert oily_top_ids[0] not in [p["id"] for p in after_fb["all_products_ranked"]]

    # Conservative fallback when no reliable visual scan exists
    fallback_rec = execute_product_recommendation(
        user_id="test_fallback",
        personalization_profile=generate_personalized_profile("test_fallback", analysis_record=bad_res, user_profile={"skin_type": "normal", "sensitivity": "medium", "concerns": []}),
        analysis_record=bad_res,
    )
    assert fallback_rec["recommendation_mode"] == "general_preference_fallback"
    assert fallback_rec["fallback_notice"] is not None
    print(" -> PASS: Hard filters, dynamic image-signal ranking, diversity & conservative fallback verified.")

    # ------------------------------------------------------------------
    # 6. End-to-End FastAPI + SQLite Persistence & Auth Isolation
    # ------------------------------------------------------------------
    print("\n[6] Testing live FastAPI upload -> cv_v2 analysis -> SQLite persistence -> feedback -> auth isolation...")
    client = httpx.Client(base_url=BASE_API, timeout=20.0)
    suf = uuid.uuid4().hex[:8]
    ua = client.post("/auth/register", json={"full_name": "CV Test A", "email": f"cva_{suf}@example.com", "password": "StrongPwd@2026!"}).json()
    ub = client.post("/auth/register", json={"full_name": "CV Test B", "email": f"cvb_{suf}@example.com", "password": "StrongPwd@2026!"}).json()
    tok_a, uid_a = ua["access_token"], ua["user"]["id"]
    tok_b = ub["access_token"]

    # Bad image rejected by /images/upload with HTTP 400
    bad_up = client.post(
        "/images/upload",
        files={"file": ("blurry.jpg", _encode_jpg_bytes(bad_cases["blurry"]), "image/jpeg")},
        data={"user_id": uid_a},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert bad_up.status_code == 400, f"Expected 400 for blurry upload, got {bad_up.status_code}"
    print(" -> API rejected blurry image upload with 400.")

    # Good image upload -> analysis -> SQLite verify
    good_up = client.post(
        "/images/upload",
        files={"file": ("face_oily.jpg", _encode_jpg_bytes(_make_skin_variant(base, "oily_tzone")), "image/jpeg")},
        data={"user_id": uid_a},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert good_up.status_code == 200, good_up.text
    image_id = good_up.json()["image_id"]

    ana_res = client.post(
        "/analysis/start",
        json={"image_id": image_id, "user_id": uid_a},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert ana_res.status_code == 200, ana_res.text
    ana_data = ana_res.json()
    analysis_id = ana_data["analysis_id"]
    rec = ana_data["record"]
    assert rec["analysis_method"] == "CV_BASELINE"
    assert rec["analysis_version"] == CV_PIPELINE_VERSION
    assert rec["skin_type_result"]["key"] == "combination"

    # Verify stored in SQLite skin_analysis_records
    conn = sqlite3.connect(DB_PATH)
    row = conn.execute(
        "SELECT user_id, skin_type, skin_type_confidence, analysis_status, analysis_method, model_version FROM skin_analysis_records WHERE id = ?",
        (analysis_id,),
    ).fetchone()
    conn.close()
    assert row is not None and row[0] == uid_a and row[1] == "combination" and row[4] == "CV_BASELINE" and row[5] == CV_PIPELINE_VERSION
    print(f" -> SQLite verification PASS: id={analysis_id}, skin_type={row[1]} ({row[2]}%), method={row[4]}, version={row[5]}")

    # User B cannot access User A's analyses or submit feedback on User A's analysis
    b_hist = client.get(f"/analysis/user/{uid_a}", headers={"Authorization": f"Bearer {tok_b}"})
    assert b_hist.status_code == 403, f"Expected 403 cross-user history block, got {b_hist.status_code}"

    b_fb = client.post(
        f"/analysis/{analysis_id}/feedback",
        json={"user_id": uid_a, "is_accurate": False, "adjusted_skin_type": "dry"},
        headers={"Authorization": f"Bearer {tok_b}"},
    )
    assert b_fb.status_code == 403, f"Expected 403 cross-user feedback block, got {b_fb.status_code}"

    # User A feedback succeeds
    a_fb = client.post(
        f"/analysis/{analysis_id}/feedback",
        json={"user_id": uid_a, "is_accurate": False, "adjusted_skin_type": "oily", "notes": "T-zone feels very oily"},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert a_fb.status_code == 200 and a_fb.json()["record"]["user_feedback"]["adjusted_skin_type"] == "oily"

    # Live recommendations endpoint reflects image + feedback
    rec_res = client.post(
        "/recommendations/generate",
        json={"user_id": uid_a},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert rec_res.status_code == 200, rec_res.text
    rec_json = rec_res.json()
    assert rec_json["recommendation_mode"] == "image_personalized"
    assert rec_json["traceability"]["is_image_backed"] is True
    print(" -> PASS: Live API, SQLite persistence, feedback loop, and cross-user 403 isolation verified!")

    print("\n" + "=" * 68)
    print("ALL CV_V2, FALLBACK, RECOMMENDATION & SECURITY TESTS PASSED!")
    print("=" * 68)


if __name__ == "__main__":
    run_all_tests()
