"use client";

import { useEffect } from "react";

/**
 * Enregistrement du service worker.
 *
 * Il n'est monté que dans l'espace connecté : un visiteur de la vitrine n'a
 * rien à recevoir, et lui installer un worker serait un suivi qu'on ne lui a
 * pas demandé. Aucune permission n'est réclamée ici — l'enregistrement est
 * silencieux, la demande de notification se fait depuis « Moi ».
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Un worker refusé (navigation privée, réglage d'entreprise) ne doit rien
      // casser : l'application marche sans, en ligne.
    });
  }, []);

  return null;
}

/**
 * Vidage des caches à l'arrivée sur la page de connexion : y être signifie
 * qu'il n'y a plus de session, donc plus rien de personnel à laisser traîner
 * sur un appareil partagé entre plusieurs enfants.
 */
export function ServiceWorkerForget() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then((inscription) => {
      inscription.active?.postMessage("kynn:oublier");
    }).catch(() => {});
  }, []);

  return null;
}
