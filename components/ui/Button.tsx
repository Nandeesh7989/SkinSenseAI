import React from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "teal";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      children,
      variant = "primary",
      size = "md",
      isLoading = false,
      leftIcon,
      rightIcon,
      disabled,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center whitespace-nowrap font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none rounded-xl select-none";

    const variantStyles = {
      primary:
        "bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950 focus-visible:ring-navy-700 shadow-sm hover:shadow",
      teal:
        "bg-teal-600 text-white hover:bg-teal-500 active:bg-teal-700 focus-visible:ring-teal-400 shadow-sm hover:shadow hover:shadow-teal-500/20",
      secondary:
        "bg-slate-100 text-navy-900 hover:bg-slate-200 active:bg-slate-300 focus-visible:ring-navy-400 border border-slate-300 shadow-xs",
      outline:
        "border border-slate-300 bg-transparent text-navy-900 hover:bg-slate-100 hover:border-slate-400 active:bg-slate-200 focus-visible:ring-teal-500 shadow-xs",
      ghost:
        "bg-transparent text-slate-700 hover:text-navy-900 hover:bg-slate-100 active:bg-slate-200 focus-visible:ring-slate-400",
      danger:
        "bg-rose-600 text-white hover:bg-rose-500 active:bg-rose-700 focus-visible:ring-rose-400",
    };

    const sizeStyles = {
      sm: "text-xs px-3.5 py-1.5 gap-1.5",
      md: "text-sm px-5 py-2.5 gap-2",
      lg: "text-base px-6 py-3.5 gap-2.5 font-semibold",
    };

    // Guard against light-text overrides paired with an opaque white background
    const hasLightTextOverride =
      typeof className === "string" &&
      /\btext-(white|slate-[123]00|zinc-[123]00|neutral-[123]00)\b/.test(className) &&
      !/\bbg-(navy|slate-9|slate-8|slate-7|teal|rose|emerald|amber|black|transparent|white\/\d+)/.test(
        className
      );

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          className,
          hasLightTextOverride && "bg-transparent hover:bg-white/10"
        )}
        {...props}
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
        {!isLoading && leftIcon && <span className="shrink-0">{leftIcon}</span>}
        <span>{children}</span>
        {!isLoading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = "Button";
