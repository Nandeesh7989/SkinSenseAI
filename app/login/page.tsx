import React from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { Card } from "@/components/ui/Card";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { Sparkles } from "lucide-react";

export const metadata = {
  title: "Sign In — SkinSense AI",
  description: "Sign in to access your SkinSense AI skin profile and dashboard.",
};

export default function LoginPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-navy-900 text-teal-400 flex items-center justify-center mx-auto shadow-soft">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Sign In to SkinSense AI
          </h1>
          <p className="text-xs text-slate-500">
            Access your clinical skin profile, concern log, and progress
          </p>
        </div>

        {/* Card Form */}
        <Card className="p-6 sm:p-8 bg-white border-slate-200/80 shadow-soft">
          <LoginForm />
        </Card>

        {/* Clinical Disclaimer */}
        <DisclaimerBanner variant="inline" />
      </div>
    </div>
  );
}
