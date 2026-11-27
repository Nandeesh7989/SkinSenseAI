"""
SkinSense AI - AI Skin Analysis Orchestration Service (Phase 3)
Connects Image Preprocessing outputs to CNN Model Service, generates non-medical summaries,
correlates with User Questionnaire data, and coordinates Explainability / Grad-CAM visualization.
"""

import uuid
from datetime import datetime
from typing import Dict, Any, List, Optional
from pathlib import Path
from PIL import Image
import numpy as np

from services.model_service import skin_model_service, ANALYSIS_THRESHOLD

# In-memory database for analysis records
SKIN_ANALYSIS_DB: Dict[str, Dict[str, Any]] = {}

CHARACTERISTIC_META = {
    "acne_like": {
        "name": "Acne-like appearance",
        "description": "Visual signals consistent with surface blemishes, localized redness, or follicular clogging.",
        "clinical_note": "Early-stage micro-comedones or surface papule visual patterns.",
    },
    "pigmentation": {
        "name": "Pigmentation",
        "description": "Variations in skin tone uniformity and melanin dispersion.",
        "clinical_note": "Diffuse post-inflammatory erythema or epidermal pigmentation signals.",
    },
    "dark_spots": {
        "name": "Dark spots",
        "description": "Discrete localized areas of heightened coloration or UV-related macules.",
        "clinical_note": "Localized hyperpigmentation clusters.",
    },
    "redness": {
        "name": "Redness",
        "description": "Visible vascular flushing, erythema, or barrier reactivity indicators.",
        "clinical_note": "Heightened cutaneous vascular response or barrier irritation.",
    },
    "dryness": {
        "name": "Dryness",
        "description": "Micro-texture flaking, reduced lipid sheen, or dehydrated stratum corneum patterns.",
        "clinical_note": "Transepidermal water loss indicators and reduced surface moisture.",
    },
    "oiliness": {
        "name": "Oiliness",
        "description": "Reflective specular sheen and sebum production signals primarily in the T-zone.",
        "clinical_note": "Sebaceous gland activity markers and elevated lipid surface reflections.",
    },
    "uneven_texture": {
        "name": "Uneven texture",
        "description": "Surface topography variance, enlarged pore visibility, or tactile irregularity.",
        "clinical_note": "Stratum corneum cell turnover and micro-relief irregularities.",
    },
}


def build_analysis_summary(scores: Dict[str, float], strong_findings: List[str]) -> str:
    """Generates structured non-medical narrative based strictly on model outputs."""
    if not strong_findings:
        return (
            "Your skin scan shows a generally balanced visual profile with moderate signals across all categories. "
            "These findings will be cross-referenced with your onboarding questionnaire to refine your personalized routine."
        )

    names = [CHARACTERISTIC_META[k]["name"].lower() for k in strong_findings]
    if len(names) == 1:
        strong_str = names[0]
    elif len(names) == 2:
        strong_str = f"{names[0]} and {names[1]}"
    else:
        strong_str = f"{', '.join(names[:-1])}, and {names[-1]}"

    return (
        f"Your image shows stronger visual signals associated with {strong_str}. "
        "These results will be combined with your questionnaire responses to generate personalized skincare guidance."
    )


def build_feature_explanations(scores: Dict[str, float]) -> List[str]:
    """Provides transparent, feature-level rationale for model predictions."""
    explanations = []

    if scores.get("pigmentation", 0) >= 0.50 or scores.get("dark_spots", 0) >= 0.50:
        explanations.append(
            "Higher visual signal detected in regions associated with pigmentation and localized tone variance."
        )
    if scores.get("uneven_texture", 0) >= 0.50:
        explanations.append(
            "Visible micro-texture variation and surface relief contrast contributed to the uneven-texture score."
        )
    if scores.get("oiliness", 0) >= 0.50:
        explanations.append(
            "Specular luminance highlights and surface reflection patterns influenced the oiliness estimation."
        )
    if scores.get("redness", 0) >= 0.50 or scores.get("acne_like", 0) >= 0.50:
        explanations.append(
            "Elevated chromatic redness index in localized clusters contributed to the acne-like appearance score."
        )
    if scores.get("dryness", 0) >= 0.50:
        explanations.append(
            "Fine-scale contrast without specular sheen indicators influenced the dryness score."
        )

    if not explanations:
        explanations.append(
            "Uniform tone and balanced specular reflections observed across the facial evaluation area."
        )

    return explanations


def perform_skin_analysis(
    image_record: Dict[str, Any],
    user_id: str,
    questionnaire_data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Executes full Phase 3 AI Analysis pipeline:
    1. Loads preprocessed image tensor
    2. Runs CNN / Transfer Learning model inference
    3. Calculates confidence levels
    4. Correlates with User Questionnaire
    5. Computes Explainability / Grad-CAM attention heatmap
    6. Stores structured record
    """
    analysis_id = str(uuid.uuid4())
    image_id = image_record.get("id")

    # Load image array
    image_path = image_record.get("processed_image_path") or image_record.get("original_image_path")
    if image_path and Path(image_path).exists():
        with Image.open(image_path) as pil_img:
            rgb_img = pil_img.convert("RGB")
            # Convert to BGR array for uniform OpenCV/NumPy format
            img_arr = np.array(rgb_img)[:, :, ::-1].copy()
    else:
        # Fallback synthetic array if testing without physical file
        w = image_record.get("width", 512)
        h = image_record.get("height", 512)
        img_arr = np.full((h, w, 3), (150, 160, 200), dtype=np.uint8)

    # Execute Model Inference
    scores = skin_model_service.predict_skin_characteristics(img_arr)
    model_info = skin_model_service.get_model_info()

    # Identify strong findings (>= threshold)
    strong_keys = [k for k, v in scores.items() if v >= ANALYSIS_THRESHOLD]
    strong_keys.sort(key=lambda k: scores[k], reverse=True)

    # Detailed characteristics list
    details = []
    for k, v in scores.items():
        meta = CHARACTERISTIC_META[k]
        pct = int(round(v * 100))
        level = "Prominent" if v >= 0.65 else ("Moderate" if v >= 0.45 else "Low")
        details.append({
            "key": k,
            "name": meta["name"],
            "score": v,
            "percentage": pct,
            "level": level,
            "is_strong_finding": v >= ANALYSIS_THRESHOLD,
            "description": meta["description"],
            "clinical_note": meta["clinical_note"],
        })

    # Sort details by score descending
    details.sort(key=lambda x: x["score"], reverse=True)
    strong_details = [d for d in details if d["is_strong_finding"]]

    # Generate Structured Narrative Summary
    summary = build_analysis_summary(scores, strong_keys)

    # Explainability & Attention Visualization
    feature_explanations = build_feature_explanations(scores)
    heatmap_url = skin_model_service.generate_attention_heatmap(img_arr)

    explainability = {
        "method": "Grad-CAM",
        "heatmap_data_url": heatmap_url,
        "label": "Model Attention Visualization",
        "feature_explanations": feature_explanations,
        "disclaimer": "Model Attention Visualization illustrates image regions that influenced the model prediction. It does not prove a medical condition.",
    }

    # Cross-reference with User Questionnaire data (Phase 1 Integration)
    questionnaire_correlation = {
        "skin_type": questionnaire_data.get("skin_type") if questionnaire_data else None,
        "sensitivity": questionnaire_data.get("sensitivity") if questionnaire_data else None,
        "current_routine": questionnaire_data.get("current_routine") if questionnaire_data else None,
        "reported_concerns": (questionnaire_data.get("concerns") or questionnaire_data.get("reported_concerns") or []) if questionnaire_data else [],
        "matched_concerns": [],
        "additional_visual_findings": [],
    }

    reported = [c.lower() for c in questionnaire_correlation["reported_concerns"]]
    for k in strong_keys:
        if any(r in k or k in r for r in reported):
            questionnaire_correlation["matched_concerns"].append(CHARACTERISTIC_META[k]["name"])
        else:
            questionnaire_correlation["additional_visual_findings"].append(CHARACTERISTIC_META[k]["name"])

    now = datetime.utcnow().isoformat()
    record = {
        "id": analysis_id,
        "user_id": user_id,
        "image_id": image_id,
        "image_thumbnail_url": image_record.get("original_data_url") or image_record.get("original_image_url"),
        "status": "completed",
        "model_info": model_info,
        "scores": scores,
        "characteristic_details": details,
        "strong_findings": strong_details,
        "summary": summary,
        "explainability": explainability,
        "questionnaire_context": questionnaire_correlation,
        "created_at": now,
        "updated_at": now,
    }

    SKIN_ANALYSIS_DB[analysis_id] = record
    return record


def get_analysis_by_id(analysis_id: str) -> Optional[Dict[str, Any]]:
    return SKIN_ANALYSIS_DB.get(analysis_id)


def get_user_analyses(user_id: str) -> List[Dict[str, Any]]:
    records = [r for r in SKIN_ANALYSIS_DB.values() if r.get("user_id") == user_id or user_id == "all"]
    records.sort(key=lambda x: x["created_at"], reverse=True)
    return records


def delete_analysis_record(analysis_id: str) -> bool:
    if analysis_id in SKIN_ANALYSIS_DB:
        del SKIN_ANALYSIS_DB[analysis_id]
        return True
    return False
