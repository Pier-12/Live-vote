"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { STATUS_LABELS, TYPE_LABELS, TYPES_WITH_OPTIONS } from "@/lib/labels";
import type { LiveSession, Question, QuestionType, SessionStatus } from "@/lib/types";
import { dangerBtn, inputClass, primaryBtn, secondaryBtn } from "@/lib/ui";

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();

  const [session, setSession] = useState<LiveSession | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Formulaire de question (création ou modification)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [type, setType] = useState<QuestionType>("qcm");
  const [text, setText] = useState("");
  const [optionsText, setOptionsText] = useState("");
  const [saving, setSaving] = useState(false);

  const withOptions = TYPES_WITH_OPTIONS.includes(type);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api<LiveSession>(`sessions/${id}`), api<Question[]>(`sessions/${id}/questions`)])
      .then(([s, q]) => {
        if (cancelled) return;
        setSession(s);
        setTitle(s.title);
        setQuestions(q);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  function flash(message: string) {
    setNotice(message);
    setTimeout(() => setNotice(null), 2000);
  }

  async function updateSession(changes: { title?: string; status?: SessionStatus }) {
    if (!session) return;
    try {
      const updated = await api<LiveSession>(`sessions/${session.id}`, {
        method: "PUT",
        body: { title: (changes.title ?? session.title).trim(), status: changes.status ?? session.status },
      });
      setSession(updated);
      setTitle(updated.title);
      setError(null);
      flash("Modifications enregistrées");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function resetForm() {
    setEditingId(null);
    setType("qcm");
    setText("");
    setOptionsText("");
  }

  function startEdit(q: Question) {
    setEditingId(q.id);
    setType(q.type);
    setText(q.text);
    setOptionsText(q.options.join("\n"));
    document.getElementById("question-form")?.scrollIntoView({ behavior: "smooth" });
  }

  async function submitQuestion(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const body = {
      type,
      text: text.trim(),
      options: withOptions
        ? optionsText
            .split("\n")
            .map((o) => o.trim())
            .filter(Boolean)
        : [],
    };
    try {
      if (editingId) {
        await api<Question>(`questions/${editingId}`, { method: "PUT", body });
      } else {
        await api<Question>(`sessions/${id}/questions`, { method: "POST", body });
      }
      resetForm();
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteQuestion(q: Question) {
    if (!confirm("Supprimer cette question ?")) return;
    try {
      await api(`questions/${q.id}`, { method: "DELETE" });
      if (editingId === q.id) resetForm();
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!session) {
    return error ? (
      <div>
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">
          ← Retour à mes sessions
        </Link>
      </div>
    ) : (
      <p className="text-sm text-slate-500">Chargement…</p>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <Link href="/dashboard" className="text-sm text-indigo-600 hover:underline">
          ← Mes sessions
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSession({ title });
            }}
            className="flex min-w-0 flex-1 gap-2"
          >
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={150}
              aria-label="Titre de la session"
              className={`${inputClass} mt-0 text-lg font-semibold`}
            />
            <button type="submit" disabled={title.trim() === session.title} className={secondaryBtn}>
              Renommer
            </button>
          </form>

          <div className="flex items-center gap-4">
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-center">
              <p className="text-xs text-slate-500">Code à donner au public</p>
              <p className="font-mono text-2xl font-bold tracking-[0.3em]">{session.code}</p>
            </div>
            {session.status !== "ended" && (
              <Link href={`/sessions/${session.id}/live`} className={primaryBtn}>
                Lancer la session
              </Link>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <label className="text-sm font-medium" htmlFor="status">
            Statut
          </label>
          <select
            id="status"
            value={session.status}
            onChange={(e) => updateSession({ status: e.target.value as SessionStatus })}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            {(Object.keys(STATUS_LABELS) as SessionStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          {notice && <span className="text-sm text-green-700">{notice}</span>}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <section>
        <h2 className="text-lg font-semibold">
          Questions <span className="text-slate-400">({questions.length})</span>
        </h2>

        {questions.length === 0 && (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            Aucune question. Ajoute la première avec le formulaire ci-dessous.
          </p>
        )}

        <ol className="mt-3 space-y-3">
          {questions.map((q) => (
            <li key={q.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {q.position}. {TYPE_LABELS[q.type]}
                  </p>
                  <p className="mt-1 font-medium">{q.text}</p>
                  {q.options.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {q.options.map((o, i) => (
                        <li key={i} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                          {o}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <button onClick={() => startEdit(q)} className={secondaryBtn}>
                    Modifier
                  </button>
                  <button onClick={() => deleteQuestion(q)} className={dangerBtn}>
                    Supprimer
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="question-form" className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">{editingId ? "Modifier la question" : "Ajouter une question"}</h2>

        <form onSubmit={submitQuestion} className="mt-4 space-y-4">
          <label className="block text-sm font-medium">
            Type
            <select
              value={type}
              onChange={(e) => setType(e.target.value as QuestionType)}
              className={inputClass}
            >
              {(Object.keys(TYPE_LABELS) as QuestionType[]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium">
            Question
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
              maxLength={300}
              placeholder="Quel framework préfères-tu ?"
              className={inputClass}
            />
          </label>

          {withOptions && (
            <label className="block text-sm font-medium">
              Options
              <textarea
                value={optionsText}
                onChange={(e) => setOptionsText(e.target.value)}
                rows={4}
                placeholder={"Une option par ligne (2 à 8)\nNext.js\nNuxt\nSvelteKit"}
                className={inputClass}
              />
            </label>
          )}

          <div className="flex gap-2">
            <button type="submit" disabled={saving || !text.trim()} className={primaryBtn}>
              {saving ? "Enregistrement…" : editingId ? "Enregistrer" : "Ajouter la question"}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className={secondaryBtn}>
                Annuler
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
