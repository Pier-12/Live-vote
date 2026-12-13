import { NextResponse } from "next/server";
import { getToken } from "@/lib/server-api";

/**
 * Donne au navigateur le JWT de l'utilisateur connecté, uniquement pour s'authentifier auprès du
 * serveur temps réel (WebSocket sur une autre origine, qui ne reçoit pas le cookie httpOnly).
 * Compromis assumé : le token est lisible par le JavaScript de la page animateur pendant la session.
 * Les routes d'API normales continuent de passer par le proxy, sans exposer le token.
 */
export async function GET() {
  const token = await getToken();
  if (!token) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  return NextResponse.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
