"""
SkinSense AI - AI Skin Analysis Model Service (Phase 3 -> cv_v2)
Manages trained ML model loading (ONNX / PyTorch) with explicit, honest fallback behavior:
- NEVER generates random outputs or hardcoded classifications when a trained model is missing.
- When model weights are absent or fail to load/validate, logs the error securely,
  marks model_status='unavailable' and analysis_method='CV_BASELINE', and runs the
  deterministic OpenCV multi-region skin analysis pipeline.
"""

import logging
import os
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np

from cv_pipeline import (
    CV_PIPELINE_VERSION,
    _encode_bgr_to_data_url,
    run_cv_skin_pipeline,
)
from services.gradcam_service import generate_masked_gradcam

logger = logging.getLogger("skinsense.model_service")

MODELS_DIR = Path(__file__).resolve().parent.parent / "models" / "skin_model"
DEFAULT_ARCHITECTURE = os.getenv("SKIN_MODEL_ARCHITECTURE", "EfficientNet-B0")
MODEL_VERSION = CV_PIPELINE_VERSION
ANALYSIS_THRESHOLD = float(os.getenv("SKIN_ANALYSIS_THRESHOLD", "0.45"))
TARGET_INPUT_SIZE = (512, 512)


class SkinAnalysisModelService:
    def __init__(self, architecture: str = DEFAULT_ARCHITECTURE):
        self.architecture = architecture
        self.version = MODEL_VERSION
        self.threshold = ANALYSIS_THRESHOLD
        self.model_available = False
        self.model_status = "unavailable"
        self.model_format: Optional[str] = None
        self.fallback_code: Optional[str] = None
        self.fallback_reason: Optional[str] = None
        self.model = None
        self.model_name = "OpenCV-Regional-CV-v2"
        self._initialize_model()

    def _initialize_model(self) -> None:
        """
        Attempts to load a validated trained ML model from models/skin_model/.
        If absent or invalid, safely activates CV_BASELINE without hiding the fallback.
        """
        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        weight_files = (
            list(MODELS_DIR.glob("*.onnx"))
            + list(MODELS_DIR.glob("*.pt"))
            + list(MODELS_DIR.glob("*.h5"))
        )

        if not weight_files:
            self.model_available = False
            self.model_status = "unavailable"
            self.fallback_code = "MODEL_UNAVAILABLE"
            self.fallback_reason = "No trained ML model weight file found; operating with OpenCV CV baseline."
            self.model_name = "OpenCV-Regional-CV-v2"
            logger.info("[ModelService] Missing model file in repository; activating CV_BASELINE.")
            print("[ModelService] Missing model weights -> Using transparent CV_BASELINE (AI-assisted visual estimation).")
            return

        selected = weight_files[0]
        ext = selected.suffix.lower()
        try:
            if selected.stat().st_size < 1024:
                raise ValueError("Model weight file appears empty or truncated.")

            if ext == ".onnx":
                import onnxruntime as ort  # type: ignore
                session = ort.InferenceSession(str(selected), providers=["CPUExecutionProvider"])
                inputs = session.get_inputs()
                outputs = session.get_outputs()
                if not inputs or not outputs:
                    raise ValueError("Invalid ONNX model I/O specification.")
                self.model = session
                self.model_format = "onnx"
            elif ext == ".pt":
                import torch  # type: ignore
                loaded = torch.jit.load(str(selected), map_location="cpu")
                loaded.eval()
                self.model = loaded
                self.model_format = "torchscript"
            else:
                raise ValueError(f"Unsupported runtime loader for model format '{ext}'.")

            self.model_available = True
            self.model_status = "available"
            self.fallback_reason = None
            self.model_name = f"{self.architecture}-{selected.stem}"
            logger.info(f"[ModelService] Loaded trained model {selected.name} ({self.model_format}).")
        except Exception as exc:
            # Log securely on server; never expose internal paths/tracebacks to clients
            logger.error(f"[ModelService] Model load failed for {selected.name}: {type(exc).__name__}: {exc}")
            self.model = None
            self.model_available = False
            self.model_status = "unavailable"
            self.fallback_code = "MODEL_LOAD_ERROR"
            self.fallback_reason = "Trained ML model could not be loaded; using OpenCV CV baseline."
            self.model_name = "OpenCV-Regional-CV-v2"

    def get_model_info(self) -> Dict[str, Any]:
        return {
            "name": self.model_name,
            "version": self.version,
            "architecture": self.architecture if self.model_available else "OpenCV-Regional-CV",
            "model_available": self.model_available,
            "model_status": self.model_status,
            "is_demo_mode": not self.model_available,
            "analysis_method": "ML_MODEL" if self.model_available else "CV_BASELINE",
            "status_label": (
                "AI Model Analysis"
                if self.model_available
                else "AI-Assisted Visual Estimation (CV Baseline)"
            ),
            "fallback_reason": self.fallback_reason,
            "threshold": self.threshold,
            "inference_device": "CPU",
        }

    def analyze_image(
        self,
        image_bgr: np.ndarray,
        questionnaire_data: Optional[Dict[str, Any]] = None,
        include_debug: bool = False,
    ) -> Dict[str, Any]:
        """
        Executes full skin-masked analysis:
        1. Runs face detection, quality validation, face alignment, facial landmarks & skin segmentation.
        2. If invalid (NO_FACE, MULTIPLE_FACES, LOW_IMAGE_QUALITY, INSUFFICIENT_SKIN_REGION),
           refuses to fabricate scores or Grad-CAM.
        3. Feeds ONLY the masked facial skin tensor (`_skin_only_filter_bgr`) into ML inference
           when a trained model is loaded, and computes skin-masked Grad-CAM.
        4. Strips internal ndarray handles before returning clean serializable dict.
        """
        cv_result = run_cv_skin_pipeline(
            image_bgr,
            questionnaire_data=questionnaire_data,
            include_debug=include_debug,
        )

        # Pop transient ndarray handles so JSON/DB serialization never encounters numpy arrays
        aligned_face = cv_result.pop("_aligned_face_bgr", None)
        skin_only_filter = cv_result.pop("_skin_only_filter_bgr", None)
        skin_only_visual = cv_result.pop("_skin_only_visual_bgr", None)
        skin_mask = cv_result.pop("_skin_mask", None)

        # If image failed quality / face detection / skin coverage, NEVER force ML or CV classification
        if cv_result["analysis_status"] == "INVALID_IMAGE":
            logger.warning(f"[ModelService] Analysis rejected: {cv_result.get('fallback_code')}")
            return cv_result

        if self.model_available and self.model is not None:
            try:
                ml_input = skin_only_filter if skin_only_filter is not None else (
                    skin_only_visual if skin_only_visual is not None else aligned_face
                )
                ml_scores = self._run_ml_inference(ml_input)
                if ml_scores is not None:
                    cv_result["scores"] = ml_scores
                    cv_result["analysis_method"] = "ML_MODEL"
                    cv_result["model_status"] = "available"
                    cv_result["fallback_reason"] = None
                    cv_result["feature_availability"]["ml_skin_type_model"] = True
                    cv_result["feature_availability"]["ml_concern_model"] = True

                    # Recompute skin-masked Grad-CAM with loaded ML model on masked skin input
                    if aligned_face is not None and ml_input is not None and skin_mask is not None:
                        gc = generate_masked_gradcam(
                            aligned_face_bgr=aligned_face,
                            skin_only_filter_bgr=ml_input,
                            skin_mask=skin_mask,
                            scores=ml_scores,
                            ml_model=self.model,
                            model_format=self.model_format,
                            include_debug=include_debug,
                        )
                        cv_result["gradcam"] = {
                            "gradcam_status": gc["gradcam_status"],
                            "method": gc["method"],
                            "heatmap_data_url": gc["heatmap_data_url"],
                            "outside_mask_max_activation": gc["outside_mask_max_activation"],
                            "skin_activation_coverage": gc["skin_activation_coverage"],
                        }
                        cv_result["gradcam_status"] = gc["gradcam_status"]
                        cv_result["overlay_data_url"] = gc["heatmap_data_url"]
                        if include_debug and cv_result.get("debug_visuals") is not None:
                            cv_result["debug_visuals"].update(gc.get("debug_visuals") or {})

                    avg_conf = int(round(np.mean([c["confidence"] for c in cv_result["concerns"]]) if cv_result["concerns"] else 70))
                    is_low = avg_conf < 55
                    cv_result["analysis_status"] = "LOW_CONFIDENCE" if is_low else "SUCCESS"
                    cv_result["fallback_code"] = "LOW_CONFIDENCE" if is_low else None
                    return cv_result
            except Exception as exc:
                logger.error(f"[ModelService] ML inference failed: {type(exc).__name__}: {exc}")
                cv_result["fallback_code"] = "INFERENCE_ERROR"
                cv_result["model_status"] = "inference_error"
                cv_result["fallback_reason"] = "ML inference failed at runtime; fell back to OpenCV CV baseline."
                return cv_result

        # Explicit CV baseline metadata (preserve MODEL_LOAD_ERROR if model failed to load)
        cv_result["model_status"] = self.model_status
        if getattr(self, "fallback_code", None) == "MODEL_LOAD_ERROR":
            cv_result["fallback_code"] = "MODEL_LOAD_ERROR"
        cv_result["fallback_reason"] = self.fallback_reason or cv_result.get("fallback_reason")
        return cv_result

    def _run_ml_inference(self, image_bgr: np.ndarray) -> Optional[Dict[str, float]]:
        """Runs validated ONNX/TorchScript inference and verifies output vector shape & bounds."""
        import cv2  # local import

        resized = cv2.resize(image_bgr, (224, 224), interpolation=cv2.INTER_AREA)
        rgb = resized[:, :, ::-1].astype(np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        tensor = ((rgb - mean) / std).transpose(2, 0, 1)[None, :, :, :].astype(np.float32)

        raw_out = None
        if self.model_format == "onnx":
            input_name = self.model.get_inputs()[0].name
            outputs = self.model.run(None, {input_name: tensor})
            raw_out = np.asarray(outputs[0]).reshape(-1)
        elif self.model_format == "torchscript":
            import torch  # type: ignore
            with torch.no_grad():
                out = self.model(torch.from_numpy(tensor))
                raw_out = out.cpu().numpy().reshape(-1)

        if raw_out is None or len(raw_out) < 7 or np.any(np.isnan(raw_out)):
            raise ValueError("Invalid ML model output tensor.")

        # Apply sigmoid if logits exceed [0, 1]
        if np.max(raw_out) > 1.0 or np.min(raw_out) < 0.0:
            raw_out = 1.0 / (1.0 + np.exp(-np.clip(raw_out, -15, 15)))

        keys = [
            "acne_like",
            "pigmentation",
            "dark_spots",
            "redness",
            "dryness",
            "oiliness",
            "uneven_texture",
        ]
        return {k: round(float(np.clip(raw_out[i], 0.0, 1.0)), 2) for i, k in enumerate(keys)}

    def predict_skin_characteristics(self, image_arr: np.ndarray) -> Dict[str, float]:
        """Backward-compatible helper returning score dictionary from the real pipeline."""
        res = self.analyze_image(image_arr)
        return res.get("scores", {})

    def generate_attention_heatmap(self, image_arr: np.ndarray, category: str = "general") -> str:
        """Generates actual segmented visual overlay via cv_pipeline."""
        res = self.analyze_image(image_arr)
        return res.get("overlay_data_url") or _encode_bgr_to_data_url(image_arr, quality=88)


skin_model_service = SkinAnalysisModelService()
