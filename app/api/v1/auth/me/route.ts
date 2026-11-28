import { NextResponse } from "next/server";
import { verifyServerToken } from "@/lib/db/server-auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { detail: "Authentication required." },
        { status: 401 }
      );
    }

    const token = authHeader.substring(7);

    // 1. Try forwarding to FastAPI backend if available
    const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const fastApiResponse = await fetch(`${backendUrl}/api/v1/auth/me`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (fastApiResponse.ok) {
        const data = await fastApiResponse.json();
        return NextResponse.json(data, { status: fastApiResponse.status });
      }
    } catch {
      // Backend unreachable, continue to server-side validation
    }

    // 2. Validate with resilient server-side authentication
    const userPayload = verifyServerToken(token);
    if (!userPayload) {
      return NextResponse.json(
        { detail: "Invalid or expired session token." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      id: userPayload.id,
      name: userPayload.name,
      email: userPayload.email,
      created_at: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[API me] Error:", err);
    return NextResponse.json(
      { detail: "Internal server error." },
      { status: 500 }
    );
  }
}
