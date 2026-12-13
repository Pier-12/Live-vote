import { NextResponse } from "next/server";
import { API_URL, TOKEN_COOKIE, requestToken, tokenCookieOptions } from "@/lib/server-api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const name = String(body.name ?? "").trim();

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email, password, name }),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ error: "API injoignable" }, { status: 502 });
  }

  // Erreurs de validation (422), email déjà pris (409)... : on les renvoie telles quelles au formulaire.
  if (res.status !== 201) {
    const data = await res.json().catch(() => null);
    return NextResponse.json(data ?? { error: "Inscription impossible" }, { status: res.status });
  }

  // Compte créé : connexion automatique.
  const { token } = await requestToken(email, password);
  const response = NextResponse.json({ ok: true }, { status: 200 });
  if (token) response.cookies.set(TOKEN_COOKIE, token, tokenCookieOptions());
  return response;
}
