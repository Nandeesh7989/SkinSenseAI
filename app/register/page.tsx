import React from "react";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { Card } from "@/components/ui/Card";
import { DisclaimerBanner } from "@/components/ui/DisclaimerBanner";
import { Sparkles, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Create Account — SkinSense AI",
  description: "Join SkinSense AI to create your clinical dermatological profile.",
};

export default function RegisterPage() {
  return (
    <div className="min-h-[85vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-navy-900 text-teal-400 flex items-center justify-center mx-auto shadow-soft">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            Create Your SkinSense AI Account
          </h1>
          <p className="text-xs text-slate-500">
            Phase 1 Onboarding • Secure Dermatological Profile Creation
          </p>
        </div>

        {/* Card Form */}
        <Card className="p-6 sm:p-8 bg-white border-slate-200/80 shadow-soft">
          <RegisterForm />
        </Card>

        {/* Clinical Disclaimer */}
        <DisclaimerBanner variant="inline" />
      </div>
    </div>
  );
}
