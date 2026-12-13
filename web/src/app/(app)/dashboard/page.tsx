"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/labels";
import type { LiveSession } from "@/lib/types";
import { dangerBtn, inputClass, primaryBtn, secondaryBtn } from "@/lib/ui";

export default function DashboardPage() {
  const [sessions, setSessions] = useState<LiveSession[] | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    api<LiveSession[]>("sessions")
      .then((data) => {
        if (cancelled) return;
        setSessions(data);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await api<LiveSession>("sessions", { method: "POST", body: { title: title.trim() } });
      setTitle("");
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  async function onDelete(s: LiveSession) {
    if (!confirm(`Supprimer « ${s.title} » et toutes ses questions ?`)) return;
    try {
      await api(`sessions/${s.id}`, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">Mes sessions</h1>

      <form onSubmit={onCreate} className="mt-6 flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Titre de la nouvelle session (ex : Cours de JavaScript)"
          maxLength={150}
          className={`${inputClass} mt-0 flex-1`}
        />
        <button type="submit" disabled={creating || !title.trim()} className={primaryBtn}>
          {creating ? "Création…" : "Créer"}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6">
        {sessions === null && !error && <p className="text-sm text-slate-500">Chargement…</p>}

        {sessions?.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Aucune session pour l&apos;instant. Crée la première avec le champ ci-dessus.
          </p>
        )}

        <ul className="space-y-3">
          {sessions?.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4"
            >
              <div className="min-w-0">
                <Link href={`/sessions/${s.id}`} className="block truncate font-medium hover:text-indigo-600">
                  {s.title}
                </Link>
                <p className="mt-1 text-sm text-slate-500">
                  Code <span className="font-mono font-semibold tracking-widest text-slate-800">{s.code}</span> ·{" "}
                  {s.questionCount} question{s.questionCount > 1 ? "s" : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[s.status]}`}>
                  {STATUS_LABELS[s.status]}
                </span>
                <Link href={`/sessions/${s.id}`} className={secondaryBtn}>
                  Ouvrir
                </Link>
                <button onClick={() => onDelete(s)} className={dangerBtn}>
                  Supprimer
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
