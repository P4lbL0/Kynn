/**
 * Vérifie l'application réellement servie : rendu des pages publiques,
 * et redirection des routes protégées vers la connexion.
 *
 *   npm run build && npm run start   (dans un terminal)
 *   node tests/e2e/http.mjs
 */

const BASE = process.env.KYNN_BASE || "http://127.0.0.1:3000";

const results = [];
let failures = 0;

function check(name, ok, detail = "") {
  results.push({ controle: name, resultat: ok ? "OK" : "ECHEC", detail });
  if (!ok) failures++;
}

async function waitForServer(timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(BASE, { redirect: "manual" });
      if (r.status < 500) return true;
    } catch {
      /* pas encore prêt */
    }
    await new Promise((s) => setTimeout(s, 700));
  }
  return false;
}

async function page(path, mustContain) {
  const r = await fetch(BASE + path, { redirect: "manual" });
  const html = r.status === 200 ? await r.text() : "";
  const ok = r.status === 200 && (!mustContain || html.includes(mustContain));
  check(
    `GET ${path}`,
    ok,
    r.status === 200 ? (ok ? "rendu conforme" : "contenu attendu absent") : `HTTP ${r.status}`,
  );
  return html;
}

async function guarded(path) {
  const r = await fetch(BASE + path, { redirect: "manual" });
  const location = r.headers.get("location") ?? "";
  const ok = (r.status === 307 || r.status === 302) && location.includes("/connexion");
  check(`GET ${path} sans session`, ok, ok ? `redirige vers ${location}` : `HTTP ${r.status}`);
}

if (!(await waitForServer())) {
  console.error(`Serveur injoignable sur ${BASE}.`);
  process.exit(1);
}

const home = await page("/", "La corvée tourne");
check("Accent du foyer par défaut appliqué", home.includes("#0B9A88") || home.includes("accent"), "");
check("Aucun emoji dans la page publique", !/\p{Extended_Pictographic}/u.test(home), "");

await page("/tarifs", "Un prix par foyer");
await page("/inscription", "autorité parentale");
await page("/connexion", "Se connecter");
await page("/rejoindre", "Appairer cet appareil");

await guarded("/aujourdhui");
await guarded("/calendrier");
await guarded("/boutique");
await guarded("/moi");
await guarded("/admin");
await guarded("/admin/membres");

const notFound = await fetch(BASE + "/page-inexistante", { redirect: "manual" });
check("Route inconnue en 404", notFound.status === 404, `HTTP ${notFound.status}`);

console.table(results);
console.log(
  failures === 0
    ? `\n${results.length} contrôles HTTP, tous verts.`
    : `\n${failures} ECHEC(S) sur ${results.length}.`,
);
process.exit(failures === 0 ? 0 : 1);
