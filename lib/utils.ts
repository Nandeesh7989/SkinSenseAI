import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatSkinType(type: string): string {
  switch (type) {
    case "normal":
      return "Normal";
    case "dry":
      return "Dry";
    case "oily":
      return "Oily";
    case "combination":
      return "Combination";
    case "sensitive":
      return "Sensitive";
    case "not_sure":
      return "Uncertain / Assessing";
    default:
      return type || "Not specified";
  }
}

export function formatConcern(concern: string): string {
  const map: Record<string, string> = {
    acne: "Acne & Blemishes",
    pigmentation: "Pigmentation & Melasma",
    dark_spots: "Dark Spots & PIH",
    dryness: "Dryness & Dehydration",
    oiliness: "Excess Sebum & Shine",
    redness: "Redness & Rosacea",
    uneven_texture: "Uneven Texture",
    dullness: "Dullness & Loss of Radiance",
    other: "Other Concerns",
  };
  return map[concern] || concern;
}

export function formatSensitivity(level: string): string {
  switch (level) {
    case "low":
      return "Low (Resilient Skin Barrier)";
    case "medium":
      return "Medium (Occasional Reactivity)";
    case "high":
      return "High (Easily Irritated / Fragile Barrier)";
    case "not_sure":
      return "Not sure (Assessment Recommended)";
    default:
      return level || "Not specified";
  }
}

export function formatRoutine(routine: string): string {
  switch (routine) {
    case "no_routine":
      return "No Routine (Clean Slate)";
    case "basic":
      return "Basic Routine (Cleanser + Moisturizer + SPF)";
    case "advanced":
      return "Advanced Routine (Targeted Actives & Serums)";
    default:
      return routine || "Not specified";
  }
}
