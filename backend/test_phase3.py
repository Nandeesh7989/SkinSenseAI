"""
SkinSense AI - Phase 3 Comprehensive Integration Test Suite
Validates:
1. Next.js Frontend Routes (including /ai-analysis, /personalization)
2. Auth & Questionnaire Profile Setup
3. Image Upload & OpenCV Preprocessing Pipeline (Phase 2 bridge)
4. AI Model Information Endpoint (EfficientNet, Dual-mode metadata)
5. AI Skin Analysis Pipeline (7 characteristics, non-medical summary, confidence)
6. Model Attention Explainability / Grad-CAM Feature Map
7. Analysis Record Retrieval & User Analysis History
8. Phase 4 Personalization Recommendation Bridge
9. Analysis Record Deletion
"""

import io
import sys
import uuid
import httpx
from PIL import Image

# Ensure standard UTF-8 stream output on Windows cmd/powershell
if sys.stdout.encoding.lower() != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

BASE_API = "http://127.0.0.1:8000"
BASE_WEB = "http://localhost:3000"

client = httpx.Client(timeout=15.0)

def run_tests():
    print("=" * 60)
    print("SKINSENSE AI — PHASE 3 FULL END-TO-END VERIFICATION")
    print("=" * 60)

    # 1. Frontend Routes
    print("\n[Step 1] Verifying Next.js Frontend Routes...")
    web_routes = [
        "/",
        "/register",
        "/login",
        "/onboarding",
        "/questionnaire",
        "/profile-summary",
        "/dashboard",
        "/skin-analysis",
        "/ai-analysis",
        "/personalization",
    ]
    for route in web_routes:
        res = client.get(f"{BASE_WEB}{route}")
        assert res.status_code == 200, f"Route {route} returned status {res.status_code}"
        print(f"  ✓ {route.ljust(22)} -> 200 OK")

    # 2. Auth & Questionnaire Profile
    print("\n[Step 2] Authenticating User & Creating Clinical Profile Baseline...")
    test_email = f"eval_{uuid.uuid4().hex[:6]}@skinsense.ai"
    reg_res = client.post(
        f"{BASE_API}/api/v1/auth/register",
        json={
            "full_name": "Maya Lin",
            "email": test_email,
            "password": "SecurePassword123!",
        },
    )
    assert reg_res.status_code == 201, f"Register failed: {reg_res.text}"
    user_id = reg_res.json()["user"]["id"]
    print(f"  ✓ User registered: {user_id}")

    profile_baseline = {
        "user_id": user_id,
        "age_range": "25_34",
        "gender": "female",
        "skin_type": "combination",
        "concerns": ["acne", "pigmentation"],
        "sensitivity": "medium",
        "current_routine": "basic",
        "preferences": {
            "routine_style": "balanced",
            "fragrance_free": True,
            "cruelty_free": True,
            "primary_goal": "barrier_repair",
        },
    }
    prof_res = client.post(f"{BASE_API}/api/v1/profiles", json=profile_baseline)
    assert prof_res.status_code == 201, f"Profile failed: {prof_res.text}"
    print("  ✓ User profile questionnaire baseline established (Combination, Acne + Pigmentation)")

    # 3. Phase 2 Preprocessed Image Bridge
    print("\n[Step 3] Uploading & Preprocessing Skin Image (OpenCV Pipeline)...")
    img = Image.new("RGB", (640, 640), color=(215, 170, 150))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    image_bytes = buf.getvalue()

    up_res = client.post(
        f"{BASE_API}/api/images/upload",
        files={"file": ("clinical_scan.jpg", image_bytes, "image/jpeg")},
        data={"user_id": user_id},
    )
    assert up_res.status_code == 200, f"Upload failed: {up_res.text}"
    upload_data = up_res.json()
    image_id = upload_data["image_id"]
    print(f"  ✓ Image uploaded & preprocessed via OpenCV: {image_id}")
    print(f"    - Preprocessing Status: {upload_data['status']}")
    print(f"    - Image Quality Score: {upload_data['quality_score']} / 100")

    # 4. Model Info Endpoint
    print("\n[Step 4] Checking AI Model Service Information...")
    info_res = client.get(f"{BASE_API}/api/analysis/model/info")
    assert info_res.status_code == 200, f"Model info failed: {info_res.text}"
    model_info = info_res.json()
    print(f"  ✓ Model Name: {model_info['name']}")
    print(f"  ✓ Architecture: {model_info['architecture']}")
    print(f"  ✓ Operational Mode: {'Development Mode' if model_info['is_demo_mode'] else 'Production Mode'} (Label: '{model_info['status_label']}')")
    print(f"  ✓ Analysis Decision Threshold: {model_info['threshold']}")
    print(f"  ✓ Inference Device: {model_info['inference_device']}")

    # 5. Execute AI Skin Analysis
    print("\n[Step 5] Triggering AI Skin Analysis...")
    analysis_req = {
        "image_id": image_id,
        "user_id": user_id,
        "questionnaire_baseline": {
            "skin_type": "combination",
            "sensitivity": "medium",
            "reported_concerns": ["acne", "pigmentation"],
        },
    }
    start_res = client.post(f"{BASE_API}/api/analysis/start", json=analysis_req)
    assert start_res.status_code == 200, f"Analysis start failed: {start_res.text}"
    analysis = start_res.json()
    analysis_id = analysis["analysis_id"]
    record = analysis["record"]

    print(f"  ✓ Analysis completed successfully: {analysis_id}")
    print(f"  ✓ Operational Mode Status: '{record['model_info']['status_label']}'")

    # Verify all 7 characteristics
    scores = analysis["results"]
    expected_categories = [
        "acne_like",
        "pigmentation",
        "dark_spots",
        "redness",
        "dryness",
        "oiliness",
        "uneven_texture",
    ]
    print("\n  [Skin Characteristics Results]")
    for cat in expected_categories:
        assert cat in scores, f"Missing score category: {cat}"
        score = scores[cat]
        assert 0.0 <= score <= 1.0, f"Invalid score for {cat}: {score}"
        print(f"    - {cat.ljust(16)}: {score * 100:5.1f}%")

    # Characteristic details
    print("\n  [Findings Breakdown]")
    for item in record["characteristic_details"]:
        flag = " [STRONG FINDING]" if item["is_strong_finding"] else ""
        print(f"    • {item['name'].ljust(22)}: {item['percentage']}% ({item['level']}){flag}")

    # Verify non-medical narrative and safety compliance
    summary = record["summary"]
    assert "guarantee" not in summary.lower()
    assert "diagnosed" not in summary.lower()
    print(f"\n  ✓ Non-medical Narrative Summary:\n    \"{summary}\"")

    # Verify questionnaire correlation
    q_ctx = record.get("questionnaire_context", {})
    assert q_ctx.get("skin_type") == "combination"
    print(f"  ✓ Questionnaire Correlation Baseline: Skin Type = {q_ctx.get('skin_type')}")
    print(f"  ✓ Matched Concerns: {q_ctx.get('matched_concerns')}")
    print(f"  ✓ Additional Visual Findings: {q_ctx.get('additional_visual_findings')}")

    # 6. Grad-CAM Model Explainability
    print("\n[Step 6] Requesting Grad-CAM Model Explainability & Heatmap...")
    explain_res = client.post(f"{BASE_API}/api/analysis/{analysis_id}/explain")
    assert explain_res.status_code == 200, f"Explain failed: {explain_res.text}"
    explain_data = explain_res.json()
    assert "heatmap_url" in explain_data
    assert explain_data["heatmap_url"].startswith("data:image/jpeg;base64,")
    print(f"  ✓ Grad-CAM Visual Heatmap URI generated ({len(explain_data['heatmap_url'])} characters)")
    print(f"  ✓ Method: {explain_data.get('method')} ({explain_data.get('label')})")

    # 7. Analysis Record Retrieval & User History
    print("\n[Step 7] Testing Record Retrieval & User Analysis History...")
    get_res = client.get(f"{BASE_API}/api/analysis/{analysis_id}")
    assert get_res.status_code == 200
    assert get_res.json()["analysis_id"] == analysis_id
    print(f"  ✓ Retrieved single record: {analysis_id}")

    hist_res = client.get(f"{BASE_API}/api/analysis/user/{user_id}")
    assert hist_res.status_code == 200
    hist_records = hist_res.json()["analyses"]
    assert len(hist_records) >= 1
    print(f"  ✓ User history retrieved: {len(hist_records)} analysis session(s)")

    # 8. Phase 4 Personalization Bridge Endpoint
    print("\n[Step 8] Testing Phase 4 Recommendation Bridge Endpoint...")
    p4_req = {
        "analysis_id": analysis_id,
        "user_id": user_id,
        "detected_concerns": [cat for cat, s in scores.items() if s >= 0.50],
        "skin_type": "combination",
    }
    p4_res = client.post(f"{BASE_API}/api/v1/personalization/recommend", json=p4_req)
    assert p4_res.status_code == 200, f"Phase 4 bridge failed: {p4_res.text}"
    p4_data = p4_res.json()
    print(f"  ✓ Phase 4 Bridge Handshake: {p4_data['status']}")
    print(f"  ✓ Handshake Message: {p4_data['message']}")

    # 9. Clean-up & Record Deletion
    print("\n[Step 9] Testing Analysis Record Deletion...")
    del_res = client.delete(f"{BASE_API}/api/analysis/{analysis_id}")
    assert del_res.status_code == 200, f"Delete failed: {del_res.text}"
    print(f"  ✓ Analysis record deleted: {del_res.json()['deleted_id']}")

    # Clean-up uploaded test image
    client.delete(f"{BASE_API}/api/images/{image_id}")
    print("  ✓ Temporary test image cleaned up.")

    print("\n" + "=" * 60)
    print("ALL PHASE 3 INTEGRATION TESTS PASSED SUCCESSFULLY!")
    print("=" * 60)

if __name__ == "__main__":
    run_tests()
