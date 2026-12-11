// Test automatique : 20 participants votent, un doublon est refusé, les résultats sont diffusés
const { server } = require("./server");
const { io: Client } = require("socket.io-client");

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const emit = (s, ev, data) => new Promise((r) => s.emit(ev, data, r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

server.listen(PORT, async () => {
  const observer = Client(URL);
  await new Promise((r) => observer.on("connect", r));
  const joined = await emit(observer, "join_session", { code: "DEMO42" });
  console.log("join ok:", joined.ok, "| total initial:", joined.total);

  let lastBroadcast = null;
  observer.on("results_updated", (r) => (lastBroadcast = r));

  const clients = [];
  for (let i = 0; i < 20; i++) {
    const c = Client(URL, { forceNew: true });
    await new Promise((r) => c.on("connect", r));
    await emit(c, "join_session", { code: "DEMO42" });
    clients.push(c);
  }

  const results = await Promise.all(
    clients.map((c, i) =>
      emit(c, "submit_answer", { token: `user-${i}`, choice: i % 4 }),
    ),
  );
  console.log(
    "20 votes acceptés:",
    results.every((r) => r.ok),
  );

  const dup = await emit(clients[0], "submit_answer", {
    token: "user-0",
    choice: 1,
  });
  console.log("doublon refusé:", dup.ok === false, "->", dup.error);

  const bad = await emit(clients[1], "submit_answer", {
    token: "user-x",
    choice: 99,
  });
  console.log("choix invalide refusé:", bad.ok === false, "->", bad.error);

  const unknown = await emit(observer, "join_session", { code: "XXXXXX" });
  console.log("session inconnue refusée:", unknown.ok === false);

  await wait(400);
  console.log(
    "diffusion reçue par l'observateur:",
    JSON.stringify({
      counts: lastBroadcast.counts,
      total: lastBroadcast.total,
    }),
  );

  const pass =
    lastBroadcast.total === 20 && lastBroadcast.counts.every((n) => n === 5);
  console.log(pass ? "TOUS LES TESTS PASSENT" : "ÉCHEC");
  process.exit(pass ? 0 : 1);
});
