"""
SkinSense AI - SQLAlchemy Database Models
Contains structured database models for Users, Profiles, Questionnaire,
Analysis Records, Products, Ingredients, Routines, Tracking, Progress, Insights, and Chat.
"""
from datetime import datetime
import json
import uuid
from sqlalchemy import (
    Column,
    String,
    Float,
    Integer,
    Boolean,
    DateTime,
    ForeignKey,
    Text,
)
from sqlalchemy.orm import relationship

from db.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


class UserModel(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="user", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    profile = relationship("UserProfileModel", back_populates="user", uselist=False, cascade="all, delete-orphan")
    questionnaires = relationship("SkinQuestionnaireModel", back_populates="user", cascade="all, delete-orphan")
    analyses = relationship("SkinAnalysisModel", back_populates="user", cascade="all, delete-orphan")
    routines = relationship("SkincareRoutineModel", back_populates="user", cascade="all, delete-orphan")
    tracking_logs = relationship("RoutineTrackingModel", back_populates="user", cascade="all, delete-orphan")
    progress_records = relationship("SkinProgressModel", back_populates="user", cascade="all, delete-orphan")
    insights = relationship("AIInsightModel", back_populates="user", cascade="all, delete-orphan")
    conversations = relationship("ConversationModel", back_populates="user", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class UserProfileModel(Base):
    __tablename__ = "user_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    age_range = Column(String(50), nullable=True)
    gender = Column(String(50), nullable=True)
    skin_type = Column(String(50), nullable=False)
    sensitivity = Column(String(50), nullable=False)
    current_routine = Column(String(50), nullable=True)
    preferences_json = Column(Text, nullable=True)
    concerns_json = Column(Text, nullable=True)
    custom_concern_text = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="profile")

    @property
    def preferences(self):
        return json.loads(self.preferences_json) if self.preferences_json else {}

    @preferences.setter
    def preferences(self, value):
        self.preferences_json = json.dumps(value) if value is not None else "{}"

    @property
    def concerns(self):
        return json.loads(self.concerns_json) if self.concerns_json else []

    @concerns.setter
    def concerns(self, value):
        self.concerns_json = json.dumps(value) if value is not None else "[]"

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "age_range": self.age_range,
            "gender": self.gender,
            "skin_type": self.skin_type,
            "sensitivity": self.sensitivity,
            "current_routine": self.current_routine,
            "preferences": self.preferences,
            "concerns": self.concerns,
            "custom_concern_text": self.custom_concern_text,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class SkinQuestionnaireModel(Base):
    __tablename__ = "skin_questionnaires"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    responses_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="questionnaires")

    @property
    def responses(self):
        return json.loads(self.responses_json) if self.responses_json else {}

    @responses.setter
    def responses(self, value):
        self.responses_json = json.dumps(value) if value is not None else "{}"

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "responses": self.responses,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class SkinAnalysisModel(Base):
    __tablename__ = "skin_analysis_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    image_id = Column(String(36), nullable=True)
    image_url = Column(String(512), nullable=True)
    processed_image_url = Column(String(512), nullable=True)
    concerns_json = Column(Text, nullable=False)
    metrics_json = Column(Text, nullable=True)
    recommendations_summary = Column(Text, nullable=True)
    overall_confidence = Column(Float, default=0.0)
    skin_type = Column(String(64), nullable=True)
    skin_type_confidence = Column(Float, nullable=True)
    regional_signals_json = Column(Text, nullable=True)
    features_json = Column(Text, nullable=True)
    image_quality_json = Column(Text, nullable=True)
    analysis_status = Column(String(40), default="PARTIAL", nullable=False)
    analysis_method = Column(String(40), default="CV_BASELINE", nullable=False)
    model_name = Column(String(128), nullable=True)
    model_version = Column(String(32), default="cv_v2", nullable=False)
    model_status = Column(String(32), default="unavailable", nullable=False)
    skin_mask_valid = Column(Boolean, default=True, nullable=False)
    skin_coverage = Column(Float, default=0.0, nullable=False)
    gradcam_status = Column(String(32), default="generated", nullable=False)
    fallback_code = Column(String(48), nullable=True)
    fallback_reason = Column(Text, nullable=True)
    feedback_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="analyses")

    @property
    def concerns(self):
        return json.loads(self.concerns_json) if self.concerns_json else {}

    @concerns.setter
    def concerns(self, value):
        self.concerns_json = json.dumps(value) if value is not None else "{}"

    @property
    def metrics(self):
        return json.loads(self.metrics_json) if self.metrics_json else {}

    @metrics.setter
    def metrics(self, value):
        self.metrics_json = json.dumps(value) if value is not None else "{}"

    @property
    def regional_signals(self):
        return json.loads(self.regional_signals_json) if self.regional_signals_json else {}

    @regional_signals.setter
    def regional_signals(self, value):
        self.regional_signals_json = json.dumps(value) if value is not None else "{}"

    @property
    def features(self):
        return json.loads(self.features_json) if self.features_json else {}

    @features.setter
    def features(self, value):
        self.features_json = json.dumps(value) if value is not None else "{}"

    @property
    def image_quality(self):
        return json.loads(self.image_quality_json) if self.image_quality_json else {}

    @image_quality.setter
    def image_quality(self, value):
        self.image_quality_json = json.dumps(value) if value is not None else "{}"

    @property
    def feedback(self):
        return json.loads(self.feedback_json) if self.feedback_json else None

    @feedback.setter
    def feedback(self, value):
        self.feedback_json = json.dumps(value) if value is not None else None

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "image_id": self.image_id,
            "image_url": self.image_url,
            "processed_image_url": self.processed_image_url,
            "concerns": self.concerns,
            "metrics": self.metrics,
            "skin_type": self.skin_type,
            "skin_type_confidence": self.skin_type_confidence,
            "regional_signals": self.regional_signals,
            "features": self.features,
            "image_quality": self.image_quality,
            "analysis_status": self.analysis_status,
            "analysis_method": self.analysis_method,
            "model_name": self.model_name,
            "model_version": self.model_version,
            "fallback_reason": self.fallback_reason,
            "feedback": self.feedback,
            "recommendations_summary": self.recommendations_summary,
            "overall_confidence": self.overall_confidence,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class IngredientModel(Base):
    __tablename__ = "ingredients"

    id = Column(String(64), primary_key=True)
    name = Column(String(255), unique=True, index=True, nullable=False)
    category = Column(String(100), nullable=True)
    description = Column(Text, nullable=True)
    safety_rating = Column(Float, default=1.0)
    benefits_json = Column(Text, nullable=True)
    contraindications_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    @property
    def benefits(self):
        return json.loads(self.benefits_json) if self.benefits_json else []

    @benefits.setter
    def benefits(self, value):
        self.benefits_json = json.dumps(value) if value is not None else "[]"

    @property
    def contraindications(self):
        return json.loads(self.contraindications_json) if self.contraindications_json else []

    @contraindications.setter
    def contraindications(self, value):
        self.contraindications_json = json.dumps(value) if value is not None else "[]"

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "description": self.description,
            "safety_rating": self.safety_rating,
            "benefits": self.benefits,
            "contraindications": self.contraindications,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ProductModel(Base):
    __tablename__ = "products"

    id = Column(String(64), primary_key=True)
    name = Column(String(255), nullable=False)
    brand = Column(String(255), nullable=False)
    category = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    price = Column(Float, nullable=True)
    rating = Column(Float, default=4.5)
    image_url = Column(String(512), nullable=True)
    key_ingredients_json = Column(Text, nullable=True)
    skin_types_json = Column(Text, nullable=True)
    concerns_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    @property
    def key_ingredients(self):
        return json.loads(self.key_ingredients_json) if self.key_ingredients_json else []

    @key_ingredients.setter
    def key_ingredients(self, value):
        self.key_ingredients_json = json.dumps(value) if value is not None else "[]"

    @property
    def skin_types(self):
        return json.loads(self.skin_types_json) if self.skin_types_json else []

    @skin_types.setter
    def skin_types(self, value):
        self.skin_types_json = json.dumps(value) if value is not None else "[]"

    @property
    def concerns(self):
        return json.loads(self.concerns_json) if self.concerns_json else []

    @concerns.setter
    def concerns(self, value):
        self.concerns_json = json.dumps(value) if value is not None else "[]"

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "brand": self.brand,
            "category": self.category,
            "description": self.description,
            "price": self.price,
            "rating": self.rating,
            "image_url": self.image_url,
            "key_ingredients": self.key_ingredients,
            "skin_types": self.skin_types,
            "concerns": self.concerns,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class SkincareRoutineModel(Base):
    __tablename__ = "skincare_routines"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(255), default="Personalized Routine", nullable=False)
    routine_type = Column(String(50), default="am_pm", nullable=False)
    steps_json = Column(Text, nullable=False)
    warnings_json = Column(Text, nullable=True)
    version = Column(Integer, default=1, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="routines")

    @property
    def steps(self):
        return json.loads(self.steps_json) if self.steps_json else []

    @steps.setter
    def steps(self, value):
        self.steps_json = json.dumps(value) if value is not None else "[]"

    @property
    def warnings(self):
        return json.loads(self.warnings_json) if self.warnings_json else []

    @warnings.setter
    def warnings(self, value):
        self.warnings_json = json.dumps(value) if value is not None else "[]"

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "routine_type": self.routine_type,
            "steps": self.steps,
            "warnings": self.warnings,
            "version": self.version,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class RoutineTrackingModel(Base):
    __tablename__ = "routine_tracking"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    routine_id = Column(String(36), nullable=True)
    step_name = Column(String(255), nullable=False)
    period = Column(String(50), default="morning", nullable=False)
    completed = Column(Boolean, default=True, nullable=False)
    notes = Column(Text, nullable=True)
    logged_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    date = Column(String(10), nullable=False)  # Format: YYYY-MM-DD

    user = relationship("UserModel", back_populates="tracking_logs")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "routine_id": self.routine_id,
            "step_name": self.step_name,
            "period": self.period,
            "completed": self.completed,
            "notes": self.notes,
            "logged_at": self.logged_at.isoformat() if self.logged_at else None,
            "date": self.date,
        }


class SkinProgressModel(Base):
    __tablename__ = "skin_progress_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    record_type = Column(String(50), default="check_in", nullable=False)
    hydration_rating = Column(Integer, nullable=True)
    texture_rating = Column(Integer, nullable=True)
    breakout_level = Column(Integer, nullable=True)
    overall_score = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)
    photo_url = Column(String(512), nullable=True)
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="progress_records")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "record_type": self.record_type,
            "hydration_rating": self.hydration_rating,
            "texture_rating": self.texture_rating,
            "breakout_level": self.breakout_level,
            "overall_score": self.overall_score,
            "notes": self.notes,
            "photo_url": self.photo_url,
            "recorded_at": self.recorded_at.isoformat() if self.recorded_at else None,
        }


class AIInsightModel(Base):
    __tablename__ = "ai_insights"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    insight_type = Column(String(100), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    confidence = Column(Float, default=0.9, nullable=False)
    data_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="insights")

    @property
    def data(self):
        return json.loads(self.data_json) if self.data_json else {}

    @data.setter
    def data(self, value):
        self.data_json = json.dumps(value) if value is not None else "{}"

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "insight_type": self.insight_type,
            "title": self.title,
            "description": self.description,
            "confidence": self.confidence,
            "data": self.data,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ConversationModel(Base):
    __tablename__ = "conversations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title = Column(String(255), default="New Conversation", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("UserModel", back_populates="conversations")
    messages = relationship("ChatMessageModel", back_populates="conversation", cascade="all, delete-orphan", order_by="ChatMessageModel.created_at")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ChatMessageModel(Base):
    __tablename__ = "chat_messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    conversation_id = Column(String(36), ForeignKey("conversations.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    role = Column(String(50), nullable=False)  # "user", "assistant", "system"
    content = Column(Text, nullable=False)
    metadata_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    conversation = relationship("ConversationModel", back_populates="messages")

    @property
    def metadata_dict(self):
        return json.loads(self.metadata_json) if self.metadata_json else {}

    @metadata_dict.setter
    def metadata_dict(self, value):
        self.metadata_json = json.dumps(value) if value is not None else "{}"

    def to_dict(self):
        return {
            "id": self.id,
            "conversation_id": self.conversation_id,
            "user_id": self.user_id,
            "role": self.role,
            "content": self.content,
            "metadata": self.metadata_dict,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
