"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { validateLoginForm } from "@/lib/validation/auth";
import { loginUser } from "@/lib/auth/auth-service";
import { getUserProfile } from "@/lib/api/profile-service";
import { Eye, EyeOff, Mail, Lock, ArrowRight, ShieldCheck } from "lucide-react";

export const LoginForm: React.FC = () => {
  const router = useRouter();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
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
      email: "elena.vance@skinsense.ai",
      password: "SkinSense@2026Safe",
    });
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const validation = validateLoginForm(formData);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setIsLoading(true);

    try {
      const result = await loginUser(formData);

      if (!result.success || !result.user) {
        setServerError(result.error || "Authentication failed. Please verify your credentials.");
        setIsLoading(false);
        return;
      }

      // Check if user already has a completed profile
      const profile = getUserProfile();
      if (profile && profile.skinType) {
        router.push("/dashboard");
      } else {
        router.push("/onboarding");
      }
    } catch {
      setServerError("Unable to connect to the authentication service. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left">
      {serverError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <span className="font-semibold">Notice:</span> {serverError}
        </div>
      )}

      {/* Email */}
      <Input
        label="Email Address"
        type="email"
        name="email"
        placeholder="doctor.elena@example.com"
        value={formData.email}
        onChange={handleChange}
        error={errors.email}
        leftIcon={<Mail className="w-4 h-4" />}
        autoComplete="email"
      />

      {/* Password */}
      <Input
        label="Password"
        type={showPassword ? "text" : "password"}
        name="password"
        placeholder="Enter your password"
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
        autoComplete="current-password"
      />

      <div className="flex items-center justify-between text-xs text-slate-500">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            defaultChecked
            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
          />
          <span>Remember this device</span>
        </label>
        <span className="text-teal-600 hover:text-teal-700 cursor-pointer font-medium">
          Forgot password?
        </span>
      </div>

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
          Sign In to SkinSense
        </Button>
      </div>

      {/* Demo helper */}
      <div className="flex items-center justify-between pt-2 text-xs text-slate-500 border-t border-slate-100">
        <button
          type="button"
          onClick={handleQuickFill}
          className="text-teal-600 hover:text-teal-700 font-medium underline underline-offset-2"
        >
          Fill demo credentials
        </button>
        <div className="flex items-center gap-1 text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
          <span>Encrypted Session</span>
        </div>
      </div>

      <div className="text-center pt-2 text-xs text-slate-500">
        New to SkinSense AI?{" "}
        <Link href="/register" className="font-semibold text-teal-600 hover:text-teal-700">
          Create an account
        </Link>
      </div>
    </form>
  );
};
