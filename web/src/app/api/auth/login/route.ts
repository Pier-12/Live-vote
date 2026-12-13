import { NextResponse } from "next/server";
import { TOKEN_COOKIE, requestToken, tokenCookieOptions } from "@/lib/server-api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  const { token, status } = await requestToken(email, password);
  if (!token) {
    if (status === 0) return NextResponse.json({ error: "API injoignable" }, { status: 502 });
    if (status === 401) return NextResponse.json({ error: "Email ou mot de passe incorrect" }, { status: 401 });
    return NextResponse.json({ error: "Connexion impossible" }, { status: 502 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(TOKEN_COOKIE, token, tokenCookieOptions());
  return response;
}
