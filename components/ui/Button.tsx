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
      "inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none rounded-xl select-none";

    const variantStyles = {
      primary:
        "bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950 focus:ring-navy-700 shadow-sm hover:shadow",
      teal:
        "bg-teal-600 text-white hover:bg-teal-500 active:bg-teal-700 focus:ring-teal-400 shadow-sm hover:shadow hover:shadow-teal-500/20",
      secondary:
        "bg-navy-50 text-navy-800 hover:bg-navy-100 active:bg-navy-200 focus:ring-navy-300 border border-navy-100",
      outline:
        "border border-slate-200 bg-white text-navy-900 hover:bg-slate-50 active:bg-slate-100 focus:ring-teal-500 shadow-xs",
      ghost:
        "text-slate-600 hover:text-navy-900 hover:bg-slate-100/80 active:bg-slate-200 focus:ring-slate-300",
      danger:
        "bg-rose-600 text-white hover:bg-rose-500 active:bg-rose-700 focus:ring-rose-400",
    };

    const sizeStyles = {
      sm: "text-xs px-3.5 py-1.5 gap-1.5",
      md: "text-sm px-5 py-2.5 gap-2",
      lg: "text-base px-6 py-3.5 gap-2.5 font-semibold",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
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
