"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import ResultsView, { type Results } from "@/components/ResultsView";
import { api, errorMessage } from "@/lib/api";
import { TYPE_LABELS } from "@/lib/labels";
import type { LiveSession, Question } from "@/lib/types";
import { dangerBtn, primaryBtn, secondaryBtn } from "@/lib/ui";

const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:3001";

type Phase = "idle" | "open" | "closed";
type LiveState = {
  phase: Phase;
  question: { id: number; type: string; text: string; options: string[]; position: number } | null;
  results: Results | null;
};
type Ack<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

export default function LivePage() {
  const { id } = useParams<{ id: string }>();
  const socketRef = useRef<Socket | null>(null);

  const [session, setSession] = useState<LiveSession | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [live, setLive] = useState<LiveState>({ phase: "idle", question: null, results: null });
  const [presence, setPresence] = useState(0);
  const [connected, setConnected] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;

    (async () => {
      try {
        // La session doit être "live" pour que les participants puissent la rejoindre.
        let s = await api<LiveSession>(`sessions/${id}`);
        if (s.status === "ended") {
          if (!cancelled) {
            setSession(s);
            setEnded(true);
          }
          return;
        }
        if (s.status !== "live") {
          s = await api<LiveSession>(`sessions/${id}`, { method: "PUT", body: { title: s.title, status: "live" } });
        }
        const qs = await api<Question[]>(`sessions/${id}/questions`);

        const tokenRes = await fetch("/api/auth/token");
        if (!tokenRes.ok) throw new Error("Session expirée, reconnecte-toi");
        const { token } = (await tokenRes.json()) as { token: string };
        if (cancelled) return;

        setSession(s);
        setQuestions(qs);

        socket = io(REALTIME_URL);
        socketRef.current = socket;

        socket.on("connect", () => {
          socket!.emit("host_join", { code: s.code, token }, (res: Ack<{ state: LiveState; presence: number }>) => {
            if (!res.ok) {
              setError(res.error);
              return;
            }
            setConnected(true);
            setError(null);
            setLive(res.state);
            setPresence(res.presence);
          });
        });
        socket.on("disconnect", () => setConnected(false));
        socket.on("connect_error", () => setError("Serveur temps réel injoignable. Est-il lancé ?"));
        socket.on("state_changed", (state: LiveState) => setLive(state));
        socket.on("results_updated", (m: { questionId: number; results: Results }) =>
          setLive((cur) => (cur.question?.id === m.questionId ? { ...cur, results: m.results } : cur)),
        );
        socket.on("presence", (m: { count: number }) => setPresence(m.count));
      } catch (e) {
        if (!cancelled) setError(errorMessage(e));
      }
    })();

    return () => {
      cancelled = true;
      socket?.disconnect();
      socketRef.current = null;
    };
  }, [id]);

  function command(event: "open_question" | "close_question", payload: object = {}) {
    socketRef.current?.emit(event, payload, (res: Ack) => {
      if (!res.ok) setError(res.error);
    });
  }

  async function endSession() {
    if (!session || !confirm("Terminer la session ? Les participants ne pourront plus répondre.")) return;
    try {
      await api<LiveSession>(`sessions/${session.id}`, { method: "PUT", body: { title: session.title, status: "ended" } });
      socketRef.current?.emit("end_session", {}, () => {});
      setEnded(true);
      setLive((cur) => ({ ...cur, phase: "closed" }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (!session) {
    return error ? (
      <div>
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">
          ← Retour à mes sessions
        </Link>
      </div>
    ) : (
      <p className="text-sm text-slate-500">Connexion à la session…</p>
    );
  }

  const joinUrl = `${REALTIME_URL}/?code=${session.code}`;
  const current = live.question;

  return (
    <div className="space-y-6">
      <Link href={`/sessions/${session.id}`} className="text-sm text-indigo-600 hover:underline">
        ← Modifier les questions
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold">{session.title}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Les participants rejoignent sur <span className="font-medium text-slate-700">{joinUrl}</span>
          </p>
          <p className="mt-1 text-sm">
            <span className={`inline-block h-2 w-2 rounded-full ${connected && !ended ? "bg-green-500" : "bg-slate-300"}`} />{" "}
            {ended ? "Session terminée" : connected ? "Connecté" : "Connexion…"} · {presence} participant{presence > 1 ? "s" : ""}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs text-slate-500">Code</p>
          <p data-testid="session-code" className="font-mono text-4xl font-bold tracking-[0.3em]">
            {session.code}
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {ended ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Cette session est terminée.{" "}
          <Link href="/dashboard" className="text-indigo-600 hover:underline">
            Retour à mes sessions
          </Link>
        </p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section>
            <h2 className="text-lg font-semibold">Questions</h2>
            {questions.length === 0 && (
              <p className="mt-3 text-sm text-slate-500">
                Aucune question. <Link href={`/sessions/${session.id}`} className="text-indigo-600 hover:underline">Ajoute-en une</Link>.
              </p>
            )}
            <ol className="mt-3 space-y-3">
              {questions.map((q) => {
                const isCurrent = current?.id === q.id;
                const isOpen = isCurrent && live.phase === "open";
                return (
                  <li
                    key={q.id}
                    className={`rounded-lg border bg-white p-4 ${isCurrent ? "border-indigo-400 ring-1 ring-indigo-200" : "border-slate-200"}`}
                  >
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      {q.position}. {TYPE_LABELS[q.type]}
                      {isCurrent && (isOpen ? " · vote ouvert" : " · vote fermé")}
                    </p>
                    <p className="mt-1 font-medium">{q.text}</p>
                    <div className="mt-3">
                      {isOpen ? (
                        <button disabled={!connected} onClick={() => command("close_question")} className={dangerBtn}>
                          Fermer le vote
                        </button>
                      ) : (
                        <button
                          disabled={!connected}
                          onClick={() => command("open_question", { questionId: q.id })}
                          className={primaryBtn}
                        >
                          {isCurrent ? "Rouvrir" : "Lancer"}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            <button onClick={endSession} className={`${secondaryBtn} mt-6`}>
              Terminer la session
            </button>
          </section>

          <section>
            <h2 className="text-lg font-semibold">Résultats en direct</h2>
            <div className="mt-3 rounded-lg border border-slate-200 bg-white p-5">
              {current ? (
                <>
                  <p className="font-medium">{current.text}</p>
                  <p className="mb-4 mt-1 text-sm text-slate-500">
                    {live.results?.total ?? 0} réponse{(live.results?.total ?? 0) > 1 ? "s" : ""}
                  </p>
                  <ResultsView type={current.type} options={current.options} results={live.results} />
                </>
              ) : (
                <p className="text-sm text-slate-500">Lance une question pour voir les réponses arriver ici.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
