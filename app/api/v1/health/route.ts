import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "healthy",
    version: "12.0.0",
    service: "SkinSense AI Platform",
    timestamp: new Date().toISOString(),
  });
}
