import React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "teal" | "navy" | "mint" | "cyan" | "lavender" | "amber" | "rose" | "slate";
  size?: "sm" | "md";
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "teal",
  size = "md",
  className,
  ...props
}) => {
  const variantStyles = {
    teal: "bg-teal-50 text-teal-800 border-teal-200/80",
    navy: "bg-navy-50 text-navy-800 border-navy-200/80",
    mint: "bg-mint-50 text-mint-800 border-mint-200/80",
    cyan: "bg-cyan-50 text-cyan-800 border-cyan-200/80",
    lavender: "bg-lavender-50 text-lavender-800 border-lavender-200/80",
    amber: "bg-amber-50 text-amber-800 border-amber-200/80",
    rose: "bg-rose-50 text-rose-800 border-rose-200/80",
    slate: "bg-slate-100 text-slate-700 border-slate-200",
  };

  const sizeStyles = {
    sm: "px-2.5 py-0.5 text-xs font-medium",
    md: "px-3 py-1 text-xs font-semibold tracking-wide",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border transition-colors",
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};
