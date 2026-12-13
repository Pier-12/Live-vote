import { NextResponse } from "next/server";
import { TOKEN_COOKIE, tokenCookieOptions } from "@/lib/server-api";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(TOKEN_COOKIE, "", { ...tokenCookieOptions(), maxAge: 0 });
  return response;
}
