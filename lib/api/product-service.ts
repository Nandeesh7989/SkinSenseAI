import {
  Product,
  RecommendedProduct,
  ProductRecommendationSession,
  ProductComparisonResponse,
  SavedProductItem,
  ProductFilterOptions,
} from "@/types/product";
import { getAuthToken } from "@/lib/auth/auth-service";
import { getLocalAnalysisRecords } from "@/lib/api/analysis-service";
import { getLatestPersonalizedProfile } from "@/lib/api/personalization-service";
import { getLatestIngredientMatch } from "@/lib/api/ingredient-service";
import { getUserProfile } from "@/lib/api/profile-service";

const STORAGE_KEY_RECOMMENDATIONS = "skinsense_product_recommendations";
const STORAGE_KEY_LATEST_REC = "skinsense_latest_product_recommendation";
const STORAGE_KEY_SAVED_PRODUCTS = "skinsense_saved_products";

function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");
  }
  if (process.env.NEXT_PUBLIC_BACKEND_API_URL) {
    const base = process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "");
    return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
  }
  if (typeof window !== "undefined") {
    const origin = window.location.origin;
    if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
      return `${origin}/api/v1`;
    }
  }
  return "http://localhost:8000/api/v1";
}

function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}

// Fallback catalog of products for offline or immediate client evaluation
export const FALLBACK_PRODUCTS: Product[] = [
  {
    id: "prod_minimalist_niacinamide_10",
    name: "Niacinamide 10% + Zinc PCA 1% Clarifying Serum",
    brand: "Minimalist",
    category: "Serum",
    routine_step: "serum",
    routine_time: ["AM", "PM"],
    description: "Nourishing, daily serum packed with pure Vitamin B3 (Niacinamide) and antibacterial Zinc PCA to balance surface oiliness and improve visual tone uniformity.",
    image_url: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/niacinamide-10-zinc",
    price: 599.0,
    currency: "INR",
    rating: 4.6,
    review_count: 2840,
    availability: "In Stock",
    skin_types: ["combination", "oily", "normal", "dry", "sensitive"],
    concerns: ["oiliness", "pigmentation", "dark_spots", "uneven_texture", "acne_like"],
    ingredients: ["Niacinamide", "Zinc PCA", "Hyaluronic Acid", "Aloe Barbadensis Leaf Juice", "Glycerin"],
    ingredient_ids: ["ing_niacinamide", "ing_zinc_pca", "ing_hyaluronic_acid", "ing_glycerin"],
    ingredient_categories: ["Tone + Oil Balance", "Oil Control", "Hydration / Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["bestseller", "sebum_control", "tone_evening", "barrier_friendly"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_alpha_arbutin_2",
    name: "Alpha Arbutin 2% + Hyaluronic Acid Brightening Serum",
    brand: "Minimalist",
    category: "Serum",
    routine_step: "serum",
    routine_time: ["AM", "PM"],
    description: "Anti-pigmentation serum with high-purity Alpha Arbutin and active Hyaluronic Acid to fade dark spots and diminish sun damage marks.",
    image_url: "https://images.unsplash.com/photo-1608248597359-00989d5f57ef?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/alpha-arbutin-2",
    price: 549.0,
    currency: "INR",
    rating: 4.5,
    review_count: 1920,
    availability: "In Stock",
    skin_types: ["combination", "dry", "normal", "oily", "sensitive"],
    concerns: ["pigmentation", "dark_spots", "uneven_texture"],
    ingredients: ["Alpha Arbutin", "Hyaluronic Acid", "Glycerin", "Dimethyl Isosorbide"],
    ingredient_ids: ["ing_alpha_arbutin", "ing_hyaluronic_acid", "ing_glycerin"],
    ingredient_categories: ["Brightening / Tone", "Hydration / Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["spot_corrector", "brightening", "melanin_support"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_cerave_hydrating_cleanser",
    name: "Hydrating Gentle Facial Cleanser",
    brand: "CeraVe",
    category: "Cleanser",
    routine_step: "cleanser",
    routine_time: ["AM", "PM"],
    description: "Non-foaming lotion wash formulated with three essential ceramides and hyaluronic acid to gently cleanse dirt while reinforcing barrier moisture.",
    image_url: "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=80",
    product_url: "https://www.cerave.com/skincare/cleansers/hydrating-facial-cleanser",
    price: 449.0,
    currency: "INR",
    rating: 4.7,
    review_count: 4210,
    availability: "In Stock",
    skin_types: ["combination", "dry", "sensitive", "normal"],
    concerns: ["dryness", "redness", "sensitivity"],
    ingredients: ["Ceramides (NP, AP, EOP)", "Hyaluronic Acid", "Glycerin", "Phytosphingosine", "Cholesterol"],
    ingredient_ids: ["ing_ceramides", "ing_hyaluronic_acid", "ing_glycerin"],
    ingredient_categories: ["Hydration / Barrier", "Soothing & Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: false,
    product_tags: ["gentle", "barrier_repair", "dermatologist_recommended"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_salicylic_cleanser",
    name: "Salicylic Acid 2% LHA Foaming Cleanser",
    brand: "Minimalist",
    category: "Cleanser",
    routine_step: "cleanser",
    routine_time: ["AM", "PM"],
    description: "Daily non-drying exfoliating cleanser with 2% Salicylic Acid and LHA that penetrates oil-clogged pores to clarify excess sebum and impurities.",
    image_url: "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/salicylic-acid-lha-2-cleanser",
    price: 399.0,
    currency: "INR",
    rating: 4.6,
    review_count: 2150,
    availability: "In Stock",
    skin_types: ["combination", "oily", "acne-prone"],
    concerns: ["acne_like", "oiliness", "uneven_texture"],
    ingredients: ["Salicylic Acid (BHA)", "Capryloyl Salicylic Acid (LHA)", "Zinc PCA", "Panthenol", "Glycerin"],
    ingredient_ids: ["ing_salicylic_acid", "ing_zinc_pca", "ing_panthenol", "ing_glycerin"],
    ingredient_categories: ["Exfoliation / Pores", "Oil Control", "Soothing & Barrier"],
    sensitivity_level: "medium",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["pore_clearing", "anti_acne", "oil_balancing"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_ceramide_moisturizer",
    name: "Ceramides 0.3% + Bisabolol Barrier Repair Moisturizer",
    brand: "Minimalist",
    category: "Moisturizer",
    routine_step: "moisturizer",
    routine_time: ["AM", "PM"],
    description: "Rich everyday cream packed with 0.3% pure Ceramides complex, soothing German Bisabolol, and Asiaticoside to accelerate skin barrier restoration.",
    image_url: "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/ceramides-0-3-bisabolol",
    price: 599.0,
    currency: "INR",
    rating: 4.6,
    review_count: 1480,
    availability: "In Stock",
    skin_types: ["dry", "combination", "sensitive", "normal"],
    concerns: ["dryness", "redness", "sensitivity", "uneven_texture"],
    ingredients: ["Ceramides (EOP, NP, AP)", "Bisabolol", "Centella Asiatica Extract", "Squalane", "Glycerin"],
    ingredient_ids: ["ing_ceramides", "ing_centella_asiatica", "ing_panthenol", "ing_glycerin"],
    ingredient_categories: ["Hydration / Barrier", "Soothing & Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["barrier_repair", "calming", "skin_comfort"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_neutrogena_hydro_boost",
    name: "Hydro Boost Water Gel Moisturizer",
    brand: "Neutrogena",
    category: "Moisturizer",
    routine_step: "moisturizer",
    routine_time: ["AM", "PM"],
    description: "Weightless, fast-absorbing oil-free gel cream infused with purified hyaluronic acid that floods skin with instant hydration.",
    image_url: "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=80",
    product_url: "https://www.neutrogena.in/face-care/face-moisturizer/hydro-boost-water-gel",
    price: 850.0,
    currency: "INR",
    rating: 4.5,
    review_count: 5200,
    availability: "In Stock",
    skin_types: ["oily", "combination", "normal"],
    concerns: ["dryness", "oiliness", "uneven_texture"],
    ingredients: ["Hyaluronic Acid", "Glycerin", "Dimethicone", "Trehalose", "Sodium Hyaluronate"],
    ingredient_ids: ["ing_hyaluronic_acid", "ing_glycerin"],
    ingredient_categories: ["Hydration / Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: false,
    product_tags: ["lightweight", "oil_free", "water_burst"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_sunscreen_spf50",
    name: "SPF 50 PA++++ Multi-Vitamin Light Fluid Sunscreen",
    brand: "Minimalist",
    category: "Sunscreen",
    routine_step: "sunscreen",
    routine_time: ["AM"],
    description: "Ultra-lightweight broad-spectrum sunscreen fluid formulated with 4 modern UV filters, Niacinamide, and Vitamin B5. Zero white cast.",
    image_url: "https://images.unsplash.com/photo-1556228852-6d35a585d566?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/multi-vitamin-spf-50",
    price: 399.0,
    currency: "INR",
    rating: 4.6,
    review_count: 3600,
    availability: "In Stock",
    skin_types: ["all", "combination", "oily", "normal", "sensitive"],
    concerns: ["pigmentation", "dark_spots", "redness"],
    ingredients: ["Tinosorb S", "Uvinul A Plus", "Niacinamide", "Panthenol", "Glycerin"],
    ingredient_ids: ["ing_niacinamide", "ing_panthenol", "ing_glycerin"],
    ingredient_categories: ["Photoprotection / UV", "Tone + Oil Balance"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["no_white_cast", "broad_spectrum", "daily_protection"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_reequil_matte_sunscreen",
    name: "Ultra Matte Dry Touch Sunscreen Gel SPF 50 PA++++",
    brand: "Re'equil",
    category: "Sunscreen",
    routine_step: "sunscreen",
    routine_time: ["AM"],
    description: "Premium velvet-finish, dry-touch gel sunscreen that regulates sebum and withstands humidity. Non-comedogenic and water-resistant.",
    image_url: "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=600&q=80",
    product_url: "https://www.reequil.com/products/ultra-matte-dry-touch-sunscreen-gel-spf-50-pa",
    price: 780.0,
    currency: "INR",
    rating: 4.7,
    review_count: 4890,
    availability: "In Stock",
    skin_types: ["oily", "combination", "normal"],
    concerns: ["oiliness", "pigmentation", "uneven_texture"],
    ingredients: ["Zinc Oxide", "Titanium Dioxide", "Tocopherol (Vit E)", "Dimethicone Crosspolymer"],
    ingredient_ids: ["ing_zinc_pca"],
    ingredient_categories: ["Photoprotection / UV", "Oil Control"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["matte_finish", "sweat_resistant", "no_shine"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_derma_co_cica_cleanser",
    name: "Cica Calming Gentle Blemish Cleanser",
    brand: "The Derma Co",
    category: "Cleanser",
    routine_step: "cleanser",
    routine_time: ["AM", "PM"],
    description: "Sulfate-free pH 5.5 foaming gel powered by Centella Asiatica and Salicylic Acid to clarify redness, wash away excess grease, and soothe irritation.",
    image_url: "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=80",
    product_url: "https://thedermaco.com/products/cica-smooth-foaming-face-wash",
    price: 349.0,
    currency: "INR",
    rating: 4.4,
    review_count: 1120,
    availability: "In Stock",
    skin_types: ["sensitive", "combination", "oily", "acne-prone"],
    concerns: ["redness", "sensitivity", "acne_like"],
    ingredients: ["Centella Asiatica Extract", "Salicylic Acid", "Glycerin", "Allantoin"],
    ingredient_ids: ["ing_centella_asiatica", "ing_salicylic_acid", "ing_glycerin"],
    ingredient_categories: ["Soothing & Barrier", "Exfoliation / Pores"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["calming", "blemish_support", "ph_balanced"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_suganda_centella_toner",
    name: "Centella Asiatica & Green Tea Calming Toner",
    brand: "Suganda",
    category: "Toner",
    routine_step: "toner",
    routine_time: ["AM", "PM"],
    description: "Soothing hydration mist formulated with pure Centella, Green Tea polyphenols, and Sodium PCA to calm reactive flushing and replenish moisture.",
    image_url: "https://images.unsplash.com/photo-1608248597359-00989d5f57ef?auto=format&fit=crop&w=600&q=80",
    product_url: "https://suganda.co/products/centella-green-tea-toner",
    price: 499.0,
    currency: "INR",
    rating: 4.6,
    review_count: 980,
    availability: "In Stock",
    skin_types: ["sensitive", "dry", "normal", "combination"],
    concerns: ["redness", "sensitivity", "dryness"],
    ingredients: ["Centella Asiatica", "Panthenol", "Allantoin", "Glycerin"],
    ingredient_ids: ["ing_centella_asiatica", "ing_panthenol", "ing_allantoin", "ing_glycerin"],
    ingredient_categories: ["Soothing & Barrier", "Hydration / Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["calming", "soothing", "cica", "hydrating"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_plum_green_tea_gel",
    name: "Green Tea Oil-Free Mattifying Moisturizer",
    brand: "Plum",
    category: "Moisturizer",
    routine_step: "moisturizer",
    routine_time: ["AM", "PM"],
    description: "Featherlight gel-emulsion with Green Tea and Niacinamide to hydrate oily and combination skin with a matte finish.",
    image_url: "https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=600&q=80",
    product_url: "https://plumgoodness.com/products/green-tea-oil-free-moisturizer",
    price: 470.0,
    currency: "INR",
    rating: 4.4,
    review_count: 1760,
    availability: "In Stock",
    skin_types: ["oily", "combination"],
    concerns: ["oiliness", "acne_like", "visible_pores"],
    ingredients: ["Camellia Sinensis (Green Tea)", "Niacinamide", "Glycerin"],
    ingredient_ids: ["ing_niacinamide", "ing_glycerin"],
    ingredient_categories: ["Oil Control", "Tone + Oil Balance"],
    sensitivity_level: "low",
    fragrance_free: false,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["oil_control", "matte_finish", "lightweight"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_derma_co_azelaic_10",
    name: "10% Azelaic Acid + Centella Soothing Treatment",
    brand: "The Derma Co",
    category: "Serum",
    routine_step: "serum",
    routine_time: ["AM", "PM"],
    description: "Gentle treatment combining 10% Azelaic Acid and Centella Asiatica to visibly calm flushing redness and fade post-blemish marks.",
    image_url: "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=600&q=80",
    product_url: "https://thedermaco.com/product/10-azelaic-acid-face-serum",
    price: 699.0,
    currency: "INR",
    rating: 4.4,
    review_count: 1420,
    availability: "In Stock",
    skin_types: ["sensitive", "combination", "normal", "oily"],
    concerns: ["redness", "acne_like", "dark_spots", "uneven_tone"],
    ingredients: ["Azelaic Acid", "Centella Asiatica Extract", "Niacinamide", "Allantoin"],
    ingredient_ids: ["ing_azelaic_acid", "ing_centella_asiatica", "ing_niacinamide", "ing_allantoin"],
    ingredient_categories: ["Tone + Redness & Clarity", "Soothing"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["calming", "soothing", "anti_redness", "cica", "rosacea_safe"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_tranexamic_3",
    name: "Tranexamic 3% + HPA Melanin Inhibitor Serum",
    brand: "Minimalist",
    category: "Serum",
    routine_step: "serum",
    routine_time: ["PM"],
    description: "Targeted hyperpigmentation treatment with 3% Tranexamic Acid and HPA to address stubborn dark spots and uneven skin tone.",
    image_url: "https://images.unsplash.com/photo-1608248597359-00989d5f57ef?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/tranexamic-3-hpa",
    price: 649.0,
    currency: "INR",
    rating: 4.5,
    review_count: 1670,
    availability: "In Stock",
    skin_types: ["combination", "normal", "dry", "oily"],
    concerns: ["pigmentation", "dark_spots", "uneven_tone"],
    ingredients: ["Tranexamic Acid", "Hydroxyphenoxy Propionic Acid", "Glycerin"],
    ingredient_ids: ["ing_tranexamic_acid", "ing_glycerin"],
    ingredient_categories: ["Tone-Evening", "Brightening / Tone"],
    sensitivity_level: "medium",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["brightening", "spot_corrector", "tone_evening"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_gluconolactone_toner",
    name: "PHA 3% + Bioplacenta Gentle Exfoliating Toner",
    brand: "Minimalist",
    category: "Toner",
    routine_step: "toner",
    routine_time: ["AM", "PM"],
    description: "Mild PHA (Gluconolactone) toner that smooths rough micro-texture and gently brightens dull skin without stinging.",
    image_url: "https://images.unsplash.com/photo-1512290900672-1f4864c20537?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/pha-3-bioplacenta",
    price: 499.0,
    currency: "INR",
    rating: 4.5,
    review_count: 1280,
    availability: "In Stock",
    skin_types: ["dry", "normal", "sensitive", "combination"],
    concerns: ["uneven_texture", "dullness", "pigmentation"],
    ingredients: ["Gluconolactone", "Niacinamide", "Panthenol", "Glycerin"],
    ingredient_ids: ["ing_gluconolactone", "ing_niacinamide", "ing_panthenol", "ing_glycerin"],
    ingredient_categories: ["Gentle Surface Smoothing", "Brightening / Tone"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["pha", "texture_refining", "brightening", "gentle"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
  {
    id: "prod_minimalist_squalane_oil",
    name: "100% Plant-Derived Squalane Barrier Oil",
    brand: "Minimalist",
    category: "Facial Oil",
    routine_step: "moisturizer",
    routine_time: ["PM"],
    description: "Pure plant-derived squalane emollient for dry, parched, and rough barriers to seal moisture overnight.",
    image_url: "https://images.unsplash.com/photo-1598440947619-2c35fc9aa908?auto=format&fit=crop&w=600&q=80",
    product_url: "https://beminimalist.co/products/squalane-100",
    price: 699.0,
    currency: "INR",
    rating: 4.7,
    review_count: 1390,
    availability: "In Stock",
    skin_types: ["dry", "sensitive", "normal"],
    concerns: ["dryness", "uneven_texture"],
    ingredients: ["Squalane (100% Plant-Derived)"],
    ingredient_ids: ["ing_squalane"],
    ingredient_categories: ["Hydration / Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["barrier_repair", "hydrating", "emollient", "rich_moisture"],
    source: "Verified Skincare Database",
    data_source_type: "verified",
  },
];

/**
 * Triggers Phase 6 Personalized Product Recommendations.
 * Calls backend API with fallback to deterministic local scoring.
 */
export async function generateProductRecommendations(
  personalizationId?: string,
  ingredientMatchId?: string,
  filters?: ProductFilterOptions,
  userId?: string
): Promise<ProductRecommendationSession> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/recommendations/generate`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        user_id: safeUserId,
        personalization_id: personalizationId || null,
        ingredient_match_id: ingredientMatchId || null,
        filters: filters || null,
      }),
    });

    if (res.ok) {
      const data: ProductRecommendationSession = await res.json();
      saveRecommendationLocally(data);
      return data;
    }
  } catch (err) {
    console.warn("Backend product recommendation call failed, using client fallback:", err);
  }

  // Fallback to local scoring
  return generateRecommendationsLocally(safeUserId, personalizationId, ingredientMatchId, filters);
}

/**
 * Retrieves the latest cached or stored recommendation session.
 */
export async function getLatestProductRecommendations(
  userId?: string
): Promise<ProductRecommendationSession | null> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  // Try backend first
  try {
    const res = await fetch(`${apiBase}/recommendations/user/${safeUserId}`, {
      headers: getAuthHeaders(),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.recommendations && data.recommendations.length > 0) {
        saveRecommendationLocally(data.recommendations[0]);
        return data.recommendations[0];
      }
    }
  } catch (err) {
    // ignore
  }

  // Check localStorage
  if (typeof window !== "undefined") {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LATEST_REC);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      // ignore
    }
  }

  // If no session exists, generate initial recommendation session
  return generateProductRecommendations(undefined, undefined, undefined, safeUserId);
}

/**
 * Compares 2 to 3 products side-by-side.
 */
export async function compareProductsApi(
  productIds: string[]
): Promise<ProductComparisonResponse> {
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/products/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product_ids: productIds }),
    });

    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Failed to call backend compare API:", err);
  }

  // Fallback local comparison
  const prods = FALLBACK_PRODUCTS.filter((p) => productIds.includes(p.id));
  const shared = prods.length > 1
    ? prods[0].ingredients.filter((ing) => prods.every((p) => p.ingredients.includes(ing)))
    : [];

  return {
    products: prods.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      price: p.price,
      currency: p.currency,
      rating: p.rating,
      review_count: p.review_count,
      skin_types: p.skin_types,
      concerns: p.concerns,
      ingredients: p.ingredients,
      fragrance_free: p.fragrance_free,
      cruelty_free: p.cruelty_free,
      non_comedogenic: p.non_comedogenic,
      routine_time: p.routine_time,
      image_url: p.image_url,
      data_source_type: p.data_source_type || "verified",
    })),
    shared_ingredients: shared,
    all_distinct_ingredients_count: new Set(prods.flatMap((p) => p.ingredients)).size,
    comparison_count: prods.length,
    disclaimer:
      "Product recommendations are curated for cosmetic skincare guidance and educational purposes only. SkinSense AI does not offer medical diagnoses or pharmaceutical prescriptions.",
  };
}

/**
 * Bookmarks/saves a product for a user.
 */
export async function saveProductToBookmarks(
  productId: string,
  userId?: string
): Promise<boolean> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    await fetch(`${apiBase}/products/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: safeUserId, product_id: productId }),
    });
  } catch (e) {
    // ignore
  }

  if (typeof window !== "undefined") {
    try {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY_SAVED_PRODUCTS) || "[]");
      if (!existing.includes(productId)) {
        existing.push(productId);
        localStorage.setItem(STORAGE_KEY_SAVED_PRODUCTS, JSON.stringify(existing));
      }
    } catch (e) {
      // ignore
    }
  }
  return true;
}

/**
 * Removes a saved product.
 */
export async function removeSavedProduct(
  productId: string,
  userId?: string
): Promise<boolean> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    await fetch(`${apiBase}/products/save/${safeUserId}/${productId}`, {
      method: "DELETE",
    });
  } catch (e) {
    // ignore
  }

  if (typeof window !== "undefined") {
    try {
      const existing: string[] = JSON.parse(
        localStorage.getItem(STORAGE_KEY_SAVED_PRODUCTS) || "[]"
      );
      const updated = existing.filter((id) => id !== productId);
      localStorage.setItem(STORAGE_KEY_SAVED_PRODUCTS, JSON.stringify(updated));
    } catch (e) {
      // ignore
    }
  }
  return true;
}

/**
 * Retrieves all saved product IDs for the user.
 */
export function getLocalSavedProductIds(): string[] {
  if (typeof window !== "undefined") {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_SAVED_PRODUCTS) || "[]");
    } catch (e) {
      return [];
    }
  }
  return [];
}

/**
 * Submits user feedback ("helpful", "not_relevant", etc.).
 */
export async function submitProductFeedback(
  productId: string,
  feedbackType: string,
  comment?: string,
  userId?: string
): Promise<boolean> {
  const safeUserId = userId || "demo_user";
  const apiBase = getApiBaseUrl();

  try {
    const res = await fetch(`${apiBase}/products/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: productId,
        user_id: safeUserId,
        feedback_type: feedbackType,
        comment: comment || null,
      }),
    });
    return res.ok;
  } catch (err) {
    return true;
  }
}

// -----------------------------------------------------------------------------
// LOCAL FALLBACK GENERATOR
// -----------------------------------------------------------------------------
function saveRecommendationLocally(data: ProductRecommendationSession): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_LATEST_REC, JSON.stringify(data));
      const history = JSON.parse(localStorage.getItem(STORAGE_KEY_RECOMMENDATIONS) || "[]");
      const updated = [data, ...history.filter((h: any) => h.id !== data.id)].slice(0, 5);
      localStorage.setItem(STORAGE_KEY_RECOMMENDATIONS, JSON.stringify(updated));
    } catch (e) {
      // ignore
    }
  }
}

function generateRecommendationsLocally(
  userId: string,
  personalizationId?: string,
  ingredientMatchId?: string,
  filters?: ProductFilterOptions
): ProductRecommendationSession {
  const profile = getLatestPersonalizedProfile();
  const ingredientMatch = getLatestIngredientMatch();
  const userProfile = getUserProfile();
  const analyses = getLocalAnalysisRecords().filter(
    (a) => a.userId === userId || userId === "demo_user"
  );
  const latestAnalysis = analyses[0] || null;

  const isImageBacked = Boolean(
    latestAnalysis &&
      latestAnalysis.analysisStatus !== "INVALID_IMAGE" &&
      latestAnalysis.analysisMethod !== "NONE"
  );

  const skinType = (
    latestAnalysis?.userFeedback?.adjusted_skin_type ||
    userProfile?.skinType ||
    latestAnalysis?.skinTypeResult?.key ||
    profile?.skin_type ||
    "combination"
  ).toLowerCase();

  const sensitivity = (
    latestAnalysis?.userFeedback?.adjusted_sensitivity ||
    userProfile?.sensitivity ||
    profile?.sensitivity ||
    "medium"
  ).toLowerCase();

  const aiScores: Record<string, number> = isImageBacked
    ? ((latestAnalysis?.scores || {}) as unknown as Record<string, number>)
    : {};

  // Build prioritized concern list directly from real image signals + questionnaire
  const activeConcerns = new Set<string>(userProfile?.concerns || []);
  for (const [k, v] of Object.entries(aiScores)) {
    if (v >= 0.42) activeConcerns.add(k);
  }

  const topActives = ingredientMatch?.top_matches?.map((m) => m.name.toLowerCase()) || [];
  const signalTagMap: Record<string, string[]> = {
    oiliness: ["oil_control", "sebum_control", "matte_finish", "lightweight", "oil_free", "pore_refining"],
    dryness: ["hydrating", "barrier_repair", "rich_cream", "emollient", "rich_moisture"],
    redness: ["calming", "soothing", "anti_redness", "cica", "rosacea_safe", "gentle"],
    pigmentation: ["brightening", "tone_evening", "spot_corrector", "tone_protection"],
    dark_spots: ["spot_corrector", "brightening", "tone_evening"],
    acne_like: ["bha", "pore_clearing", "blemish_support", "oil_control", "calming"],
    uneven_texture: ["texture_refining", "pha", "exfoliating", "pore_refining"],
  };

  const hardFiltersApplied: string[] = [];
  if (filters?.max_price) hardFiltersApplied.push(`Budget <= INR ${filters.max_price}`);
  if (filters?.fragrance_free || sensitivity === "high") hardFiltersApplied.push("Fragrance-free & low-irritation filter");
  if (filters?.cruelty_free) hardFiltersApplied.push("Cruelty-free filter");
  if (skinType === "oily" || skinType === "dry") hardFiltersApplied.push(`Compatibility check for ${skinType} skin`);
  if (!isImageBacked) hardFiltersApplied.push("Conservative fallback filter (no reliable visual analysis)");

  const eligible = FALLBACK_PRODUCTS.filter((prod) => {
    if (filters?.category && filters.category !== "all" && prod.category.toLowerCase() !== filters.category.toLowerCase()) {
      return false;
    }
    if (filters?.max_price && prod.price > filters.max_price) return false;
    if (filters?.fragrance_free && !prod.fragrance_free) return false;
    if (filters?.cruelty_free && !prod.cruelty_free) return false;
    if (filters?.non_comedogenic && !prod.non_comedogenic) return false;
    if (sensitivity === "high" && (prod.sensitivity_level === "high" || !prod.fragrance_free)) return false;
    if (!isImageBacked && prod.sensitivity_level === "high") return false;
    if (skinType === "oily" && prod.category === "Facial Oil" && !prod.skin_types.includes("oily")) return false;
    if (skinType === "dry" && prod.skin_types.includes("oily") && !prod.skin_types.includes("dry") && !prod.skin_types.includes("combination")) {
      return false;
    }
    return true;
  });

  const weights = isImageBacked
    ? {
        ingredient_match: 0.30,
        concern_match: 0.25,
        skin_type_match: 0.15,
        image_signal_match: 0.10,
        ingredient_compatibility: 0.10,
        preference_match: 0.05,
        product_quality: 0.05,
      }
    : {
        ingredient_match: 0.25,
        concern_match: 0.25,
        skin_type_match: 0.20,
        image_signal_match: 0.0,
        ingredient_compatibility: 0.15,
        preference_match: 0.10,
        product_quality: 0.05,
      };

  const scored: RecommendedProduct[] = eligible.map((prod) => {
    const overlap = prod.ingredients.filter((ing) =>
      topActives.some((act) => ing.toLowerCase().includes(act))
    );
    const ingScore = topActives.length > 0 ? 0.30 + Math.min(overlap.length * 0.28, 0.70) : 0.60;

    const matchedConcernList = prod.concerns.filter((c) => activeConcerns.has(c));
    const concernScore =
      activeConcerns.size > 0 ? 0.25 + Math.min(matchedConcernList.length / Math.min(activeConcerns.size, 3), 1) * 0.75 : 0.55;

    const stScore = prod.skin_types.includes(skinType)
      ? 1.0
      : prod.skin_types.includes("all")
      ? 0.85
      : skinType === "combination" && (prod.skin_types.includes("oily") || prod.skin_types.includes("dry"))
      ? 0.80
      : 0.30;

    // Image signal alignment
    let imageSignalScore = 0.5;
    const matchedSignals: string[] = [];
    if (isImageBacked) {
      let wHits = 0;
      let wTot = 0;
      for (const [sig, sval] of Object.entries(aiScores)) {
        if (sval < 0.34) continue;
        wTot += sval;
        const expectedTags = signalTagMap[sig] || [];
        const tagHits = prod.product_tags.filter((t) => expectedTags.includes(t)).length;
        const cHit = prod.concerns.includes(sig) ? 1 : 0;
        if (tagHits > 0 || cHit > 0) {
          wHits += sval * Math.min(1, 0.45 * cHit + 0.32 * tagHits);
          matchedSignals.push(sig);
        }
      }
      imageSignalScore = wTot > 0 ? Math.min(1, Math.max(0.15, (wHits / wTot) * 1.35)) : 0.6;
    }

    const compatScore =
      sensitivity === "high"
        ? prod.sensitivity_level === "low" && prod.fragrance_free
          ? 1.0
          : 0.65
        : prod.sensitivity_level === "low"
        ? 0.96
        : 0.82;

    const prefScore = filters?.max_price ? (prod.price <= filters.max_price ? 0.95 : 0.4) : 0.88;
    const qualScore = (prod.rating / 5.0) * 0.65 + (Math.min(Math.log10(Math.max(prod.review_count, 1)) / 4.0, 1) * 0.35);

    const total =
      ingScore * weights.ingredient_match +
      concernScore * weights.concern_match +
      stScore * weights.skin_type_match +
      imageSignalScore * weights.image_signal_match +
      compatScore * weights.ingredient_compatibility +
      prefScore * weights.preference_match +
      qualScore * weights.product_quality;

    const scorePct = Math.round(total * 100);
    const tier =
      scorePct >= 88
        ? "excellent"
        : scorePct >= 76
        ? "strong"
        : scorePct >= 64
        ? "good"
        : scorePct >= 50
        ? "moderate"
        : "low";
    const label =
      tier === "excellent"
        ? "Excellent Match"
        : tier === "strong"
        ? "Strong Match"
        : tier === "good"
        ? "Good Match"
        : tier === "moderate"
        ? "Moderate Match"
        : "Low Match";
    const color =
      tier === "excellent" ? "emerald" : tier === "strong" ? "teal" : tier === "good" ? "sky" : tier === "moderate" ? "amber" : "slate";

    const topSig = matchedSignals[0]?.replace(/_/g, " ");
    const summaryText =
      isImageBacked && topSig
        ? `Recommended because your visual analysis highlighted ${topSig} cues and this ${prod.category.toLowerCase()} matches your ${skinType} skin profile (${scorePct}% match).`
        : `Conservative preference-based match (${scorePct}%) aligned with your ${skinType} skin profile.`;

    return {
      ...prod,
      match_score: scorePct,
      match_percentage: scorePct,
      match_tier: tier,
      match_label: label,
      badge_color: color,
      factor_scores: {
        ingredient_match: Number(ingScore.toFixed(2)),
        concern_match: Number(concernScore.toFixed(2)),
        skin_type_match: Number(stScore.toFixed(2)),
        image_signal_match: Number(imageSignalScore.toFixed(2)),
        ingredient_compatibility: Number(compatScore.toFixed(2)),
        preference_match: Number(prefScore.toFixed(2)),
        product_quality: Number(qualScore.toFixed(2)),
      },
      explanation: {
        summary: summaryText,
        bullets: [
          isImageBacked && topSig
            ? `Targets your observed ${topSig} visual signal.`
            : "Selected conservatively from your questionnaire profile preferences.",
          `Contains ${(overlap.length ? overlap : prod.ingredients.slice(0, 2)).join(", ")} aligned with your goals.`,
          `Suited for ${skinType} skin.`,
        ],
        matching_actives: overlap.length ? overlap : prod.ingredients.slice(0, 2),
        matched_signals: matchedSignals,
        caution_note: null,
        patch_test_recommended: true,
      },
      key_actives_matched: overlap.length ? overlap : prod.ingredients.slice(0, 2),
      caution_actives: [],
    };
  });

  scored.sort((a, b) => b.match_score - a.match_score);

  const grouped = {
    cleansers: scored.filter((p) => p.category === "Cleanser"),
    serums: scored.filter((p) => p.category === "Serum"),
    moisturizers: scored.filter((p) => p.category === "Moisturizer"),
    sunscreens: scored.filter((p) => p.category === "Sunscreen"),
    toners: scored.filter((p) => p.category === "Toner"),
    oils: scored.filter((p) => p.category === "Facial Oil"),
  };

  const corePicks = {
    am_cleanser: grouped.cleansers[0] || null,
    am_serum: grouped.serums[0] || null,
    am_moisturizer: grouped.moisturizers[0] || null,
    am_sunscreen: grouped.sunscreens[0] || null,
    pm_cleanser: grouped.cleansers[1] || grouped.cleansers[0] || null,
    pm_treatment: grouped.serums[1] || grouped.serums[0] || null,
    pm_moisturizer: grouped.moisturizers[0] || null,
  };

  const recommendationMode = isImageBacked ? "image_personalized" : "general_preference_fallback";
  const fallbackNotice = isImageBacked
    ? null
    : "Personalized image-based recommendations are temporarily unavailable because reliable visual skin analysis has not been completed. Showing conservative formulations matched to your preferences.";

  const session: ProductRecommendationSession = {
    id: `rec_local_${Date.now()}`,
    recommendation_id: `rec_local_${Date.now()}`,
    user_id: userId,
    personalization_id: personalizationId || null,
    ingredient_match_id: ingredientMatchId || null,
    skin_type: skinType,
    sensitivity: sensitivity,
    recommendation_mode: recommendationMode,
    fallback_notice: fallbackNotice,
    traceability: {
      recommendation_mode: recommendationMode,
      is_image_backed: isImageBacked,
      fallback_notice: fallbackNotice,
      detected_visual_signals: Object.entries(aiScores)
        .filter(([, v]) => v >= 0.34)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([signal, score]) => ({ signal, score })),
      detected_skin_type: skinType,
      prioritized_concerns: Array.from(activeConcerns),
      hard_filters_applied: hardFiltersApplied,
      filtered_out_count: FALLBACK_PRODUCTS.length - eligible.length,
    },
    top_recommendations: scored.slice(0, 6),
    grouped_by_category: grouped,
    all_products_ranked: scored,
    routine_core_picks: corePicks,
    future_routine_payload: {
      user_id: userId,
      skin_type: skinType,
      sensitivity: sensitivity,
      selected_products: {
        am_cleanser: {
          product_id: corePicks.am_cleanser?.id || "",
          name: corePicks.am_cleanser?.name || "",
          brand: corePicks.am_cleanser?.brand || "",
          category: corePicks.am_cleanser?.category || "",
          match_score: corePicks.am_cleanser?.match_score || 0,
          price: corePicks.am_cleanser?.price || 0,
          routine_time: corePicks.am_cleanser?.routine_time || [],
        },
      },
      ingredient_safeguards: [
        "Maintain AM / PM separation for high potency actives",
        "Apply SPF 50 daily as final daytime step",
      ],
    },
    scoring_weights: weights,
    total_products_evaluated: FALLBACK_PRODUCTS.length,
    total_products_matched: scored.length,
    disclaimer:
      "Product recommendations are curated for cosmetic skincare guidance and educational purposes only. SkinSense AI does not offer medical diagnoses, dermatology consultations, or pharmaceutical prescriptions. Always perform a 24-48 hour patch test before introducing any new formulation into your regimen.",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  saveRecommendationLocally(session);
  return session;
}
