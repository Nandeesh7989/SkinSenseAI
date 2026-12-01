import { NextRequest, NextResponse } from "next/server";
import { loginServerUser, VAULT_COOKIE_NAME } from "@/lib/db/server-auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { detail: "Email and password are required." },
        { status: 400 }
      );
    }

    // 1. Try forwarding to FastAPI backend if configured or running locally
    const configuredBackend = process.env.BACKEND_API_URL?.trim();
    const backendUrl = configuredBackend || "http://127.0.0.1:8000";
    const timeoutMs = configuredBackend ? 20000 : 1200;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const fastApiResponse = await fetch(`${backendUrl}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const data = await fastApiResponse.json().catch(() => ({}));
      if (fastApiResponse.ok || (fastApiResponse.status >= 400 && fastApiResponse.status < 500)) {
        return NextResponse.json(data, { status: fastApiResponse.status });
      }
    } catch {
      // Backend unreachable, continue to server-side authentication
    }

    // 2. Resilient server-side authentication with encrypted HttpOnly vault fallback
    const existingVault = req.cookies.get(VAULT_COOKIE_NAME)?.value;
    const result = loginServerUser(email, password, existingVault);

    if (!result.success) {
      return NextResponse.json({ detail: result.error }, { status: 401 });
    }

    const response = NextResponse.json({
      access_token: result.token,
      token_type: "bearer",
      user: result.user,
    });

    if (result.vaultCookie) {
      response.cookies.set(VAULT_COOKIE_NAME, result.vaultCookie, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30, // Refresh 30-day persistence on login
      });
    }

    return response;
  } catch (err: any) {
    console.error("[API login] Error:", err);
    return NextResponse.json(
      { detail: "Internal server error during authentication." },
      { status: 500 }
    );
  }
}
