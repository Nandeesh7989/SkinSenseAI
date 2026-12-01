import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function proxyRequest(
  req: NextRequest,
  context: { params: { slug: string[] } }
) {
  const configuredBackend = process.env.BACKEND_API_URL?.trim();
  const baseUrl = configuredBackend || "http://127.0.0.1:8000";
  const slugPath = (context.params.slug || []).join("/");
  const search = req.nextUrl.search || "";
  const targetUrl = `${baseUrl.replace(/\/+$/, "")}/api/v1/${slugPath}${search}`;

  const timeoutMs = configuredBackend ? 25000 : 8000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const forwardHeaders = new Headers();
    const authHeader = req.headers.get("authorization");
    if (authHeader) forwardHeaders.set("authorization", authHeader);
    const contentType = req.headers.get("content-type");
    if (contentType) forwardHeaders.set("content-type", contentType);

    const hasBody = !["GET", "HEAD"].includes(req.method.toUpperCase());
    const body = hasBody ? await req.arrayBuffer() : undefined;

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: body ? Buffer.from(body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const respBody = await upstream.arrayBuffer();
    const respHeaders = new Headers();
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) respHeaders.set("content-type", upstreamType);

    return new NextResponse(respBody, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    return NextResponse.json(
      {
        detail: "FastAPI CV backend service unavailable.",
        proxy_fallback: true,
      },
      { status: 503 }
    );
  }
}

export async function GET(req: NextRequest, ctx: { params: { slug: string[] } }) {
  return proxyRequest(req, ctx);
}
export async function POST(req: NextRequest, ctx: { params: { slug: string[] } }) {
  return proxyRequest(req, ctx);
}
export async function PUT(req: NextRequest, ctx: { params: { slug: string[] } }) {
  return proxyRequest(req, ctx);
}
export async function PATCH(req: NextRequest, ctx: { params: { slug: string[] } }) {
  return proxyRequest(req, ctx);
}
export async function DELETE(req: NextRequest, ctx: { params: { slug: string[] } }) {
  return proxyRequest(req, ctx);
}
