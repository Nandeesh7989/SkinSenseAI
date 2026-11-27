import React from "react";
import { ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface DisclaimerBannerProps {
  className?: string;
  variant?: "inline" | "banner";
  children?: React.ReactNode;
}

export const DisclaimerBanner: React.FC<DisclaimerBannerProps> = ({
  className,
  variant = "inline",
  children,
}) => {
  if (variant === "banner") {
    return (
      <div
        className={cn(
          "w-full bg-slate-50 border-y border-slate-200/80 px-4 py-2.5 text-center text-xs text-slate-500 flex items-center justify-center gap-2",
          className
        )}
      >
        <ShieldAlert className="w-4 h-4 text-teal-600 shrink-0" />
        <span>
          {children || (
            <>
              <strong>Medical Notice:</strong> SkinSense AI provides AI-assisted skincare guidance and is not a medical diagnosis. Consult a dermatologist for acute conditions.
            </>
          )}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/80 text-xs text-slate-500",
        className
      )}
    >
      <ShieldAlert className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
      <div className="leading-relaxed">
        {children || (
          <p>
            <span className="font-semibold text-slate-700">Clinical Disclaimer:</span>{" "}
            SkinSense AI provides AI-assisted skincare guidance and is not a medical diagnosis. Always consult a board-certified dermatologist for clinical skin pathologies.
          </p>
        )}
      </div>
    </div>
  );
};
