/*
 * Service worker de Kynn.
 *
 * Deux rôles, volontairement séparés :
 *   1. afficher les notifications poussées, et ouvrir la bonne page au clic ;
 *   2. servir une page d'attente quand le réseau manque.
 *
 * Ce qu'il ne fait PAS : mettre en cache les pages de l'application. Elles
 * contiennent les prénoms, les points et le calendrier d'un foyer, sur un
 * appareil souvent partagé entre plusieurs enfants. Un cache de pages
 * personnelles survivrait à la déconnexion — le prix est plus élevé que le
 * confort gagné.
 */

const CACHE = "kynn-coquille-v1";
const COQUILLE = ["/hors-ligne", "/icon-192.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(COQUILLE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const requete = event.request;
  // Seule la navigation est interceptée : une requête de données qui échoue
  // doit échouer franchement, pas rendre une page à la place.
  if (requete.mode !== "navigate" || requete.method !== "GET") return;

  event.respondWith(
    fetch(requete).catch(async () => {
      const cache = await caches.open(CACHE);
      const repli = await cache.match("/hors-ligne");
      return repli ?? new Response("Hors ligne", { status: 503, headers: { "Content-Type": "text/plain" } });
    }),
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let charge = {};
  try {
    charge = event.data.json();
  } catch {
    charge = { title: "Kynn", body: event.data.text() };
  }

  const options = {
    body: charge.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    // Le type sert d'étiquette : deux rappels de la même nature se remplacent
    // au lieu d'empiler cinq bannières sur l'écran d'un enfant.
    tag: charge.tag || "kynn",
    data: { href: charge.href || "/aujourdhui" },
  };

  event.waitUntil(self.registration.showNotification(charge.title || "Kynn", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const cible = (event.notification.data && event.notification.data.href) || "/aujourdhui";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((fenetres) => {
      // Une application déjà ouverte est réutilisée : ouvrir un second onglet
      // sur un téléphone est le meilleur moyen de perdre l'utilisateur.
      for (const fenetre of fenetres) {
        if (fenetre.url.includes(cible) && "focus" in fenetre) return fenetre.focus();
      }
      for (const fenetre of fenetres) {
        if ("navigate" in fenetre && "focus" in fenetre) {
          return fenetre.navigate(cible).then((f) => (f ? f.focus() : undefined));
        }
      }
      return self.clients.openWindow(cible);
    }),
  );
});

/* La page de connexion demande le vidage du cache : arriver là signifie qu'il
   n'y a plus de session, donc plus rien de personnel à garder sur l'appareil. */
self.addEventListener("message", (event) => {
  if (event.data === "kynn:oublier") {
    event.waitUntil(caches.keys().then((noms) => Promise.all(noms.map((n) => caches.delete(n)))));
  }
});
