import React from "react";
import { evaluatePasswordStrength } from "@/lib/validation/auth";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface PasswordStrengthMeterProps {
  password: string;
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({ password }) => {
  if (!password) return null;

  const strength = evaluatePasswordStrength(password);

  const criteria = [
    { label: "At least 8 characters", met: strength.hasMinLength },
    { label: "Upper & lower case letters", met: strength.hasUppercase && strength.hasLowercase },
    { label: "At least 1 number", met: strength.hasNumber },
    { label: "At least 1 special symbol", met: strength.hasSpecialChar },
  ];

  return (
    <div className="space-y-2.5 pt-1 text-left animate-fadeIn">
      {/* Visual meter bar */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500 font-medium">Password strength:</span>
        <span
          className={cn(
            "font-semibold",
            strength.label === "Weak" && "text-rose-600",
            strength.label === "Fair" && "text-amber-600",
            strength.label === "Good" && "text-teal-600",
            strength.label === "Strong" && "text-mint-600"
          )}
        >
          {strength.label}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={cn(
              "h-full rounded-full transition-all duration-300",
              step <= strength.score ? strength.color : "bg-slate-100"
            )}
          />
        ))}
      </div>

      {/* Criteria checklist */}
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        {criteria.map((item, index) => (
          <div
            key={index}
            className={cn(
              "flex items-center gap-1.5 text-[11px] transition-colors",
              item.met ? "text-slate-700" : "text-slate-400"
            )}
          >
            {item.met ? (
              <Check className="w-3.5 h-3.5 text-mint-600 shrink-0" />
            ) : (
              <X className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            )}
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
