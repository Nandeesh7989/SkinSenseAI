# SkinSense AI — Phases 1 Through 11 Complete

> **Intelligent Personalized Skincare Analysis & Recommendation Platform**  
> **Phase 1: User Onboarding & Clinical Profile Platform**  
> **Phase 2: Skin Image Upload & Image Preprocessing Pipeline**  
> **Phase 3: AI-Powered Skin Analysis (CNN Transfer Learning & Explainability)**  
> **Phase 4: Skin Concern Identification & Personalization Engine**  
> **Phase 5: Ingredient Intelligence & Compatibility Engine**  
> **Phase 6: Personalized Product Recommendation Engine**  
> **Phase 7: Personalized Skincare Routine Builder & Regimen Optimization**  
> **Phase 8: Routine Tracking, Daily Adherence & Longitudinal Skin Progress Monitoring**  
> **Phase 9: Advanced Skin Progress Analysis & AI Image Comparison**  
> **Phase 10: AI-Powered Routine Optimization & Adaptive Personalization**  
> **Phase 11: Personal Skin Digital Twin & Skin Intelligence Profile**

SkinSense AI is a production-grade dermatological health-tech application that establishes an evidence-based clinical onboarding baseline, high-resolution skin image acquisition (via device upload or live camera), browser- and server-side quality validation, OpenCV lighting/noise normalization preprocessing, partitioned storage, an AI skin analysis engine powered by CNN transfer learning (EfficientNet backbone) with Grad-CAM explainability, a transparent personalization intelligence layer synthesizing clinical profiles, vision outputs, skincare goals, tailored AM/PM routine regimens, and a full routine tracking, daily adherence and longitudinal skin progress monitoring engine without medical diagnostic claims.

---

## 🚀 Live End-to-End User Flow

```
Landing Page (/)
      ↓
Registration & Auth (/register & /login)
      ↓
Basic Personal Profile (/onboarding)
      ↓
Clinical Questionnaire (/questionnaire)
  • Step 1 — Skin Type (Normal, Dry, Oily, Combination, Sensitive)
  • Step 2 — Skin Concerns (Acne, Pigmentation, Dark spots, Redness, etc.)
  • Step 3 — Sensitivity (Low, Medium, High)
  • Step 4 — Current Routine (No routine, Basic, Advanced)
  • Step 5 — Preferences (Minimalist, Balanced, Comprehensive + Formulation filters)
      ↓
Profile Summary (/profile-summary)
      ↓
Clinical Dashboard (/dashboard)
      ↓
Skin Analysis Hub (/skin-analysis)
      ↓
Skin Image Upload (Device upload or Live Camera Capture)
      ↓
Image Quality Validation (Resolution, Brightness, Sharpness Laplacian, Exposure)
      ↓
Image Preview with Real-time Metadata & Score
      ↓
OpenCV Image Preprocessing Pipeline (Format check → Resize → CLAHE Lighting Normalization in LAB → Bilateral Filter → Pixel Normalization)
      ↓
Confirm & Secure Storage (skin-images/{user_id}/original & processed)
      ↓
AI Skin Analysis Page (/ai-analysis)
  • 3-Point Image Validation & Preprocessing Check
  • "Analyze My Skin" Realistic Stage Transitions
  • CNN Transfer Learning Model Inference (EfficientNet Backbone)
  • 7 Visual Skin Characteristics Scored:
      1. Acne-like appearance
      2. Pigmentation
      3. Dark spots
      4. Redness
      5. Dryness
      6. Oiliness
      7. Uneven texture
  • Confidence Classification & Dual Operational Modes ("AI Model Analysis" vs "Demo Analysis")
  • Grad-CAM Model Attention Visualization (Interactive Heatmap toggle)
      ↓
Personalized Skin Profile (/personalization)
  • 3-Tier Priority Classification (Primary, Secondary, Lower Signal)
  • Non-medical Skincare Goals
  • Categorical Active Ingredient Requirements
  • Multi-Active Conflict Alerts & Sensitivity Buffers
      ↓
Ingredient Intelligence & Compatibility (/recommendations/ingredients)
  • Active Ingredient Scoring & Scientific Rationale
  • Multi-Active Contraindication Matrix (Retinol + AHA/BHA conflicts, Vitamin C timing)
      ↓
Personalized Product Recommendations (/recommendations/products)
  • Master INR Product Knowledge Base (16+ formulations)
  • Multi-Factor Scoring Formula (Ingredient, Skin-Type, Concern, Sensitivity, Budget, Rating)
  • Why Recommended Explanations & Formulation Spotlights
      ↓
Personalized Routine Builder (/dashboard/routine)
  • AM / PM Regimen Synthesis with Application Order
  • Regimen Complexity Modes (Minimal 3-step, Balanced 4-step, Advanced 5-step)
  • Interactive Step Replacement & Conflict Recalculation
  • Live Today's Regimen Checkboxes ([Mark Complete] / [Completed ✓ at HH:MM])
      ↓
Skin Progress & Adherence Hub (/dashboard/progress)
  • Greeting & Daily Regimen Adherence (AM / PM / Total %)
  • Consecutive Day Adherence Streak Engine (≥80% completion rule)
  • 7-Day Weekly Breakdown & Monthly Calendar Grid
  • Lightweight Skin Feedback Check-in (Hydration, Oiliness, Feeling, Notes)
  • Longitudinal AI Analysis Comparison (Baseline vs Latest across 7 characteristics)
  • Progress Trends (7d, 30d, 90d, all ranges) & Correlation Charts
  • Frequently Missed Steps & Regimen Simplification Recommendation CTA
  • Gentle Reminders Settings (Morning & Evening Alerts)
      ↓
AI Routine Optimization Hub (/dashboard/optimization)
  • Optimization Opportunity Score (0–100) with factor impact breakdown
  • Data Sufficiency Evaluation (<7 low, 7–29 moderate, 30+ strong tracking days)
  • Adherence Analysis (AM vs PM disparity gap, skipped product detection)
  • Active Ingredient Conflict & Duplicate Active Pathway Detection
  • Budget Optimization Recommendations (Alternative product formulation suggestions)
  • Side-by-Side Comparison Confirmation Modal (What, Why, Based On, What Happens)
  • Non-Destructive Routine Versioning (V1 → V2 with parent_routine_id and audit history)
  • Instant Undo Action Workflow to safely revert to previous routine version
  • Learned User Non-Sensitive Preferences (Complexity, Texture, Budget)
      ↓
Personal Skin Digital Twin (/dashboard/skin-twin)
  • Unified Skin Intelligence Profile combining Phases 1–10 records
  • Strict Provenance Classifications (USER_REPORTED, AI_OBSERVED, SYSTEM_DERIVED, ROUTINE_DERIVED)
  • "Why does SkinSense think this?" Interactive Evidence Inspector Modal
  • Conflicting Dermatological Signals Detection (Dry skin vs high oiliness, low sensitivity vs irritation)
  • Data Freshness & Aging Evaluation (Fresh <30d, Aging 30–90d, Stale >90d)
  • Data Completeness Score (0–100%) with 8-part weighted category breakdown
  • Chronological Skin Journey Timeline (Onboarding, Scans, Routine versions, Feedback, Optimizations)
  • Versioned Snapshot History & Deterministic State Recalculation
```

---

## 🛠 Tech Stack

### Frontend
- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS (Clinical health-tech design system: Deep navy, Teal, Soft cyan, Mint, Lavender)
- **Icons**: Lucide React
- **Camera Capture**: WebRTC `navigator.mediaDevices.getUserMedia` with facial oval guide & device fallback
- **Browser Validation**: HTML5 Canvas pixel variance, luminance histograms, and Laplacian sharpness estimation
- **AI Visualizer**: Interactive Grad-CAM heatmap blending toggle, animated confidence meters, status indicators
- **Personalization UI**: Priority hierarchy cards, input correlation matrix, interactive AM/PM routine tabs, explainability cards

### Backend & Intelligence Engines
- **Framework**: Python 3.13 + FastAPI
- **Model Architecture**: Transfer learning service with **EfficientNet** backbone (configurable for MobileNet/ResNet)
- **Computer Vision**: OpenCV (`cv2`) & Pillow/NumPy
- **Personalization Engine**: `services/personalization_service.py` & `services/personalization_rules.py`
- **Scoring & Correlation**: Weighted algorithm ($0.50 \times \text{AI} + 0.30 \times \text{User} + 0.20 \times \text{Type}$)
- **Conflict Detection**: Automated sensitivity & dual-zone contradiction detection
- **Validation**: Pydantic V2 Schemas
- **Specification**: OpenAPI 3.0 / Swagger at `http://localhost:8000/docs`

### Database & Storage
- **Database Engine**: PostgreSQL / Supabase
- **Data Model**:
  - `users` (id, name, email, created_at, updated_at)
  - `user_profiles` (id, user_id, age_range, gender, skin_type, sensitivity, current_routine, preferences, created_at, updated_at)
  - `skin_concerns` (id, profile_id, concern, severity, notes, created_at)
  - `skin_images` (id, user_id, original_image_path, processed_image_path, file_name, file_type, file_size, width, height, quality_score, quality_breakdown, status, created_at, updated_at)
  - `skin_analysis` (id, user_id, image_id, scores, characteristic_details, strong_findings, summary, explainability, questionnaire_context, model_info, created_at, updated_at)
  - `personalized_profiles` (id, user_id, analysis_id, skin_type, sensitivity, primary_concerns, secondary_concerns, low_priority_concerns, all_evaluated_concerns, skin_goals, ingredient_categories, routine_structure, conflict_notices, explanation, future_recommendation_payload, version, created_at, updated_at)
- **Storage Hierarchy**:
  - `skin-images/{user_id}/original/`
  - `skin-images/{user_id}/processed/`
- **Security**: PostgreSQL Row-Level Security (RLS) policies and cascade constraints in `lib/supabase/schema.sql`.

---

## 🧠 Phase 4 Personalization Engine Architecture

```
User Profile & Questionnaire (Phase 1)
                  +
Preprocessed Skin Image (Phase 2)
                  +
CNN Visual Characteristics (Phase 3)
                  ↓
       [Data Normalization]
(Skin Types, Sensitivities, Concern Aliases)
                  ↓
    [Concern Correlation Engine]
(Compare User-Reported vs. AI-Detected Signals)
                  ↓
  [Transparent Scoring & Prioritization]
priority_score = (AI_signal * 0.5) + (user_concern * 0.3) + (skin_type_relevance * 0.2)
                  ↓
[Personalization Priority Tiers]
   • High Priority (>= 0.58)
   • Medium Priority (0.35 - 0.57)
   • Low Priority (< 0.35)
                  ↓
  [Skincare Goals Identification]
(Non-medical appearance-focused objectives)
                  ↓
[Ingredient Requirement Engine]
(Evidence-based compound classes, NO specific products)
                  ↓
[Personalized Routine Structure]
(AM / PM step-by-step sequencing)
                  ↓
[Conflict Detection & Safety Guardrails]
(High sensitivity cautions & combination dual-zone care)
                  ↓
  [Transparent "Why This Profile?" Synthesis]
                  ↓
[Personalized Skin Profile Dashboard (/personalization)]
                  ↓
[Phase 5 Recommendation Bridge Handshake Payload]
```

---

## 🎯 Prioritization Formula & Priority Tiers

### Transparent Scoring Formula
$$\text{Priority Score} = (\text{AI Signal} \times 0.50) + (\text{User Self-Reported} \times 0.30) + (\text{Skin Type Relevance} \times 0.20)$$

- **AI Signal ($w = 0.50$)**: Quantitative optical marker confidence from Phase 3 CNN.
- **User Concern ($w = 0.30$)**: $1.0$ if selected by user in questionnaire, $0.0$ otherwise. User concerns are never automatically dismissed.
- **Skin Type Relevance ($w = 0.20$)**: Biological correlation matrix (e.g., combination skin strongly predisposed to oiliness and pore congestion).

### Priority Tiers (Non-Medical)
- **HIGH PRIORITY ($\ge 0.58$)**: Primary target for daily treatment serum and routine focus.
- **MEDIUM PRIORITY ($0.35 - 0.57$)**: Secondary targets managed through gentle complementary actives or nocturnal application.
- **LOW PRIORITY ($< 0.35$)**: Resting signals maintained via foundational cleansing and broad-spectrum photoprotection.

---

## 🧪 Ingredient Requirement Mapping (Categories Only)

| Concern | Recommended Ingredient Category | Example Compound Classes | High Sensitivity Safe? |
|---|---|---|---|
| **Pigmentation** | Tone-Evening & Brightening Botanical Extracts | Licorice root (Glabridin), Ascorbyl Glucoside, Azelaic acid derivatives | ✅ Yes |
| **Dark Spots** | Localized Spot Clarifying Categories | Tranexamic acid derivatives, Niacinamide (2-5%), Bakuchiol | ✅ Yes |
| **Oiliness** | Oil-Balancing & Sebum Regulating Ingredients | Zinc PCA, Green Tea polyphenols, Natural silica micro-absorbers | ✅ Yes |
| **Dryness** | Hydrating Humectants & Barrier Lipids | Multi-molecular Hyaluronic Acid, Squalane, Panthenol, Ceramides | ✅ Yes |
| **Uneven Texture** | Gentle Surface Refining & Texture Support | Polyhydroxy Acids (PHA), Enzymatic smoothers, LHA | ✅ Yes |
| **Redness** | Calming Botanical Extracts & Soothing Ceramides | Centella Asiatica (Cica), Colloidal Oat, Ceramide NP/AP/EOP | ✅ Yes |
| **Acne-like** | Gentle Clarity-Promoting & Blemish Actives | Encapsulated Salicylic Acid (BHA 0.5-1%), Tea tree hydrosol | ⚠️ Caution (Buffer) |

---

## 📅 Personalized AM / PM Routine Structure

- **Morning (AM Sequence)**:
  1. **Gentle Cleanser**: Sulfate-free, non-stripping pH-balanced wash.
  2. **Targeted Treatment**: Lightweight tone-evening or oil-balancing antioxidant fluid.
  3. **Barrier Moisturizer**: Weightless hydra-gel or lipid emulsion.
  4. **Broad-Spectrum Sunscreen (SPF 30-50+)**: Photoprotective barrier shield.
- **Evening (PM Sequence)**:
  1. **Purifying / Gentle Night Wash**: Dissolves environmental particulates and daytime sebum.
  2. **Targeted Treatment**: Nocturnal tone recovery essence or mild texture-refining liquid.
  3. **Restorative Night Moisturizer**: Comforting lipid seal preventing nocturnal trans-epidermal water loss.

---

## ⚠️ Clinical Ethics & Safety Guardrails

- **Non-Diagnostic Policy**: Does not diagnose diseases, predict clinical pathology, or replace professional dermatologists.
- **Non-Medical Terminology**: Phrases like *"improve appearance of"*, *"support"*, *"maintain"*, *"personalization priority"* are strictly enforced.
- **No Specific Product Prescription**: Phase 4 isolates ingredient categories; specific commercial product matching is deferred to Phase 5.
- **No Prescription Drugs**: Prohibits prescribing or recommending prescription-only compounds (e.g. oral isotretinoin, topical tretinoin).

---

## 💻 Running the Application

### 1. Frontend (Next.js)
```bash
cd skinsense-ai
npm run dev
```
Open **`http://localhost:3000`** in your browser:
- Clinical Dashboard: [http://localhost:3000/dashboard](http://localhost:3000/dashboard)
- AI Skin Analysis: [http://localhost:3000/ai-analysis](http://localhost:3000/ai-analysis)
- Personalized Skin Profile: [http://localhost:3000/personalization](http://localhost:3000/personalization)
- Phase 5 Recommendations Bridge: [http://localhost:3000/recommendations](http://localhost:3000/recommendations)

### 2. Backend (FastAPI)
```bash
cd skinsense-ai/backend
uvicorn main:app --reload --port 8000
```
Open **`http://localhost:8000/docs`** for interactive Swagger documentation.

### 3. Run Test Suites
```bash
# Phase 2 Image Preprocessing & Storage Tests
python backend/test_integration.py

# Phase 3 AI Skin Analysis & Explainability Tests
python backend/test_phase3.py

# Phase 4 Personalization Engine & Profile Tests
python backend/test_phase4.py

# Phase 5 Ingredient Intelligence & Compatibility Tests
python backend/test_phase5.py

# Phase 6 Personalized Product Recommendation Engine Tests
python backend/test_phase6.py

# Phase 7 Personalized Routine Builder & Regimen Optimization Tests
python backend/test_phase7.py

# Phase 8 Routine Tracking, Daily Adherence & Progress Tests
python backend/test_phase8.py

# Phase 10 AI-Powered Routine Optimization & Adaptive Personalization Tests
python backend/test_phase10.py

# Phase 11 Personal Skin Digital Twin & Skin Intelligence Profile Tests
python backend/test_phase11.py
```

---

## 🔮 Roadmap & Architecture Pipeline

| Phase | Milestone | Status |
|---|---|---|
| **Phase 1** | User Onboarding & Clinical Profile Platform | ✅ **Complete & Tested** |
| **Phase 2** | Skin Image Upload & OpenCV Preprocessing Pipeline | ✅ **Complete & Tested** |
| **Phase 3** | AI-Powered Skin Analysis & Grad-CAM Explainability | ✅ **Complete & Tested** |
| **Phase 4** | Skin Concern Identification & Personalization Engine | ✅ **Complete & Tested** |
| **Phase 5** | Ingredient Intelligence & Compatibility Engine | ✅ **Complete & Tested** |
| **Phase 6** | Personalized Product Recommendation Engine | ✅ **Complete & Tested** |
| **Phase 7** | Personalized Routine Builder & Regimen Optimization | ✅ **Complete & Tested** |
| **Phase 8** | Routine Tracking, Daily Adherence & Skin Progress Monitoring | ✅ **Complete & Tested** |
| **Phase 9** | Longitudinal Skin Progress Tracking & Image Comparison | ✅ **Complete & Tested** |
| **Phase 10** | AI-Powered Routine Optimization & Adaptive Personalization | ✅ **Complete & Tested** |
| **Phase 11** | Skin Digital Twin & Skin Intelligence Profile | ✅ **Complete & Tested** |
| **Phase 12** | AI Skincare Assistant & Grounded Conversational Intelligence | ✅ **Complete & Tested** |

---

## 🤖 Phase 12 — AI Skincare Assistant Architecture

The **SkinSense AI Assistant** is a personalized, context-aware, explainable conversational intelligence engine grounded directly in data from Phases 1–11 (Skin Digital Twin, AI image analysis, personalized product formulations, active routines, daily adherence, and preference signals).

### Core Features
- **Strict Grounding & Zero Hallucination**: Assistant synthesizes natural-language responses exclusively from deterministic internal tool outputs. If records are absent, it clarifies data limitations rather than inventing scores, products, or attributes.
- **Clinical Safety & Medical Redirection**: Automatic safety classification filters detect questions regarding medical skin conditions (e.g., rosacea, eczema, melanoma, cystic acne, fungal infections), prescription drugs, and acute emergencies (e.g., swelling, intense burning), routing users to safe dermatological and urgent care disclaimers.
- **Human-in-the-Loop Routine Modifications**: The assistant **never** updates a user's skincare routine silently. Routine modification or simplification requests generate a pending `ProposedRoutineChange` card requiring explicit user confirmation before instantiating a new routine version ($V_{n+1}$).
- **Deterministic Assistant Tool Registry**:
  - `tool_get_skin_profile`: Baseline skin type, sensitivity, questionnaire priorities.
  - `tool_get_current_skin_twin`: Full Skin Digital Twin state with completeness score.
  - `tool_get_skin_analysis`: Latest AI visual analysis scores with explainable metrics.
  - `tool_get_current_routine`: Active AM/PM steps and product compositions.
  - `tool_get_routine_history`: Routine version audit trail ($V_1 \dots V_n$).
  - `tool_get_adherence_summary`: 7-day adherence rate, active streak, and completion metrics.
  - `tool_get_progress_summary`: Longitudinal skin visual progress signals over time.
  - `tool_get_optimization_history`: Audit trail of adaptive personalization actions.
  - `tool_get_ingredient_exposure`: Unique active ingredients present in current regimen.
  - `tool_find_product_alternatives`: Compatible alternative formulations matching skin constraints.
  - `tool_propose_routine_change`: Proposal creation guardrail for human confirmation.
- **REST Endpoints**:
  - `POST /api/v1/assistant/chat`: Conversational message intake and grounded synthesis.
  - `GET /api/v1/assistant/conversations`: Multi-turn conversation list for user.
  - `GET /api/v1/assistant/conversations/{id}`: Conversation details and metadata.
  - `GET /api/v1/assistant/conversations/{id}/messages`: Full message history thread.
  - `POST /api/v1/assistant/confirm-action`: Explicit confirmation/cancellation of routine proposals.
  - `DELETE /api/v1/assistant/conversations/{id}`: Conversation deletion.
  - `POST /api/v1/assistant/preview`: Health check and phase readiness handshake.
- **Frontend Experience**:
  - `/dashboard/assistant`: Interactive chat experience with quick starters, markdown formatting, tool invocation pills, grounded sources badges, routine proposal cards with one-click confirmation, and medical redirection banners.

