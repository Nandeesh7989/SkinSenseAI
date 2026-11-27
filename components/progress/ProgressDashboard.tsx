"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Calendar,
  Sun,
  Moon,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Info,
  CheckCircle2,
  Check,
  X,
  ChevronRight,
  ChevronLeft,
  Flame,
  TrendingUp,
  TrendingDown,
  Bell,
  Camera,
  Layers,
  ArrowRight,
  ArrowLeft,
  Smile,
  Meh,
  Frown,
  Droplets,
  HelpCircle,
  BarChart3,
  Sliders,
  RotateCcw,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { getCurrentUser } from "@/lib/auth/auth-service";
import { User } from "@/types/user";
import {
  DailyAdherence,
  WeeklyAdherence,
  MonthlyAdherence,
  StreakInfo,
  SkinFeedback,
  AnalysisComparison,
  ProgressTrends,
  ProgressSummary,
  ReminderSettings,
  HydrationLevel,
  OilinessLevel,
  OverallFeeling,
} from "@/types/progress";
import {
  getTodayRoutineTracking,
  recordRoutineStepToggle,
  getWeeklyAdherence,
  getMonthlyAdherence,
  getStreakInfo,
  submitSkinFeedback,
  getSkinFeedbackHistory,
  getAnalysisComparison,
  getProgressTrends,
  getProgressSummary,
  getReminderSettings,
  updateReminderSettings,
} from "@/lib/api/progress-service";

export function ProgressDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Date selection for daily tracking (defaults to today)
  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Adherence and tracking states
  const [dailyData, setDailyData] = useState<DailyAdherence | null>(null);
  const [weeklyData, setWeeklyData] = useState<WeeklyAdherence | null>(null);
  const [monthlyData, setMonthlyData] = useState<MonthlyAdherence | null>(null);
  const [streakData, setStreakData] = useState<StreakInfo | null>(null);

  // Analysis comparison & trends states
  const [comparisonData, setComparisonData] = useState<AnalysisComparison | null>(null);
  const [trendsData, setTrendsData] = useState<ProgressTrends | null>(null);
  const [selectedTrendRange, setSelectedTrendRange] = useState<string>("30d");
  const [selectedTrendConcern, setSelectedTrendConcern] = useState<string>("redness");

  // Summary & Insights
  const [summaryData, setSummaryData] = useState<ProgressSummary | null>(null);

  // Calendar View Month/Year
  const [calendarYear, setCalendarYear] = useState<number>(new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(new Date().getMonth() + 1);
  const [activeAdherenceView, setActiveAdherenceView] = useState<"weekly" | "calendar">("weekly");
  const [selectedCalendarCell, setSelectedCalendarCell] = useState<string | null>(null);

  // Skin Feedback Modal
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackHydration, setFeedbackHydration] = useState<HydrationLevel>("normal");
  const [feedbackOiliness, setFeedbackOiliness] = useState<OilinessLevel>("normal");
  const [feedbackFeeling, setFeedbackFeeling] = useState<OverallFeeling>("same");
  const [feedbackNotes, setFeedbackNotes] = useState("");
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);
  const [feedbackHistory, setFeedbackHistory] = useState<SkinFeedback[]>([]);

  // Gentle Reminders Modal
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>({
    morning_reminder_enabled: true,
    morning_reminder_time: "08:00",
    evening_reminder_enabled: true,
    evening_reminder_time: "21:30",
  });
  const [reminderSaving, setReminderSaving] = useState(false);
  const [reminderSaved, setReminderSaved] = useState(false);

  // Greeting based on current time
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 18) return "Good Afternoon";
    return "Good Evening";
  }, []);

  // Initial load
  useEffect(() => {
    const currentUser = getCurrentUser();
    setUser(currentUser);
    const userId = currentUser?.id || "demo_user";

    loadAllProgressData(userId, selectedDate);
  }, []);

  // When selectedDate changes, reload daily data
  useEffect(() => {
    const userId = user?.id || "demo_user";
    getTodayRoutineTracking(userId, selectedDate).then((data) => {
      setDailyData(data);
    });
  }, [selectedDate, user]);

  // When calendar year/month change, reload monthly data
  useEffect(() => {
    const userId = user?.id || "demo_user";
    getMonthlyAdherence(userId, calendarYear, calendarMonth).then((data) => {
      setMonthlyData(data);
    });
  }, [calendarYear, calendarMonth, user]);

  // When trend range changes, reload trends
  useEffect(() => {
    const userId = user?.id || "demo_user";
    getProgressTrends(selectedTrendRange, userId).then((data) => {
      setTrendsData(data);
    });
  }, [selectedTrendRange, user]);

  async function loadAllProgressData(userId: string, dateStr: string) {
    setLoading(true);
    setError(null);
    try {
      const [
        daily,
        weekly,
        monthly,
        streak,
        comparison,
        trends,
        summary,
        reminders,
        feedbacks,
      ] = await Promise.all([
        getTodayRoutineTracking(userId, dateStr),
        getWeeklyAdherence(userId),
        getMonthlyAdherence(userId, calendarYear, calendarMonth),
        getStreakInfo(userId),
        getAnalysisComparison(userId),
        getProgressTrends(selectedTrendRange, userId),
        getProgressSummary("30d", userId),
        getReminderSettings(userId),
        getSkinFeedbackHistory(userId, 5),
      ]);

      setDailyData(daily);
      setWeeklyData(weekly);
      setMonthlyData(monthly);
      setStreakData(streak);
      setComparisonData(comparison);
      setTrendsData(trends);
      setSummaryData(summary);
      if (reminders) setReminderSettings(reminders);
      if (feedbacks) setFeedbackHistory(feedbacks);
    } catch (err: any) {
      console.error("Error loading progress data:", err);
      setError("Unable to load all progress metrics. Operating in offline cached mode.");
    } finally {
      setLoading(false);
    }
  }

  // Handle Step Toggle Checkbox
  async function handleToggleStep(stepId: string, currentStatus: boolean) {
    if (!dailyData) return;
    const userId = user?.id || "demo_user";
    const routineId = dailyData.routine_id || "default_routine";
    const nextStatus = !currentStatus;

    // Optimistic UI update
    const updatedSteps = dailyData.steps.map((st) => {
      if (st.step_id === stepId) {
        return {
          ...st,
          completed: nextStatus,
          completed_at: nextStatus ? new Date().toISOString() : null,
          completed_time_formatted: nextStatus ? "Just now" : null,
        };
      }
      return st;
    });

    const completedCount = updatedSteps.filter((s) => s.completed).length;
    const totalCount = updatedSteps.length;
    const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const amSteps = updatedSteps.filter((s) => s.routine_period === "AM");
    const pmSteps = updatedSteps.filter((s) => s.routine_period === "PM");
    const amComp = amSteps.filter((s) => s.completed).length;
    const pmComp = pmSteps.filter((s) => s.completed).length;

    setDailyData({
      ...dailyData,
      completed_steps: completedCount,
      daily_completion_percentage: pct,
      am_completed: amComp,
      am_percentage: amSteps.length > 0 ? Math.round((amComp / amSteps.length) * 100) : 0,
      pm_completed: pmComp,
      pm_percentage: pmSteps.length > 0 ? Math.round((pmComp / pmSteps.length) * 100) : 0,
      steps: updatedSteps,
    });

    try {
      await recordRoutineStepToggle(routineId, stepId, nextStatus, selectedDate, undefined, userId);
      // Refresh weekly and streak after toggle
      const [newWeekly, newStreak, newMonthly] = await Promise.all([
        getWeeklyAdherence(userId),
        getStreakInfo(userId),
        getMonthlyAdherence(userId, calendarYear, calendarMonth),
      ]);
      setWeeklyData(newWeekly);
      setStreakData(newStreak);
      setMonthlyData(newMonthly);
    } catch (e) {
      console.error("Step toggle sync failed:", e);
    }
  }

  // Handle Skin Feedback Submit
  async function handleFeedbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedbackSaving(true);
    const userId = user?.id || "demo_user";

    try {
      const res = await submitSkinFeedback(
        {
          date: selectedDate,
          hydration_level: feedbackHydration,
          oiliness_level: feedbackOiliness,
          overall_feeling: feedbackFeeling,
          notes: feedbackNotes || undefined,
        },
        userId
      );

      if (res) {
        setFeedbackHistory((prev) => [res, ...prev.filter((f) => f.id !== res.id)]);
      }
      setFeedbackSuccess(true);
      setTimeout(() => {
        setFeedbackSuccess(false);
        setShowFeedbackModal(false);
        setFeedbackNotes("");
      }, 1200);
    } catch (err) {
      console.error("Failed to submit feedback:", err);
    } finally {
      setFeedbackSaving(false);
    }
  }

  // Handle Reminder Settings Save
  async function handleReminderSave(e: React.FormEvent) {
    e.preventDefault();
    setReminderSaving(true);
    const userId = user?.id || "demo_user";

    try {
      await updateReminderSettings(reminderSettings, userId);
      setReminderSaved(true);
      setTimeout(() => {
        setReminderSaved(false);
        setShowReminderModal(false);
      }, 1000);
    } catch (err) {
      console.error("Failed to update reminder settings:", err);
    } finally {
      setReminderSaving(false);
    }
  }

  // Helper to format concern score nicely
  const concernLabelMap: Record<string, string> = {
    acne_like: "Acne-like appearance",
    pigmentation: "Pigmentation",
    dark_spots: "Dark spots",
    redness: "Redness",
    dryness: "Dryness",
    oiliness: "Oiliness",
    uneven_texture: "Uneven texture",
  };

  if (loading && !dailyData) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-8 text-center space-y-4">
        <div className="w-10 h-10 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-600 font-medium">Loading Routine Tracking & Skin Progress...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fadeIn">
      {/* 1. Top Header & Authenticated Greeting */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[11px] font-bold uppercase tracking-wide">
              Phase 8 • Tracking & Longitudinal Monitoring
            </span>
            <span className="text-xs text-slate-400 font-semibold">• Non-Medical Visual Estimation</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight mt-1">
            {greeting}, {user?.name || "Skincare Seeker"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
            Track daily regimen adherence, view streak consistency, and review explainable AI visual analysis comparisons across your skincare journey.
          </p>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFeedbackModal(true)}
            className="flex items-center gap-1.5 text-xs border-teal-300 text-teal-700 hover:bg-teal-50"
          >
            <Smile className="w-4 h-4" />
            <span>How Skin Feels</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowReminderModal(true)}
            className="flex items-center gap-1.5 text-xs text-slate-700"
          >
            <Bell className="w-4 h-4" />
            <span>Reminders</span>
          </Button>

          <Link href="/skin-analysis">
            <Button
              variant="teal"
              size="sm"
              className="flex items-center gap-1.5 text-xs shadow-soft"
            >
              <Camera className="w-4 h-4" />
              <span>Upload Follow-Up Scan</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* 2. Top Metric Cards: Streak, Today's AM/PM, Weekly Adherence, Monthly */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Streak Card */}
        <Card className="p-5 bg-gradient-to-br from-white to-amber-50/40 border border-amber-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Adherence Streak</span>
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-navy-900">
                {streakData?.current_streak ?? 0}
              </span>
              <span className="text-xs font-semibold text-slate-500">consecutive days</span>
            </div>
            <p className="text-[11px] text-amber-800/90 mt-1">
              Best record: <strong className="font-bold">{streakData?.longest_streak ?? 0} days</strong> (≥80% completion rule)
            </p>
          </div>
          <div className="text-[10px] text-slate-500 pt-2 border-t border-amber-100 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-amber-600" />
            <span>Target: 80% daily steps to advance streak</span>
          </div>
        </Card>

        {/* Today's Adherence Card */}
        <Card className="p-5 bg-gradient-to-br from-white to-teal-50/40 border border-teal-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">Today&apos;s Adherence</span>
            <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-navy-900">
                {dailyData?.daily_completion_percentage ?? 0}%
              </span>
              <span className="text-xs font-semibold text-slate-500">
                ({dailyData?.completed_steps ?? 0}/{dailyData?.total_expected_steps ?? 0} steps)
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600 mt-1">
              <span className="inline-flex items-center gap-1">
                <Sun className="w-3 h-3 text-amber-500" /> AM: {dailyData?.am_completed ?? 0}/{dailyData?.am_expected ?? 0}
              </span>
              <span className="inline-flex items-center gap-1">
                <Moon className="w-3 h-3 text-indigo-500" /> PM: {dailyData?.pm_completed ?? 0}/{dailyData?.pm_expected ?? 0}
              </span>
            </div>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-teal-600 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${dailyData?.daily_completion_percentage ?? 0}%` }}
            />
          </div>
        </Card>

        {/* Weekly Adherence Card */}
        <Card className="p-5 bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">7-Day Adherence</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-navy-900">
                {weeklyData?.overall_percentage ?? 0}%
              </span>
              <span className="text-xs font-semibold text-slate-500">weekly average</span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              Most consistent: <strong className="text-navy-900 font-bold">{weeklyData?.most_consistent_period || "Morning (AM)"}</strong>
            </p>
          </div>
          <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-100 flex items-center justify-between">
            <span>Best: {weeklyData?.best_day || "None"}</span>
            <span>Missed: {weeklyData?.missed_most_often || "None"}</span>
          </div>
        </Card>

        {/* Monthly Adherence Card */}
        <Card className="p-5 bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Monthly Adherence</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="my-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-navy-900">
                {monthlyData?.monthly_adherence_percentage ?? 0}%
              </span>
              <span className="text-xs font-semibold text-slate-500">{monthlyData?.month_formatted}</span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              {monthlyData?.fully_completed_days ?? 0} full days • {monthlyData?.partially_completed_days ?? 0} partial
            </p>
          </div>
          <div className="text-[10px] text-slate-500 pt-2 border-t border-slate-100 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            <span>Full (≥80%)</span>
            <span className="w-2 h-2 rounded-full bg-amber-400 inline-block ml-2" />
            <span>Partial</span>
            <span className="w-2 h-2 rounded-full bg-slate-300 inline-block ml-2" />
            <span>Missed</span>
          </div>
        </Card>
      </div>

      {/* 3. Today's Interactive Regimen Checklist */}
      <Card className="p-6 bg-white border border-slate-200 shadow-soft space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-600" />
              <h2 className="text-lg font-bold text-navy-900">Today&apos;s Regimen Checklist</h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                {dailyData?.routine_name || "Personalized Regimen"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Check off steps as you apply them. Logged times help identify consistency patterns.
            </p>
          </div>

          {/* Date Selector */}
          <div className="flex items-center gap-2">
            <label htmlFor="progress-date-picker" className="text-xs font-semibold text-slate-600">
              Log Date:
            </label>
            <input
              id="progress-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-navy-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            {selectedDate !== todayStr && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedDate(todayStr)}
                className="text-xs py-1"
              >
                Jump to Today
              </Button>
            )}
          </div>
        </div>

        {/* Steps List (AM / PM) */}
        {!dailyData?.has_routine || dailyData?.steps.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <p className="text-sm font-semibold text-navy-900">No active skincare routine found.</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Build your customized AM/PM regimen using our Phase 7 Routine Builder to start tracking daily adherence.
            </p>
            <Link href="/dashboard/routine">
              <Button variant="teal" size="sm" className="mt-2">
                Open Routine Builder (Phase 7)
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Morning AM Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Sun className="w-3.5 h-3.5" />
                  </div>
                  <h3 className="text-sm font-bold text-navy-900">Morning Steps (AM)</h3>
                  <span className="text-xs text-slate-500">
                    ({dailyData.am_completed} of {dailyData.am_expected} completed)
                  </span>
                </div>
                <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  {dailyData.am_percentage}%
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dailyData.steps
                  .filter((s) => s.routine_period === "AM")
                  .map((step) => (
                    <StepCheckCard
                      key={step.step_id}
                      step={step}
                      onToggle={() => handleToggleStep(step.step_id, step.completed)}
                    />
                  ))}
              </div>
            </div>

            {/* Evening PM Section */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between pb-1">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center">
                    <Moon className="w-3.5 h-3.5" />
                  </div>
                  <h3 className="text-sm font-bold text-navy-900">Evening Steps (PM)</h3>
                  <span className="text-xs text-slate-500">
                    ({dailyData.pm_completed} of {dailyData.pm_expected} completed)
                  </span>
                </div>
                <span className="text-xs font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">
                  {dailyData.pm_percentage}%
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dailyData.steps
                  .filter((s) => s.routine_period === "PM")
                  .map((step) => (
                    <StepCheckCard
                      key={step.step_id}
                      step={step}
                      onToggle={() => handleToggleStep(step.step_id, step.completed)}
                    />
                  ))}
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* 4. Interactive Adherence History: 7-Day vs Monthly Calendar */}
      <Card className="p-6 bg-white border border-slate-200 shadow-soft space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-teal-600" />
              <h2 className="text-lg font-bold text-navy-900">Regimen Adherence Trends</h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Review your routine consistency over the past 7 days or examine your monthly calendar.
            </p>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              onClick={() => setActiveAdherenceView("weekly")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeAdherenceView === "weekly"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              7-Day Breakdown
            </button>
            <button
              onClick={() => setActiveAdherenceView("calendar")}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeAdherenceView === "calendar"
                  ? "bg-white text-navy-900 shadow-xs"
                  : "text-slate-600 hover:text-navy-900"
              }`}
            >
              Monthly Calendar
            </button>
          </div>
        </div>

        {activeAdherenceView === "weekly" ? (
          /* 7-Day Weekly Breakdown */
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
              {weeklyData?.daily_records.map((rec) => {
                const isSelected = rec.date === selectedDate;
                const isFull = rec.status === "full";
                const isPartial = rec.status === "partial";
                const isMissed = rec.status === "none";
                const isFuture = rec.status === "future";

                return (
                  <button
                    key={rec.date}
                    onClick={() => setSelectedDate(rec.date)}
                    className={`p-3 rounded-2xl border text-center transition-all flex flex-col justify-between h-32 ${
                      isSelected
                        ? "border-teal-500 bg-teal-50/50 shadow-xs ring-2 ring-teal-500/20"
                        : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                    }`}
                  >
                    <div>
                      <span className="text-[11px] font-bold text-slate-500 uppercase block">
                        {rec.day}
                      </span>
                      <span className="text-sm font-extrabold text-navy-900 block mt-0.5">
                        {rec.date.split("-").slice(1).join("/")}
                      </span>
                    </div>

                    <div className="my-2">
                      {isFuture ? (
                        <span className="text-[11px] text-slate-400 font-medium">Upcoming</span>
                      ) : (
                        <div className="space-y-1">
                          <span className="text-lg font-black text-navy-900 block">
                            {rec.completion_percentage}%
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            {rec.completed_steps}/{rec.expected_steps} steps
                          </span>
                        </div>
                      )}
                    </div>

                    <div>
                      {isFull && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          ● Complete
                        </span>
                      )}
                      {isPartial && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                          ◐ Partial
                        </span>
                      )}
                      {isMissed && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                          ○ Missed
                        </span>
                      )}
                      {isFuture && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 text-[10px] font-semibold">
                          —
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Weekly Summary Highlights */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 font-semibold uppercase text-[10px] block">
                  Best Adherence Day
                </span>
                <span className="font-bold text-navy-900 text-sm">
                  {weeklyData?.best_day || "None"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold uppercase text-[10px] block">
                  Most Consistent Window
                </span>
                <span className="font-bold text-teal-800 text-sm">
                  {weeklyData?.most_consistent_period || "Morning (AM)"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold uppercase text-[10px] block">
                  Step Missed Most Often
                </span>
                <span className="font-bold text-amber-900 text-sm">
                  {weeklyData?.missed_most_often || "None recorded"}
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Monthly Calendar Grid */
          <div className="space-y-4">
            {/* Calendar Controls */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (calendarMonth === 1) {
                      setCalendarMonth(12);
                      setCalendarYear(calendarYear - 1);
                    } else {
                      setCalendarMonth(calendarMonth - 1);
                    }
                  }}
                  className="p-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <h3 className="font-bold text-navy-900 text-sm">
                  {monthlyData?.month_formatted || `${calendarYear}-${calendarMonth}`}
                </h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (calendarMonth === 12) {
                      setCalendarMonth(1);
                      setCalendarYear(calendarYear + 1);
                    } else {
                      setCalendarMonth(calendarMonth + 1);
                    }
                  }}
                  className="p-1.5"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              <span className="text-xs font-bold text-teal-800 bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
                Monthly Adherence: {monthlyData?.monthly_adherence_percentage ?? 0}%
              </span>
            </div>

            {/* Calendar Grid (Days of week headers) */}
            <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-400 uppercase tracking-wider pb-1">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-2">
              {renderMonthlyCalendarCells(
                monthlyData,
                selectedDate,
                (dateStr) => {
                  setSelectedDate(dateStr);
                  setSelectedCalendarCell(dateStr);
                }
              )}
            </div>

            {/* Cell Details Drawer */}
            {selectedCalendarCell && monthlyData?.daily_completion_map[selectedCalendarCell] && (
              <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200 flex items-center justify-between text-xs animate-fadeIn">
                <div className="space-y-0.5">
                  <span className="font-bold text-navy-900 block text-sm">
                    Details for {selectedCalendarCell}
                  </span>
                  <p className="text-slate-600">
                    Completion:{" "}
                    <strong>
                      {monthlyData.daily_completion_map[selectedCalendarCell].completion_percentage}%
                    </strong>{" "}
                    • AM Steps:{" "}
                    {monthlyData.daily_completion_map[selectedCalendarCell].am_completed || 0}/
                    {monthlyData.daily_completion_map[selectedCalendarCell].am_expected || 0} • PM
                    Steps:{" "}
                    {monthlyData.daily_completion_map[selectedCalendarCell].pm_completed || 0}/
                    {monthlyData.daily_completion_map[selectedCalendarCell].pm_expected || 0}
                  </p>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedCalendarCell(null)}
                  className="text-xs"
                >
                  Close
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 5. AI Skin Analysis Trends & Longitudinal Comparison */}
      <Card className="p-6 bg-white border border-slate-200 shadow-soft space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              <h2 className="text-lg font-bold text-navy-900">
                AI Skin Analysis Trends & Comparison
              </h2>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 font-bold">
                Non-Medical Visual Estimation
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Longitudinal tracking of visual characteristics across scans. Lighting and camera conditions can influence signals.
            </p>
          </div>

          {/* Time Range Selector */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            {["7d", "30d", "90d", "all"].map((rng) => (
              <button
                key={rng}
                onClick={() => setSelectedTrendRange(rng)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all uppercase ${
                  selectedTrendRange === rng
                    ? "bg-white text-navy-900 shadow-xs"
                    : "text-slate-600 hover:text-navy-900"
                }`}
              >
                {rng}
              </button>
            ))}
          </div>
        </div>

        {/* Concern Selector and Trend Visualizer */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="concern-selector" className="text-xs font-bold text-slate-600">
                Characteristic:
              </label>
              <select
                id="concern-selector"
                value={selectedTrendConcern}
                onChange={(e) => setSelectedTrendConcern(e.target.value)}
                className="text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-navy-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {Object.entries(concernLabelMap).map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <span className="text-[11px] text-slate-500 italic">
              Values denote AI visual estimation score (0% - 100%).
            </span>
          </div>

          {/* Trend Chart (SVG Sparkline / Trend visualization) */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            {renderTrendChart(trendsData, selectedTrendConcern)}
          </div>
        </div>

        {/* Initial Analysis vs Latest Analysis Side-by-Side Comparison */}
        {comparisonData ? (
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-navy-900">
                  Initial Scan vs Latest Scan Comparison
                </h3>
                <span className="text-xs text-slate-500">
                  Baseline: {new Date(comparisonData.initial_date).toLocaleDateString()} • Latest:{" "}
                  {new Date(comparisonData.latest_date).toLocaleDateString()} (
                  {comparisonData.elapsed_days} days elapsed)
                </span>
              </div>

              <Link href="/ai-analysis">
                <Button variant="outline" size="sm" className="text-xs">
                  View Full Vision Heatmaps
                </Button>
              </Link>
            </div>

            {/* Comparison Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {comparisonData.concern_comparisons.map((c) => {
                const isDecreased = c.direction === "decreased";
                const isIncreased = c.direction === "increased";

                return (
                  <div
                    key={c.characteristic_key}
                    className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between space-y-2 hover:border-teal-300 transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-navy-900 text-xs">{c.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isDecreased
                            ? "bg-emerald-100 text-emerald-800"
                            : isIncreased
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {isDecreased
                          ? `↓ ${Math.abs(c.change_percentage)}%`
                          : isIncreased
                          ? `↑ +${c.change_percentage}%`
                          : "Stable"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs py-1">
                      <div>
                        <span className="text-[10px] text-slate-400 block font-semibold uppercase">
                          Initial Signal
                        </span>
                        <span className="font-extrabold text-navy-900 text-sm">
                          {c.initial_percentage}%
                        </span>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <div>
                        <span className="text-[10px] text-slate-400 block font-semibold uppercase">
                          Latest Signal
                        </span>
                        <span className="font-extrabold text-teal-800 text-sm">
                          {c.latest_percentage}%
                        </span>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-500 italic leading-snug">
                      {c.summary}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Comparison Disclaimer */}
            <p className="text-[11px] text-slate-400 italic">
              {comparisonData.disclaimer}
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            Upload at least two skin scans to unlock side-by-side longitudinal AI visual signal comparisons.
          </div>
        )}
      </Card>

      {/* 6. Routine Consistency & Missed Steps Insights */}
      {summaryData && (
        <Card className="p-6 bg-gradient-to-br from-slate-50 to-teal-50/40 border border-slate-200 shadow-soft space-y-6">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-700" />
            <h2 className="text-lg font-bold text-navy-900">Consistency Insights & Recommendations</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left: Explainable narrative & consistency insight */}
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
                <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider block">
                  Regimen Overview (Last {summaryData.days_tracked} Days)
                </span>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  {summaryData.summary_narrative}
                </p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Average Adherence:</span>
                  <span className="font-extrabold text-teal-800">
                    {summaryData.average_adherence_percentage}%
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Routine Window Insight
                </span>
                <p className="text-xs text-navy-900 font-semibold">
                  {summaryData.routine_consistency_insight}
                </p>
              </div>
            </div>

            {/* Right: Frequently missed steps & Routine simplification suggestion */}
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
                <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">
                  Steps Missed Most Often
                </span>
                {summaryData.frequently_missed_steps.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Outstanding consistency! No steps have been repeatedly skipped.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {summaryData.frequently_missed_steps.map((st) => (
                      <div
                        key={st.step_id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 text-xs"
                      >
                        <div>
                          <span className="font-bold text-navy-900 block">{st.product_name}</span>
                          <span className="text-[11px] text-slate-500">
                            {st.period} • {st.step_name}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                          Missed {st.missed_days_count} days
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Routine Simplification Recommendation CTA */}
              <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="font-bold text-teal-900 text-xs block">
                    Experiencing Regimen Fatigue?
                  </span>
                  <p className="text-[11px] text-teal-800">
                    Switch to a streamlined 3-step minimal regimen to reduce skipped steps while preserving active benefits.
                  </p>
                </div>

                <Link href="/dashboard/routine?type=minimal">
                  <Button variant="teal" size="sm" className="shrink-0 text-xs shadow-xs">
                    Review Simpler Routine →
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* 7. Lightweight Skin Feedback Modal */}
      {showFeedbackModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-5 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smile className="w-5 h-5 text-teal-400" />
                <h3 className="text-base font-bold">How Does Your Skin Feel Today?</h3>
              </div>
              <button
                onClick={() => setShowFeedbackModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFeedbackSubmit} className="p-6 space-y-4">
              {feedbackSuccess ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Skin check-in recorded successfully!</span>
                </div>
              ) : (
                <>
                  {/* Hydration */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-navy-900 block">
                      Hydration / Barrier Comfort
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["low", "normal", "good"] as HydrationLevel[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setFeedbackHydration(lvl)}
                          className={`p-2 rounded-xl text-xs font-semibold capitalize border transition-all ${
                            feedbackHydration === lvl
                              ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {lvl === "low" ? "Tight / Low" : lvl === "normal" ? "Comfortable" : "Plump / Good"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Oiliness */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-navy-900 block">
                      Surface Oiliness / Shine
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["low", "normal", "high"] as OilinessLevel[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setFeedbackOiliness(lvl)}
                          className={`p-2 rounded-xl text-xs font-semibold capitalize border transition-all ${
                            feedbackOiliness === lvl
                              ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {lvl === "low" ? "Dry / Matte" : lvl === "normal" ? "Balanced" : "Excess Shine"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Overall Feeling */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-navy-900 block">
                      Overall Skin Feel Compared to Baseline
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["better", "same", "different"] as OverallFeeling[]).map((feel) => (
                        <button
                          key={feel}
                          type="button"
                          onClick={() => setFeedbackFeeling(feel)}
                          className={`p-2 rounded-xl text-xs font-semibold capitalize border transition-all ${
                            feedbackFeeling === feel
                              ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {feel === "better" ? "✨ Better" : feel === "same" ? "⚖️ Same" : "⚠️ Different"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Notes */}
                  <div className="space-y-1.5">
                    <label htmlFor="progress-notes" className="text-xs font-bold text-navy-900 block">
                      Optional Skin Observations
                    </label>
                    <textarea
                      id="progress-notes"
                      rows={2}
                      value={feedbackNotes}
                      onChange={(e) => setFeedbackNotes(e.target.value)}
                      placeholder="e.g. Mild tingling after night serum, redness calmed by morning moisturizer."
                      className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 text-navy-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  {/* Submit button */}
                  <div className="pt-2 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowFeedbackModal(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="teal"
                      size="sm"
                      disabled={feedbackSaving}
                    >
                      {feedbackSaving ? "Saving..." : "Save Daily Check-in"}
                    </Button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* 8. Gentle Reminders Settings Modal */}
      {showReminderModal && (
        <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-scaleIn">
            <div className="p-5 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-teal-400" />
                <h3 className="text-base font-bold">Gentle Routine Reminders</h3>
              </div>
              <button
                onClick={() => setShowReminderModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleReminderSave} className="p-6 space-y-4">
              {reminderSaved ? (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Reminder settings saved successfully!</span>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-500">
                    Receive gentle prompts to stay consistent with your morning and evening skincare regimens.
                  </p>

                  {/* Morning Reminder */}
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sun className="w-4 h-4 text-amber-500" />
                        <span className="text-xs font-bold text-navy-900">Morning Regimen Alert</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={reminderSettings.morning_reminder_enabled}
                        onChange={(e) =>
                          setReminderSettings({
                            ...reminderSettings,
                            morning_reminder_enabled: e.target.checked,
                          })
                        }
                        className="w-4 h-4 text-teal-600 rounded"
                      />
                    </div>
                    {reminderSettings.morning_reminder_enabled && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-500">Preferred Time:</span>
                        <input
                          type="time"
                          value={reminderSettings.morning_reminder_time}
                          onChange={(e) =>
                            setReminderSettings({
                              ...reminderSettings,
                              morning_reminder_time: e.target.value,
                            })
                          }
                          className="text-xs font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Evening Reminder */}
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Moon className="w-4 h-4 text-indigo-500" />
                        <span className="text-xs font-bold text-navy-900">Evening Regimen Alert</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={reminderSettings.evening_reminder_enabled}
                        onChange={(e) =>
                          setReminderSettings({
                            ...reminderSettings,
                            evening_reminder_enabled: e.target.checked,
                          })
                        }
                        className="w-4 h-4 text-teal-600 rounded"
                      />
                    </div>
                    {reminderSettings.evening_reminder_enabled && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-500">Preferred Time:</span>
                        <input
                          type="time"
                          value={reminderSettings.evening_reminder_time}
                          onChange={(e) =>
                            setReminderSettings({
                              ...reminderSettings,
                              evening_reminder_time: e.target.value,
                            })
                          }
                          className="text-xs font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowReminderModal(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="teal"
                      size="sm"
                      disabled={reminderSaving}
                    >
                      {reminderSaving ? "Saving..." : "Save Settings"}
                    </Button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* 9. Navigation Bar & Disclaimer */}
      <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link href="/dashboard/routine">
          <Button variant="outline" size="md" className="flex items-center gap-2 text-xs">
            <ArrowLeft className="w-4 h-4" />
            <span>← Back to My Routine (Phase 7)</span>
          </Button>
        </Link>

        <Link href="/dashboard">
          <Button variant="teal" size="md" className="flex items-center gap-2 text-xs font-bold px-6">
            <span>Return to Main Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>

      <DisclaimerBanner variant="inline" />
    </div>
  );
}

// -----------------------------------------------------------------------------
// Step Checklist Card Component
// -----------------------------------------------------------------------------
function StepCheckCard({
  step,
  onToggle,
}: {
  step: any;
  onToggle: () => void;
}) {
  const isAm = step.routine_period === "AM";

  return (
    <div
      className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
        step.completed
          ? "bg-emerald-50/60 border-emerald-300"
          : "bg-white border-slate-200 hover:border-teal-300"
      }`}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span
            className={`w-5 h-5 rounded-md flex items-center justify-center font-black text-[10px] ${
              isAm ? "bg-amber-100 text-amber-900" : "bg-indigo-100 text-indigo-900"
            }`}
          >
            0{step.step_order}
          </span>
          <span className="font-bold text-navy-900 text-xs">{step.category}</span>
          <span className="text-[10px] text-slate-400 font-semibold">• {step.timing_order}</span>
        </div>
        <h4 className="font-bold text-navy-900 text-xs line-clamp-1">
          {step.product_name}
        </h4>
        <span className="text-[10px] text-teal-700 font-semibold block">
          {step.product_brand}
        </span>
      </div>

      <button
        onClick={onToggle}
        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${
          step.completed
            ? "bg-emerald-600 text-white shadow-soft hover:bg-emerald-700"
            : "bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-teal-400"
        }`}
      >
        {step.completed ? (
          <>
            <Check className="w-3.5 h-3.5" />
            <span>Completed ✓</span>
          </>
        ) : (
          <span>Mark Complete</span>
        )}
      </button>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Helper: Render Monthly Calendar Cells
// -----------------------------------------------------------------------------
function renderMonthlyCalendarCells(
  monthlyData: MonthlyAdherence | null,
  selectedDate: string,
  onSelectDate: (dateStr: string) => void
) {
  if (!monthlyData) return null;

  const year = monthlyData.year;
  const month = monthlyData.month;
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDayWeekday = new Date(year, month - 1, 1).getDay();

  const cells = [];

  // Empty leading cells
  for (let i = 0; i < firstDayWeekday; i++) {
    cells.push(<div key={`empty-${i}`} className="h-16 rounded-xl bg-slate-50/50" />);
  }

  // Days
  for (let d = 1; d <= daysInMonth; d++) {
    const padD = String(d).padStart(2, "0");
    const padM = String(month).padStart(2, "0");
    const dateStr = `${year}-${padM}-${padD}`;
    const dayInfo = monthlyData.daily_completion_map[dateStr];
    const isSelected = dateStr === selectedDate;

    let dotColor = "bg-slate-200";
    if (dayInfo?.status === "full") dotColor = "bg-emerald-500";
    else if (dayInfo?.status === "partial") dotColor = "bg-amber-400";
    else if (dayInfo?.status === "none") dotColor = "bg-rose-300";
    else if (dayInfo?.status === "future") dotColor = "bg-slate-100";

    cells.push(
      <button
        key={dateStr}
        onClick={() => onSelectDate(dateStr)}
        className={`h-16 p-1.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
          isSelected
            ? "border-teal-500 bg-teal-50/70 shadow-xs ring-2 ring-teal-500/20"
            : "border-slate-200 bg-white hover:bg-slate-50"
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-bold text-navy-900">{d}</span>
          <span className={`w-2 h-2 rounded-full ${dotColor}`} />
        </div>

        <div className="text-[10px] text-slate-500">
          {dayInfo?.is_future ? (
            <span className="text-slate-300">—</span>
          ) : (
            <span className="font-semibold">{dayInfo?.completion_percentage ?? 0}%</span>
          )}
        </div>
      </button>
    );
  }

  return cells;
}

// -----------------------------------------------------------------------------
// Helper: Render SVG Trend Chart
// -----------------------------------------------------------------------------
function renderTrendChart(trendsData: ProgressTrends | null, concernKey: string) {
  if (!trendsData || !trendsData.analysis_trend || trendsData.analysis_trend.length === 0) {
    return (
      <div className="text-center py-8 text-xs text-slate-400">
        No longitudinal visual data points recorded for this range.
      </div>
    );
  }

  const points = trendsData.analysis_trend;
  const values = points.map((p) => (p.scores && p.scores[concernKey] ? p.scores[concernKey] : 0.2));
  const maxV = Math.max(...values, 0.5);
  const minV = Math.min(...values, 0.05);

  const width = 600;
  const height = 120;
  const padding = 20;

  const coords = values.map((val, idx) => {
    const x = padding + (idx / Math.max(values.length - 1, 1)) * (width - 2 * padding);
    const y = height - padding - ((val - minV) / Math.max(maxV - minV, 0.01)) * (height - 2 * padding);
    return { x, y, val };
  });

  const pathD = coords.reduce((acc, curr, idx) => {
    return idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`;
  }, "");

  return (
    <div className="space-y-3">
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-32 stroke-teal-600 fill-none">
          {/* Grid lines */}
          <line
            x1={padding}
            y1={height - padding}
            x2={width - padding}
            y2={height - padding}
            stroke="#e2e8f0"
            strokeWidth="1"
          />
          <line
            x1={padding}
            y1={padding}
            x2={width - padding}
            y2={padding}
            stroke="#e2e8f0"
            strokeWidth="1"
          />

          {/* Area fill */}
          {coords.length > 1 && (
            <path
              d={`${pathD} L ${coords[coords.length - 1].x} ${height - padding} L ${coords[0].x} ${
                height - padding
              } Z`}
              fill="rgba(13, 148, 136, 0.08)"
              stroke="none"
            />
          )}

          {/* Line */}
          <path d={pathD} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {/* Circles */}
          {coords.map((c, i) => (
            <circle key={i} cx={c.x} cy={c.y} r="4" fill="#0d9488" stroke="#ffffff" strokeWidth="2" />
          ))}
        </svg>
      </div>

      {/* Point Date Labels */}
      <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold px-2">
        <span>Scan 1 ({points[0]?.date_label || "Start"})</span>
        <span>Latest Scan ({points[points.length - 1]?.date_label || "Latest"})</span>
      </div>
    </div>
  );
}

