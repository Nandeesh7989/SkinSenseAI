import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/ui/Navbar";
import { Footer } from "@/components/ui/Footer";

export const metadata: Metadata = {
  title: "SkinSense AI — Intelligent Personalized Skincare Platform",
  description:
    "Intelligent Personalized Skincare Analysis & Recommendation Platform. Evidence-based dermatology onboarding, barrier analysis, and ingredient matching.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="font-sans min-h-screen flex flex-col justify-between selection:bg-teal-500 selection:text-white">
        <Navbar />
        <div className="flex-1">{children}</div>
        <Footer />
      </body>
    </html>
  );
}
