import { NextResponse } from "next/server";
import { registerServerUser } from "@/lib/db/server-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { full_name, email, password } = body;

    if (!email || !password || !full_name) {
      return NextResponse.json(
        { detail: "Full name, email, and password are required." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { detail: "Password must be at least 8 characters in length." },
        { status: 400 }
      );
    }

    // 1. Try forwarding to FastAPI backend if available
    const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const fastApiResponse = await fetch(`${backendUrl}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (fastApiResponse.ok) {
        const data = await fastApiResponse.json();
        return NextResponse.json(data, { status: fastApiResponse.status });
      } else if (fastApiResponse.status === 400) {
        const data = await fastApiResponse.json().catch(() => ({}));
        return NextResponse.json(data, { status: 400 });
      }
    } catch {
      // Backend unreachable, continue to server-side registration
    }

    // 2. Resilient server-side registration
    const result = registerServerUser(full_name, email, password);

    if (!result.success) {
      return NextResponse.json({ detail: result.error }, { status: 400 });
    }

    return NextResponse.json(
      {
        access_token: result.token,
        token_type: "bearer",
        user: result.user,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("[API register] Error:", err);
    return NextResponse.json(
      { detail: "Internal server error during registration." },
      { status: 500 }
    );
  }
}
