"""
SkinSense AI - AI Skin Analysis Orchestration Service (cv_v2)
Connects Image Preprocessing & OpenCV Regional Pipeline to Model Service,
enforces honest fallback metadata & quality abstention, persists to SQLite,
and supports user feedback adjustments.
"""

import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from PIL import Image

from cv_pipeline import CV_PIPELINE_VERSION, INSUFFICIENT_QUALITY_MESSAGE
from db.database import SessionLocal
from db.models import SkinAnalysisModel, UserModel
from services.model_service import ANALYSIS_THRESHOLD, skin_model_service

# In-memory cache mirrored to SQLite
SKIN_ANALYSIS_DB: Dict[str, Dict[str, Any]] = {}

CHARACTERISTIC_META: Dict[str, Dict[str, str]] = {
    "acne_like": {
        "name": "AI-observed acne-like appearance",
        "description": "Visual signals consistent with localized redness paired with surface texture irregularity.",
        "clinical_note": "Observed superficial blemish-like visual patterns (non-diagnostic).",
    },
    "pigmentation": {
        "name": "Pigmentation",
        "description": "Variations in regional skin tone uniformity and melanin dispersion.",
        "clinical_note": "Detrended luminance and melanin chroma variation across facial zones.",
    },
    "dark_spots": {
        "name": "Dark spots",
        "description": "Discrete localized areas of heightened coloration relative to surrounding skin.",
        "clinical_note": "Localized hyperpigmentation clusters.",
    },
    "redness": {
        "name": "Redness",
        "description": "Visible vascular flushing, erythema, or reactive tone contrast.",
        "clinical_note": "Elevated LAB redness index relative to neutral facial baseline.",
    },
    "dryness": {
        "name": "Dryness",
        "description": "Micro-texture roughness with reduced lipid sheen.",
        "clinical_note": "Fine-scale surface relief and matte texture indicators.",
    },
    "oiliness": {
        "name": "Oiliness",
        "description": "Reflective specular sheen and surface shine cues primarily in the T-zone.",
        "clinical_note": "Elevated specular highlight density across facial zones.",
    },
    "uneven_texture": {
        "name": "Uneven texture",
        "description": "Surface topography variance and micro-relief irregularity.",
        "clinical_note": "Elevated high-pass surface relief gradient.",
    },
    "uneven_tone": {
        "name": "Uneven tone",
        "description": "Combined regional tone variance and localized redness shifts.",
        "clinical_note": "Multi-zone chromatic tone uniformity estimation.",
    },
    "visible_pores": {
        "name": "Visible pores",
        "description": "Micro-pit pore-scale contrast density in central facial zones.",
        "clinical_note": "Fine pore-scale local contrast ratio.",
    },
    "dullness": {
        "name": "Dullness",
        "description": "Muted chromatic saturation and compressed luminance contrast.",
        "clinical_note": "Reduced surface vitality and saturation contrast.",
    },
}


def _ensure_user_exists(db, user_id: str) -> None:
    """Ensures a corresponding user row exists to satisfy foreign-key constraints."""
    existing = db.query(UserModel).filter(UserModel.id == user_id).first()
    if not existing:
        from db.auth import hash_password

        guest = UserModel(
            id=user_id,
            name="SkinSense Guest",
            email=f"guest_{user_id[:12]}@skinsense.local",
            password_hash=hash_password(str(uuid.uuid4())),
            role="guest",
            is_active=True,
            created_at=datetime.utcnow(),
        )
        db.add(guest)
        db.commit()


def _model_row_to_dict(row: SkinAnalysisModel) -> Dict[str, Any]:
    """Deserializes a SQLite SkinAnalysisModel row into API record format."""
    metrics = row.metrics or {}
    concerns_data = row.concerns or {}
    scores = concerns_data.get("scores", {}) if isinstance(concerns_data, dict) else {}
    details = concerns_data.get("details", []) if isinstance(concerns_data, dict) else []
    strong = [d for d in details if d.get("is_strong_finding")]

    skin_type_obj = metrics.get("skin_type_result") or {
        "key": row.skin_type or "insufficient_evidence",
        "label": (row.skin_type or "Insufficient visual evidence").replace("_", " ").title(),
        "confidence": int(round(row.skin_type_confidence)) if row.skin_type_confidence is not None else None,
        "evidence": metrics.get("skin_type_evidence", ""),
    }

    return {
        "id": row.id,
        "user_id": row.user_id,
        "image_id": row.image_id,
        "image_thumbnail_url": row.image_url,
        "processed_image_url": row.processed_image_url,
        "status": "completed" if row.analysis_status != "INVALID_IMAGE" else "insufficient_quality",
        "analysis_status": row.analysis_status,
        "analysis_method": row.analysis_method,
        "model_status": getattr(row, "model_status", None) or ("available" if row.analysis_method == "ML_MODEL" else "unavailable"),
        "model_version": row.model_version or CV_PIPELINE_VERSION,
        "analysis_version": row.model_version or CV_PIPELINE_VERSION,
        "face_detected": bool((row.image_quality or {}).get("face_detected", row.analysis_status != "INVALID_IMAGE")),
        "skin_mask_valid": bool(getattr(row, "skin_mask_valid", row.analysis_status != "INVALID_IMAGE")),
        "skin_coverage": float(getattr(row, "skin_coverage", 0.0) or 0.0),
        "gradcam_status": getattr(row, "gradcam_status", None) or ("generated" if row.analysis_status != "INVALID_IMAGE" else "unavailable"),
        "fallback_code": getattr(row, "fallback_code", None),
        "fallback_reason": row.fallback_reason,
        "model_info": {
            "name": row.model_name or "OpenCV-Regional-CV-v2",
            "version": row.model_version or CV_PIPELINE_VERSION,
            "architecture": metrics.get("architecture", "OpenCV-Regional-CV"),
            "model_available": row.analysis_method == "ML_MODEL",
            "model_status": getattr(row, "model_status", None) or ("available" if row.analysis_method == "ML_MODEL" else "unavailable"),
            "is_demo_mode": row.analysis_method != "ML_MODEL",
            "analysis_method": row.analysis_method,
            "status_label": (
                "AI Model Analysis"
                if row.analysis_method == "ML_MODEL"
                else "AI-Assisted Visual Estimation (CV Baseline)"
            ),
            "fallback_reason": row.fallback_reason,
            "inference_device": "CPU",
        },
        "image_quality": row.image_quality,
        "feature_availability": metrics.get("feature_availability", {}),
        "skin_type_result": skin_type_obj,
        "skin_type": skin_type_obj,
        "skin_type_confidence": row.skin_type_confidence,
        "scores": scores,
        "characteristic_details": details,
        "strong_findings": strong,
        "regional_analysis": row.regional_signals,
        "raw_features": row.features,
        "summary": row.recommendations_summary or "",
        "overall_confidence": row.overall_confidence,
        "explainability": metrics.get("explainability", {}),
        "gradcam": metrics.get("gradcam", {}),
        "questionnaire_context": metrics.get("questionnaire_context", {}),
        "user_feedback": row.feedback,
        "timestamp": row.created_at.isoformat() if row.created_at else datetime.utcnow().isoformat(),
        "created_at": row.created_at.isoformat() if row.created_at else datetime.utcnow().isoformat(),
        "updated_at": row.created_at.isoformat() if row.created_at else datetime.utcnow().isoformat(),
    }


def _persist_analysis_to_sqlite(record: Dict[str, Any]) -> None:
    db = SessionLocal()
    try:
        _ensure_user_exists(db, record["user_id"])
        row = db.query(SkinAnalysisModel).filter(SkinAnalysisModel.id == record["id"]).first()
        if not row:
            row = SkinAnalysisModel(id=record["id"], user_id=record["user_id"])
            db.add(row)

        row.image_id = record.get("image_id")
        # Avoid storing huge base64 strings in varchar(512); store API URL or truncated identifier
        thumb = record.get("image_thumbnail_url") or ""
        proc = record.get("processed_image_url") or ""
        row.image_url = thumb if len(thumb) <= 500 else f"/api/images/{record.get('image_id')}/file/original"
        row.processed_image_url = proc if len(proc) <= 500 else f"/api/images/{record.get('image_id')}/file/processed"

        row.concerns = {
            "scores": record.get("scores", {}),
            "details": record.get("characteristic_details", []),
        }
        row.metrics = {
            "architecture": record.get("model_info", {}).get("architecture", "OpenCV-Regional-CV"),
            "feature_availability": record.get("feature_availability", {}),
            "skin_type_result": record.get("skin_type_result", {}),
            "skin_type_evidence": record.get("skin_type_result", {}).get("evidence", ""),
            "explainability": record.get("explainability", {}),
            "gradcam": record.get("gradcam", {}),
            "questionnaire_context": record.get("questionnaire_context", {}),
        }
        row.recommendations_summary = record.get("summary", "")
        row.overall_confidence = float(record.get("overall_confidence") or 0.0)
        row.skin_type = record.get("skin_type_result", {}).get("key")
        st_conf = record.get("skin_type_result", {}).get("confidence")
        row.skin_type_confidence = float(st_conf) if st_conf is not None else None
        row.regional_signals = record.get("regional_analysis", {})
        row.features = record.get("raw_features", {})
        row.image_quality = record.get("image_quality", {})
        row.analysis_status = record.get("analysis_status", "PARTIAL")
        row.analysis_method = record.get("analysis_method", "CV_BASELINE")
        row.model_name = record.get("model_info", {}).get("name", "OpenCV-Regional-CV-v2")
        row.model_version = record.get("analysis_version", CV_PIPELINE_VERSION)
        row.model_status = record.get("model_status", "unavailable")
        row.skin_mask_valid = bool(record.get("skin_mask_valid", False))
        row.skin_coverage = float(record.get("skin_coverage") or 0.0)
        row.gradcam_status = record.get("gradcam_status", "unavailable")
        row.fallback_code = record.get("fallback_code")
        row.fallback_reason = record.get("fallback_reason")
        if record.get("user_feedback") is not None:
            row.feedback = record["user_feedback"]
        db.commit()
    except Exception as exc:
        db.rollback()
        print(f"[AnalysisService] SQLite persistence warning: {exc}")
    finally:
        db.close()


def _load_bgr_image(image_record: Dict[str, Any]) -> np.ndarray:
    """Loads original uploaded BGR image so face detection & regional analysis see full context."""
    # Prefer original image path for face detection + alignment; fall back to processed path
    for key in ["original_image_path", "processed_image_path"]:
        path_str = image_record.get(key)
        if path_str and Path(path_str).exists():
            img = cv2.imread(str(path_str), cv2.IMREAD_COLOR)
            if img is not None:
                return img
            with Image.open(path_str) as pil_img:
                return np.array(pil_img.convert("RGB"))[:, :, ::-1].copy()

    raise FileNotFoundError("Uploaded image file is not available on server storage for analysis.")


def build_feature_explanations(cv_res: Dict[str, Any]) -> List[str]:
    """Generates transparent explanations strictly grounded in measured image signals."""
    if cv_res.get("analysis_status") == "INVALID_IMAGE":
        return cv_res.get("image_quality", {}).get("errors", [INSUFFICIENT_QUALITY_MESSAGE])

    explanations: List[str] = []
    concerns = cv_res.get("concerns", [])
    detected = [c for c in concerns if c.get("status") == "detected"]
    for item in detected[:4]:
        explanations.append(f"{item['name']} ({item['signal_strength']}, {item['confidence']}% conf.): {item['evidence']}")

    st = cv_res.get("skin_type_result", {})
    if st.get("evidence"):
        explanations.append(f"Skin Type Estimation ({st.get('label')}): {st['evidence']}")

    if not explanations:
        explanations.append(
            "Regional scan signals stayed within balanced thresholds with no prominent concern spikes."
        )
    return explanations


def perform_skin_analysis(
    image_record: Dict[str, Any],
    user_id: str,
    questionnaire_data: Optional[Dict[str, Any]] = None,
    include_debug: bool = False,
) -> Dict[str, Any]:
    """
    Executes complete skin-masked AI Skin Analysis pipeline, updates image metadata,
    persists structured record to SQLite, and returns transparent status & evidence.
    """
    analysis_id = str(uuid.uuid4())
    image_id = image_record.get("id")

    img_bgr = _load_bgr_image(image_record)
    cv_res = skin_model_service.analyze_image(
        img_bgr,
        questionnaire_data=questionnaire_data,
        include_debug=include_debug,
    )
    model_info = skin_model_service.get_model_info()
    model_info["analysis_method"] = cv_res.get("analysis_method", model_info["analysis_method"])
    model_info["model_status"] = cv_res.get("model_status", model_info["model_status"])
    model_info["fallback_reason"] = cv_res.get("fallback_reason", model_info.get("fallback_reason"))

    scores = cv_res.get("scores", {})
    concerns = cv_res.get("concerns", [])
    strong_details = [c for c in concerns if c.get("is_strong_finding")]

    feature_explanations = build_feature_explanations(cv_res)
    gradcam_data = cv_res.get("gradcam") or {}
    overlay_url = gradcam_data.get("heatmap_data_url") or cv_res.get("overlay_data_url")
    gradcam_status = cv_res.get("gradcam_status", gradcam_data.get("gradcam_status", "unavailable"))

    explainability = {
        "method": gradcam_data.get("method") or ("Masked-Skin Grad-CAM" if cv_res["analysis_method"] == "CV_BASELINE" else "Grad-CAM"),
        "gradcam_status": gradcam_status,
        "heatmap_data_url": overlay_url,
        "outside_mask_max_activation": gradcam_data.get("outside_mask_max_activation", 0.0),
        "label": "Masked Skin Attention Visualization",
        "feature_explanations": feature_explanations,
        "disclaimer": (
            "Skin-Masked Attention Visualization highlights ONLY valid facial skin pixels (hair, eyes, eyebrows, lips, "
            "neck, shirt, and background are excluded). This is an AI-assisted visual estimation, not a medical diagnosis."
        ),
    }

    reported = [c.lower() for c in ((questionnaire_data or {}).get("concerns") or (questionnaire_data or {}).get("reported_concerns") or [])]
    matched_concerns = []
    additional_findings = []
    for item in strong_details:
        ckey = item["key"]
        if any(r in ckey or ckey in r for r in reported):
            matched_concerns.append(item["name"])
        else:
            additional_findings.append(item["name"])

    questionnaire_correlation = {
        "skin_type": (questionnaire_data or {}).get("skin_type"),
        "sensitivity": (questionnaire_data or {}).get("sensitivity"),
        "current_routine": (questionnaire_data or {}).get("current_routine"),
        "reported_concerns": reported,
        "matched_concerns": matched_concerns,
        "additional_visual_findings": additional_findings,
    }

    valid_confs = [c["confidence"] for c in concerns if c.get("confidence") is not None]
    overall_conf = int(round(np.mean(valid_confs))) if valid_confs else 0
    skin_type_res = cv_res.get("skin_type_result", {})

    now = datetime.utcnow().isoformat()
    record = {
        "id": analysis_id,
        "user_id": user_id,
        "image_id": image_id,
        "image_thumbnail_url": image_record.get("original_data_url") or image_record.get("original_image_url"),
        "processed_image_url": cv_res.get("processed_data_url") or image_record.get("processed_data_url"),
        "status": "completed" if cv_res["analysis_status"] != "INVALID_IMAGE" else "insufficient_quality",
        "analysis_status": cv_res["analysis_status"],
        "analysis_method": cv_res["analysis_method"],
        "model_status": cv_res.get("model_status", model_info["model_status"]),
        "model_version": cv_res.get("analysis_version", CV_PIPELINE_VERSION),
        "analysis_version": cv_res.get("analysis_version", CV_PIPELINE_VERSION),
        "face_detected": bool(cv_res.get("face_detected", False)),
        "skin_mask_valid": bool(cv_res.get("skin_mask_valid", False)),
        "skin_coverage": float(cv_res.get("skin_coverage", cv_res.get("skin_coverage_ratio", 0.0))),
        "gradcam_status": gradcam_status,
        "gradcam": gradcam_data,
        "fallback_code": cv_res.get("fallback_code"),
        "fallback_reason": cv_res.get("fallback_reason"),
        "model_info": model_info,
        "image_quality": cv_res.get("image_quality", {}),
        "feature_availability": cv_res.get("feature_availability", {}),
        "skin_type_result": skin_type_res,
        "skin_type": skin_type_res,
        "skin_type_confidence": skin_type_res.get("confidence"),
        "scores": scores,
        "characteristic_details": concerns,
        "concerns": concerns,
        "strong_findings": strong_details,
        "regional_analysis": cv_res.get("regional_analysis", {}),
        "raw_features": cv_res.get("raw_features", {}),
        "summary": cv_res.get("summary", ""),
        "overall_confidence": overall_conf,
        "explainability": explainability,
        "questionnaire_context": questionnaire_correlation,
        "user_feedback": None,
        "debug_visuals": cv_res.get("debug_visuals") if include_debug else None,
        "timestamp": now,
        "created_at": now,
        "updated_at": now,
    }

    SKIN_ANALYSIS_DB[analysis_id] = record
    _persist_analysis_to_sqlite(record)
    return record


def record_analysis_feedback(
    analysis_id: str,
    user_id: str,
    is_accurate: bool,
    adjusted_skin_type: Optional[str] = None,
    adjusted_concerns: Optional[List[str]] = None,
    adjusted_sensitivity: Optional[str] = None,
    adjusted_goal: Optional[str] = None,
    notes: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Stores user feedback on whether an analysis feels accurate and optional profile adjustments.
    Preserves original visual CV signals while recording user adjustments for personalization.
    """
    record = get_analysis_by_id(analysis_id)
    if not record:
        return None
    if record.get("user_id") != user_id and user_id != "all":
        raise PermissionError("Access denied: Cannot modify another user's analysis record.")

    feedback = {
        "is_accurate": is_accurate,
        "adjusted_skin_type": adjusted_skin_type,
        "adjusted_concerns": adjusted_concerns or [],
        "adjusted_sensitivity": adjusted_sensitivity,
        "adjusted_goal": adjusted_goal,
        "notes": notes,
        "submitted_at": datetime.utcnow().isoformat(),
    }
    record["user_feedback"] = feedback
    record["updated_at"] = datetime.utcnow().isoformat()
    SKIN_ANALYSIS_DB[analysis_id] = record
    _persist_analysis_to_sqlite(record)
    return record


def get_analysis_by_id(analysis_id: str) -> Optional[Dict[str, Any]]:
    cached = SKIN_ANALYSIS_DB.get(analysis_id)
    if cached:
        return cached
    db = SessionLocal()
    try:
        row = db.query(SkinAnalysisModel).filter(SkinAnalysisModel.id == analysis_id).first()
        if row:
            rec = _model_row_to_dict(row)
            SKIN_ANALYSIS_DB[analysis_id] = rec
            return rec
    finally:
        db.close()
    return None


def get_user_analyses(user_id: str) -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        q = db.query(SkinAnalysisModel)
        if user_id != "all":
            q = q.filter(SkinAnalysisModel.user_id == user_id)
        rows = q.order_by(SkinAnalysisModel.created_at.desc()).all()
        merged: Dict[str, Dict[str, Any]] = {}
        for r in SKIN_ANALYSIS_DB.values():
            if user_id == "all" or r.get("user_id") == user_id:
                merged[r["id"]] = r
        for row in rows:
            if row.id not in merged:
                merged[row.id] = _model_row_to_dict(row)
        records = list(merged.values())
        records.sort(key=lambda x: x["created_at"], reverse=True)
        return records
    finally:
        db.close()


def delete_analysis_record(analysis_id: str) -> bool:
    existed = analysis_id in SKIN_ANALYSIS_DB
    if existed:
        del SKIN_ANALYSIS_DB[analysis_id]
    db = SessionLocal()
    try:
        row = db.query(SkinAnalysisModel).filter(SkinAnalysisModel.id == analysis_id).first()
        if row:
            db.delete(row)
            db.commit()
            existed = True
    except Exception:
        db.rollback()
    finally:
        db.close()
    return existed
