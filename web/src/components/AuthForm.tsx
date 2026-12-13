"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { messageFrom } from "@/lib/api";
import { inputClass, primaryBtn } from "@/lib/ui";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isRegister = mode === "register";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.currentTarget).entries());
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(messageFrom(data, "Une erreur est survenue"));
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Impossible de joindre le serveur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">LiveVote</h1>
        <p className="mt-1 text-sm text-slate-500">
          {isRegister ? "Crée ton compte animateur" : "Connecte-toi pour gérer tes sessions"}
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {isRegister && (
            <label className="block text-sm font-medium">
              Nom
              <input name="name" required maxLength={100} autoComplete="name" className={inputClass} />
            </label>
          )}
          <label className="block text-sm font-medium">
            Email
            <input name="email" type="email" required autoComplete="email" className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Mot de passe
            <input
              name="password"
              type="password"
              required
              minLength={isRegister ? 8 : undefined}
              autoComplete={isRegister ? "new-password" : "current-password"}
              className={inputClass}
            />
            {isRegister && <span className="mt-1 block text-xs font-normal text-slate-500">8 caractères minimum</span>}
          </label>

          {error && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className={`${primaryBtn} w-full`}>
            {loading ? "Patiente…" : isRegister ? "Créer mon compte" : "Se connecter"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500">
          {isRegister ? "Déjà un compte ?" : "Pas encore de compte ?"}{" "}
          <Link href={isRegister ? "/login" : "/register"} className="font-medium text-indigo-600 hover:underline">
            {isRegister ? "Se connecter" : "S'inscrire"}
          </Link>
        </p>
      </div>
    </div>
  );
}
