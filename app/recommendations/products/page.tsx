import React, { Suspense } from "react";
import { ProductRecommendationDashboard } from "@/components/products/ProductRecommendationDashboard";
import { RefreshCw } from "lucide-react";

export const metadata = {
  title: "Personalized Skincare Recommendations (Phase 6) — SkinSense AI",
  description:
    "Intelligent product recommendations ranking verified skincare formulations against your skin type, sensitivity constraints, prioritized concerns, and matched active ingredients.",
};

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-20 text-center space-y-4 animate-pulse">
          <div className="w-16 h-16 rounded-3xl bg-teal-100 text-teal-600 flex items-center justify-center mx-auto">
            <RefreshCw className="w-8 h-8 animate-spin" />
          </div>
          <h2 className="text-xl font-bold text-navy-900">
            Loading Personalized Product Recommendations...
          </h2>
          <p className="text-xs text-slate-500">
            Synthesizing clinical actives and formulation compatibility scores.
          </p>
        </div>
      }
    >
      <ProductRecommendationDashboard />
    </Suspense>
  );
}
