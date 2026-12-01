"""
SkinSense AI - Database Configuration & Session Management
Provides SQLAlchemy SQLite engine, session factory, and database initialization.
"""
import os
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

# Database path resolution: Default to local skinsense.db in backend root
BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "skinsense.db"
DEFAULT_DB_URL = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"

DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_DB_URL)
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

# Configure SQLite engine with foreign key enforcement and multi-thread support for FastAPI
connect_args = {}
if DATABASE_URL.startswith("sqlite"):
    connect_args["check_same_thread"] = False

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    echo=False,
)

# Enable foreign keys pragma for SQLite
if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """FastAPI dependency to provide a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initializes database schema, tables, and safe column migrations for existing SQLite DBs."""
    import db.models  # Ensure all models are registered with Base.metadata
    from sqlalchemy import text

    Base.metadata.create_all(bind=engine)

    # Safely add new cv_v2 columns to existing skin_analysis_records table if upgrading in-place
    if DATABASE_URL.startswith("sqlite"):
        new_cols = {
            "skin_type": "VARCHAR(64)",
            "skin_type_confidence": "FLOAT",
            "regional_signals_json": "TEXT",
            "features_json": "TEXT",
            "image_quality_json": "TEXT",
            "analysis_status": "VARCHAR(40) DEFAULT 'PARTIAL'",
            "analysis_method": "VARCHAR(40) DEFAULT 'CV_BASELINE'",
            "model_name": "VARCHAR(128)",
            "model_version": "VARCHAR(32) DEFAULT 'cv_v2'",
            "model_status": "VARCHAR(32) DEFAULT 'unavailable'",
            "skin_mask_valid": "BOOLEAN DEFAULT 1",
            "skin_coverage": "FLOAT DEFAULT 0.0",
            "gradcam_status": "VARCHAR(32) DEFAULT 'generated'",
            "fallback_code": "VARCHAR(48)",
            "fallback_reason": "TEXT",
            "feedback_json": "TEXT",
        }
        try:
            with engine.connect() as conn:
                res = conn.execute(text("PRAGMA table_info(skin_analysis_records)"))
                existing_cols = {row[1] for row in res.fetchall()}
                for col_name, col_type in new_cols.items():
                    if col_name not in existing_cols:
                        conn.execute(text(f"ALTER TABLE skin_analysis_records ADD COLUMN {col_name} {col_type}"))
                conn.commit()
        except Exception as e:
            print(f"[DB] Column migration notice: {e}")

    print(f"[DB] Database initialized successfully at: {DATABASE_URL}")
