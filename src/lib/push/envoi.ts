import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { chiffrer } from "./chiffrement";
import { clesVapid, enteteAutorisation } from "./vapid";

/**
 * Envoi des notifications en attente.
 *
 * Les RPC métier n'envoient rien : elles écrivent une ligne dans
 * `notifications` (helper `app.notify`). Ce module est le seul à parler aux
 * serveurs de push. Deux appelants : les Server Actions, qui vident la file
 * juste après une écriture pour que la notification parte tout de suite, et le
 * cron quotidien, qui ramasse ce que les jobs de nuit ont produit.
 *
 * Le rôle de service est indispensable ici : valider une tâche crée une
 * notification pour l'enfant, qu'un parent n'a pas le droit de lire.
 */

const LOT = 100;
/** Au delà, la notification a perdu son sens : on ne réveille personne pour hier. */
const FRAICHEUR_HEURES = 12;

type Abonnement = { id: string; endpoint: string; p256dh: string; auth: string };

export type Charge = { title: string; body: string | null; href: string | null; tag: string };

export type ResultatEnvoi = { envoyes: number; abonnementsSupprimes: number; echecs: number };

/**
 * Un message vers un appareil. Rend `null` si tout va bien, le code HTTP sinon.
 * 404 et 410 signifient que l'abonnement est mort : le navigateur l'a révoqué,
 * l'appareil a été réinitialisé, l'application désinstallée.
 */
async function envoyerA(abonnement: Abonnement, charge: Charge): Promise<number | null> {
  const cles = clesVapid();
  if (!cles) throw new Error("Clés VAPID absentes de l'environnement");

  const corps = chiffrer(JSON.stringify(charge), abonnement.p256dh, abonnement.auth);

  const reponse = await fetch(abonnement.endpoint, {
    method: "POST",
    headers: {
      Authorization: enteteAutorisation(abonnement.endpoint, cles),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "normal",
    },
    body: new Uint8Array(corps),
  });

  return reponse.ok ? null : reponse.status;
}

/** Envoie une charge à tous les appareils d'un membre, et fait le ménage. */
async function envoyerAuMembre(
  admin: ReturnType<typeof createAdminClient>,
  abonnements: Abonnement[],
  charge: Charge,
  bilan: ResultatEnvoi,
): Promise<void> {
  for (const abonnement of abonnements) {
    try {
      const statut = await envoyerA(abonnement, charge);
      if (statut === null) {
        bilan.envoyes++;
        await admin
          .from("push_subscriptions")
          .update({ last_seen_at: new Date().toISOString() })
          .eq("id", abonnement.id);
      } else if (statut === 404 || statut === 410) {
        bilan.abonnementsSupprimes++;
        await admin.from("push_subscriptions").delete().eq("id", abonnement.id);
      } else {
        bilan.echecs++;
      }
    } catch {
      // Un service de push injoignable ne doit jamais faire échouer l'action
      // métier qui vient de réussir : la notification reste lisible dans l'app.
      bilan.echecs++;
    }
  }
}

export async function envoyerTest(profileId: string): Promise<ResultatEnvoi> {
  const admin = createAdminClient();
  const bilan: ResultatEnvoi = { envoyes: 0, abonnementsSupprimes: 0, echecs: 0 };

  const { data: abonnements } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("profile_id", profileId);

  await envoyerAuMembre(admin, abonnements ?? [], {
    title: "Kynn",
    body: "Les notifications fonctionnent sur cet appareil.",
    href: "/aujourdhui",
    tag: "test",
  }, bilan);

  return bilan;
}

/**
 * Vide la file. `familyId` restreint au foyer courant : une Server Action n'a
 * aucune raison de faire partir les notifications des autres foyers, et un
 * foyer bavard ne doit pas ralentir les actions du voisin.
 */
export async function pousserEnAttente(familyId?: string): Promise<ResultatEnvoi> {
  const bilan: ResultatEnvoi = { envoyes: 0, abonnementsSupprimes: 0, echecs: 0 };
  if (!clesVapid()) return bilan;

  const admin = createAdminClient();
  const depuis = new Date(Date.now() - FRAICHEUR_HEURES * 3600 * 1000).toISOString();

  let candidats = admin
    .from("notifications")
    .select("id")
    .is("pushed_at", null)
    .gte("created_at", depuis)
    .order("created_at", { ascending: true })
    .limit(LOT);
  if (familyId) candidats = candidats.eq("family_id", familyId);

  const { data: aPousser } = await candidats;
  if (!aPousser || aPousser.length === 0) return bilan;

  // Réservation atomique : le `is null` dans le WHERE de l'UPDATE fait que deux
  // envois simultanés ne peuvent pas se partager la même notification. Sans
  // cela, deux onglets ouverts sonneraient deux fois.
  const { data: reservees } = await admin
    .from("notifications")
    .update({ pushed_at: new Date().toISOString() })
    .in(
      "id",
      aPousser.map((n) => n.id),
    )
    .is("pushed_at", null)
    .select("id, profile_id, title, body, href, type");

  if (!reservees || reservees.length === 0) return bilan;

  const profils = [...new Set(reservees.map((n) => n.profile_id))];
  const { data: abonnements } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth, profile_id")
    .in("profile_id", profils);

  const parProfil = new Map<string, Abonnement[]>();
  for (const a of abonnements ?? []) {
    const liste = parProfil.get(a.profile_id) ?? [];
    liste.push(a);
    parProfil.set(a.profile_id, liste);
  }

  for (const notification of reservees) {
    const cibles = parProfil.get(notification.profile_id);
    if (!cibles || cibles.length === 0) continue;

    await envoyerAuMembre(
      admin,
      cibles,
      {
        title: notification.title,
        body: notification.body,
        href: notification.href,
        tag: notification.type,
      },
      bilan,
    );
  }

  return bilan;
}
