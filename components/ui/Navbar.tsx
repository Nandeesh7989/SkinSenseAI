"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getCurrentUser, logoutUser } from "@/lib/auth/auth-service";
import { User } from "@/types/user";
import { Button } from "./Button";
import { Sparkles, Shield, UserCircle, LogOut, LayoutDashboard, ChevronRight } from "lucide-react";

export const Navbar: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setUser(getCurrentUser());
  }, [pathname]);

  const handleLogout = async () => {
    await logoutUser();
    setUser(null);
    router.push("/");
  };

  const isAuthPage = pathname === "/login" || pathname === "/register";

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-md transition-all">
      <div className="max-w-7xl mx-auto flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-navy-900 via-navy-800 to-teal-700 flex items-center justify-center text-white shadow-soft group-hover:scale-105 transition-transform duration-200">
            <Sparkles className="w-5 h-5 text-teal-300" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-lg font-bold tracking-tight text-navy-900">
                SkinSense
              </span>
              <span className="text-xs font-black uppercase px-1.5 py-0.5 rounded-md bg-teal-500/10 text-teal-700 border border-teal-500/20">
                AI
              </span>
            </div>
            <span className="text-[10px] text-slate-500 hidden sm:block tracking-wide">
              Clinical Derm-Tech Platform
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <Link
            href="/"
            className="hover:text-teal-600 transition-colors py-1"
          >
            Overview
          </Link>
          <a
            href="/#features"
            className="hover:text-teal-600 transition-colors py-1"
          >
            AI Engine
          </a>
          <a
            href="/#how-it-works"
            className="hover:text-teal-600 transition-colors py-1"
          >
            How It Works
          </a>
          <Link
            href="/onboarding"
            className="hover:text-teal-600 transition-colors py-1"
          >
            Questionnaire
          </Link>
        </nav>

        {/* Right CTA / Auth Status */}
        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2">
              <Link href="/dashboard">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<LayoutDashboard className="w-4 h-4 text-teal-600" />}
                >
                  Dashboard
                </Button>
              </Link>
              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-navy-100 text-navy-800 flex items-center justify-center font-bold text-xs uppercase">
                  {user.name.charAt(0)}
                </div>
                <button
                  onClick={handleLogout}
                  title="Sign Out"
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {!isAuthPage && (
                <Link href="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
              )}
              <Link href="/register">
                <Button
                  variant="teal"
                  size="sm"
                  rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
                >
                  Get Started
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
