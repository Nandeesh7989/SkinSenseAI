import { NextResponse } from "next/server";
import { loginServerUser } from "@/lib/db/server-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { detail: "Email and password are required." },
        { status: 400 }
      );
    }

    // 1. Try forwarding to FastAPI backend if available
    const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);

      const fastApiResponse = await fetch(`${backendUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (fastApiResponse.ok) {
        const data = await fastApiResponse.json();
        return NextResponse.json(data, { status: 200 });
      }
    } catch {
      // Backend unreachable, continue to server-side authentication
    }

    // 2. Resilient server-side authentication
    const result = loginServerUser(email, password);

    if (!result.success) {
      return NextResponse.json({ detail: result.error }, { status: 401 });
    }

    return NextResponse.json({
      access_token: result.token,
      token_type: "bearer",
      user: result.user,
    });
  } catch (err: any) {
    console.error("[API login] Error:", err);
    return NextResponse.json(
      { detail: "Internal server error during authentication." },
      { status: 500 }
    );
  }
}
