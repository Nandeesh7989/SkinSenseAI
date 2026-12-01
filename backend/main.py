"""
SkinSense AI - FastAPI Backend (Phase 1 & Phase 2 Complete)
Clinical Skincare Onboarding, Authentication, Skin Image Upload, and OpenCV Preprocessing Pipeline.
"""
from fastapi import FastAPI, HTTPException, status, UploadFile, File, Form, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from typing import Dict, Any, List, Optional
from datetime import datetime
import uuid
import os
import re
from pathlib import Path
from sqlalchemy.orm import Session

from db.database import init_db, get_db, SessionLocal
from db.models import (
    UserModel,
    UserProfileModel,
    SkinQuestionnaireModel,
    SkinAnalysisModel,
    IngredientModel,
    ProductModel,
    SkincareRoutineModel,
    RoutineTrackingModel,
    SkinProgressModel,
    AIInsightModel,
    ConversationModel,
    ChatMessageModel,
)
from db.auth import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
    get_current_user,
    get_optional_current_user,
)
from db.seed import run_seed

from schemas import (
    UserRegisterRequest,
    UserLoginRequest,
    UserResponse,
    TokenResponse,
    ProfileCreateRequest,
    ProfileResponse,
    ImageValidateResponse,
    SkinImageResponse,
    StartAnalysisRequest,
    StartAnalysisResponse,
    AnalysisExplainResponse,
    AnalysisFeedbackRequest,
    GeneratePersonalizationRequest,
    PersonalizedProfileResponse,
    PersonalizationHistoryResponse,
    MatchIngredientsRequest,
    IngredientMatchResponse,
    IngredientSearchResponse,
    IngredientCategoriesResponse,
    ProductFactorScoresSchema,
    ProductExplanationSchema,
    RecommendedProductSchema,
    GenerateRecommendationsRequest,
    ProductRecommendationResponse,
    ProductComparisonRequest,
    ProductComparisonResponse,
    ProductFeedbackRequest,
    SaveProductRequest,
    RoutineStepSchema,
    RoutineWarningSchema,
    DuplicateActiveOptimizationSchema,
    AdherencePreparationSchema,
    GenerateRoutineRequest,
    UserRoutineResponse,
    ReplaceRoutineStepRequest,
    ValidateRoutineRequest,
    ValidateRoutineResponse,
    RoutineFeedbackRequest,
    StepLogRequest,
    StepLogResponse,
    DailyAdherenceResponse,
    WeeklyAdherenceResponse,
    MonthlyAdherenceResponse,
    StreakResponse,
    SkinFeedbackRequest,
    SkinFeedbackResponse,
    AnalysisComparisonResponse,
    ProgressTrendsResponse,
    ProgressSummaryResponse,
    ReminderSettingsRequest,
    ReminderSettingsResponse,
    AnalysisSignalItem,
    AnalysisSessionItem,
    SessionListResponse,
    SessionComparisonResponse,
    AdvancedTrendsResponse,
    OptimizationSignalsResponse,
    SessionTagRequest,
    OptimizationSuggestionSchema,
    SuggestionsListResponse,
    OptimizationScoreResponse,
    ApplyOptimizationRequest,
    ApplyOptimizationResponse,
    DismissOptimizationResponse,
    OptimizationHistoryResponse,
    LearnedPreferencesResponse,
    AnalyzeRoutineRequest,
    SkinDigitalTwinResponse,
    TwinHistoryResponse,
    TwinTimelineResponse,
    TwinEvidenceResponse,
    TwinDataQualityResponse,
    BuildTwinRequest,
    ChatRequest,
    ChatResponse,
    ConfirmActionRequest,
    ConfirmActionResponse,
    ConversationListResponse,
    ConversationDetailResponse,
    CreateConversationRequest,
    AssistantMessageSchema,
    AssistantConversationSchema,
)
from preprocessing import (
    validate_image,
    calculate_image_quality,
    preprocess_image,
    encode_image_to_jpeg_bytes,
    encode_image_to_base64_data_url,
    MAX_ALLOWED_FILE_SIZE,
)
from services.model_service import skin_model_service
from services.analysis_service import (
    perform_skin_analysis,
    get_analysis_by_id,
    get_user_analyses,
    delete_analysis_record,
    record_analysis_feedback,
)
from services.personalization_service import (
    generate_personalized_profile,
    get_personalized_profile_by_id,
    get_user_personalized_profiles,
    delete_personalized_profile_by_id,
)
from services.ingredient_matching_service import (
    execute_ingredient_matching,
    get_match_record_by_id,
    get_user_match_records,
    get_all_ingredients,
    get_ingredient_by_id,
    search_ingredients,
    get_all_categories,
)
from services.product_recommendation_service import (
    execute_product_recommendation,
    get_recommendation_by_id,
    get_user_recommendations,
    get_product_by_id,
    search_products,
    compare_products_service,
    record_product_feedback,
    save_user_product,
    get_user_saved_products,
    remove_user_saved_product,
)
from services.routine_builder_service import (
    generate_routine,
    get_routine_by_id,
    get_user_routines,
    update_routine,
    delete_routine,
    replace_routine_step,
    get_step_replacement_alternatives,
    validate_routine_data,
    record_routine_feedback,
    get_routine_feedback,
)
from services.skin_progress_service import (
    record_step_log,
    get_daily_tracking,
    get_weekly_adherence,
    get_monthly_adherence,
    calculate_streak,
    record_skin_feedback,
    get_skin_feedback_history,
    compare_analyses,
    get_progress_trends,
    generate_progress_summary,
    get_reminder_settings,
    update_reminder_settings,
)
from services.skin_comparison_service import (
    get_user_analysis_sessions,
    tag_analysis_session,
    compare_two_sessions,
    get_advanced_longitudinal_trends,
    generate_routine_optimization_signals,
)
from services.adaptive_personalization_service import (
    evaluate_data_sufficiency,
    calculate_optimization_score,
    generate_optimization_suggestions,
    get_suggestion_by_id,
    apply_optimization_suggestion,
    dismiss_optimization_suggestion,
    undo_optimization_action,
    get_optimization_history,
    learn_user_preferences,
)
from services.skin_digital_twin_service import (
    build_twin,
    get_current_state,
    create_twin_snapshot,
    get_historical_snapshots,
    get_evidence_for_attribute,
    get_skin_journey_timeline,
    NON_MEDICAL_TWIN_DISCLAIMER,
)
from services.ai_skincare_assistant_service import (
    process_chat_message,
    get_user_conversations,
    get_conversation_by_id,
    create_conversation,
    delete_conversation,
    get_conversation_messages,
    confirm_and_apply_proposal,
)

app = FastAPI(
    title="SkinSense AI Platform API",
    description="Intelligent Personalized Skincare Analysis & Recommendation Platform API",
    version="3.0.0",
)

# CORS configuration for Next.js frontend (Supports Localhost, Vercel preview/production, and custom domains)
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "")
custom_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
base_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
] + custom_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=base_origins,
    allow_origin_regex=r"^https:\/\/.*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage for rapid development & testing
USERS_DB: Dict[str, Dict[str, Any]] = {}
PROFILES_DB: Dict[str, Dict[str, Any]] = {}
SKIN_IMAGES_DB: Dict[str, Dict[str, Any]] = {}

# Storage directories
BASE_STORAGE_DIR = Path(__file__).resolve().parent / "storage" / "skin-images"
BASE_STORAGE_DIR.mkdir(parents=True, exist_ok=True)


def sanitize_filename(filename: str) -> str:
    """Sanitize filename to prevent directory traversal and invalid characters."""
    filename = os.path.basename(filename)
    return re.sub(r"[^\w\.\-]", "_", filename)


def get_effective_user_id(requested_user_id: Optional[str], current_user: Optional[UserModel]) -> str:
    """
    Enforces user data isolation:
    - If user is authenticated: MUST only access their own data. If requested_user_id differs from current_user.id (and not 'me' / 'current'), raises 403 Forbidden.
    - If user is unauthenticated (guest demo mode): allows fallback to requested_user_id or 'demo_user'.
    """
    if current_user:
        if requested_user_id and requested_user_id not in [current_user.id, "me", "current", "demo_user"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You can only access your own SkinSense AI data.",
            )
        return current_user.id
    return sanitize_filename(requested_user_id or "demo_user")


@app.on_event("startup")
def on_startup():
    """Initializes SQLite schema and seeds initial test users, ingredients, and products."""
    init_db()
    try:
        run_seed()
    except Exception as e:
        print(f"[Startup] Database seed note: {e}")


@app.get("/")
def root():
    return {
        "service": "SkinSense AI Backend",
        "phase": 12,
        "version": "12.0.0",
        "status": "operational",
        "timestamp": datetime.utcnow().isoformat(),
        "modules": {
            "onboarding": "active",
            "profile_creation": "active",
            "skin_image_upload": "active",
            "opencv_preprocessing": "active",
            "ai_skin_analysis": "active",
            "personalization_engine": "active",
            "ingredient_intelligence": "active",
            "product_recommendations": "active",
            "routine_builder": "active",
            "progress_monitoring": "active",
            "skin_comparison": "active",
            "adaptive_personalization": "active",
            "skin_digital_twin": "active",
            "ai_skincare_assistant": "active",
        },
        "model_status": skin_model_service.get_model_info(),
    }


@app.get("/api/v1/health")
@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "version": "12.0.0",
        "phase": 12,
        "service": "SkinSense AI Backend",
        "modules": {
            "onboarding": "active",
            "profile_creation": "active",
            "skin_image_upload": "active",
            "image_quality_validation": "active",
            "opencv_preprocessing": "active",
            "ai_skin_analysis": "active",
            "gradcam_explainability": "active",
            "personalization_engine": "ready_for_phase_4",
        },
        "model": skin_model_service.get_model_info(),
    }


# ==============================================================================
# PHASE 1: AUTH & PROFILE ENDPOINTS
# ==============================================================================

@app.post("/api/v1/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(request: UserRegisterRequest, db: Session = Depends(get_db)):
    email = request.email.lower().strip()
    existing_user = db.query(UserModel).filter(UserModel.email == email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )
    
    user_id = str(uuid.uuid4())
    hashed_pwd = hash_password(request.password)
    user_obj = UserModel(
        id=user_id,
        name=request.full_name.strip(),
        email=email,
        password_hash=hashed_pwd,
        role="user",
        is_active=True,
        created_at=datetime.utcnow(),
    )
    db.add(user_obj)
    db.commit()
    db.refresh(user_obj)
    
    access_token = create_access_token({"sub": user_obj.id, "email": user_obj.email, "name": user_obj.name})
    user_dict = {
        "id": user_obj.id,
        "name": user_obj.name,
        "email": user_obj.email,
        "created_at": user_obj.created_at,
    }
    USERS_DB[email] = user_dict
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user_dict,
    }


@app.post("/api/v1/auth/login", response_model=TokenResponse)
def login(request: UserLoginRequest, db: Session = Depends(get_db)):
    email = request.email.lower().strip()
    user = db.query(UserModel).filter(UserModel.email == email).first()
    
    # Secure check: User must exist in SQLite database
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    
    # Secure check: Verify password against stored bcrypt hash
    if not verify_password(request.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
        
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive. Please contact support.",
        )
        
    access_token = create_access_token({"sub": user.id, "email": user.email, "name": user.name})
    user_dict = {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "created_at": user.created_at,
    }
    USERS_DB[email] = user_dict
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user_dict,
    }


@app.get("/api/v1/auth/me", response_model=UserResponse)
def get_me(current_user: UserModel = Depends(get_current_user)):
    """Protected endpoint returning the currently authenticated user's profile."""
    return {
        "id": current_user.id,
        "name": current_user.name,
        "email": current_user.email,
        "created_at": current_user.created_at,
    }


@app.post("/api/v1/profiles", response_model=ProfileResponse, status_code=status.HTTP_201_CREATED)
def create_profile(
    request: ProfileCreateRequest,
    db: Session = Depends(get_db),
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    target_user_id = current_user.id if current_user else (request.user_id or str(uuid.uuid4()))
    
    # Ensure user exists in users table to satisfy foreign key constraint
    user_record = db.query(UserModel).filter(UserModel.id == target_user_id).first()
    if not user_record:
        guest_user = UserModel(
            id=target_user_id,
            name="SkinSense Guest",
            email=f"guest_{target_user_id[:8]}@skinsense.local",
            password_hash=hash_password(str(uuid.uuid4())),
            role="guest",
            is_active=True,
            created_at=datetime.utcnow(),
        )
        db.add(guest_user)
        db.commit()
    
    existing_prof = db.query(UserProfileModel).filter(UserProfileModel.user_id == target_user_id).first()
    if existing_prof:
        existing_prof.age_range = request.age_range
        existing_prof.gender = request.gender
        existing_prof.skin_type = request.skin_type
        existing_prof.sensitivity = request.sensitivity
        existing_prof.current_routine = request.current_routine
        existing_prof.preferences = request.preferences.model_dump()
        existing_prof.concerns = request.concerns
        existing_prof.custom_concern_text = request.custom_concern_text
        existing_prof.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(existing_prof)
        profile_data = existing_prof.to_dict()
    else:
        profile_id = str(uuid.uuid4())
        new_prof = UserProfileModel(
            id=profile_id,
            user_id=target_user_id,
            age_range=request.age_range,
            gender=request.gender,
            skin_type=request.skin_type,
            sensitivity=request.sensitivity,
            current_routine=request.current_routine,
            preferences=request.preferences.model_dump(),
            concerns=request.concerns,
            custom_concern_text=request.custom_concern_text,
            created_at=datetime.utcnow(),
        )
        db.add(new_prof)
        db.commit()
        db.refresh(new_prof)
        profile_data = new_prof.to_dict()
        
    PROFILES_DB[profile_data["id"]] = profile_data
    PROFILES_DB[target_user_id] = profile_data
    return profile_data


@app.get("/api/v1/profiles/{profile_id}", response_model=ProfileResponse)
def get_profile(
    profile_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    # Enforce data isolation if authenticated
    if current_user and profile_id not in [current_user.id, "me"]:
        db_prof = db.query(UserProfileModel).filter(
            (UserProfileModel.id == profile_id) | (UserProfileModel.user_id == profile_id)
        ).first()
        if db_prof and db_prof.user_id != current_user.id and current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: You can only view your own skin profile.",
            )

    target_id = current_user.id if (profile_id == "me" and current_user) else profile_id
    prof = db.query(UserProfileModel).filter(
        (UserProfileModel.id == target_id) | (UserProfileModel.user_id == target_id)
    ).first()
    
    if prof:
        return prof.to_dict()
        
    if profile_id in PROFILES_DB:
        return PROFILES_DB[profile_id]
        
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Profile not found",
    )


# ==============================================================================
# PHASE 2: SKIN IMAGE UPLOAD & PREPROCESSING ENDPOINTS
# ==============================================================================

@app.post("/api/images/validate", response_model=ImageValidateResponse)
@app.post("/api/v1/images/validate", response_model=ImageValidateResponse)
async def validate_image_endpoint(file: UploadFile = File(...)):
    """
    Validates uploaded skin image quality, resolution, brightness, and sharpness.
    Returns objective Image Quality Score (0-100) and metric breakdown.
    """
    try:
        content = await file.read()
        if len(content) > MAX_ALLOWED_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File exceeds maximum allowed size of 10 MB.",
            )

        is_valid, error_msg, decoded_img = validate_image(content)
        if not is_valid or decoded_img is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_msg or "Invalid image file format or corrupted content.",
            )

        quality_data = calculate_image_quality(decoded_img)

        return {
            "success": True,
            "is_valid": quality_data["is_valid"],
            "quality_score": quality_data["score"],
            "quality_status": quality_data["status"],
            "quality_breakdown": quality_data["breakdown"],
            "messages": quality_data["messages"],
            "warnings": quality_data["warnings"],
            "errors": quality_data["errors"],
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to process this image. Please try another image.",
        )


@app.post("/api/images/preprocess")
@app.post("/api/v1/images/preprocess")
async def preprocess_image_endpoint(file: UploadFile = File(...)):
    """
    Executes OpenCV image preprocessing pipeline:
    Resize -> Color Space Conversion -> Lighting Normalization (CLAHE) -> Noise Reduction -> Pixel Normalization
    """
    try:
        content = await file.read()
        preprocess_result = preprocess_image(content)

        return {
            "success": True,
            "quality_score": preprocess_result["quality_score"],
            "quality_breakdown": preprocess_result["quality_breakdown"],
            "quality_status": preprocess_result["quality_status"],
            "dimensions": preprocess_result["dimensions"],
            "messages": preprocess_result["messages"],
            "warnings": preprocess_result["warnings"],
            "errors": preprocess_result["errors"],
            "original_image_url": preprocess_result["original_data_url"],
            "processed_image_url": preprocess_result["processed_data_url"],
            "status": preprocess_result["status"],
        }
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to preprocess this image. Please try another image.",
        )


@app.post("/api/images/upload")
@app.post("/api/v1/images/upload")
async def upload_skin_image(
    file: UploadFile = File(...),
    user_id: Optional[str] = Form("demo_user"),
):
    """
    Complete Phase 2 Pipeline:
    1. Validates image quality
    2. Runs OpenCV preprocessing pipeline
    3. Securely stores original and processed images in partitioned storage:
       skin-images/{user_id}/original/ and skin-images/{user_id}/processed/
    4. Connects metadata to user's profile and returns ready_for_analysis status
    """
    try:
        content = await file.read()
        if len(content) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Empty file received. Please upload a valid skin image.",
            )

        if len(content) > MAX_ALLOWED_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File size exceeds the 10 MB limit.",
            )

        # Preprocess with OpenCV
        preprocess_res = preprocess_image(content)

        # Generate unique IDs & paths
        image_id = str(uuid.uuid4())
        safe_user_id = sanitize_filename(user_id or "anonymous")
        clean_filename = sanitize_filename(file.filename or f"skin_scan_{image_id[:8]}.jpg")

        # Storage folders: skin-images/{user_id}/original/ and skin-images/{user_id}/processed/
        user_original_dir = BASE_STORAGE_DIR / safe_user_id / "original"
        user_processed_dir = BASE_STORAGE_DIR / safe_user_id / "processed"
        user_original_dir.mkdir(parents=True, exist_ok=True)
        user_processed_dir.mkdir(parents=True, exist_ok=True)

        original_file_path = user_original_dir / f"{image_id}_{clean_filename}"
        processed_file_path = user_processed_dir / f"{image_id}_processed.jpg"

        # Save files to storage
        with open(original_file_path, "wb") as f_orig:
            f_orig.write(content)

        with open(processed_file_path, "wb") as f_proc:
            f_proc.write(preprocess_res["processed_bytes"])

        # URLs for retrieval
        original_url = f"/api/images/{image_id}/file/original"
        processed_url = f"/api/images/{image_id}/file/processed"

        now = datetime.utcnow()
        record = {
            "id": image_id,
            "user_id": safe_user_id,
            "file_name": clean_filename,
            "file_type": file.content_type or "image/jpeg",
            "file_size": len(content),
            "width": preprocess_res["dimensions"]["original_width"],
            "height": preprocess_res["dimensions"]["original_height"],
            "quality_score": preprocess_res["quality_score"],
            "quality_breakdown": preprocess_res["quality_breakdown"],
            "original_image_path": str(original_file_path),
            "processed_image_path": str(processed_file_path),
            "original_image_url": original_url,
            "processed_image_url": processed_url,
            "original_data_url": preprocess_res["original_data_url"],
            "processed_data_url": preprocess_res["processed_data_url"],
            "status": "ready_for_analysis",
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
        }

        SKIN_IMAGES_DB[image_id] = record

        return {
            "success": True,
            "image_id": image_id,
            "quality_score": preprocess_res["quality_score"],
            "quality_breakdown": preprocess_res["quality_breakdown"],
            "quality_status": preprocess_res["quality_status"],
            "status": "ready_for_analysis",
            "message": "Image quality verified and OpenCV preprocessing completed.",
            "record": {
                "id": record["id"],
                "user_id": record["user_id"],
                "file_name": record["file_name"],
                "file_type": record["file_type"],
                "file_size": record["file_size"],
                "width": record["width"],
                "height": record["height"],
                "quality_score": record["quality_score"],
                "quality_breakdown": record["quality_breakdown"],
                "original_image_url": record["original_data_url"],
                "processed_image_url": record["processed_data_url"],
                "status": record["status"],
                "created_at": record["created_at"],
                "updated_at": record["updated_at"],
            },
        }
    except HTTPException:
        raise
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        print(f"Upload error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to process this image. Please try another image.",
        )


@app.get("/api/images/user/{user_id}")
@app.get("/api/v1/images/user/{user_id}")
def get_user_images(
    user_id: str,
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Returns all skin images uploaded by a specific user with isolation check."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    user_records = [
        {
            "id": r["id"],
            "user_id": r["user_id"],
            "file_name": r["file_name"],
            "file_type": r["file_type"],
            "file_size": r["file_size"],
            "width": r["width"],
            "height": r["height"],
            "quality_score": r["quality_score"],
            "quality_breakdown": r["quality_breakdown"],
            "original_image_url": r.get("original_data_url") or r["original_image_url"],
            "processed_image_url": r.get("processed_data_url") or r["processed_image_url"],
            "status": r["status"],
            "created_at": r["created_at"],
            "updated_at": r["updated_at"],
        }
        for r in SKIN_IMAGES_DB.values()
        if r.get("user_id") == safe_user_id or safe_user_id == "all"
    ]
    # Sort descending by creation date
    user_records.sort(key=lambda x: x["created_at"], reverse=True)
    return {"images": user_records, "count": len(user_records)}


@app.get("/api/images/{image_id}")
@app.get("/api/v1/images/{image_id}")
def get_image_details(image_id: str):
    """Retrieve metadata and status for a specific skin image."""
    record = SKIN_IMAGES_DB.get(image_id)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image record not found.")

    return {
        "id": record["id"],
        "user_id": record["user_id"],
        "file_name": record["file_name"],
        "file_type": record["file_type"],
        "file_size": record["file_size"],
        "width": record["width"],
        "height": record["height"],
        "quality_score": record["quality_score"],
        "quality_breakdown": record["quality_breakdown"],
        "original_image_url": record.get("original_data_url") or record["original_image_url"],
        "processed_image_url": record.get("processed_data_url") or record["processed_image_url"],
        "status": record["status"],
        "created_at": record["created_at"],
        "updated_at": record["updated_at"],
    }


@app.get("/api/images/{image_id}/file/{variant}")
@app.get("/api/v1/images/{image_id}/file/{variant}")
def get_image_file(image_id: str, variant: str):
    """Serves the raw image file for original or processed variant."""
    record = SKIN_IMAGES_DB.get(image_id)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image record not found.")

    if variant == "original":
        path = record.get("original_image_path")
    elif variant == "processed":
        path = record.get("processed_image_path")
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid variant. Choose 'original' or 'processed'.")

    if not path or not os.path.exists(path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image file not found on disk.")

    with open(path, "rb") as f:
        file_bytes = f.read()

    return Response(content=file_bytes, media_type="image/jpeg")


@app.delete("/api/images/{image_id}")
@app.delete("/api/v1/images/{image_id}")
def delete_skin_image(image_id: str):
    """Deletes skin image record and associated files from storage."""
    record = SKIN_IMAGES_DB.get(image_id)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image record not found.")

    for path_key in ["original_image_path", "processed_image_path"]:
        file_path = record.get(path_key)
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                print(f"Warning: Could not remove file {file_path}: {e}")

    del SKIN_IMAGES_DB[image_id]
    return {"success": True, "message": "Image deleted successfully.", "deleted_id": image_id}


# ==============================================================================
# PHASE 3: AI-POWERED SKIN ANALYSIS ENDPOINTS
# ==============================================================================

@app.get("/api/analysis/model/info")
@app.get("/api/v1/analysis/model/info")
def get_model_information():
    """Returns metadata about the active CNN skin analysis model."""
    return skin_model_service.get_model_info()


@app.post("/api/analysis/start", response_model=StartAnalysisResponse)
@app.post("/api/v1/analysis/start", response_model=StartAnalysisResponse)
def start_ai_analysis(request: StartAnalysisRequest):
    """
    Executes AI Skin Analysis on the specified preprocessed skin image:
    1. Loads preprocessed image from storage
    2. Runs CNN / Transfer Learning model inference
    3. Calculates confidence scores for 7 visual characteristics
    4. Correlates with User Questionnaire data
    5. Prepares Grad-CAM explainability heatmap
    """
    image_record = SKIN_IMAGES_DB.get(request.image_id)
    if not image_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Specified skin image was not found.",
        )

    # Find questionnaire context if user has a profile
    user_profile = None
    for prof in PROFILES_DB.values():
        if prof.get("user_id") == request.user_id or prof.get("user_id") == image_record.get("user_id"):
            user_profile = prof
            break

    if not user_profile and request.questionnaire_baseline:
        user_profile = request.questionnaire_baseline

    try:
        is_prod = os.getenv("SKINSENSE_ENV", os.getenv("ENVIRONMENT", "development")).lower() == "production"
        include_debug = bool(getattr(request, "debug", False)) and not is_prod
        record = perform_skin_analysis(
            image_record=image_record,
            user_id=request.user_id or image_record.get("user_id", "demo_user"),
            questionnaire_data=user_profile,
            include_debug=include_debug,
        )
        return {
            "analysis_id": record["id"],
            "status": record["status"],
            "analysis_status": record.get("analysis_status"),
            "analysis_method": record.get("analysis_method"),
            "model_status": record.get("model_status"),
            "model_version": record.get("model_version"),
            "analysis_version": record.get("analysis_version"),
            "image_quality": record.get("image_quality"),
            "face_detected": record.get("face_detected"),
            "skin_mask_valid": record.get("skin_mask_valid"),
            "skin_coverage": record.get("skin_coverage"),
            "skin_type": record.get("skin_type"),
            "skin_type_confidence": record.get("skin_type_confidence"),
            "concerns": record.get("concerns"),
            "regional_analysis": record.get("regional_analysis"),
            "gradcam": record.get("gradcam"),
            "gradcam_status": record.get("gradcam_status"),
            "fallback_code": record.get("fallback_code"),
            "fallback_reason": record.get("fallback_reason"),
            "timestamp": record.get("timestamp"),
            "debug_visuals": record.get("debug_visuals"),
            "results": record["scores"],
            "record": record,
        }
    except Exception as e:
        print(f"Analysis error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't complete the AI analysis. Please try again.",
        )


@app.post("/api/analysis/{analysis_id}/feedback")
@app.post("/api/v1/analysis/{analysis_id}/feedback")
def submit_analysis_feedback_endpoint(
    analysis_id: str,
    request: AnalysisFeedbackRequest,
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Stores user confirmation or adjustments ('Does this analysis look correct?')."""
    target_user_id = current_user.id if current_user else (request.user_id or "demo_user")
    try:
        updated = record_analysis_feedback(
            analysis_id=analysis_id,
            user_id=target_user_id,
            is_accurate=request.is_accurate,
            adjusted_skin_type=request.adjusted_skin_type,
            adjusted_concerns=request.adjusted_concerns,
            adjusted_sensitivity=request.adjusted_sensitivity,
            adjusted_goal=request.adjusted_goal,
            notes=request.notes,
        )
        if not updated:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis record not found.")
        return {"success": True, "record": updated}
    except PermissionError as pe:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(pe))


@app.get("/api/analysis/{analysis_id}")
@app.get("/api/v1/analysis/{analysis_id}")
def get_analysis_details(analysis_id: str):
    """Retrieves full analysis record by ID."""
    record = get_analysis_by_id(analysis_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis record not found.",
        )
    return {
        "analysis_id": record["id"],
        "status": record["status"],
        "results": record["scores"],
        "record": record,
    }


@app.get("/api/analysis/user/{user_id}")
@app.get("/api/v1/analysis/user/{user_id}")
def get_user_analysis_history(
    user_id: str,
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Returns analysis history records for a specific user with isolation check."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    user_records = get_user_analyses(safe_user_id)
    return {
        "analyses": user_records,
        "count": len(user_records),
    }


@app.post("/api/analysis/{analysis_id}/explain", response_model=AnalysisExplainResponse)
@app.post("/api/v1/analysis/{analysis_id}/explain", response_model=AnalysisExplainResponse)
def get_analysis_explainability_endpoint(analysis_id: str):
    """
    Returns Grad-CAM Model Attention Visualization for the analysis.
    Highlights image regions that influenced the model prediction.
    """
    record = get_analysis_by_id(analysis_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis record not found.",
        )

    explain_data = record.get("explainability", {})
    return {
        "analysis_id": record["id"],
        "heatmap_url": explain_data.get("heatmap_data_url", ""),
        "method": explain_data.get("method", "Grad-CAM"),
        "label": "Model Attention Visualization",
    }


@app.delete("/api/analysis/{analysis_id}")
@app.delete("/api/v1/analysis/{analysis_id}")
def delete_analysis_endpoint(analysis_id: str):
    """Deletes an analysis record."""
    deleted = delete_analysis_record(analysis_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis record not found.",
        )
    return {"success": True, "deleted_id": analysis_id}


# ==============================================================================
# PHASE 4: SKIN CONCERN IDENTIFICATION & PERSONALIZATION ENGINE
# ==============================================================================

@app.post("/api/personalization/generate", response_model=PersonalizedProfileResponse)
@app.post("/api/v1/personalization/generate", response_model=PersonalizedProfileResponse)
def generate_personalization_endpoint(
    request: GeneratePersonalizationRequest,
    db: Session = Depends(get_db),
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """
    Synthesizes User Profile, Questionnaire Baseline, and Phase 3 AI Analysis.
    Automatically loads latest SQLite analysis & user profile when IDs are omitted.
    """
    target_user_id = current_user.id if current_user else (request.user_id or "demo_user")

    # 1. Fetch Phase 3 AI analysis if analysis_id provided, else latest valid SQLite analysis
    analysis_record = None
    if request.analysis_id:
        analysis_record = get_analysis_by_id(request.analysis_id)
    if not analysis_record:
        user_analyses = get_user_analyses(target_user_id)
        if user_analyses:
            analysis_record = user_analyses[0]

    # 2. Fetch User Profile from memory or SQLite
    user_profile = None
    for prof in PROFILES_DB.values():
        if prof.get("user_id") == target_user_id:
            user_profile = prof
            break
    if not user_profile:
        db_prof = db.query(UserProfileModel).filter(UserProfileModel.user_id == target_user_id).first()
        if db_prof:
            user_profile = db_prof.to_dict()

    try:
        profile_record = generate_personalized_profile(
            user_id=target_user_id,
            analysis_record=analysis_record,
            user_profile=user_profile,
            overrides=request.overrides,
        )
        return profile_record
    except Exception as e:
        print(f"Personalization error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't generate your personalized skin profile. Please try again.",
        )


@app.get("/api/personalization/{profile_id}", response_model=PersonalizedProfileResponse)
@app.get("/api/v1/personalization/{profile_id}", response_model=PersonalizedProfileResponse)
def get_personalization_profile_endpoint(profile_id: str):
    """Retrieves full personalized skin profile by ID."""
    record = get_personalized_profile_by_id(profile_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Personalized profile not found.",
        )
    return record


@app.get("/api/personalization/user/{user_id}", response_model=PersonalizationHistoryResponse)
@app.get("/api/v1/personalization/user/{user_id}", response_model=PersonalizationHistoryResponse)
def get_user_personalization_history(user_id: str):
    """Retrieves all previous personalized skin profiles for a given user."""
    safe_user_id = sanitize_filename(user_id)
    records = get_user_personalized_profiles(safe_user_id)
    return {
        "profiles": records,
        "count": len(records),
    }


@app.delete("/api/personalization/{profile_id}")
@app.delete("/api/v1/personalization/{profile_id}")
def delete_personalization_profile_endpoint(profile_id: str):
    """Deletes a personalized skin profile."""
    deleted = delete_personalized_profile_by_id(profile_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Personalized profile not found.",
        )
    return {"success": True, "deleted_id": profile_id}


# ==============================================================================
# PHASE 5: INGREDIENT INTELLIGENCE & COMPATIBILITY ENGINE
# ==============================================================================

@app.post("/api/ingredients/match", response_model=IngredientMatchResponse)
@app.post("/api/v1/ingredients/match", response_model=IngredientMatchResponse)
def match_ingredients_endpoint(request: MatchIngredientsRequest):
    """
    Evaluates Candidate Ingredients against User Personalized Skin Profile.
    Calculates weighted compatibility scores (concern relevance, skin-type match,
    sensitivity compatibility, goal alignment, routine compatibility),
    detects multi-active conflicts, and formats routine placement.
    """
    personalization_profile = None
    if request.personalization_id:
        personalization_profile = get_personalized_profile_by_id(request.personalization_id)

    if not personalization_profile:
        user_profiles = get_user_personalized_profiles(request.user_id or "demo_user")
        if user_profiles:
            personalization_profile = user_profiles[0]

    # If still none, generate on-the-fly default baseline
    if not personalization_profile:
        personalization_profile = generate_personalized_profile(
            user_id=request.user_id or "demo_user",
            overrides=request.profile_override,
        )

    try:
        match_result = execute_ingredient_matching(
            personalization_profile=personalization_profile,
            user_id=request.user_id or personalization_profile.get("user_id", "demo_user"),
        )
        return match_result
    except Exception as e:
        print(f"Ingredient matching error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't generate your ingredient matches right now. Please try again.",
        )


@app.get("/api/ingredients/match/{match_id}", response_model=IngredientMatchResponse)
@app.get("/api/v1/ingredients/match/{match_id}", response_model=IngredientMatchResponse)
def get_ingredient_match_endpoint(match_id: str):
    """Retrieves an existing ingredient match session record."""
    record = get_match_record_by_id(match_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ingredient match record not found.",
        )
    return record


@app.get("/api/ingredients/categories", response_model=IngredientCategoriesResponse)
@app.get("/api/v1/ingredients/categories", response_model=IngredientCategoriesResponse)
def get_ingredient_categories_endpoint():
    """Returns distinct ingredient functional categories."""
    cats = get_all_categories()
    return {"categories": cats}


@app.get("/api/ingredients/search", response_model=IngredientSearchResponse)
@app.get("/api/v1/ingredients/search", response_model=IngredientSearchResponse)
def search_ingredients_endpoint(q: str = ""):
    """Searches the ingredient knowledge base by name, INCI name, or category."""
    matches = search_ingredients(q)
    return {
        "query": q,
        "count": len(matches),
        "ingredients": matches,
    }


@app.get("/api/ingredients/{ingredient_id}")
@app.get("/api/v1/ingredients/{ingredient_id}")
def get_ingredient_detail_endpoint(ingredient_id: str):
    """Retrieves full specification for an individual ingredient."""
    ing = get_ingredient_by_id(ingredient_id)
    if not ing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ingredient '{ingredient_id}' not found in knowledge base.",
        )
    return ing


# ==============================================================================
# PHASE 6: PERSONALIZED PRODUCT RECOMMENDATION ENGINE
# ==============================================================================

@app.post("/api/recommendations/generate", response_model=ProductRecommendationResponse)
@app.post("/api/v1/recommendations/generate", response_model=ProductRecommendationResponse)
def generate_product_recommendations_endpoint(
    request: GenerateRecommendationsRequest,
    db: Session = Depends(get_db),
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """
    Ranks skincare formulations using hard filters, dynamic image-signal scoring,
    ingredient matching, sensitivity safety, and brand/category diversity.
    """
    target_user_id = current_user.id if current_user else (request.user_id or "demo_user")

    # Fetch latest visual skin analysis & profile from SQLite
    user_analyses = get_user_analyses(target_user_id)
    latest_analysis = user_analyses[0] if user_analyses else None

    user_profile = None
    for prof in PROFILES_DB.values():
        if prof.get("user_id") == target_user_id:
            user_profile = prof
            break
    if not user_profile:
        db_prof = db.query(UserProfileModel).filter(UserProfileModel.user_id == target_user_id).first()
        if db_prof:
            user_profile = db_prof.to_dict()

    # 1. Resolve Personalization Profile (Phase 4)
    personalization_profile = None
    if request.personalization_id:
        personalization_profile = get_personalized_profile_by_id(request.personalization_id)

    if not personalization_profile:
        user_profiles = get_user_personalized_profiles(target_user_id)
        if user_profiles:
            personalization_profile = user_profiles[0]

    if not personalization_profile:
        personalization_profile = generate_personalized_profile(
            user_id=target_user_id,
            analysis_record=latest_analysis,
            user_profile=user_profile,
        )

    # 2. Resolve Ingredient Matches (Phase 5)
    ingredient_match_session = None
    if request.ingredient_match_id:
        ingredient_match_session = get_match_record_by_id(request.ingredient_match_id)

    if not ingredient_match_session:
        user_matches = get_user_match_records(target_user_id)
        if user_matches:
            ingredient_match_session = user_matches[0]

    if not ingredient_match_session and personalization_profile:
        ingredient_match_session = execute_ingredient_matching(
            personalization_profile=personalization_profile,
            user_id=target_user_id,
        )

    try:
        recommendations = execute_product_recommendation(
            user_id=target_user_id,
            personalization_profile=personalization_profile,
            ingredient_match_session=ingredient_match_session,
            filters=request.filters,
            analysis_record=latest_analysis,
        )
        return recommendations
    except Exception as e:
        print(f"Product recommendation error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't generate product recommendations right now. Please try again.",
        )


@app.get("/api/recommendations/{recommendation_id}", response_model=ProductRecommendationResponse)
@app.get("/api/v1/recommendations/{recommendation_id}", response_model=ProductRecommendationResponse)
def get_recommendation_endpoint(recommendation_id: str):
    """Retrieves an existing product recommendation record by ID."""
    rec = get_recommendation_by_id(recommendation_id)
    if not rec:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product recommendation record not found.",
        )
    return rec


@app.get("/api/recommendations/user/{user_id}")
@app.get("/api/v1/recommendations/user/{user_id}")
def get_user_recommendations_endpoint(user_id: str):
    """Retrieves all past product recommendation records for a user."""
    safe_user_id = sanitize_filename(user_id)
    recs = get_user_recommendations(safe_user_id)
    return {
        "user_id": safe_user_id,
        "count": len(recs),
        "recommendations": recs,
    }


@app.get("/api/products/search")
@app.get("/api/v1/products/search")
def search_products_endpoint(q: str = "", category: Optional[str] = None):
    """Searches products catalog by keyword and optional category filter."""
    results = search_products(query=q, category=category)
    return {
        "query": q,
        "category": category,
        "count": len(results),
        "products": results,
    }


@app.get("/api/products/{product_id}")
@app.get("/api/v1/products/{product_id}")
def get_product_detail_endpoint(product_id: str):
    """Retrieves complete details for a single product."""
    prod = get_product_by_id(product_id)
    if not prod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product '{product_id}' not found.",
        )
    return prod


@app.post("/api/products/compare", response_model=ProductComparisonResponse)
@app.post("/api/v1/products/compare", response_model=ProductComparisonResponse)
def compare_products_endpoint(request: ProductComparisonRequest):
    """Compares 2 to 3 products side-by-side."""
    try:
        comparison = compare_products_service(request.product_ids)
        return comparison
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )
    except Exception as e:
        print(f"Product comparison error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to compare products.",
        )


@app.post("/api/products/feedback")
@app.post("/api/v1/products/feedback")
def submit_product_feedback_endpoint(request: ProductFeedbackRequest):
    """Records user feedback on a product recommendation."""
    rec = record_product_feedback(
        product_id=request.product_id,
        user_id=request.user_id or "demo_user",
        feedback_type=request.feedback_type,
        comment=request.comment,
    )
    return {"success": True, "feedback": rec}


@app.post("/api/products/save")
@app.post("/api/v1/products/save")
def save_product_endpoint(request: SaveProductRequest):
    """Bookmarks/saves a product for a user."""
    try:
        saved = save_user_product(
            user_id=request.user_id or "demo_user",
            product_id=request.product_id,
        )
        return {"success": True, "saved_item": saved}
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(ve),
        )


@app.get("/api/products/saved/{user_id}")
@app.get("/api/v1/products/saved/{user_id}")
def get_saved_products_endpoint(user_id: str):
    """Retrieves all bookmarked/saved products for a user."""
    safe_user_id = sanitize_filename(user_id)
    items = get_user_saved_products(safe_user_id)
    return {
        "user_id": safe_user_id,
        "count": len(items),
        "saved_products": items,
    }


@app.delete("/api/products/save/{user_id}/{product_id}")
@app.delete("/api/v1/products/save/{user_id}/{product_id}")
@app.delete("/api/products/saved/{user_id}/{product_id}")
@app.delete("/api/v1/products/saved/{user_id}/{product_id}")
def delete_saved_product_endpoint(user_id: str, product_id: str):
    """Removes a product from the user's saved list."""
    safe_user_id = sanitize_filename(user_id)
    removed = remove_user_saved_product(safe_user_id, product_id)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved product not found or already removed.",
        )
    return {"success": True, "removed_product_id": product_id}


# Backwards compatibility endpoints
@app.post("/api/v1/products/preview")
@app.post("/api/products/preview")
@app.post("/api/v1/recommendations/preview")
@app.post("/api/recommendations/preview")
def trigger_product_preview():
    return {
        "status": "ready_phase_6",
        "message": "Curated Product Formulation Matching & Ranking Engine is active in Phase 6.",
    }

@app.post("/api/v1/personalization/recommend")
@app.post("/api/personalization/recommend")
def trigger_personalization_recommend(request: Optional[Dict[str, Any]] = None):
    """Phase 6 Curated skincare product dispatch endpoint."""
    return {
        "status": "ready_phase_6",
        "message": "Curated Product Formulation Matching & Ranking Engine is active in Phase 6.",
    }


# ==============================================================================
# PHASE 7: PERSONALIZED SKINCARE ROUTINE BUILDER & OPTIMIZATION
# ==============================================================================

@app.post("/api/routine/generate", response_model=UserRoutineResponse)
@app.post("/api/v1/routine/generate", response_model=UserRoutineResponse)
def generate_routine_endpoint(request: GenerateRoutineRequest):
    """
    Synthesizes User Profile, AI Skin Analysis, Personalized Skin Profile,
    Ingredient Compatibility, and Product Recommendations to generate an
    optimized AM & PM skincare routine with conflict & duplicate detection.
    """
    target_user_id = request.user_id or "demo_user"

    # 1. Resolve Personalization Profile
    personalization_profile = None
    if request.personalization_id:
        personalization_profile = get_personalized_profile_by_id(request.personalization_id)
    if not personalization_profile:
        user_profiles = get_user_personalized_profiles(target_user_id)
        if user_profiles:
            personalization_profile = user_profiles[0]
        else:
            personalization_profile = generate_personalized_profile(user_id=target_user_id)

    # 2. Resolve Ingredient Matches
    ingredient_match_session = None
    if request.ingredient_match_id:
        ingredient_match_session = get_match_record_by_id(request.ingredient_match_id)
    if not ingredient_match_session:
        user_matches = get_user_match_records(target_user_id)
        if user_matches:
            ingredient_match_session = user_matches[0]
        elif personalization_profile:
            ingredient_match_session = execute_ingredient_matching(
                personalization_profile=personalization_profile,
                user_id=target_user_id,
            )

    try:
        routine = generate_routine(
            user_id=target_user_id,
            routine_type=request.routine_type or "balanced",
            budget_preference=request.budget_preference,
            personalization_profile=personalization_profile,
            ingredient_matches=ingredient_match_session,
            overrides=request.overrides,
        )
        return routine
    except Exception as e:
        print(f"Routine generation error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't generate your skincare routine right now. Please try again.",
        )


@app.get("/api/routine/{routine_id}", response_model=UserRoutineResponse)
@app.get("/api/v1/routine/{routine_id}", response_model=UserRoutineResponse)
def get_routine_endpoint(routine_id: str):
    """Retrieves an existing personalized routine by ID."""
    routine = get_routine_by_id(routine_id)
    if not routine:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Routine '{routine_id}' not found.",
        )
    return routine


@app.get("/api/routine/user/{user_id}")
@app.get("/api/v1/routine/user/{user_id}")
def get_user_routines_endpoint(
    user_id: str,
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Retrieves all past and current routines for a given user with isolation check."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    routines = get_user_routines(safe_user_id)
    return {
        "user_id": safe_user_id,
        "count": len(routines),
        "routines": routines,
    }


@app.put("/api/routine/{routine_id}")
@app.put("/api/v1/routine/{routine_id}")
def update_routine_endpoint(routine_id: str, updates: Dict[str, Any]):
    """Updates fields of an existing routine."""
    updated = update_routine(routine_id, updates)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Routine '{routine_id}' not found.",
        )
    return updated


@app.delete("/api/routine/{routine_id}")
@app.delete("/api/v1/routine/{routine_id}")
def delete_routine_endpoint(routine_id: str):
    """Deletes a routine record."""
    deleted = delete_routine(routine_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Routine '{routine_id}' not found.",
        )
    return {"success": True, "deleted_id": routine_id}


@app.get("/api/routine/{routine_id}/alternatives/{step_id}")
@app.get("/api/v1/routine/{routine_id}/alternatives/{step_id}")
def get_step_alternatives_endpoint(routine_id: str, step_id: str):
    """Returns compatible replacement products for a routine step."""
    try:
        alternatives = get_step_replacement_alternatives(routine_id, step_id)
        return alternatives
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(ve),
        )
    except Exception as e:
        print(f"Step alternatives error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve alternative products.",
        )


@app.post("/api/routine/{routine_id}/replace")
@app.post("/api/v1/routine/{routine_id}/replace")
def replace_routine_step_endpoint(routine_id: str, request: ReplaceRoutineStepRequest):
    """
    Replaces a product in a routine step, automatically recalculating
    conflicts, duplicates, step explanations, and the Routine Compatibility Score.
    """
    try:
        updated_routine = replace_routine_step(
            routine_id=routine_id,
            step_id=request.step_id,
            new_product_id=request.new_product_id,
        )
        return updated_routine
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )
    except Exception as e:
        print(f"Step replace error: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to replace routine step.",
        )


@app.post("/api/routine/{routine_id}/validate", response_model=ValidateRoutineResponse)
@app.post("/api/v1/routine/{routine_id}/validate", response_model=ValidateRoutineResponse)
def validate_routine_endpoint(routine_id: str, request: Optional[ValidateRoutineRequest] = None):
    """
    Validates routine completeness, missing essential categories,
    active ingredient conflicts, duplicates, and sensitivity compatibility.
    """
    routine = get_routine_by_id(routine_id)
    if not routine and request and request.routine_data:
        routine = request.routine_data
    if not routine:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Routine '{routine_id}' not found.",
        )

    validation = validate_routine_data(routine)
    return validation


@app.post("/api/routine/feedback")
@app.post("/api/v1/routine/feedback")
def record_routine_feedback_endpoint(request: RoutineFeedbackRequest):
    """Records user feedback on a generated skincare routine."""
    feedback = record_routine_feedback(
        routine_id=request.routine_id,
        user_id=request.user_id or "demo_user",
        feedback_type=request.feedback_type,
        feedback_text=request.feedback_text,
    )
    return {"success": True, "feedback": feedback}


@app.get("/api/routine/feedback/{routine_id}")
@app.get("/api/v1/routine/feedback/{routine_id}")
def get_routine_feedback_endpoint(routine_id: str):
    """Retrieves all feedback records for a routine."""
    records = get_routine_feedback(routine_id)
    return {"routine_id": routine_id, "count": len(records), "feedback": records}


# Backwards compatibility & Phase 7 status
@app.post("/api/v1/routine-builder/preview")
@app.post("/api/routine-builder/preview")
def trigger_routine_builder_preview():
    """Phase 7 routine builder active endpoint."""
    return {
        "status": "ready_phase_7",
        "message": "Personalized Routine Builder & Schedule Planner is fully active in Phase 7.",
    }


# ==============================================================================
# PHASE 8: ROUTINE TRACKING, DAILY ADHERENCE & SKIN PROGRESS MONITORING
# ==============================================================================

@app.post("/api/tracking/step", response_model=StepLogResponse)
@app.post("/api/v1/tracking/step", response_model=StepLogResponse)
def record_step_log_endpoint(request: StepLogRequest, user_id: str = "demo_user"):
    """
    Marks a routine step complete or incomplete for a specific date.
    Prevents duplicate entries via unique (user_id, routine_step_id, date) constraint.
    """
    safe_user_id = sanitize_filename(user_id)
    log = record_step_log(
        user_id=safe_user_id,
        routine_id=request.routine_id,
        routine_step_id=request.routine_step_id,
        log_date=request.date,
        completed=request.completed,
        notes=request.notes,
    )
    return log


@app.get("/api/tracking/today", response_model=DailyAdherenceResponse)
@app.get("/api/v1/tracking/today", response_model=DailyAdherenceResponse)
def get_today_tracking_endpoint(user_id: str = "demo_user", date: Optional[str] = None):
    """Retrieves today's routine tracking status with AM/PM separation and timestamps."""
    safe_user_id = sanitize_filename(user_id)
    return get_daily_tracking(safe_user_id, target_date=date)


@app.get("/api/tracking/weekly", response_model=WeeklyAdherenceResponse)
@app.get("/api/v1/tracking/weekly", response_model=WeeklyAdherenceResponse)
def get_weekly_adherence_endpoint(user_id: str = "demo_user", date: Optional[str] = None):
    """Retrieves 7-day adherence breakdown with best day and consistency insights."""
    safe_user_id = sanitize_filename(user_id)
    return get_weekly_adherence(safe_user_id, reference_date=date)


@app.get("/api/tracking/monthly", response_model=MonthlyAdherenceResponse)
@app.get("/api/v1/tracking/monthly", response_model=MonthlyAdherenceResponse)
@app.get("/api/tracking/calendar", response_model=MonthlyAdherenceResponse)
@app.get("/api/v1/tracking/calendar", response_model=MonthlyAdherenceResponse)
def get_monthly_adherence_endpoint(
    user_id: str = "demo_user",
    year: Optional[int] = None,
    month: Optional[int] = None,
):
    """Retrieves monthly adherence summary and calendar days status map."""
    safe_user_id = sanitize_filename(user_id)
    return get_monthly_adherence(safe_user_id, year=year, month=month)


@app.get("/api/tracking/streak", response_model=StreakResponse)
@app.get("/api/v1/tracking/streak", response_model=StreakResponse)
def get_streak_endpoint(user_id: str = "demo_user"):
    """Calculates user's current and longest routine adherence streaks."""
    safe_user_id = sanitize_filename(user_id)
    return calculate_streak(safe_user_id)


@app.post("/api/progress/feedback", response_model=SkinFeedbackResponse)
@app.post("/api/v1/progress/feedback", response_model=SkinFeedbackResponse)
def record_skin_feedback_endpoint(request: SkinFeedbackRequest, user_id: str = "demo_user"):
    """Records lightweight non-medical daily skin feedback."""
    safe_user_id = sanitize_filename(user_id)
    fb = record_skin_feedback(
        user_id=safe_user_id,
        hydration_level=request.hydration_level,
        oiliness_level=request.oiliness_level,
        overall_feeling=request.overall_feeling,
        feedback_date=request.date,
        notes=request.notes,
    )
    return fb


@app.get("/api/progress/feedback")
@app.get("/api/v1/progress/feedback")
def get_skin_feedback_endpoint(user_id: str = "demo_user", limit: int = 14):
    """Retrieves chronological skin feedback records."""
    safe_user_id = sanitize_filename(user_id)
    records = get_skin_feedback_history(safe_user_id, limit=limit)
    return {"user_id": safe_user_id, "count": len(records), "feedback": records}


@app.get("/api/progress/analysis")
@app.get("/api/v1/progress/analysis")
def get_progress_analysis_history(user_id: str = "demo_user"):
    """Retrieves all past AI skin analysis sessions for the user."""
    safe_user_id = sanitize_filename(user_id)
    analyses = get_user_analyses(safe_user_id)
    return {
        "user_id": safe_user_id,
        "count": len(analyses),
        "analyses": analyses,
        "baseline_analysis_id": analyses[-1]["id"] if analyses else None,
        "latest_analysis_id": analyses[0]["id"] if analyses else None,
    }


@app.get("/api/progress/compare", response_model=AnalysisComparisonResponse)
@app.get("/api/v1/progress/compare", response_model=AnalysisComparisonResponse)
def compare_analyses_endpoint(
    initial_id: Optional[str] = None,
    latest_id: Optional[str] = None,
    user_id: str = "demo_user",
):
    """
    Compares two AI skin analysis sessions (or initial vs latest by default)
    across all 7 visual characteristics using cautious non-medical terminology.
    """
    safe_user_id = sanitize_filename(user_id)
    analyses = get_user_analyses(safe_user_id)

    init_id = initial_id
    lat_id = latest_id
    if analyses:
        init_id = init_id or analyses[-1]["id"]
        lat_id = lat_id or analyses[0]["id"]

    try:
        comparison = compare_analyses(initial_analysis_id=init_id, latest_analysis_id=lat_id, user_id=safe_user_id)
        return comparison
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )


@app.get("/api/progress/trends", response_model=ProgressTrendsResponse)
@app.get("/api/v1/progress/trends", response_model=ProgressTrendsResponse)
def get_progress_trends_endpoint(user_id: str = "demo_user", range: str = "30d"):
    """Returns longitudinal time-series data for routine adherence and AI visual signals."""
    safe_user_id = sanitize_filename(user_id)
    return get_progress_trends(safe_user_id, time_range=range)


@app.get("/api/progress/summary", response_model=ProgressSummaryResponse)
@app.get("/api/v1/progress/summary", response_model=ProgressSummaryResponse)
def get_progress_summary_endpoint(user_id: str = "demo_user", range: str = "30d"):
    """Generates an explainable progress narrative and identifies frequently skipped steps."""
    safe_user_id = sanitize_filename(user_id)
    return generate_progress_summary(safe_user_id, time_range=range)


@app.get("/api/progress/reminders", response_model=ReminderSettingsResponse)
@app.get("/api/v1/progress/reminders", response_model=ReminderSettingsResponse)
def get_reminder_settings_endpoint(user_id: str = "demo_user"):
    """Retrieves gentle routine reminder settings."""
    safe_user_id = sanitize_filename(user_id)
    return get_reminder_settings(safe_user_id)


@app.put("/api/progress/reminders", response_model=ReminderSettingsResponse)
@app.put("/api/v1/progress/reminders", response_model=ReminderSettingsResponse)
def update_reminder_settings_endpoint(request: ReminderSettingsRequest, user_id: str = "demo_user"):
    """Updates gentle routine reminder settings."""
    safe_user_id = sanitize_filename(user_id)
    return update_reminder_settings(
        user_id=safe_user_id,
        morning_enabled=request.morning_reminder_enabled,
        morning_time=request.morning_reminder_time,
        evening_enabled=request.evening_reminder_enabled,
        evening_time=request.evening_reminder_time,
    )


# Status Endpoint
@app.post("/api/v1/progress/preview")
@app.post("/api/progress/preview")
def trigger_progress_preview():
    """Phase 8 Progress & Adherence monitoring active endpoint."""
    return {
        "status": "ready_phase_8",
        "message": "Routine Tracking, Daily Adherence & Skin Progress Monitoring is fully active in Phase 8.",
    }


# =============================================================================
# PHASE 9 ENDPOINTS: ADVANCED SKIN PROGRESS ANALYSIS & AI IMAGE COMPARISON
# =============================================================================

@app.get("/api/progress/sessions", response_model=SessionListResponse)
@app.get("/api/v1/progress/sessions", response_model=SessionListResponse)
def get_user_sessions_endpoint(user_id: str = "demo_user"):
    """
    Returns all AI skin analysis sessions for the user with session numbers,
    classified as initial vs follow-up, along with visual signal summaries.
    """
    safe_user_id = sanitize_filename(user_id)
    sessions = get_user_analysis_sessions(safe_user_id)
    return {
        "user_id": safe_user_id,
        "total_sessions": len(sessions),
        "sessions": sessions,
    }


@app.get("/api/progress/compare/sessions", response_model=SessionComparisonResponse)
@app.get("/api/v1/progress/compare/sessions", response_model=SessionComparisonResponse)
def compare_sessions_endpoint(
    session_a: Optional[str] = None,
    session_b: Optional[str] = None,
    user_id: str = "demo_user",
):
    """
    Compares two analysis sessions across all 7 characteristics.
    Evaluates visual alignment, delta percentages, non-medical explanations,
    and routine correlations.
    """
    safe_user_id = sanitize_filename(user_id)
    return compare_two_sessions(
        user_id=safe_user_id,
        session_a_id=session_a,
        session_b_id=session_b,
    )


@app.get("/api/progress/trends/advanced", response_model=AdvancedTrendsResponse)
@app.get("/api/v1/progress/trends/advanced", response_model=AdvancedTrendsResponse)
def get_advanced_trends_endpoint(user_id: str = "demo_user"):
    """
    Computes multi-session longitudinal trend trajectories using linear regression slopes
    and data sufficiency classifications.
    """
    safe_user_id = sanitize_filename(user_id)
    return get_advanced_longitudinal_trends(safe_user_id)


@app.get("/api/progress/optimization-signals", response_model=OptimizationSignalsResponse)
@app.get("/api/v1/progress/optimization-signals", response_model=OptimizationSignalsResponse)
def get_routine_optimization_signals_endpoint(user_id: str = "demo_user"):
    """
    Generates non-medical, explainable routine optimization signals by cross-referencing
    Phase 8 daily adherence metrics with Phase 9 visual trend changes.
    """
    safe_user_id = sanitize_filename(user_id)
    return generate_routine_optimization_signals(safe_user_id)


@app.post("/api/progress/sessions/tag")
@app.post("/api/v1/progress/sessions/tag")
def tag_session_endpoint(
    analysis_id: str,
    request: SessionTagRequest,
    user_id: str = "demo_user",
):
    """Annotates an analysis session with custom notes, tags, or manual classification."""
    safe_user_id = sanitize_filename(user_id)
    return tag_analysis_session(
        user_id=safe_user_id,
        analysis_id=analysis_id,
        notes=request.notes,
        tags=request.tags,
    )


@app.post("/api/v1/progress/compare/preview")
@app.post("/api/progress/compare/preview")
def trigger_phase9_preview():
    """Phase 9 Advanced Skin Progress Analysis & AI Image Comparison handshake."""
    return {
        "status": "ready_phase_9",
        "message": "Advanced Skin Progress Analysis & AI Image Comparison is fully active in Phase 9.",
    }


# =============================================================================
# PHASE 10 ENDPOINTS: AI-POWERED ROUTINE OPTIMIZATION & ADAPTIVE PERSONALIZATION
# =============================================================================

@app.post("/api/optimization/analyze", response_model=SuggestionsListResponse)
@app.post("/api/v1/optimization/analyze", response_model=SuggestionsListResponse)
def analyze_routine_optimization_endpoint(
    request: Optional[AnalyzeRoutineRequest] = None,
    user_id: str = "demo_user",
):
    """
    Triggers routine optimization analysis using adherence, missed steps, feedback patterns,
    active ingredient conflicts, duplicate actives, and longitudinal skin trends.
    """
    target_user = request.user_id if (request and request.user_id) else user_id
    safe_user_id = sanitize_filename(target_user)
    force = request.force_refresh if request else False
    return generate_optimization_suggestions(safe_user_id, force_refresh=force)


@app.get("/api/optimization/suggestions", response_model=SuggestionsListResponse)
@app.get("/api/v1/optimization/suggestions", response_model=SuggestionsListResponse)
def get_optimization_suggestions_endpoint(user_id: str = "demo_user"):
    """Retrieves current personalized optimization suggestions for the user."""
    safe_user_id = sanitize_filename(user_id)
    return generate_optimization_suggestions(safe_user_id, force_refresh=False)


@app.get("/api/optimization/suggestions/{suggestion_id}", response_model=OptimizationSuggestionSchema)
@app.get("/api/v1/optimization/suggestions/{suggestion_id}", response_model=OptimizationSuggestionSchema)
def get_suggestion_detail_endpoint(suggestion_id: str, user_id: str = "demo_user"):
    """Retrieves detailed explainability and proposed changes for a specific suggestion."""
    safe_user_id = sanitize_filename(user_id)
    suggestion = get_suggestion_by_id(suggestion_id)
    if not suggestion:
        # If not found, trigger generation to hydrate suggestions
        generate_optimization_suggestions(safe_user_id, force_refresh=False)
        suggestion = get_suggestion_by_id(suggestion_id)
    if not suggestion:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Optimization suggestion '{suggestion_id}' not found.",
        )
    return suggestion


@app.post("/api/optimization/suggestions/{suggestion_id}/apply", response_model=ApplyOptimizationResponse)
@app.post("/api/v1/optimization/suggestions/{suggestion_id}/apply", response_model=ApplyOptimizationResponse)
def apply_optimization_endpoint(
    suggestion_id: str,
    request: ApplyOptimizationRequest,
    user_id: str = "demo_user",
):
    """
    Applies an optimization suggestion upon explicit user confirmation.
    Creates a new routine version and preserves historical routine versions.
    """
    safe_user_id = sanitize_filename(user_id)
    try:
        return apply_optimization_suggestion(
            user_id=safe_user_id,
            suggestion_id=suggestion_id,
            confirm=request.confirm,
        )
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )


@app.post("/api/optimization/suggestions/{suggestion_id}/dismiss", response_model=DismissOptimizationResponse)
@app.post("/api/v1/optimization/suggestions/{suggestion_id}/dismiss", response_model=DismissOptimizationResponse)
def dismiss_optimization_endpoint(suggestion_id: str, user_id: str = "demo_user"):
    """Dismisses an optimization suggestion."""
    safe_user_id = sanitize_filename(user_id)
    try:
        return dismiss_optimization_suggestion(
            user_id=safe_user_id,
            suggestion_id=suggestion_id,
        )
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )


@app.post("/api/optimization/actions/{action_id}/undo")
@app.post("/api/v1/optimization/actions/{action_id}/undo")
def undo_optimization_action_endpoint(action_id: str, user_id: str = "demo_user"):
    """Reverts an applied routine optimization and reactivates the previous routine version."""
    safe_user_id = sanitize_filename(user_id)
    try:
        return undo_optimization_action(
            user_id=safe_user_id,
            action_id=action_id,
        )
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(ve),
        )


@app.get("/api/optimization/history", response_model=OptimizationHistoryResponse)
@app.get("/api/v1/optimization/history", response_model=OptimizationHistoryResponse)
def get_optimization_history_endpoint(user_id: str = "demo_user"):
    """Retrieves chronological audit log of applied and dismissed optimizations."""
    safe_user_id = sanitize_filename(user_id)
    history = get_optimization_history(safe_user_id)
    return {
        "user_id": safe_user_id,
        "total_actions": len(history),
        "history": history,
    }


@app.get("/api/optimization/score", response_model=OptimizationScoreResponse)
@app.get("/api/v1/optimization/score", response_model=OptimizationScoreResponse)
def get_optimization_score_endpoint(user_id: str = "demo_user"):
    """Computes the 0-100 routine optimization opportunity score."""
    safe_user_id = sanitize_filename(user_id)
    return calculate_optimization_score(safe_user_id)


@app.get("/api/optimization/preferences", response_model=LearnedPreferencesResponse)
@app.get("/api/v1/optimization/preferences", response_model=LearnedPreferencesResponse)
def get_learned_preferences_endpoint(user_id: str = "demo_user"):
    """Returns learned non-sensitive preferences (texture, budget, routine style)."""
    safe_user_id = sanitize_filename(user_id)
    prefs = learn_user_preferences(safe_user_id)
    return {
        "user_id": safe_user_id,
        "preferences": prefs,
    }


@app.post("/api/v1/optimization/preview")
@app.post("/api/optimization/preview")
def trigger_phase10_preview():
    """Phase 10 AI-Powered Routine Optimization & Adaptive Personalization handshake."""
    return {
        "status": "ready_phase_10",
        "message": "AI-Powered Routine Optimization & Adaptive Personalization is fully active in Phase 10.",
    }


# =============================================================================
# PHASE 11 ENDPOINTS: PERSONAL SKIN DIGITAL TWIN / SKIN INTELLIGENCE PROFILE
# =============================================================================

@app.post("/api/skin-twin/build", response_model=SkinDigitalTwinResponse)
@app.post("/api/v1/skin-twin/build", response_model=SkinDigitalTwinResponse)
def build_skin_twin_endpoint(
    request: Optional[BuildTwinRequest] = None,
    user_id: str = "demo_user",
):
    """
    Builds or forces rebuilding of the user's Personal Skin Digital Twin.
    Aggregates profile, AI vision, personalization, ingredients, routines, adherence,
    feedback, and optimization history.
    """
    target_user = request.user_id if (request and request.user_id) else user_id
    safe_user_id = sanitize_filename(target_user)
    force = request.force_refresh if request else True
    trigger = request.trigger if request else "MANUAL_REFRESH"
    return build_twin(
        user_id=safe_user_id,
        trigger=trigger,
        force_refresh=force,
        profiles_db=PROFILES_DB,
    )


@app.get("/api/skin-twin", response_model=SkinDigitalTwinResponse)
@app.get("/api/v1/skin-twin", response_model=SkinDigitalTwinResponse)
def get_skin_twin_endpoint(
    user_id: str = "demo_user",
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Retrieves current Personal Skin Digital Twin state with user data isolation."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    return get_current_state(user_id=safe_user_id, profiles_db=PROFILES_DB)


@app.get("/api/skin-twin/history", response_model=TwinHistoryResponse)
@app.get("/api/v1/skin-twin/history", response_model=TwinHistoryResponse)
def get_skin_twin_history_endpoint(
    user_id: str = "demo_user",
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Retrieves historical versioned snapshots of the Skin Digital Twin."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    # Ensure twin exists
    get_current_state(safe_user_id, profiles_db=PROFILES_DB)
    snapshots = get_historical_snapshots(safe_user_id)
    return {
        "user_id": safe_user_id,
        "total_snapshots": len(snapshots),
        "snapshots": snapshots,
    }


@app.get("/api/skin-twin/timeline", response_model=TwinTimelineResponse)
@app.get("/api/v1/skin-twin/timeline", response_model=TwinTimelineResponse)
def get_skin_twin_timeline_endpoint(
    user_id: str = "demo_user",
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Retrieves chronological events forming the user's complete Skin Journey Timeline."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    events = get_skin_journey_timeline(safe_user_id, profiles_db=PROFILES_DB)
    return {
        "user_id": safe_user_id,
        "total_events": len(events),
        "events": events,
    }


@app.get("/api/skin-twin/evidence/{attribute}", response_model=TwinEvidenceResponse)
@app.get("/api/v1/skin-twin/evidence/{attribute}", response_model=TwinEvidenceResponse)
def get_attribute_evidence_endpoint(attribute: str, user_id: str = "demo_user"):
    """
    Retrieves provenance and evidence for a specific Skin Digital Twin attribute.
    Answers: 'Why does SkinSense think this?'
    """
    safe_user_id = sanitize_filename(user_id)
    # Ensure twin exists
    get_current_state(safe_user_id, profiles_db=PROFILES_DB)
    evidence_items = get_evidence_for_attribute(safe_user_id, attribute)
    return {
        "user_id": safe_user_id,
        "attribute_name": attribute,
        "evidence_items": evidence_items,
        "disclaimer": NON_MEDICAL_TWIN_DISCLAIMER,
    }


@app.get("/api/skin-twin/data-quality", response_model=TwinDataQualityResponse)
@app.get("/api/v1/skin-twin/data-quality", response_model=TwinDataQualityResponse)
def get_skin_twin_data_quality_endpoint(user_id: str = "demo_user"):
    """Retrieves data completeness score, confidence rating, and conflicting signals."""
    safe_user_id = sanitize_filename(user_id)
    twin = get_current_state(safe_user_id, profiles_db=PROFILES_DB)
    data_quality = twin.get("data_quality", {})
    return {
        "user_id": safe_user_id,
        "data_completeness_score": twin.get("data_completeness_score", 0.0),
        "overall_confidence": twin.get("overall_confidence", "medium"),
        "breakdown": data_quality.get("categories", []),
        "conflicting_signals": twin.get("conflicting_signals", []),
        "freshness_summary": {
            "profile": twin.get("current_state", {}).get("skin_type", {}).get("freshness", "fresh"),
            "ai_signals": twin.get("current_state", {}).get("current_ai_signals", [{}])[0].get("freshness", "fresh") if twin.get("current_state", {}).get("current_ai_signals") else "missing",
            "routine": "fresh" if twin.get("current_state", {}).get("current_routine") else "missing",
            "feedback": twin.get("current_state", {}).get("hydration_feedback", {}).get("freshness", "missing"),
        },
    }


@app.post("/api/skin-twin/refresh", response_model=SkinDigitalTwinResponse)
@app.post("/api/v1/skin-twin/refresh", response_model=SkinDigitalTwinResponse)
def refresh_skin_twin_endpoint(
    request: Optional[BuildTwinRequest] = None,
    user_id: str = "demo_user",
):
    """Refreshes and recalculates the user's Skin Digital Twin state deterministically."""
    target_user = request.user_id if (request and request.user_id) else user_id
    safe_user_id = sanitize_filename(target_user)
    return build_twin(
        user_id=safe_user_id,
        trigger="MANUAL_REFRESH",
        force_refresh=True,
        profiles_db=PROFILES_DB,
    )


@app.post("/api/v1/skin-twin/preview")
@app.post("/api/skin-twin/preview")
def trigger_phase11_preview():
    """Phase 11 Personal Skin Digital Twin handshake."""
    return {
        "status": "ready_phase_11",
        "message": "Personal Skin Digital Twin & Skin Intelligence Profile is fully active in Phase 11.",
    }


# =============================================================================
# PHASE 12 ENDPOINTS: AI SKINCARE ASSISTANT
# =============================================================================

@app.post("/api/assistant/chat", response_model=ChatResponse)
@app.post("/api/v1/assistant/chat", response_model=ChatResponse)
def assistant_chat_endpoint(
    request: ChatRequest,
    user_id: str = "demo_user",
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """
    Main conversational endpoint for SkinSense AI Assistant.
    Evaluates safety, detects intent, queries tool registry, and returns grounded responses with user isolation.
    """
    raw_user_id = request.user_id if request.user_id else user_id
    effective_user_id = get_effective_user_id(raw_user_id, current_user)
    return process_chat_message(
        user_id=effective_user_id,
        user_message=request.message,
        conversation_id=request.conversation_id,
        response_style=request.response_style or "balanced",
        profiles_db=PROFILES_DB,
    )


@app.get("/api/assistant/conversations", response_model=ConversationListResponse)
@app.get("/api/v1/assistant/conversations", response_model=ConversationListResponse)
def get_conversations_endpoint(
    user_id: str = "demo_user",
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Retrieves all chat conversations belonging to the authenticated user."""
    safe_user_id = get_effective_user_id(user_id, current_user)
    convs = get_user_conversations(safe_user_id)
    return {
        "user_id": safe_user_id,
        "conversations": convs,
    }


@app.post("/api/assistant/conversations", response_model=AssistantConversationSchema)
@app.post("/api/v1/assistant/conversations", response_model=AssistantConversationSchema)
def create_conversation_endpoint(
    request: Optional[CreateConversationRequest] = None,
    user_id: str = "demo_user",
    current_user: Optional[UserModel] = Depends(get_optional_current_user),
):
    """Creates a new assistant conversation thread."""
    raw_user_id = (request.user_id if request and request.user_id else user_id)
    effective_user_id = get_effective_user_id(raw_user_id, current_user)
    title = request.title if request and request.title else "New Conversation"
    return create_conversation(user_id=effective_user_id, title=title)


@app.get("/api/assistant/conversations/{conversation_id}", response_model=AssistantConversationSchema)
@app.get("/api/v1/assistant/conversations/{conversation_id}", response_model=AssistantConversationSchema)
def get_conversation_endpoint(conversation_id: str, user_id: str = "demo_user"):
    """Retrieves conversation metadata ensuring user isolation."""
    safe_user_id = sanitize_filename(user_id)
    conv = get_conversation_by_id(conversation_id, safe_user_id)
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or unauthorized.",
        )
    return conv


@app.delete("/api/assistant/conversations/{conversation_id}")
@app.delete("/api/v1/assistant/conversations/{conversation_id}")
def delete_conversation_endpoint(conversation_id: str, user_id: str = "demo_user"):
    """Deletes conversation thread without affecting core skin records."""
    safe_user_id = sanitize_filename(user_id)
    success = delete_conversation(conversation_id, safe_user_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or unauthorized.",
        )
    return {"success": True, "message": "Conversation deleted."}


@app.get("/api/assistant/conversations/{conversation_id}/messages")
@app.get("/api/v1/assistant/conversations/{conversation_id}/messages")
def get_conversation_messages_endpoint(conversation_id: str, user_id: str = "demo_user"):
    """Retrieves ordered messages for a conversation ensuring user isolation."""
    safe_user_id = sanitize_filename(user_id)
    messages = get_conversation_messages(conversation_id, safe_user_id)
    return {
        "conversation_id": conversation_id,
        "total_messages": len(messages),
        "messages": messages,
    }


@app.post("/api/assistant/conversations/{conversation_id}/messages", response_model=ChatResponse)
@app.post("/api/v1/assistant/conversations/{conversation_id}/messages", response_model=ChatResponse)
def send_message_to_conversation_endpoint(
    conversation_id: str,
    request: ChatRequest,
    user_id: str = "demo_user",
):
    """Sends a message into an existing conversation."""
    effective_user_id = sanitize_filename(request.user_id if request.user_id else user_id)
    return process_chat_message(
        user_id=effective_user_id,
        user_message=request.message,
        conversation_id=conversation_id,
        response_style=request.response_style or "balanced",
        profiles_db=PROFILES_DB,
    )


@app.post("/api/assistant/confirm-action", response_model=ConfirmActionResponse)
@app.post("/api/v1/assistant/confirm-action", response_model=ConfirmActionResponse)
def confirm_action_endpoint(
    request: ConfirmActionRequest,
    user_id: str = "demo_user",
):
    """
    Applies or cancels a pending routine modification proposal following explicit user confirmation.
    """
    effective_user_id = sanitize_filename(request.user_id if request.user_id else user_id)
    try:
        return confirm_and_apply_proposal(
            user_id=effective_user_id,
            proposal_id=request.proposal_id,
            conversation_id=request.conversation_id,
            confirm=request.confirm,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )


@app.post("/api/v1/assistant/preview")
@app.post("/api/assistant/preview")
def trigger_phase12_preview():
    """Phase 12 AI Skincare Assistant handshake."""
    return {
        "status": "ready_phase_12",
        "message": "SkinSense AI Assistant is fully active in Phase 12.",
    }




