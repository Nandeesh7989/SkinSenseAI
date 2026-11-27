import React from "react";
import { cn } from "@/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  selected?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, children, hoverable = false, selected = false, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "rounded-2xl border bg-white p-6 transition-all duration-200",
          selected
            ? "border-teal-500 bg-teal-50/20 ring-2 ring-teal-500/20 shadow-sm"
            : "border-slate-200/80 shadow-soft",
          hoverable &&
            "hover:border-teal-300 hover:shadow-card hover:-translate-y-0.5 cursor-pointer",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

Card.displayName = "Card";
