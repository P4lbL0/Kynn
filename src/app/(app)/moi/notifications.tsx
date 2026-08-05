"use client";

import { useEffect, useState, useTransition } from "react";
import {
  enregistrerAbonnementPush,
  supprimerAbonnementPush,
  testerNotification,
} from "../actions";

/**
 * Réglage des notifications, par appareil.
 *
 * Le consentement se demande ici et nulle part ailleurs : une demande de
 * permission au premier chargement se fait refuser, et un refus navigateur ne
 * se rattrape pas — il faut aller dans les réglages du système. On explique
 * donc avant de demander.
 */

type Etat = "inconnu" | "impossible" | "installation-requise" | "actif" | "inactif" | "refuse";

function versUint8(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const brut = atob(base64);
  const sortie = new Uint8Array(new ArrayBuffer(brut.length));
  for (let i = 0; i < brut.length; i++) sortie[i] = brut.charCodeAt(i);
  return sortie;
}

function cleDepuisAbonnement(abonnement: PushSubscription, nom: "p256dh" | "auth"): string {
  const brut = abonnement.getKey(nom);
  if (!brut) throw new Error("Abonnement incomplet.");
  return btoa(String.fromCharCode(...new Uint8Array(brut)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function NotificationSettings({ clePublique }: { clePublique: string }) {
  const [etat, setEtat] = useState<Etat>("inconnu");
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  useEffect(() => {
    let vivant = true;

    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        // iOS ne donne accès au push que si l'application est installée sur
        // l'écran d'accueil. C'est la contrainte qui a décidé de l'onboarding.
        const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const installee = window.matchMedia("(display-mode: standalone)").matches;
        if (vivant) setEtat(iOS && !installee ? "installation-requise" : "impossible");
        return;
      }
      if (Notification.permission === "denied") {
        if (vivant) setEtat("refuse");
        return;
      }

      const inscription = await navigator.serviceWorker.ready;
      const abonnement = await inscription.pushManager.getSubscription();
      if (vivant) setEtat(abonnement ? "actif" : "inactif");
    })().catch(() => {
      if (vivant) setEtat("impossible");
    });

    return () => {
      vivant = false;
    };
  }, []);

  const activer = () =>
    demarrer(async () => {
      setErreur(null);
      setMessage(null);
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setEtat(permission === "denied" ? "refuse" : "inactif");
          return;
        }

        const inscription = await navigator.serviceWorker.ready;
        const abonnement =
          (await inscription.pushManager.getSubscription()) ??
          (await inscription.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: versUint8(clePublique),
          }));

        const reponse = await enregistrerAbonnementPush({
          endpoint: abonnement.endpoint,
          p256dh: cleDepuisAbonnement(abonnement, "p256dh"),
          auth: cleDepuisAbonnement(abonnement, "auth"),
          userAgent: navigator.userAgent,
        });
        if (reponse.error) {
          setErreur(reponse.error);
          return;
        }
        setEtat("actif");
        setMessage(reponse.ok ?? null);
      } catch (e) {
        setErreur(e instanceof Error ? e.message : "Activation impossible sur cet appareil.");
      }
    });

  const desactiver = () =>
    demarrer(async () => {
      setErreur(null);
      setMessage(null);
      try {
        const inscription = await navigator.serviceWorker.ready;
        const abonnement = await inscription.pushManager.getSubscription();
        if (abonnement) {
          await supprimerAbonnementPush(abonnement.endpoint);
          await abonnement.unsubscribe();
        }
        setEtat("inactif");
        setMessage("Notifications désactivées sur cet appareil.");
      } catch (e) {
        setErreur(e instanceof Error ? e.message : "Désactivation impossible.");
      }
    });

  const tester = () =>
    demarrer(async () => {
      setErreur(null);
      setMessage(null);
      const reponse = await testerNotification();
      if (reponse.error) setErreur(reponse.error);
      else setMessage(reponse.ok ?? null);
    });

  return (
    <>
      <div className="group-label">Notifications</div>
      <div className="card">
        {etat === "installation-requise" ? (
          <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.55 }}>
            Sur iPhone et iPad, les notifications ne sont possibles que si Kynn est installé sur
            l&apos;écran d&apos;accueil. Ouvrez le menu de partage, puis « Sur l&apos;écran
            d&apos;accueil », et revenez ici.
          </p>
        ) : etat === "impossible" ? (
          <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.55 }}>
            Ce navigateur ne sait pas recevoir de notifications. Tout reste lisible dans
            l&apos;application.
          </p>
        ) : etat === "refuse" ? (
          <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.55 }}>
            Les notifications ont été refusées pour ce site. Le navigateur ne redemandera pas :
            il faut les réautoriser dans ses réglages, puis revenir ici.
          </p>
        ) : (
          <>
            <p style={{ fontSize: 13, color: "var(--ink-2)", lineHeight: 1.55, marginBottom: 14 }}>
              {etat === "actif"
                ? "Cet appareil reçoit les rappels de tâches, les validations et les réponses à vos échanges."
                : "Recevez un rappel quand une tâche vous attend, quand elle est validée, ou quand quelqu'un répond à un échange. Rien d'autre."}
            </p>

            {etat === "actif" ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button type="button" className="btn" onClick={tester} disabled={enCours}>
                  Essai
                </button>
                <button type="button" className="btn" onClick={desactiver} disabled={enCours}>
                  Désactiver
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn pri block"
                onClick={activer}
                disabled={enCours || etat === "inconnu"}
              >
                {enCours ? "Un instant…" : "Activer les notifications"}
              </button>
            )}
          </>
        )}

        {message ? <p className="form-ok" style={{ margin: "14px 0 0" }}>{message}</p> : null}
        {erreur ? <p className="form-error" style={{ margin: "14px 0 0" }}>{erreur}</p> : null}
      </div>
    </>
  );
}
