// Test automatique du serveur temps réel, avec une fausse API Symfony.
// Lancer : npm test
const http = require("http");
const { createRealtime } = require("./server");
const { io: Client } = require("socket.io-client");

// --- Fausse API Symfony (mêmes formats de réponse que la vraie)
const questions = [
  { id: 1, type: "qcm", text: "Quel framework ?", options: ["Next.js", "Nuxt", "SvelteKit", "Angular"], position: 1 },
  { id: 2, type: "wordcloud", text: "Un mot pour ce cours ?", options: [], position: 2 },
  { id: 3, type: "open", text: "Une question ?", options: [], position: 3 },
];
const sessions = {
  LIVE42: { id: 1, ownerId: 1, code: "LIVE42", title: "Cours de JS", status: "live", questions },
  DRAFT1: { id: 2, ownerId: 1, code: "DRAFT1", title: "Brouillon", status: "draft", questions: [] },
};
const mockApi = http.createServer((req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.url === "/api/me") {
    const auth = req.headers.authorization;
    if (auth === "Bearer tok-owner") return send(200, { id: 1, email: "a@x.fr", name: "Alice" });
    if (auth === "Bearer tok-other") return send(200, { id: 2, email: "b@x.fr", name: "Bob" });
    return send(401, { message: "Invalid JWT Token" });
  }
  const m = req.url.match(/^\/api\/public\/sessions\/([A-Z0-9]{6})$/);
  if (m) return sessions[m[1]] ? send(200, sessions[m[1]]) : send(404, { error: "Session introuvable" });
  send(404, { error: "not found" });
});

const emit = (s, ev, data) => new Promise((r) => s.emit(ev, data, r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}${ok ? "" : `  -> ${detail}`}`);
  if (!ok) failures++;
};
const connect = (url) =>
  new Promise((resolve) => {
    const c = Client(url, { forceNew: true });
    c.on("connect", () => resolve(c));
  });

mockApi.listen(0, async () => {
  const apiUrl = `http://localhost:${mockApi.address().port}`;
  const { server } = createRealtime({ apiUrl });
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;

  // --- Rejoindre une session
  const p0 = await connect(url);
  let r = await emit(p0, "join_session", { code: "abc" });
  check("code invalide refusé", r.ok === false, JSON.stringify(r));
  r = await emit(p0, "join_session", { code: "ZZZZZZ" });
  check("session inconnue refusée", r.ok === false && /introuvable/.test(r.error), JSON.stringify(r));
  r = await emit(p0, "join_session", { code: "DRAFT1" });
  check("session en brouillon refusée", r.ok === false && /pas encore/.test(r.error), JSON.stringify(r));
  r = await emit(p0, "join_session", { code: "live42" });
  check("session live acceptée (code en minuscules ok), aucune question ouverte",
    r.ok && r.state.phase === "idle" && r.state.question === null && r.state.questionCount === 3, JSON.stringify(r));

  // --- Animateur
  const host = await connect(url);
  r = await emit(host, "host_join", { code: "LIVE42", token: "mauvais" });
  check("animateur avec faux token refusé", r.ok === false && /authentifié/.test(r.error), JSON.stringify(r));
  r = await emit(host, "host_join", { code: "LIVE42", token: "tok-other" });
  check("animateur qui n'est pas le propriétaire refusé", r.ok === false && /appartient/.test(r.error), JSON.stringify(r));
  r = await emit(p0, "open_question", { questionId: 1 });
  check("un participant ne peut pas ouvrir une question", r.ok === false && /animateur/.test(r.error), JSON.stringify(r));
  r = await emit(host, "open_question", { questionId: 1 });
  check("open_question avant host_join refusé", r.ok === false, JSON.stringify(r));
  r = await emit(host, "host_join", { code: "LIVE42", token: "tok-owner" });
  check("animateur propriétaire accepté", r.ok === true && r.presence === 1, JSON.stringify(r));

  // --- Le vote n'est pas ouvert tant que l'animateur n'a rien lancé
  r = await emit(p0, "submit_answer", { token: "t0", value: 0 });
  check("vote avant ouverture refusé", r.ok === false && /pas ouvert/.test(r.error), JSON.stringify(r));

  // --- QCM : 20 participants
  const states = [];
  p0.on("state_changed", (s) => states.push(s));
  let hostResults = null;
  host.on("results_updated", (m) => (hostResults = m));

  r = await emit(host, "open_question", { questionId: 999 });
  check("question inconnue refusée", r.ok === false, JSON.stringify(r));
  r = await emit(host, "open_question", { questionId: 1 });
  check("l'animateur ouvre le QCM", r.ok === true, JSON.stringify(r));
  await wait(100);
  check("les participants reçoivent la question ouverte",
    states.at(-1)?.phase === "open" && states.at(-1)?.question?.id === 1 && states.at(-1)?.question?.options.length === 4,
    JSON.stringify(states.at(-1)));

  const clients = [p0];
  for (let i = 1; i < 20; i++) {
    const c = await connect(url);
    await emit(c, "join_session", { code: "LIVE42" });
    clients.push(c);
  }
  const results = await Promise.all(clients.map((c, i) => emit(c, "submit_answer", { token: `user-${i}`, value: i % 4 })));
  check("20 votes acceptés", results.every((x) => x.ok), JSON.stringify(results.find((x) => !x.ok)));

  r = await emit(clients[0], "submit_answer", { token: "user-0", value: 1 });
  check("doublon refusé", r.ok === false && /déjà/.test(r.error), JSON.stringify(r));
  r = await emit(clients[1], "submit_answer", { token: "user-x", value: 99 });
  check("choix hors limites refusé", r.ok === false && /invalide/.test(r.error), JSON.stringify(r));
  r = await emit(clients[1], "submit_answer", { token: "user-x", value: "0" });
  check("choix de mauvais type refusé", r.ok === false, JSON.stringify(r));

  await wait(400);
  check("l'animateur reçoit les résultats en direct (5/5/5/5, total 20)",
    hostResults?.results?.total === 20 && hostResults.results.counts.every((n) => n === 5), JSON.stringify(hostResults));
  check("présence : 20 participants (l'animateur n'est pas compté)", (await emit(host, "host_join", { code: "LIVE42", token: "tok-owner" })).presence === 20);

  // --- Fermeture
  r = await emit(host, "close_question", {});
  check("l'animateur ferme le vote", r.ok === true);
  r = await emit(clients[2], "submit_answer", { token: "late", value: 0 });
  check("vote après fermeture refusé", r.ok === false && /pas ouvert/.test(r.error), JSON.stringify(r));

  // --- Nuage de mots
  await emit(host, "open_question", { questionId: 2 });
  const a = await emit(clients[0], "submit_answer", { token: "w0", value: "  JavaScript " });
  await emit(clients[1], "submit_answer", { token: "w1", value: "javascript" });
  await emit(clients[2], "submit_answer", { token: "w2", value: "Nuxt" });
  check("mot accepté", a.ok === true, JSON.stringify(a));
  r = await emit(clients[3], "submit_answer", { token: "w3", value: "x".repeat(41) });
  check("mot trop long refusé", r.ok === false && /trop longue/.test(r.error), JSON.stringify(r));
  r = await emit(clients[3], "submit_answer", { token: "w3", value: "   " });
  check("mot vide refusé", r.ok === false, JSON.stringify(r));
  r = await emit(clients[3], "submit_answer", { token: "w3", value: 3 });
  check("nombre refusé pour un nuage de mots", r.ok === false, JSON.stringify(r));
  await wait(400);
  check("mots normalisés et comptés (javascript x2, nuxt x1)",
    JSON.stringify(hostResults?.results?.words) === JSON.stringify([{ word: "javascript", count: 2 }, { word: "nuxt", count: 1 }]),
    JSON.stringify(hostResults));

  // --- Question ouverte
  await emit(host, "open_question", { questionId: 3 });
  await emit(clients[0], "submit_answer", { token: "o0", value: "C'est quoi un <script> ?" });
  await wait(400);
  check("question ouverte : texte conservé tel quel (l'affichage doit l'échapper)",
    hostResults?.results?.answers?.[0] === "C'est quoi un <script> ?", JSON.stringify(hostResults));

  // --- Fin de session
  let ended = false;
  clients[5].on("session_ended", () => (ended = true));
  r = await emit(host, "end_session", {});
  await wait(100);
  check("fin de session diffusée aux participants", r.ok === true && ended);
  const late = await connect(url);
  r = await emit(late, "join_session", { code: "LIVE42" });
  check("rejoindre une session terminée refusé", r.ok === false, JSON.stringify(r));

  console.log(failures === 0 ? "\nTOUS LES TESTS PASSENT" : `\n${failures} TEST(S) EN ÉCHEC`);
  process.exit(failures === 0 ? 0 : 1);
});
