// Serveur temps réel - prototype
// Lancer : node server.js  (port 3001 par défaut)

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
app.use(express.static("public"));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || "*" }, // en prod : l'URL Vercel
});

// État en mémoire (plus tard : Redis + sauvegarde dans Symfony/MySQL)
// sessions[code] = { question: {id, text, options}, votes: { participantToken: optionIndex } }
const sessions = {
  DEMO42: {
    question: {
      id: 1,
      text: "Quel framework front préfères-tu ?",
      options: ["Next.js", "Nuxt", "SvelteKit", "Angular"],
    },
    votes: {},
  },
};

function computeResults(session) {
  const counts = session.question.options.map(() => 0);
  for (const choice of Object.values(session.votes)) counts[choice]++;
  return {
    question: session.question,
    counts,
    total: Object.keys(session.votes).length,
  };
}

// Limite la diffusion à ~5 envois/seconde par session
const pending = new Set();
function broadcastResults(code) {
  if (pending.has(code)) return;
  pending.add(code);
  setTimeout(() => {
    pending.delete(code);
    io.to(code).emit("results_updated", computeResults(sessions[code]));
  }, 200);
}

io.on("connection", (socket) => {
  socket.on("join_session", ({ code }, ack) => {
    const session = sessions[code];
    if (!session) return ack?.({ ok: false, error: "Session introuvable" });
    socket.join(code);
    socket.data.code = code;
    ack?.({ ok: true, ...computeResults(session) });
  });

  socket.on("submit_answer", ({ token, choice }, ack) => {
    const code = socket.data.code;
    const session = sessions[code];
    if (!session) return ack?.({ ok: false, error: "Pas de session" });
    if (!token) return ack?.({ ok: false, error: "Token manquant" });
    if (
      !Number.isInteger(choice) ||
      choice < 0 ||
      choice >= session.question.options.length
    )
      return ack?.({ ok: false, error: "Choix invalide" });
    if (token in session.votes)
      return ack?.({ ok: false, error: "Tu as déjà voté" }); // anti-doublon
    session.votes[token] = choice;
    ack?.({ ok: true });
    broadcastResults(code);
  });
});

const PORT = process.env.PORT || 3001;
if (require.main === module) {
  server.listen(PORT, () =>
    console.log(`Serveur temps réel sur http://localhost:${PORT}`),
  );
}
module.exports = { server, sessions };
