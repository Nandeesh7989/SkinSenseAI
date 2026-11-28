#!/usr/bin/env python3
"""
SkinSense AI - Database Setup & Seeding CLI
Run this script to initialize the SQLite database schema and seed development test users,
clinical ingredients, and verified products.

Usage:
    python seed_db.py
"""
import sys
import os
from pathlib import Path

# Add backend directory to sys.path
backend_path = Path(__file__).resolve().parent / "backend"
sys.path.insert(0, str(backend_path))

from db.seed import run_seed

if __name__ == "__main__":
    print("==================================================")
    print("SkinSense AI - SQLite Database Initialization & Seeding")
    print("==================================================")
    run_seed()
    print("==================================================")
    print("Setup complete! You can now start the FastAPI server.")
    print("==================================================")
