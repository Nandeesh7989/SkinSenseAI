"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { PasswordStrengthMeter } from "@/components/ui/PasswordStrengthMeter";
import { validateRegistrationForm } from "@/lib/validation/auth";
import { registerUser } from "@/lib/auth/auth-service";
import { Eye, EyeOff, User, Mail, Lock, CheckCircle2, ArrowRight, ShieldCheck } from "lucide-react";

export const RegisterForm: React.FC = () => {
  const router = useRouter();

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear specific field error as user types
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (serverError) setServerError(null);
  };

  const handleQuickFill = () => {
    setFormData({
      fullName: "Dr. Elena Vance",
      email: "elena.vance@skinsense.ai",
      password: "SkinSense@2026Safe",
      confirmPassword: "SkinSense@2026Safe",
    });
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const validation = validateRegistrationForm(formData);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setIsLoading(true);

    try {
      const result = await registerUser(formData);

      if (!result.success || !result.user) {
        setServerError(result.error || "Registration could not be completed. Please try again.");
        setIsLoading(false);
        return;
      }

      setIsSuccess(true);
      // Wait a moment to show success state before proceeding to onboarding
      setTimeout(() => {
        router.push("/onboarding");
      }, 900);
    } catch {
      setServerError("An unexpected error occurred. Please try again.");
      setIsLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="text-center py-8 px-4 space-y-4 animate-fadeIn">
        <div className="w-16 h-16 rounded-full bg-mint-100 text-mint-600 flex items-center justify-center mx-auto ring-8 ring-mint-50">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-bold text-navy-900">Account Created Successfully!</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Welcome to SkinSense AI. Initializing your clinical profile questionnaire...
          </p>
        </div>
        <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto pt-4" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left">
      {serverError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <span className="font-semibold">Notice:</span> {serverError}
        </div>
      )}

      {/* Full Name */}
      <Input
        label="Full Name"
        name="fullName"
        placeholder="e.g. Sarah Jenkins"
        value={formData.fullName}
        onChange={handleChange}
        error={errors.fullName}
        leftIcon={<User className="w-4 h-4" />}
        autoComplete="name"
      />

      {/* Email */}
      <Input
        label="Email Address"
        type="email"
        name="email"
        placeholder="sarah.jenkins@example.com"
        value={formData.email}
        onChange={handleChange}
        error={errors.email}
        leftIcon={<Mail className="w-4 h-4" />}
        autoComplete="email"
      />

      {/* Password */}
      <div>
        <Input
          label="Create Password"
          type={showPassword ? "text" : "password"}
          name="password"
          placeholder="Min. 8 characters"
          value={formData.password}
          onChange={handleChange}
          error={errors.password}
          leftIcon={<Lock className="w-4 h-4" />}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="text-slate-400 hover:text-slate-600 transition-colors focus:outline-none"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
          autoComplete="new-password"
        />
        <PasswordStrengthMeter password={formData.password} />
      </div>

      {/* Confirm Password */}
      <Input
        label="Confirm Password"
        type={showConfirmPassword ? "text" : "password"}
        name="confirmPassword"
        placeholder="Repeat your password"
        value={formData.confirmPassword}
        onChange={handleChange}
        error={errors.confirmPassword}
        leftIcon={<Lock className="w-4 h-4" />}
        rightIcon={
          <button
            type="button"
            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            className="text-slate-400 hover:text-slate-600 transition-colors focus:outline-none"
            tabIndex={-1}
          >
            {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        }
        autoComplete="new-password"
      />

      {/* Submit Button */}
      <div className="pt-2">
        <Button
          type="submit"
          variant="teal"
          size="lg"
          className="w-full"
          isLoading={isLoading}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Create SkinSense Account
        </Button>
      </div>

      {/* Demo helper */}
      <div className="flex items-center justify-between pt-2 text-xs text-slate-500 border-t border-slate-100">
        <button
          type="button"
          onClick={handleQuickFill}
          className="text-teal-600 hover:text-teal-700 font-medium underline underline-offset-2"
        >
          Auto-fill sample data
        </button>
        <div className="flex items-center gap-1 text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
          <span>PostgreSQL Auth Ready</span>
        </div>
      </div>

      <div className="text-center pt-2 text-xs text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-teal-600 hover:text-teal-700">
          Sign In
        </Link>
      </div>
    </form>
  );
};
