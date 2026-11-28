"""
SkinSense AI - Database Seeding Script
Initializes SQLite database with default test users, ingredients, and products.
"""
from datetime import datetime
import json
import os
from pathlib import Path
from sqlalchemy.orm import Session

from db.database import engine, SessionLocal, init_db
from db.models import (
    UserModel,
    UserProfileModel,
    IngredientModel,
    ProductModel,
    SkincareRoutineModel,
)
from db.auth import hash_password

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def seed_users(db: Session):
    """Seeds test users with secure bcrypt hashed passwords."""
    test_users = [
        {
            "id": "usr_elena_vance_2026",
            "name": "Dr. Elena Vance",
            "email": "elena.vance@skinsense.ai",
            "password": "SkinSense@2026Safe",
            "profile": {
                "skin_type": "combination",
                "sensitivity": "medium",
                "current_routine": "balanced",
                "age_range": "25_34",
                "gender": "female",
                "concerns": ["acne_like", "oiliness", "pigmentation"],
                "preferences": {
                    "routineStyle": "balanced",
                    "fragranceFree": True,
                    "crueltyFree": True,
                    "budget": "moderate",
                    "primaryGoal": "brightening",
                },
            },
        },
        {
            "id": "usr_test_default_2026",
            "name": "Test User",
            "email": "test@skinsense.ai",
            "password": "Password123!",
            "profile": {
                "skin_type": "normal",
                "sensitivity": "low",
                "current_routine": "minimalist",
                "age_range": "18_24",
                "gender": "prefer_not_to_say",
                "concerns": ["dryness"],
                "preferences": {
                    "routineStyle": "minimalist",
                    "fragranceFree": True,
                    "crueltyFree": False,
                    "budget": "budget",
                    "primaryGoal": "hydration",
                },
            },
        },
    ]

    for u in test_users:
        existing = db.query(UserModel).filter(UserModel.email == u["email"].lower()).first()
        if not existing:
            hashed = hash_password(u["password"])
            user_obj = UserModel(
                id=u["id"],
                name=u["name"],
                email=u["email"].lower(),
                password_hash=hashed,
                role="user",
                is_active=True,
                created_at=datetime.utcnow(),
            )
            db.add(user_obj)
            db.flush()

            # Add associated user profile
            prof = u["profile"]
            profile_obj = UserProfileModel(
                user_id=user_obj.id,
                skin_type=prof["skin_type"],
                sensitivity=prof["sensitivity"],
                current_routine=prof.get("current_routine"),
                age_range=prof.get("age_range"),
                gender=prof.get("gender"),
                preferences=prof.get("preferences", {}),
                concerns=prof.get("concerns", []),
                created_at=datetime.utcnow(),
            )
            db.add(profile_obj)
            print(f"[Seed] Created test user: {u['email']}")
        else:
            print(f"[Seed] User already exists: {u['email']}")

    db.commit()


def seed_ingredients(db: Session):
    """Loads master ingredients from ingredient_knowledge.json into SQLite."""
    ing_file = DATA_DIR / "ingredient_knowledge.json"
    if not ing_file.exists():
        print(f"[Seed] Warning: {ing_file} not found. Skipping ingredients.")
        return

    try:
        with open(ing_file, "r", encoding="utf-8") as f:
            ingredients_data = json.load(f)

        count = 0
        for item in ingredients_data:
            ing_id = item.get("id") or f"ing_{item['name'].lower().replace(' ', '_')}"
            existing = db.query(IngredientModel).filter(IngredientModel.id == ing_id).first()
            if not existing:
                ing_obj = IngredientModel(
                    id=ing_id,
                    name=item.get("name", "Unknown"),
                    category=item.get("category", "General"),
                    description=item.get("description", ""),
                    safety_rating=float(item.get("safety_rating", 1.0)),
                    benefits=item.get("benefits", []),
                    contraindications=item.get("conflicts", []),
                    created_at=datetime.utcnow(),
                )
                db.add(ing_obj)
                count += 1

        db.commit()
        print(f"[Seed] Seeded {count} ingredients into SQLite.")
    except Exception as e:
        db.rollback()
        print(f"[Seed] Error seeding ingredients: {e}")


def seed_products(db: Session):
    """Loads master products from products.json into SQLite."""
    prod_file = DATA_DIR / "products.json"
    if not prod_file.exists():
        print(f"[Seed] Warning: {prod_file} not found. Skipping products.")
        return

    try:
        with open(prod_file, "r", encoding="utf-8") as f:
            products_data = json.load(f)

        count = 0
        for item in products_data:
            prod_id = item.get("id") or f"prod_{item['name'].lower().replace(' ', '_')}"
            existing = db.query(ProductModel).filter(ProductModel.id == prod_id).first()
            if not existing:
                prod_obj = ProductModel(
                    id=prod_id,
                    name=item.get("name", "Unnamed Product"),
                    brand=item.get("brand", "Generic"),
                    category=item.get("category", "Skincare"),
                    description=item.get("description", ""),
                    price=float(item.get("price", 0.0)) if item.get("price") is not None else None,
                    rating=float(item.get("rating", 4.5)),
                    image_url=item.get("image_url", ""),
                    key_ingredients=item.get("ingredients", []),
                    skin_types=item.get("skin_types", []),
                    concerns=item.get("concerns", []),
                    created_at=datetime.utcnow(),
                )
                db.add(prod_obj)
                count += 1

        db.commit()
        print(f"[Seed] Seeded {count} products into SQLite.")
    except Exception as e:
        db.rollback()
        print(f"[Seed] Error seeding products: {e}")


def run_seed():
    """Main function to initialize schema and seed database."""
    init_db()
    db = SessionLocal()
    try:
        seed_users(db)
        seed_ingredients(db)
        seed_products(db)
        print("[Seed] Database seeding completed successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
