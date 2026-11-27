import React from "react";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

export interface ProgressBarProps {
  currentStep: number;
  totalSteps: number;
  stepTitles: string[];
  onStepClick?: (step: number) => void;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  currentStep,
  totalSteps,
  stepTitles,
  onStepClick,
}) => {
  // Percentage calculation
  const percentage = Math.round(((currentStep + 1) / totalSteps) * 100);

  return (
    <div className="w-full space-y-4">
      {/* Top Header Row: Step counter & percentage */}
      <div className="flex items-center justify-between text-xs sm:text-sm font-medium">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700 font-semibold text-xs uppercase tracking-wider">
            Step {currentStep + 1} of {totalSteps}
          </span>
          <span className="font-semibold text-navy-900 hidden sm:inline">
            {stepTitles[currentStep]}
          </span>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <span className="font-semibold text-teal-600">{percentage}%</span>
          <span>completed</span>
        </div>
      </div>

      {/* Modern gradient continuous progress bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full bg-gradient-to-r from-teal-500 via-cyan-500 to-mint-500 transition-all duration-500 ease-out rounded-full"
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Step nodes / indicator badges */}
      <div className="grid grid-cols-6 gap-1 pt-1">
        {stepTitles.map((title, index) => {
          const isCompleted = index < currentStep;
          const isCurrent = index === currentStep;

          return (
            <button
              key={index}
              type="button"
              disabled={index > currentStep}
              onClick={() => onStepClick && onStepClick(index)}
              className={cn(
                "group flex flex-col items-center text-center transition-all focus:outline-none",
                index > currentStep ? "cursor-not-allowed opacity-40" : "cursor-pointer"
              )}
            >
              <div
                className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-200 border",
                  isCompleted
                    ? "bg-teal-600 border-teal-600 text-white shadow-xs"
                    : isCurrent
                    ? "bg-white border-teal-600 text-teal-600 ring-2 ring-teal-500/30"
                    : "bg-slate-50 border-slate-200 text-slate-400"
                )}
              >
                {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : index + 1}
              </div>
              <span
                className={cn(
                  "mt-1 text-[11px] font-medium hidden md:block transition-colors truncate max-w-[85px]",
                  isCurrent ? "text-navy-900 font-semibold" : "text-slate-400"
                )}
              >
                {title}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
