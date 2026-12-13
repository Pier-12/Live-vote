import { cookies } from "next/headers";

// Ces fonctions ne s'exécutent que côté serveur (Server Components et Route Handlers).
export const API_URL = process.env.API_URL ?? "http://localhost:8000";
export const TOKEN_COOKIE = "livevote_token";

export type CurrentUser = { id: number; email: string; name: string };

/** Cookie httpOnly : le JWT n'est jamais lisible par le JavaScript du navigateur. */
export function tokenCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60, // même durée que le token Lexik par défaut (1 h)
  };
}

export async function getToken(): Promise<string | undefined> {
  return (await cookies()).get(TOKEN_COOKIE)?.value;
}

/** Demande un JWT à Symfony. status = 0 si l'API est injoignable. */
export async function requestToken(
  email: string,
  password: string,
): Promise<{ token?: string; status: number }> {
  try {
    const res = await fetch(`${API_URL}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    return { token: data?.token, status: res.status };
  } catch {
    return { status: 0 };
  }
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = await getToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_URL}/api/me`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as CurrentUser;
  } catch {
    return null;
  }
}
