import React from "react";
import { DashboardView } from "@/components/dashboard/DashboardView";

export const metadata = {
  title: "Clinical Dashboard — SkinSense AI",
  description:
    "SkinSense AI clinical management console, skin profile metrics, and progress tracking.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
