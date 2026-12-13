import { NextResponse } from "next/server";
import { API_URL, getToken } from "@/lib/server-api";

/**
 * Proxy vers l'API Symfony : le navigateur appelle /api/proxy/sessions, ce handler lit le JWT
 * dans le cookie httpOnly et appelle Symfony avec l'en-tête Authorization.
 * Avantages : le token reste invisible du JavaScript du navigateur et il n'y a pas de CORS.
 */
async function forward(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const token = await getToken();
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const { path } = await ctx.params;
  if (path.some((segment) => segment === "." || segment === "..")) {
    return NextResponse.json({ error: "Chemin invalide" }, { status: 400 });
  }

  const search = new URL(request.url).search;
  const target = `${API_URL}/api/${path.map(encodeURIComponent).join("/")}${search}`;
  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(hasBody ? { "Content-Type": "application/json" } : {}),
      },
      body: hasBody ? await request.text() : undefined,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "API injoignable" }, { status: 502 });
  }

  if (upstream.status === 204) return new NextResponse(null, { status: 204 });

  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
  });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
