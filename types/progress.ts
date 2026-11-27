export interface RoutineStepLogItem {
  id: string;
  user_id: string;
  routine_id: string;
  routine_step_id: string;
  date: string;
  completed: boolean;
  completed_at?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface DailyTrackingStep {
  step_id: string;
  step_order: number;
  routine_period: "AM" | "PM";
  category: string;
  timing_order: string;
  product_id?: string;
  product_name: string;
  product_brand: string;
  product_image?: string;
  price: number;
  completed: boolean;
  completed_at?: string | null;
  completed_time_formatted?: string | null;
  notes?: string | null;
}

export interface StreakInfo {
  current_streak: number;
  longest_streak: number;
  threshold_percentage: number;
  last_completed_date?: string | null;
}

export interface DailyAdherence {
  date: string;
  has_routine: boolean;
  routine_id?: string | null;
  routine_name: string;
  total_expected_steps: number;
  completed_steps: number;
  daily_completion_percentage: number;
  am_expected: number;
  am_completed: number;
  am_percentage: number;
  pm_expected: number;
  pm_completed: number;
  pm_percentage: number;
  steps: DailyTrackingStep[];
  streak_info: StreakInfo;
}

export interface WeeklyRecord {
  day: string;
  full_day: string;
  date: string;
  completion_percentage: number;
  completed_steps: number;
  expected_steps: number;
  is_future: boolean;
  status: "full" | "partial" | "none" | "future";
}

export interface WeeklyAdherence {
  week_start: string;
  week_end: string;
  overall_percentage: number;
  daily_records: WeeklyRecord[];
  best_day?: string | null;
  most_consistent_period?: string | null;
  missed_most_often?: string | null;
}

export interface CalendarDayInfo {
  date: string;
  day_number: number;
  status: "full" | "partial" | "none" | "future";
  label: string;
  completion_percentage: number;
  am_completed?: number;
  am_expected?: number;
  pm_completed?: number;
  pm_expected?: number;
  is_future: boolean;
}

export interface MonthlyAdherence {
  year: number;
  month: number;
  month_formatted: string;
  monthly_adherence_percentage: number;
  days_tracked: number;
  fully_completed_days: number;
  partially_completed_days: number;
  missed_days: number;
  daily_completion_map: Record<string, CalendarDayInfo>;
}

export type HydrationLevel = "low" | "normal" | "good";
export type OilinessLevel = "low" | "normal" | "high";
export type OverallFeeling = "better" | "same" | "different";

export interface SkinFeedback {
  id: string;
  user_id: string;
  date: string;
  hydration_level: HydrationLevel;
  oiliness_level: OilinessLevel;
  overall_feeling: OverallFeeling;
  notes?: string | null;
  created_at: string;
}

export interface ConcernComparison {
  characteristic_key: string;
  name: string;
  initial_score: number;
  initial_percentage: number;
  latest_score: number;
  latest_percentage: number;
  change_percentage: number;
  direction: "stable" | "decreased" | "increased";
  summary: string;
}

export interface AnalysisComparison {
  initial_analysis_id: string;
  latest_analysis_id: string;
  initial_date: string;
  latest_date: string;
  elapsed_days: number;
  initial_thumbnail?: string | null;
  latest_thumbnail?: string | null;
  concern_comparisons: ConcernComparison[];
  disclaimer: string;
}

export interface AdherenceTrendPoint {
  date: string;
  day_label: string;
  completion_percentage: number;
  am_percentage: number;
  pm_percentage: number;
}

export interface AnalysisTrendPoint {
  analysis_id: string;
  date: string;
  date_label: string;
  scores: Record<string, number>;
}

export interface ProgressTrends {
  time_range: string;
  adherence_trend: AdherenceTrendPoint[];
  analysis_trend: AnalysisTrendPoint[];
  concerns_available: string[];
  characteristic_meta: Record<string, any>;
  disclaimer: string;
}

export interface FrequentlyMissedStep {
  step_id: string;
  step_name: string;
  product_name: string;
  period: string;
  missed_days_count: number;
}

export interface ProgressSummary {
  summary_narrative: string;
  average_adherence_percentage: number;
  days_tracked: number;
  detected_changes: string[];
  routine_consistency_insight: string;
  frequently_missed_steps: FrequentlyMissedStep[];
  suggest_simplification: boolean;
  disclaimer: string;
}

export interface ReminderSettings {
  user_id?: string;
  morning_reminder_enabled: boolean;
  morning_reminder_time: string;
  evening_reminder_enabled: boolean;
  evening_reminder_time: string;
}

