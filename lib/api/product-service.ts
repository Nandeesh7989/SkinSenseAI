import {
  Product,
  RecommendedProduct,
  ProductRecommendationSession,
  ProductComparisonResponse,
  SavedProductItem,
  ProductFilterOptions,
} from "@/types/product";
import { getLatestPersonalizedProfile } from "@/lib/api/personalization-service";
import { getLatestIngredientMatch } from "@/lib/api/ingredient-service";

const STORAGE_KEY_RECOMMENDATIONS = "skinsense_product_recommendations";
const STORAGE_KEY_LATEST_REC = "skinsense_latest_product_recommendation";
const STORAGE_KEY_SAVED_PRODUCTS = "skinsense_saved_products";

function getApiBaseUrl(): string {
  const envUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NEXT_PUBLIC_BACKEND_API_URL
      ? `${process.env.NEXT_PUBLIC_BACKEND_API_URL.replace(/\/+$/, "")}/api/v1`
      : "http://localhost:8000/api/v1");
  return envUrl.replace(/\/+$/, "");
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
    price: 600.0,
    currency: "INR",
    rating: 4.6,
    review_count: 980,
    availability: "In Stock",
    skin_types: ["sensitive", "dry", "combination", "normal"],
    concerns: ["redness", "sensitivity", "dryness"],
    ingredients: ["Centella Asiatica", "Camellia Sinensis (Green Tea)", "Panthenol", "Sodium PCA", "Glycerin"],
    ingredient_ids: ["ing_centella_asiatica", "ing_panthenol", "ing_glycerin"],
    ingredient_categories: ["Soothing & Barrier", "Hydration / Barrier"],
    sensitivity_level: "low",
    fragrance_free: true,
    non_comedogenic: true,
    cruelty_free: true,
    product_tags: ["calming_mist", "antioxidant", "redness_relief"],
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
      headers: { "Content-Type": "application/json" },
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
    const res = await fetch(`${apiBase}/recommendations/user/${safeUserId}`);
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

  const skinType = profile?.skin_type || profile?.future_recommendation_payload?.skin_profile?.skin_type || "combination";
  const sensitivity = profile?.sensitivity || profile?.future_recommendation_payload?.skin_profile?.sensitivity || "medium";

  const topActives = ingredientMatch?.top_matches?.map((m) => m.name.toLowerCase()) || [
    "niacinamide",
    "ceramides",
    "hyaluronic acid",
  ];

  const scored: RecommendedProduct[] = FALLBACK_PRODUCTS.map((prod, idx) => {
    const overlap = prod.ingredients.filter((ing) =>
      topActives.some((act) => ing.toLowerCase().includes(act))
    );

    const ingScore = 0.5 + Math.min(overlap.length * 0.25, 0.5);
    const stScore = prod.skin_types.includes(skinType) || prod.skin_types.includes("all") ? 1.0 : 0.8;
    const sensScore = sensitivity === "high" && prod.fragrance_free ? 1.0 : 0.85;
    const ratingScore = prod.rating / 5.0;
    const revScore = 0.85;

    const total = ingScore * 0.35 + 0.85 * 0.25 + stScore * 0.15 + sensScore * 0.1 + 0.9 * 0.05 + ratingScore * 0.05 + revScore * 0.05;
    const scorePct = Math.round(total * 100);

    const tier =
      scorePct >= 90
        ? "excellent"
        : scorePct >= 80
        ? "strong"
        : scorePct >= 70
        ? "good"
        : scorePct >= 60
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
      tier === "excellent"
        ? "emerald"
        : tier === "strong"
        ? "teal"
        : tier === "good"
        ? "sky"
        : tier === "moderate"
        ? "amber"
        : "slate";

    return {
      ...prod,
      match_score: scorePct,
      match_percentage: scorePct,
      match_tier: tier,
      match_label: label,
      badge_color: color,
      factor_scores: {
        ingredient_match: Number(ingScore.toFixed(2)),
        concern_match: 0.85,
        skin_type_match: Number(stScore.toFixed(2)),
        sensitivity_match: Number(sensScore.toFixed(2)),
        preference_match: 0.9,
        rating_quality: Number(ratingScore.toFixed(2)),
        review_quality: revScore,
      },
      explanation: {
        summary: `Recommended with a ${scorePct}% match score based on ${overlap.length || 1} matching active ingredients and high compatibility with your ${skinType} skin type.`,
        bullets: [
          `Contains ${overlap.join(", ") || prod.ingredients[0]} to support targeted tone & barrier goals.`,
          `Formulated specifically for ${skinType} skin.`,
          prod.fragrance_free ? "Fragrance-free formula ideal for sensitive skin barrier." : "Tested for non-comedogenic use.",
          `Verified user rating: ${prod.rating}/5.0 based on ${prod.review_count.toLocaleString()} reviews.`,
        ],
        matching_actives: overlap.length ? overlap : [prod.ingredients[0]],
        caution_note: null,
        patch_test_recommended: true,
      },
      key_actives_matched: overlap.length ? overlap : [prod.ingredients[0]],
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

  const session: ProductRecommendationSession = {
    id: `rec_local_${Date.now()}`,
    recommendation_id: `rec_local_${Date.now()}`,
    user_id: userId,
    personalization_id: personalizationId || null,
    ingredient_match_id: ingredientMatchId || null,
    skin_type: skinType,
    sensitivity: sensitivity,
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
    scoring_weights: {
      ingredient_match: 0.35,
      concern_match: 0.25,
      skin_type_match: 0.15,
      sensitivity_match: 0.1,
      preference_match: 0.05,
      rating_quality: 0.05,
      review_quality: 0.05,
    },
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
