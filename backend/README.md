# SkinSense AI - FastAPI Backend Service

This Python FastAPI backend provides the RESTful API endpoints for the SkinSense AI platform.

## Setup Instructions

1. Create a virtual environment:
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

3. Run the development server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```

4. Interactive Swagger documentation will be available at:
   `http://localhost:8000/docs`

## Phase 1 Endpoints:
- `GET  /api/v1/health` - Service health & future phase readiness check
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/profiles` - Store completed user profile & skincare concerns
- `GET  /api/v1/profiles/{id}` - Fetch user profile & concerns
