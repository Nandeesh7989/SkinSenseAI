-- ==============================================================================
-- SkinSense AI - Database Schema for Supabase / PostgreSQL (Phase 1)
-- ==============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. USERS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Index on email for rapid lookup
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);

-- ------------------------------------------------------------------------------
-- 2. USER_PROFILES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    age_range VARCHAR(50) NOT NULL,
    gender VARCHAR(50),
    skin_type VARCHAR(50) NOT NULL,
    sensitivity VARCHAR(50) NOT NULL,
    current_routine VARCHAR(50) NOT NULL,
    preferences JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_user_profile UNIQUE (user_id)
);

-- Index on user_id foreign key
CREATE INDEX IF NOT EXISTS idx_user_profiles_user_id ON public.user_profiles(user_id);

-- ------------------------------------------------------------------------------
-- 3. SKIN_CONCERNS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_concerns (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    concern VARCHAR(100) NOT NULL,
    severity VARCHAR(50) DEFAULT 'moderate',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Index on profile_id foreign key
CREATE INDEX IF NOT EXISTS idx_skin_concerns_profile_id ON public.skin_concerns(profile_id);

-- ------------------------------------------------------------------------------
-- 4. SKIN_IMAGES TABLE (Phase 2 - Skin Image Upload & Preprocessing)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_images (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    original_image_path TEXT NOT NULL,
    processed_image_path TEXT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(50) NOT NULL,
    file_size BIGINT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    quality_score INTEGER NOT NULL,
    quality_breakdown JSONB DEFAULT '{}'::jsonb NOT NULL,
    status VARCHAR(50) DEFAULT 'ready_for_analysis' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Index on user_id foreign key
CREATE INDEX IF NOT EXISTS idx_skin_images_user_id ON public.skin_images(user_id);
CREATE INDEX IF NOT EXISTS idx_skin_images_created_at ON public.skin_images(created_at DESC);

-- ------------------------------------------------------------------------------
-- 5. SKIN_ANALYSIS TABLE (Phase 3 - AI-Powered Skin Analysis)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_analysis (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    image_id UUID NOT NULL REFERENCES public.skin_images(id) ON DELETE CASCADE,
    model_name VARCHAR(100) NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    status VARCHAR(50) DEFAULT 'completed' NOT NULL,
    is_demo_mode BOOLEAN DEFAULT TRUE NOT NULL,
    acne_like_score NUMERIC(5, 4) NOT NULL,
    pigmentation_score NUMERIC(5, 4) NOT NULL,
    dark_spots_score NUMERIC(5, 4) NOT NULL,
    redness_score NUMERIC(5, 4) NOT NULL,
    dryness_score NUMERIC(5, 4) NOT NULL,
    oiliness_score NUMERIC(5, 4) NOT NULL,
    uneven_texture_score NUMERIC(5, 4) NOT NULL,
    feature_summary TEXT,
    explainability_data JSONB DEFAULT '{}'::jsonb NOT NULL,
    questionnaire_context JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_skin_analysis_user_id ON public.skin_analysis(user_id);
CREATE INDEX IF NOT EXISTS idx_skin_analysis_image_id ON public.skin_analysis(image_id);
CREATE INDEX IF NOT EXISTS idx_skin_analysis_created_at ON public.skin_analysis(created_at DESC);

-- ------------------------------------------------------------------------------
-- 6. ROW-LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_concerns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_analysis ENABLE ROW LEVEL SECURITY;

-- Allow users to read and update only their own profile records
CREATE POLICY "Users can read own record" ON public.users
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own record" ON public.users
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can read own profile" ON public.user_profiles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON public.user_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" ON public.user_profiles
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can read own skin concerns" ON public.skin_concerns
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.user_profiles
            WHERE user_profiles.id = skin_concerns.profile_id
            AND user_profiles.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert own skin concerns" ON public.skin_concerns
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.user_profiles
            WHERE user_profiles.id = skin_concerns.profile_id
            AND user_profiles.user_id = auth.uid()
        )
    );

-- Skin Images RLS Policies (Phase 2 Secure Storage)
CREATE POLICY "Users can read own skin images" ON public.skin_images
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own skin images" ON public.skin_images
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own skin images" ON public.skin_images
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own skin images" ON public.skin_images
    FOR DELETE USING (auth.uid() = user_id);

-- Skin Analysis RLS Policies (Phase 3 AI Analysis)
CREATE POLICY "Users can read own skin analysis" ON public.skin_analysis
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own skin analysis" ON public.skin_analysis
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own skin analysis" ON public.skin_analysis
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own skin analysis" ON public.skin_analysis
    FOR DELETE USING (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 7. AUTOMATIC UPDATED_AT TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = TIMEZONE('utc'::text, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_profiles_updated_at
    BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_skin_images_updated_at
    BEFORE UPDATE ON public.skin_images
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_skin_analysis_updated_at
    BEFORE UPDATE ON public.skin_analysis
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 8. PERSONALIZED_PROFILES TABLE (Phase 4 - Personalization Engine)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.personalized_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    analysis_id UUID REFERENCES public.skin_analysis(id) ON DELETE SET NULL,
    skin_type VARCHAR(50) NOT NULL,
    sensitivity VARCHAR(50) NOT NULL,
    primary_concerns JSONB DEFAULT '[]'::jsonb NOT NULL,
    secondary_concerns JSONB DEFAULT '[]'::jsonb NOT NULL,
    low_priority_concerns JSONB DEFAULT '[]'::jsonb NOT NULL,
    all_evaluated_concerns JSONB DEFAULT '[]'::jsonb NOT NULL,
    skin_goals JSONB DEFAULT '[]'::jsonb NOT NULL,
    ingredient_categories JSONB DEFAULT '[]'::jsonb NOT NULL,
    routine_structure JSONB DEFAULT '{}'::jsonb NOT NULL,
    conflict_notices JSONB DEFAULT '[]'::jsonb NOT NULL,
    explanation JSONB DEFAULT '{}'::jsonb NOT NULL,
    future_recommendation_payload JSONB DEFAULT '{}'::jsonb NOT NULL,
    version VARCHAR(50) DEFAULT '1.0' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_personalized_profiles_user_id ON public.personalized_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_personalized_profiles_analysis_id ON public.personalized_profiles(analysis_id);
CREATE INDEX IF NOT EXISTS idx_personalized_profiles_created_at ON public.personalized_profiles(created_at DESC);

-- Personalized Profiles RLS Policies
ALTER TABLE public.personalized_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own personalized profiles" ON public.personalized_profiles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own personalized profiles" ON public.personalized_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own personalized profiles" ON public.personalized_profiles
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own personalized profiles" ON public.personalized_profiles
    FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER update_personalized_profiles_updated_at
    BEFORE UPDATE ON public.personalized_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 9. INGREDIENTS TABLE (Phase 5 - Ingredient Knowledge Base)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ingredients (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    inci_name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    benefits JSONB DEFAULT '[]'::jsonb NOT NULL,
    concerns JSONB DEFAULT '[]'::jsonb NOT NULL,
    skin_types JSONB DEFAULT '[]'::jsonb NOT NULL,
    sensitivity_level VARCHAR(50) DEFAULT 'low' NOT NULL,
    routine_position JSONB DEFAULT '["AM", "PM"]'::jsonb NOT NULL,
    usage_notes TEXT,
    conflicts JSONB DEFAULT '[]'::jsonb NOT NULL,
    compatibility_tags JSONB DEFAULT '[]'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ingredients_category ON public.ingredients(category);
CREATE INDEX IF NOT EXISTS idx_ingredients_name ON public.ingredients(name);

-- ------------------------------------------------------------------------------
-- 10. INGREDIENT_MATCHES TABLE (Phase 5 - Matching Sessions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ingredient_matches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    personalization_id UUID REFERENCES public.personalized_profiles(id) ON DELETE SET NULL,
    skin_type VARCHAR(50) NOT NULL,
    sensitivity VARCHAR(50) NOT NULL,
    top_matches JSONB DEFAULT '[]'::jsonb NOT NULL,
    other_compatible JSONB DEFAULT '[]'::jsonb NOT NULL,
    use_with_caution JSONB DEFAULT '[]'::jsonb NOT NULL,
    low_compatibility JSONB DEFAULT '[]'::jsonb NOT NULL,
    conflicts JSONB DEFAULT '[]'::jsonb NOT NULL,
    future_product_payload JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ingredient_matches_user_id ON public.ingredient_matches(user_id);
CREATE INDEX IF NOT EXISTS idx_ingredient_matches_personalization_id ON public.ingredient_matches(personalization_id);
CREATE INDEX IF NOT EXISTS idx_ingredient_matches_created_at ON public.ingredient_matches(created_at DESC);

-- RLS Policies for Ingredients and Matches
ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredient_matches ENABLE ROW LEVEL SECURITY;

-- Ingredients catalog is readable by all authenticated users
CREATE POLICY "Ingredients catalog readable by authenticated users" ON public.ingredients
    FOR SELECT USING (true);

-- Ingredient matches restricted to user
CREATE POLICY "Users can read own ingredient matches" ON public.ingredient_matches
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own ingredient matches" ON public.ingredient_matches
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own ingredient matches" ON public.ingredient_matches
    FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER update_ingredients_updated_at
    BEFORE UPDATE ON public.ingredients
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ingredient_matches_updated_at
    BEFORE UPDATE ON public.ingredient_matches
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 11. PRODUCTS TABLE (Phase 6 - Master Skincare Product Catalog)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    brand VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    routine_step VARCHAR(50) NOT NULL,
    routine_time JSONB DEFAULT '["AM", "PM"]'::jsonb NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT,
    product_url TEXT,
    price NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'INR' NOT NULL,
    rating NUMERIC(3, 2) DEFAULT 4.0 NOT NULL,
    review_count INTEGER DEFAULT 0 NOT NULL,
    availability VARCHAR(50) DEFAULT 'In Stock' NOT NULL,
    skin_types JSONB DEFAULT '[]'::jsonb NOT NULL,
    concerns JSONB DEFAULT '[]'::jsonb NOT NULL,
    ingredients JSONB DEFAULT '[]'::jsonb NOT NULL,
    ingredient_ids JSONB DEFAULT '[]'::jsonb NOT NULL,
    ingredient_categories JSONB DEFAULT '[]'::jsonb NOT NULL,
    sensitivity_level VARCHAR(50) DEFAULT 'low' NOT NULL,
    fragrance_free BOOLEAN DEFAULT FALSE NOT NULL,
    non_comedogenic BOOLEAN DEFAULT TRUE NOT NULL,
    cruelty_free BOOLEAN DEFAULT FALSE NOT NULL,
    product_tags JSONB DEFAULT '[]'::jsonb NOT NULL,
    source VARCHAR(100) DEFAULT 'Verified Skincare Database' NOT NULL,
    data_source_type VARCHAR(50) DEFAULT 'verified' NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand);
CREATE INDEX IF NOT EXISTS idx_products_rating ON public.products(rating DESC);
CREATE INDEX IF NOT EXISTS idx_products_price ON public.products(price ASC);

-- ------------------------------------------------------------------------------
-- 12. PRODUCT_RECOMMENDATIONS TABLE (Phase 6 - Recommendation Sessions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_recommendations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    personalization_id UUID REFERENCES public.personalized_profiles(id) ON DELETE SET NULL,
    ingredient_match_id UUID REFERENCES public.ingredient_matches(id) ON DELETE SET NULL,
    skin_type VARCHAR(50) NOT NULL,
    sensitivity VARCHAR(50) NOT NULL,
    top_recommendations JSONB DEFAULT '[]'::jsonb NOT NULL,
    grouped_by_category JSONB DEFAULT '{}'::jsonb NOT NULL,
    routine_core_picks JSONB DEFAULT '{}'::jsonb NOT NULL,
    future_routine_payload JSONB DEFAULT '{}'::jsonb NOT NULL,
    scoring_weights JSONB DEFAULT '{}'::jsonb NOT NULL,
    total_products_evaluated INTEGER NOT NULL,
    total_products_matched INTEGER NOT NULL,
    disclaimer TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_product_recommendations_user_id ON public.product_recommendations(user_id);
CREATE INDEX IF NOT EXISTS idx_product_recommendations_created_at ON public.product_recommendations(created_at DESC);

-- ------------------------------------------------------------------------------
-- 13. PRODUCT_RECOMMENDATION_ITEMS TABLE (Phase 6 - Item Level Matches)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_recommendation_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    recommendation_id UUID NOT NULL REFERENCES public.product_recommendations(id) ON DELETE CASCADE,
    product_id VARCHAR(100) NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    match_score INTEGER NOT NULL,
    match_tier VARCHAR(50) NOT NULL,
    factor_scores JSONB DEFAULT '{}'::jsonb NOT NULL,
    explanation JSONB DEFAULT '{}'::jsonb NOT NULL,
    key_actives_matched JSONB DEFAULT '[]'::jsonb NOT NULL,
    caution_actives JSONB DEFAULT '[]'::jsonb NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rec_items_recommendation_id ON public.product_recommendation_items(recommendation_id);
CREATE INDEX IF NOT EXISTS idx_rec_items_product_id ON public.product_recommendation_items(product_id);
CREATE INDEX IF NOT EXISTS idx_rec_items_match_score ON public.product_recommendation_items(match_score DESC);

-- ------------------------------------------------------------------------------
-- 14. PRODUCT_FEEDBACK TABLE (Phase 6 - User Feedback on Products)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    product_id VARCHAR(100) NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    feedback_type VARCHAR(50) NOT NULL, -- 'helpful', 'not_relevant', 'not_interested', etc.
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_product_feedback_user_id ON public.product_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_product_feedback_product_id ON public.product_feedback(product_id);

-- ------------------------------------------------------------------------------
-- 15. SAVED_PRODUCTS TABLE (Phase 6 - User Bookmarks)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_products (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    product_id VARCHAR(100) NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_user_saved_product UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_products_user_id ON public.saved_products(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_products_product_id ON public.saved_products(product_id);

-- Enable RLS
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_recommendation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_products ENABLE ROW LEVEL SECURITY;

-- Products catalog is readable by all authenticated users
CREATE POLICY "Products catalog readable by authenticated users" ON public.products
    FOR SELECT USING (true);

-- Product recommendations policies
CREATE POLICY "Users can read own recommendations" ON public.product_recommendations
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own recommendations" ON public.product_recommendations
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Saved products policies
CREATE POLICY "Users can read own saved products" ON public.saved_products
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own saved products" ON public.saved_products
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own saved products" ON public.saved_products
    FOR DELETE USING (auth.uid() = user_id);

-- Product feedback policies
CREATE POLICY "Users can insert product feedback" ON public.product_feedback
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Triggers for updated_at
CREATE TRIGGER update_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_product_recommendations_updated_at
    BEFORE UPDATE ON public.product_recommendations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 16. USER_ROUTINES TABLE (Phase 7 - Personalized AM/PM Routines)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_routines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    routine_name VARCHAR(255) NOT NULL,
    routine_type VARCHAR(50) DEFAULT 'balanced' NOT NULL, -- 'minimal', 'balanced', 'advanced'
    routine_score INTEGER NOT NULL,
    skin_type VARCHAR(50) NOT NULL,
    sensitivity VARCHAR(50) NOT NULL,
    primary_goals JSONB DEFAULT '[]'::jsonb NOT NULL,
    estimated_cost NUMERIC(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'active' NOT NULL,
    completed_today BOOLEAN DEFAULT FALSE NOT NULL,
    last_used_at TIMESTAMP WITH TIME ZONE,
    disclaimer TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_routines_user_id ON public.user_routines(user_id);
CREATE INDEX IF NOT EXISTS idx_user_routines_status ON public.user_routines(status);
CREATE INDEX IF NOT EXISTS idx_user_routines_created_at ON public.user_routines(created_at DESC);

-- ------------------------------------------------------------------------------
-- 17. ROUTINE_STEPS TABLE (Phase 7 - Step-by-Step Regimen Orders)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_steps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    routine_id UUID NOT NULL REFERENCES public.user_routines(id) ON DELETE CASCADE,
    product_id VARCHAR(100) NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    routine_period VARCHAR(10) NOT NULL, -- 'AM' or 'PM'
    step_order INTEGER NOT NULL,
    category VARCHAR(50) NOT NULL,
    timing_order VARCHAR(100) NOT NULL,
    time_estimate VARCHAR(100) NOT NULL,
    reason TEXT NOT NULL,
    match_score INTEGER NOT NULL,
    is_user_modified BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_routine_steps_routine_id ON public.routine_steps(routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_steps_period ON public.routine_steps(routine_period, step_order);

-- ------------------------------------------------------------------------------
-- 18. ROUTINE_WARNINGS TABLE (Phase 7 - Conflict & Interaction Advisories)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_warnings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    routine_id UUID NOT NULL REFERENCES public.user_routines(id) ON DELETE CASCADE,
    warning_type VARCHAR(100) NOT NULL, -- 'multiple_exfoliants', 'active_retinoid_overlap', 'high_sensitivity_risk'
    severity VARCHAR(50) NOT NULL, -- 'moderate', 'caution', 'info'
    routine_period VARCHAR(10),
    involved_products JSONB DEFAULT '[]'::jsonb NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    suggested_adjustment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_routine_warnings_routine_id ON public.routine_warnings(routine_id);

-- ------------------------------------------------------------------------------
-- 19. ROUTINE_FEEDBACK TABLE (Phase 7 - User Routine Feedback)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    routine_id UUID NOT NULL REFERENCES public.user_routines(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    feedback_type VARCHAR(100) NOT NULL, -- 'looks_good', 'too_many_products', 'too_expensive', 'too_many_actives', 'not_matching_goals'
    feedback_text TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_routine_feedback_routine_id ON public.routine_feedback(routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_feedback_user_id ON public.routine_feedback(user_id);

-- Enable RLS
ALTER TABLE public.user_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_warnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_feedback ENABLE ROW LEVEL SECURITY;

-- Routine RLS policies
CREATE POLICY "Users can read own routines" ON public.user_routines
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own routines" ON public.user_routines
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own routines" ON public.user_routines
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own routines" ON public.user_routines
    FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert routine feedback" ON public.routine_feedback
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Triggers for updated_at
CREATE TRIGGER update_user_routines_updated_at
    BEFORE UPDATE ON public.user_routines
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 20. ROUTINE_STEP_LOGS TABLE (Phase 8 - Daily Adherence Tracking)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_step_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    routine_id UUID NOT NULL REFERENCES public.user_routines(id) ON DELETE CASCADE,
    routine_step_id VARCHAR(100) NOT NULL,
    date DATE NOT NULL,
    completed BOOLEAN DEFAULT TRUE NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_user_routine_step_date UNIQUE (user_id, routine_step_id, date)
);

CREATE INDEX IF NOT EXISTS idx_step_logs_user_date ON public.routine_step_logs(user_id, date);
CREATE INDEX IF NOT EXISTS idx_step_logs_routine_id ON public.routine_step_logs(routine_id);
CREATE INDEX IF NOT EXISTS idx_step_logs_completed ON public.routine_step_logs(completed);

-- ------------------------------------------------------------------------------
-- 21. SKIN_PROGRESS_FEEDBACK TABLE (Phase 8 - Lightweight Daily Skin Check-In)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_progress_feedback (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    hydration_level VARCHAR(50) NOT NULL, -- 'low', 'normal', 'good'
    oiliness_level VARCHAR(50) NOT NULL, -- 'low', 'normal', 'high'
    overall_feeling VARCHAR(50) NOT NULL, -- 'better', 'same', 'different'
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_user_skin_feedback_date UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_skin_feedback_user_date ON public.skin_progress_feedback(user_id, date DESC);

-- Enable RLS
ALTER TABLE public.routine_step_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_progress_feedback ENABLE ROW LEVEL SECURITY;

-- Step logs RLS policies
CREATE POLICY "Users can read own step logs" ON public.routine_step_logs
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own step logs" ON public.routine_step_logs
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own step logs" ON public.routine_step_logs
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own step logs" ON public.routine_step_logs
    FOR DELETE USING (auth.uid() = user_id);

-- Skin feedback RLS policies
CREATE POLICY "Users can read own skin feedback" ON public.skin_progress_feedback
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own skin feedback" ON public.skin_progress_feedback
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own skin feedback" ON public.skin_progress_feedback
    FOR UPDATE USING (auth.uid() = user_id);

-- Triggers for updated_at
CREATE TRIGGER update_routine_step_logs_updated_at
    BEFORE UPDATE ON public.routine_step_logs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_skin_progress_feedback_updated_at
    BEFORE UPDATE ON public.skin_progress_feedback
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 22. ANALYSIS_SIGNALS TABLE (Phase 9 - Longitudinal Skin Concern Signals)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.analysis_signals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    analysis_id UUID NOT NULL REFERENCES public.skin_analysis(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    concern VARCHAR(50) NOT NULL, -- 'acne_like', 'pigmentation', 'dark_spots', 'redness', 'dryness', 'oiliness', 'uneven_texture'
    signal_score NUMERIC(5,4) NOT NULL CHECK (signal_score >= 0.0 AND signal_score <= 1.0),
    confidence NUMERIC(5,4) NOT NULL DEFAULT 0.85 CHECK (confidence >= 0.0 AND confidence <= 1.0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_analysis_concern UNIQUE (analysis_id, concern)
);

CREATE INDEX IF NOT EXISTS idx_signals_user_concern ON public.analysis_signals(user_id, concern, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_signals_analysis_id ON public.analysis_signals(analysis_id);

-- 23. ANALYSIS_SESSIONS_METADATA TABLE (Phase 9 - Session Identity & Annotations)
CREATE TABLE IF NOT EXISTS public.analysis_sessions_metadata (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    analysis_id UUID NOT NULL REFERENCES public.skin_analysis(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_number INTEGER NOT NULL,
    analysis_type VARCHAR(50) NOT NULL DEFAULT 'follow_up', -- 'initial', 'follow_up', 'manual_reanalysis'
    notes TEXT,
    tags TEXT[] DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_session_analysis UNIQUE (analysis_id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_number ON public.analysis_sessions_metadata(user_id, session_number);

-- Enable RLS
ALTER TABLE public.analysis_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_sessions_metadata ENABLE ROW LEVEL SECURITY;

-- Analysis signals RLS policies
CREATE POLICY "Users can read own analysis signals" ON public.analysis_signals
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own analysis signals" ON public.analysis_signals
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Sessions metadata RLS policies
CREATE POLICY "Users can read own analysis sessions metadata" ON public.analysis_sessions_metadata
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own analysis sessions metadata" ON public.analysis_sessions_metadata
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own analysis sessions metadata" ON public.analysis_sessions_metadata
    FOR UPDATE USING (auth.uid() = user_id);

-- Triggers for updated_at
CREATE TRIGGER update_analysis_sessions_metadata_updated_at
    BEFORE UPDATE ON public.analysis_sessions_metadata
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------------------------
-- 24. ROUTINE_OPTIMIZATION_SUGGESTIONS TABLE (Phase 10 - Adaptive Personalization)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_optimization_suggestions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    routine_id UUID NOT NULL,
    suggestion_type VARCHAR(50) NOT NULL, -- 'SIMPLIFY_ROUTINE', 'REPLACE_PRODUCT', 'REMOVE_DUPLICATE', 'REVIEW_CONFLICT', 'BUDGET_OPTIMIZATION', 'ADHERENCE_OPTIMIZATION', 'ROUTINE_BALANCING', 'PRODUCT_PREFERENCE', 'CONTINUE_CURRENT_ROUTINE', 'MONITOR_PROGRESS'
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'medium', -- 'high', 'medium', 'low'
    confidence VARCHAR(20) NOT NULL DEFAULT 'medium', -- 'high', 'medium', 'low'
    optimization_score INTEGER NOT NULL DEFAULT 50,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'viewed', 'applied', 'dismissed', 'expired'
    what TEXT NOT NULL,
    why TEXT NOT NULL,
    based_on TEXT NOT NULL,
    what_changes TEXT NOT NULL,
    what_happens_if_applied TEXT NOT NULL,
    reason_data JSONB DEFAULT '{}'::jsonb,
    suggested_changes JSONB DEFAULT '{}'::jsonb,
    current_routine_summary JSONB DEFAULT '{}'::jsonb,
    proposed_routine_summary JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_opt_sugg_user_status ON public.routine_optimization_suggestions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_opt_sugg_routine_id ON public.routine_optimization_suggestions(routine_id);

-- ------------------------------------------------------------------------------
-- 25. ROUTINE_OPTIMIZATION_ACTIONS TABLE (Phase 10 - Apply / Dismiss / Undo Log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.routine_optimization_actions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    suggestion_id UUID NOT NULL REFERENCES public.routine_optimization_suggestions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL, -- 'applied', 'dismissed', 'undone'
    old_routine_id VARCHAR(100),
    new_routine_id VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_opt_actions_user ON public.routine_optimization_actions(user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 26. USER_PREFERENCE_SIGNALS TABLE (Phase 10 - Learned Non-Sensitive Preferences)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_preference_signals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    preference_type VARCHAR(100) NOT NULL, -- 'texture', 'fragrance_preference', 'budget_preference', 'routine_complexity', 'formula_format'
    preference_value VARCHAR(255) NOT NULL,
    confidence VARCHAR(20) NOT NULL DEFAULT 'medium', -- 'high', 'medium', 'low'
    source VARCHAR(100) NOT NULL DEFAULT 'repeated_feedback', -- 'repeated_feedback', 'routine_choice', 'questionnaire'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT unique_user_pref_type UNIQUE (user_id, preference_type)
);

CREATE INDEX IF NOT EXISTS idx_user_pref_user ON public.user_preference_signals(user_id);

-- Enable RLS
ALTER TABLE public.routine_optimization_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_optimization_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preference_signals ENABLE ROW LEVEL SECURITY;

-- Suggestions RLS policies
CREATE POLICY "Users can read own optimization suggestions" ON public.routine_optimization_suggestions
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own optimization suggestions" ON public.routine_optimization_suggestions
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own optimization suggestions" ON public.routine_optimization_suggestions
    FOR UPDATE USING (auth.uid() = user_id);

-- Actions RLS policies
CREATE POLICY "Users can read own optimization actions" ON public.routine_optimization_actions
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own optimization actions" ON public.routine_optimization_actions
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Preferences RLS policies
CREATE POLICY "Users can read own preference signals" ON public.user_preference_signals
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own preference signals" ON public.user_preference_signals
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own preference signals" ON public.user_preference_signals
    FOR UPDATE USING (auth.uid() = user_id);

-- Triggers for updated_at
CREATE TRIGGER update_routine_optimization_suggestions_updated_at
    BEFORE UPDATE ON public.routine_optimization_suggestions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preference_signals_updated_at
    BEFORE UPDATE ON public.user_preference_signals
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ==============================================================================
-- PHASE 11: PERSONAL SKIN DIGITAL TWIN / SKIN INTELLIGENCE PROFILE
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 27. SKIN_DIGITAL_TWIN TABLE (Current Skin Intelligence State)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_digital_twin (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
    current_state JSONB NOT NULL DEFAULT '{}'::jsonb,
    data_completeness_score NUMERIC(5,2) NOT NULL DEFAULT 0.0,
    overall_confidence VARCHAR(20) NOT NULL DEFAULT 'low', -- 'high', 'medium', 'low'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skin_twin_user ON public.skin_digital_twin(user_id);

-- ------------------------------------------------------------------------------
-- 28. SKIN_TWIN_SNAPSHOTS TABLE (Historical Versioned Snapshots)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_twin_snapshots (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    twin_id UUID NOT NULL REFERENCES public.skin_digital_twin(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    snapshot_type VARCHAR(50) NOT NULL, -- 'INITIAL', 'ANALYSIS_UPDATE', 'ROUTINE_UPDATE', 'FEEDBACK_UPDATE', 'OPTIMIZATION_UPDATE', 'MANUAL_REFRESH'
    state_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    trigger_source VARCHAR(100) NOT NULL DEFAULT 'user_action',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_twin_snapshots_user ON public.skin_twin_snapshots(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_twin_snapshots_twin ON public.skin_twin_snapshots(twin_id);

-- ------------------------------------------------------------------------------
-- 29. SKIN_TWIN_EVIDENCE TABLE (Attribute Provenance & Explainability)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_twin_evidence (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    twin_id UUID NOT NULL REFERENCES public.skin_digital_twin(id) ON DELETE CASCADE,
    attribute_name VARCHAR(100) NOT NULL,
    attribute_value TEXT NOT NULL,
    source_type VARCHAR(50) NOT NULL, -- 'USER_REPORTED', 'AI_OBSERVED', 'SYSTEM_DERIVED', 'ROUTINE_DERIVED', 'PRODUCT_DERIVED', 'PROGRESS_DERIVED', 'OPTIMIZATION_DERIVED'
    source_id VARCHAR(100) NOT NULL,
    confidence VARCHAR(20) NOT NULL DEFAULT 'medium', -- 'high', 'medium', 'low'
    evidence_description TEXT NOT NULL,
    observed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_twin_evidence_user_attr ON public.skin_twin_evidence(user_id, attribute_name);
CREATE INDEX IF NOT EXISTS idx_twin_evidence_twin ON public.skin_twin_evidence(twin_id);

-- ------------------------------------------------------------------------------
-- 30. SKIN_TWIN_EVENTS TABLE (Skin Journey Timeline)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.skin_twin_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL, -- 'PROFILE_CREATED', 'QUESTIONNAIRE_UPDATED', 'SKIN_ANALYSIS_COMPLETED', 'ROUTINE_CREATED', 'ROUTINE_UPDATED', 'PRODUCT_ADDED', 'PRODUCT_REPLACED', 'FEEDBACK_SUBMITTED', 'PROGRESS_ANALYSIS_COMPLETED', 'OPTIMIZATION_APPLIED', 'OPTIMIZATION_DISMISSED', 'SKIN_TWIN_REFRESHED'
    source_id VARCHAR(100),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_twin_events_user ON public.skin_twin_events(user_id, created_at DESC);

-- Enable RLS for Phase 11 tables
ALTER TABLE public.skin_digital_twin ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_twin_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_twin_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skin_twin_events ENABLE ROW LEVEL SECURITY;

-- Skin Digital Twin RLS policies
CREATE POLICY "Users can read own skin digital twin" ON public.skin_digital_twin
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own skin digital twin" ON public.skin_digital_twin
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own skin digital twin" ON public.skin_digital_twin
    FOR UPDATE USING (auth.uid() = user_id);

-- Snapshots RLS policies
CREATE POLICY "Users can read own twin snapshots" ON public.skin_twin_snapshots
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own twin snapshots" ON public.skin_twin_snapshots
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Evidence RLS policies
CREATE POLICY "Users can read own twin evidence" ON public.skin_twin_evidence
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own twin evidence" ON public.skin_twin_evidence
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Events RLS policies
CREATE POLICY "Users can read own twin events" ON public.skin_twin_events
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own twin events" ON public.skin_twin_events
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Trigger for skin_digital_twin updated_at
CREATE TRIGGER update_skin_digital_twin_updated_at
    BEFORE UPDATE ON public.skin_digital_twin
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ==============================================================================
-- PHASE 12: AI SKINCARE ASSISTANT
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 31. ASSISTANT_CONVERSATIONS TABLE (User Chat Sessions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assistant_conversations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL DEFAULT 'New Conversation',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assistant_conv_user ON public.assistant_conversations(user_id, updated_at DESC);

-- ------------------------------------------------------------------------------
-- 32. ASSISTANT_MESSAGES TABLE (Multi-Turn Chat History)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assistant_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    conversation_id UUID NOT NULL REFERENCES public.assistant_conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL, -- 'user', 'assistant', 'system', 'tool'
    content TEXT NOT NULL,
    intent VARCHAR(100),
    tool_calls JSONB DEFAULT '[]'::jsonb,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assistant_msg_conv ON public.assistant_messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_assistant_msg_user ON public.assistant_messages(user_id);

-- ------------------------------------------------------------------------------
-- 33. ASSISTANT_TOOL_CALLS TABLE (Audit Log for Tool Executions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.assistant_tool_calls (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    message_id UUID NOT NULL REFERENCES public.assistant_messages(id) ON DELETE CASCADE,
    tool_name VARCHAR(100) NOT NULL,
    arguments JSONB DEFAULT '{}'::jsonb,
    result_status VARCHAR(50) NOT NULL DEFAULT 'success', -- 'success', 'insufficient_data', 'error', 'redirect'
    execution_time_ms INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assistant_tools_msg ON public.assistant_tool_calls(message_id);

-- Enable RLS for Phase 12 tables
ALTER TABLE public.assistant_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_tool_calls ENABLE ROW LEVEL SECURITY;

-- Conversations RLS policies
CREATE POLICY "Users can read own conversations" ON public.assistant_conversations
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own conversations" ON public.assistant_conversations
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own conversations" ON public.assistant_conversations
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own conversations" ON public.assistant_conversations
    FOR DELETE USING (auth.uid() = user_id);

-- Messages RLS policies
CREATE POLICY "Users can read own messages" ON public.assistant_messages
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own messages" ON public.assistant_messages
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Tool calls RLS policies (via message ownership)
CREATE POLICY "Users can read own tool calls" ON public.assistant_tool_calls
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.assistant_messages
            WHERE public.assistant_messages.id = public.assistant_tool_calls.message_id
            AND public.assistant_messages.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert own tool calls" ON public.assistant_tool_calls
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.assistant_messages
            WHERE public.assistant_messages.id = public.assistant_tool_calls.message_id
            AND public.assistant_messages.user_id = auth.uid()
        )
    );

-- Trigger for assistant_conversations updated_at
CREATE TRIGGER update_assistant_conversations_updated_at
    BEFORE UPDATE ON public.assistant_conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
