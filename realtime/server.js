// Serveur temps réel : charge les sessions depuis l'API Symfony, gère les votes en direct.
// Lancer : API_URL=http://localhost:8000 node server.js   (port 3001 par défaut)

const path = require("path");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const CHOICE_TYPES = ["qcm", "poll"];
const MAX_WORD_LENGTH = 40;
const MAX_OPEN_LENGTH = 200;

function createRealtime({
  apiUrl = process.env.API_URL || "http://localhost:8000",
  corsOrigin = process.env.CORS_ORIGIN || "*", // en prod : l'URL Vercel
} = {}) {
  const app = express();
  app.use(express.static(path.join(__dirname, "public")));

  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: corsOrigin } });

  // État en mémoire, par code de session (plus tard : Redis si on veut plusieurs instances).
  // room = { code, session, currentId, phase: "idle" | "open" | "closed", answers: Map<questionId, Map<token, value>> }
  const rooms = new Map();

  // ---------- Appels à l'API Symfony ----------

  async function loadRoom(code, { force = false } = {}) {
    const cached = rooms.get(code);
    if (cached && !force && cached.session.status === "live") return cached;

    const res = await fetch(`${apiUrl}/api/public/sessions/${code}`, { signal: AbortSignal.timeout(5000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`API ${res.status}`);
    const session = await res.json();

    const room = cached ?? { code, currentId: null, phase: "idle", answers: new Map(), ended: false };
    room.session = room.ended ? { ...session, status: "ended" } : session;
    if (!session.questions.some((q) => q.id === room.currentId)) {
      room.currentId = null;
      room.phase = "idle";
    }
    rooms.set(code, room);
    return room;
  }

  /** Vérifie le JWT de l'animateur auprès de Symfony. Renvoie l'utilisateur ou null. */
  async function authenticate(token) {
    if (typeof token !== "string" || !token) return null;
    try {
      const res = await fetch(`${apiUrl}/api/me`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  // ---------- Calcul des états et des résultats ----------

  const currentQuestion = (room) => room.session.questions.find((q) => q.id === room.currentId) ?? null;

  function computeResults(room, q) {
    const answers = room.answers.get(q.id) ?? new Map();
    const total = answers.size;

    if (CHOICE_TYPES.includes(q.type)) {
      const counts = q.options.map(() => 0);
      for (const choice of answers.values()) counts[choice]++;
      return { total, counts };
    }
    if (q.type === "wordcloud") {
      const freq = new Map();
      for (const word of answers.values()) freq.set(word, (freq.get(word) ?? 0) + 1);
      const words = [...freq.entries()]
        .map(([word, count]) => ({ word, count }))
        .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
        .slice(0, 100);
      return { total, words };
    }
    return { total, answers: [...answers.values()].slice(-50).reverse() }; // "open" : les 50 dernières
  }

  function publicState(room) {
    const q = currentQuestion(room);
    return {
      title: room.session.title,
      status: room.session.status,
      questionCount: room.session.questions.length,
      phase: room.phase,
      question: q ? { id: q.id, type: q.type, text: q.text, options: q.options, position: q.position } : null,
      results: q ? computeResults(room, q) : null,
    };
  }

  const presence = (code) =>
    Math.max(0, (io.sockets.adapter.rooms.get(code)?.size ?? 0) - (io.sockets.adapter.rooms.get(`${code}:host`)?.size ?? 0));

  const emitPresence = (code) => io.to(code).emit("presence", { count: presence(code) });

  // Limite la diffusion des résultats à ~5 envois/seconde par session
  const pending = new Set();
  function broadcastResults(room) {
    if (pending.has(room.code)) return;
    pending.add(room.code);
    setTimeout(() => {
      pending.delete(room.code);
      const q = currentQuestion(room);
      if (q) io.to(room.code).emit("results_updated", { questionId: q.id, results: computeResults(room, q) });
    }, 200);
  }

  // ---------- Validation des réponses ----------

  /** Renvoie { value } ou { error }. */
  function parseAnswer(q, raw) {
    if (CHOICE_TYPES.includes(q.type)) {
      if (!Number.isInteger(raw) || raw < 0 || raw >= q.options.length) return { error: "Choix invalide" };
      return { value: raw };
    }
    if (typeof raw !== "string") return { error: "Réponse invalide" };
    const text = raw.trim().replace(/\s+/g, " ");
    const max = q.type === "wordcloud" ? MAX_WORD_LENGTH : MAX_OPEN_LENGTH;
    if (!text) return { error: "Réponse vide" };
    if (text.length > max) return { error: `Réponse trop longue (${max} caractères maximum)` };
    return { value: q.type === "wordcloud" ? text.toLowerCase() : text };
  }

  // ---------- Socket.IO ----------

  io.on("connection", (socket) => {
    // Participant : rejoint une session par son code, sans compte.
    socket.on("join_session", async (payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const code = String(payload?.code ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return reply({ ok: false, error: "Code invalide" });
      try {
        const room = await loadRoom(code);
        if (!room) return reply({ ok: false, error: "Session introuvable" });
        if (room.session.status === "ended") return reply({ ok: false, error: "Cette session est terminée" });
        if (room.session.status !== "live") return reply({ ok: false, error: "Cette session n'a pas encore démarré" });
        socket.join(code);
        socket.data.code = code;
        reply({ ok: true, state: publicState(room), presence: presence(code) });
        emitPresence(code);
      } catch {
        reply({ ok: false, error: "Service indisponible, réessaie dans un instant" });
      }
    });

    // Animateur : prouve son identité avec son JWT (vérifié auprès de Symfony).
    socket.on("host_join", async (payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const code = String(payload?.code ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return reply({ ok: false, error: "Code invalide" });
      try {
        const user = await authenticate(payload?.token);
        if (!user) return reply({ ok: false, error: "Non authentifié" });
        const room = await loadRoom(code, { force: true });
        if (!room) return reply({ ok: false, error: "Session introuvable" });
        if (room.session.ownerId !== user.id) return reply({ ok: false, error: "Cette session ne t'appartient pas" });
        socket.join(code);
        socket.join(`${code}:host`);
        socket.data.code = code;
        socket.data.isHost = true;
        reply({ ok: true, state: publicState(room), presence: presence(code) });
        io.to(code).emit("state_changed", publicState(room));
        emitPresence(code);
      } catch {
        reply({ ok: false, error: "Service indisponible" });
      }
    });

    const hostRoom = (reply) => {
      const room = socket.data.isHost ? rooms.get(socket.data.code) : null;
      if (!room) reply({ ok: false, error: "Réservé à l'animateur" });
      return room;
    };

    socket.on("open_question", (payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const room = hostRoom(reply);
      if (!room) return;
      const q = room.session.questions.find((x) => x.id === payload?.questionId);
      if (!q) return reply({ ok: false, error: "Question introuvable" });
      room.currentId = q.id;
      room.phase = "open";
      io.to(room.code).emit("state_changed", publicState(room));
      reply({ ok: true });
    });

    socket.on("close_question", (_payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const room = hostRoom(reply);
      if (!room) return;
      if (room.phase === "open") room.phase = "closed";
      io.to(room.code).emit("state_changed", publicState(room));
      reply({ ok: true });
    });

    // À appeler après avoir passé la session en "ended" côté Symfony.
    socket.on("end_session", (_payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const room = hostRoom(reply);
      if (!room) return;
      room.ended = true; // mémorisé ici : un rechargement depuis l'API ne doit pas "rouvrir" la session
      room.session.status = "ended";
      room.phase = "closed";
      io.to(room.code).emit("session_ended");
      reply({ ok: true });
    });

    // Participant : envoie sa réponse à la question ouverte.
    socket.on("submit_answer", (payload, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const room = rooms.get(socket.data.code);
      if (!room || socket.data.isHost) return reply({ ok: false, error: "Pas de session" });
      if (room.phase !== "open") return reply({ ok: false, error: "Le vote n'est pas ouvert" });

      const q = currentQuestion(room);
      const token = payload?.token;
      if (!q) return reply({ ok: false, error: "Aucune question ouverte" });
      if (typeof token !== "string" || !token || token.length > 100) return reply({ ok: false, error: "Token manquant" });

      const parsed = parseAnswer(q, payload?.value);
      if (parsed.error) return reply({ ok: false, error: parsed.error });

      let answers = room.answers.get(q.id);
      if (!answers) room.answers.set(q.id, (answers = new Map()));
      if (answers.has(token)) return reply({ ok: false, error: "Tu as déjà répondu" }); // anti-doublon

      answers.set(token, parsed.value);
      reply({ ok: true });
      broadcastResults(room);
    });

    socket.on("disconnect", () => {
      if (socket.data.code) emitPresence(socket.data.code);
    });
  });

  return { server, io, rooms };
}

if (require.main === module) {
  const PORT = process.env.PORT || 3001;
  const { server } = createRealtime();
  server.listen(PORT, () => console.log(`Serveur temps réel sur http://localhost:${PORT}`));
}

module.exports = { createRealtime };
