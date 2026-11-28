import React from "react";
import Link from "next/link";
import { Sparkles, ShieldCheck, Database, Cpu } from "lucide-react";
import { DisclaimerBanner } from "./DisclaimerBanner";

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-slate-200/80 bg-white pt-12 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Column */}
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-navy-900 flex items-center justify-center text-teal-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-bold text-lg text-navy-900">SkinSense AI</span>
            </div>
            <p className="text-sm text-slate-500 max-w-md leading-relaxed">
              Intelligent Personalized Skincare Analysis & Recommendation Platform. Built on clinical dermatological taxonomies and advanced computer vision architectures.
            </p>
            <div className="flex items-center gap-4 pt-2 text-xs text-slate-500">
              <span className="flex items-center gap-1.5 text-teal-700 font-medium">
                <ShieldCheck className="w-4 h-4 text-teal-600" /> HIPAA & RLS Secure
              </span>
              <span className="flex items-center gap-1.5 text-navy-700 font-medium">
                <Database className="w-4 h-4 text-navy-600" /> PostgreSQL & Supabase
              </span>
              <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                <Cpu className="w-4 h-4 text-slate-600" /> FastAPI Core
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Platform Flow</h4>
            <ul className="space-y-2 text-sm text-slate-500">
              <li>
                <Link href="/register" className="hover:text-teal-600 transition-colors">
                  Get Started
                </Link>
              </li>
              <li>
                <Link href="/onboarding" className="hover:text-teal-600 transition-colors">
                  Skin Questionnaire
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-teal-600 transition-colors">
                  Clinical Dashboard
                </Link>
              </li>
              <li>
                <Link href="/skin-analysis" className="hover:text-teal-600 transition-colors">
                  Skin Image Analysis
                </Link>
              </li>
              <li>
                <Link href="/dashboard/skin-twin" className="hover:text-teal-600 transition-colors">
                  Skin Digital Twin
                </Link>
              </li>
              <li>
                <Link href="/dashboard/assistant" className="hover:text-teal-600 transition-colors">
                  AI Skincare Assistant
                </Link>
              </li>
            </ul>
          </div>

          {/* Technical Info */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Engineering</h4>
            <ul className="space-y-2 text-sm text-slate-500">
              <li>Next.js 14 & TypeScript</li>
              <li>Tailwind CSS Design System</li>
              <li>FastAPI Microservice Backend</li>
              <li>Supabase Row Level Security</li>
            </ul>
          </div>
        </div>

        {/* Clinical Disclaimer Banner */}
        <DisclaimerBanner variant="inline" />

        {/* Copyright */}
        <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <p>© {new Date().getFullYear()} SkinSense AI Platform. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span className="hover:text-slate-600 cursor-pointer">Privacy Policy</span>
            <span className="hover:text-slate-600 cursor-pointer">Terms of Clinical Guidance</span>
            <span className="hover:text-slate-600 cursor-pointer">Security Standards</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
