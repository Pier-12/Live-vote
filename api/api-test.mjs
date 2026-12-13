// Test de bout en bout de l'API Symfony. Nécessite Node 18+ (fetch intégré).
// Lancer l'API (php -S localhost:8000 -t public) puis : node api-test.mjs
const BASE = process.env.API_URL || "http://localhost:8000";
const stamp = Date.now();
let failures = 0;

async function call(method, path, body, token) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

function check(label, ok, detail = "") {
  console.log(`${ok ? "OK  " : "FAIL"} ${label}${ok ? "" : `  -> ${detail}`}`);
  if (!ok) failures++;
}
const show = (r) => `${r.status} ${JSON.stringify(r.data)?.slice(0, 200)}`;

async function main() {
  const emailA = `a_${stamp}@example.com`;
  const emailB = `b_${stamp}@example.com`;
  const password = "motdepasse123";

  // --- Inscription et connexion
  let r = await call("POST", "/api/register", { email: emailA, password, name: "Alice" });
  check("inscription A -> 201", r.status === 201, show(r));

  r = await call("POST", "/api/register", { email: emailA, password, name: "Alice" });
  check("inscription en double -> 409", r.status === 409, show(r));

  r = await call("POST", "/api/register", { email: "pas-un-email", password: "court", name: "" });
  check("inscription invalide -> 422", r.status === 422, show(r));

  r = await call("POST", "/api/login", { email: emailA, password: "mauvais" });
  check("login avec mauvais mot de passe -> 401", r.status === 401, show(r));

  r = await call("POST", "/api/login", { email: emailA, password });
  check("login A -> 200 + token", r.status === 200 && !!r.data?.token, show(r));
  const tokenA = r.data?.token;

  r = await call("GET", "/api/sessions");
  check("liste des sessions sans token -> 401", r.status === 401, show(r));

  r = await call("GET", "/api/me", undefined, tokenA);
  check("/api/me -> email de A", r.status === 200 && r.data?.email === emailA, show(r));

  // --- Sessions
  r = await call("POST", "/api/sessions", { title: "Cours de JavaScript" }, tokenA);
  check("création de session -> 201 + code à 6 caractères", r.status === 201 && r.data?.code?.length === 6, show(r));
  const sessionId = r.data?.id;
  const code = r.data?.code;
  console.log(`     session ${sessionId}, code ${code}`);

  r = await call("POST", "/api/sessions", { title: "" }, tokenA);
  check("session sans titre -> 422", r.status === 422, show(r));

  // --- Questions
  r = await call("POST", `/api/sessions/${sessionId}/questions`,
    { type: "qcm", text: "Quel framework préfères-tu ?", options: ["Next.js", "Nuxt", "SvelteKit"] }, tokenA);
  check("création QCM -> 201", r.status === 201, show(r));
  const questionId = r.data?.id;

  r = await call("POST", `/api/sessions/${sessionId}/questions`,
    { type: "qcm", text: "QCM avec une seule option", options: ["Seule"] }, tokenA);
  check("QCM avec 1 option -> 422", r.status === 422, show(r));

  r = await call("POST", `/api/sessions/${sessionId}/questions`,
    { type: "wordcloud", text: "Un mot pour décrire ce cours ?" }, tokenA);
  check("nuage de mots sans options -> 201", r.status === 201, show(r));

  r = await call("GET", `/api/sessions/${sessionId}/questions`, undefined, tokenA);
  const positions = Array.isArray(r.data) ? r.data.map((q) => q.position) : null;
  check("liste des questions : 2 questions, positions 1 et 2",
    r.status === 200 && JSON.stringify(positions) === "[1,2]", show(r));

  r = await call("PUT", `/api/questions/${questionId}`,
    { type: "poll", text: "Question modifiée", options: ["Oui", "Non"] }, tokenA);
  check("modification de question -> 200", r.status === 200 && r.data?.text === "Question modifiée", show(r));

  // --- Lecture publique par code (utilisée par le serveur temps réel)
  r = await call("GET", `/api/public/sessions/${code}`);
  check("lecture publique sans token -> 200 + questions",
    r.status === 200 && r.data?.id === sessionId && Array.isArray(r.data?.questions) && r.data.questions.length === 2, show(r));
  check("lecture publique : pas d'email ni de nom exposé",
    r.status === 200 && !JSON.stringify(r.data).includes(emailA) && !JSON.stringify(r.data).includes("Alice"), show(r));

  r = await call("GET", `/api/public/sessions/${code.toLowerCase()}`);
  check("lecture publique : code en minuscules accepté", r.status === 200, show(r));

  r = await call("GET", "/api/public/sessions/ZZZZZZ");
  check("lecture publique : code inconnu -> 404", r.status === 404, show(r));

  // --- Isolation entre utilisateurs
  await call("POST", "/api/register", { email: emailB, password, name: "Bob" });
  r = await call("POST", "/api/login", { email: emailB, password });
  const tokenB = r.data?.token;

  r = await call("GET", `/api/sessions/${sessionId}`, undefined, tokenB);
  check("B ne peut pas lire la session de A -> 403", r.status === 403, show(r));

  r = await call("GET", `/api/sessions/${sessionId}/questions`, undefined, tokenB);
  check("B ne peut pas lister les questions de A -> 403", r.status === 403, show(r));

  r = await call("DELETE", `/api/questions/${questionId}`, undefined, tokenB);
  check("B ne peut pas supprimer une question de A -> 403", r.status === 403, show(r));

  r = await call("GET", "/api/sessions", undefined, tokenB);
  check("B voit 0 session", r.status === 200 && r.data.length === 0, show(r));

  // --- Statut et suppression
  r = await call("PUT", `/api/sessions/${sessionId}`, { title: "Cours de JavaScript", status: "live" }, tokenA);
  check("A passe la session en 'live' -> 200", r.status === 200 && r.data?.status === "live", show(r));

  r = await call("PUT", `/api/sessions/${sessionId}`, { title: "Cours", status: "nimporte" }, tokenA);
  check("statut invalide -> 422", r.status === 422, show(r));

  r = await call("DELETE", `/api/questions/${questionId}`, undefined, tokenA);
  check("A supprime une question -> 204", r.status === 204, show(r));

  r = await call("DELETE", `/api/sessions/${sessionId}`, undefined, tokenA);
  check("A supprime la session -> 204", r.status === 204, show(r));

  r = await call("GET", `/api/sessions/${sessionId}`, undefined, tokenA);
  check("session supprimée -> 404", r.status === 404, show(r));

  console.log(failures === 0 ? "\nTOUS LES TESTS PASSENT" : `\n${failures} TEST(S) EN ÉCHEC`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Impossible de joindre l'API :", e.message, `(URL : ${BASE})`);
  process.exit(1);
});
