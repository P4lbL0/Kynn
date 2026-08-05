"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { envoyerTest, pousserEnAttente } from "@/lib/push/envoi";

export type Result = { error?: string; ok?: string };

/**
 * Toutes les écritures métier passent par une RPC SECURITY DEFINER.
 * Aucune de ces actions n'écrit directement dans une table : les policies
 * de task_occurrences et point_transactions l'interdisent de toute façon.
 */

function fail(message: string | undefined): Result {
  // Les RPC lèvent des messages déjà rédigés pour l'utilisateur.
  return { error: message || "Action impossible pour le moment." };
}

/**
 * Vide la file de notifications du foyer après une écriture réussie.
 *
 * Les RPC ne savent qu'écrire dans `notifications` ; sans ce déclenchement,
 * rien ne partirait avant le cron du lendemain matin — inutile pour « ta tâche
 * est validée ». L'envoi est attendu mais ne peut pas faire échouer l'action :
 * pousserEnAttente avale ses propres erreurs réseau.
 */
async function pousser(): Promise<void> {
  const session = await getSession();
  if (session) await pousserEnAttente(session.family.id);
}

export async function completeOccurrence(occurrenceId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_occurrence", {
    p_occurrence_id: occurrenceId,
    p_photo_path: undefined,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/aujourdhui");
  revalidatePath("/admin");
  return { ok: "Tâche déclarée faite." };
}

export async function claimOccurrence(occurrenceId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_occurrence", { p_occurrence_id: occurrenceId });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/aujourdhui");
  return { ok: "Tâche prise." };
}

export async function deferOccurrence(occurrenceId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("defer_occurrence", { p_occurrence_id: occurrenceId });
  if (error) return fail(error.message);

  await pousser();

  // La tâche quitte la journée : le calendrier doit suivre.
  revalidatePath("/aujourdhui");
  revalidatePath("/calendrier");
  revalidatePath("/moi");
  return { ok: "Reportée à demain." };
}

export async function createSwap(
  occurrenceId: string,
  toProfile: string,
  offerPoints = 0,
  message?: string,
): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_swap", {
    p_occurrence_id: occurrenceId,
    p_to_profile: toProfile,
    p_offer_points: offerPoints,
    p_message: message || undefined,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/aujourdhui");
  return { ok: "Proposition envoyée." };
}

export async function respondSwap(swapId: string, accept: boolean): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_swap", {
    p_swap_id: swapId,
    p_accept: accept,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/aujourdhui");
  revalidatePath("/calendrier");
  revalidatePath("/moi");
  return { ok: accept ? "Échange accepté." : "Proposition refusée." };
}

export async function validateOccurrence(
  occurrenceId: string,
  quality: "good" | "partial" = "good",
): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("validate_occurrence", {
    p_occurrence_id: occurrenceId,
    p_quality: quality,
    p_points_override: undefined,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/admin");
  revalidatePath("/aujourdhui");
  revalidatePath("/moi");
  return { ok: "Validée." };
}

export async function rejectOccurrence(
  occurrenceId: string,
  reason: string,
): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_occurrence", {
    p_occurrence_id: occurrenceId,
    p_reason: reason || undefined,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/admin");
  revalidatePath("/aujourdhui");
  return { ok: "Renvoyée à refaire." };
}

export async function purchaseReward(rewardId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("purchase_reward", { p_reward_id: rewardId });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/boutique");
  revalidatePath("/moi");
  revalidatePath("/admin");
  return { ok: "Demande envoyée." };
}

export async function decidePurchase(
  purchaseId: string,
  approve: boolean,
  reason?: string,
): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_purchase", {
    p_purchase_id: purchaseId,
    p_approve: approve,
    p_reason: reason || undefined,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/admin");
  revalidatePath("/boutique");
  return { ok: approve ? "Accordée." : "Refusée, points remboursés." };
}

export async function placeBid(auctionId: string, points: number): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("place_bid", {
    p_auction_id: auctionId,
    p_points: points,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/boutique");
  // Rien n'est débité à la mise : le solde affiché ailleurs ne bouge pas.
  return { ok: "Mise enregistrée." };
}

export async function contributeToPot(potId: string, points: number): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("contribute_to_pot", {
    p_pot_id: potId,
    p_points: points,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/boutique");
  revalidatePath("/moi");
  return { ok: "Versé à la cagnotte." };
}

/* --------------------------------------------------------- Notifications */

/**
 * Abonnement d'un appareil aux notifications.
 *
 * La ligne appartient au membre : la policy `push_subscriptions_all` ne laisse
 * écrire que `profile_id = auth.uid()`, donc aucun rôle élevé ici. L'endpoint
 * est unique en base — un même appareil qui se réabonne remplace sa ligne au
 * lieu d'en accumuler.
 */
export async function enregistrerAbonnementPush(abonnement: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Session expirée.");

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      profile_id: user.id,
      endpoint: abonnement.endpoint,
      p256dh: abonnement.p256dh,
      auth: abonnement.auth,
      user_agent: abonnement.userAgent?.slice(0, 300) ?? null,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  if (error) return fail(error.message);

  revalidatePath("/moi");
  return { ok: "Notifications activées sur cet appareil." };
}

/**
 * Désabonnement. La ligne est supprimée, pas désactivée : la politique de
 * confidentialité annonce un consentement révocable, et un consentement retiré
 * ne laisse pas de trace derrière lui.
 */
export async function supprimerAbonnementPush(endpoint: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return fail(error.message);

  revalidatePath("/moi");
  return { ok: "Notifications désactivées sur cet appareil." };
}

/** Envoi d'essai vers ses propres appareils, pour vérifier la chaîne complète. */
export async function testerNotification(): Promise<Result> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Session expirée.");

  const bilan = await envoyerTest(user.id);
  if (bilan.envoyes === 0) {
    return fail(
      bilan.abonnementsSupprimes > 0
        ? "L'abonnement de cet appareil n'était plus valide. Réactivez les notifications."
        : "Aucun appareil abonné n'a pu être joint.",
    );
  }
  return { ok: `Notification envoyée à ${bilan.envoyes} appareil(s).` };
}

/* ------------------------------------------------------------------ Tirelire */

/**
 * Conversion de ses propres points en argent de poche.
 *
 * Tous les contrôles sont en base (activation par le foyer, plafond mensuel,
 * solde, multiple du taux) et le débit de points va de pair avec le crédit de
 * la tirelire dans une seule transaction Postgres. Ici, on ne fait que
 * transmettre.
 */
export async function convertirMesPoints(points: number): Promise<Result> {
  if (!Number.isInteger(points) || points <= 0) return fail("Nombre de points invalide.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Session expirée.");

  const { error } = await supabase.rpc("convert_points_to_currency", {
    p_profile_id: user.id,
    p_points: points,
  });
  if (error) return fail(error.message);

  await pousser();

  revalidatePath("/moi");
  revalidatePath("/boutique");
  return { ok: "Points convertis en argent de poche." };
}
