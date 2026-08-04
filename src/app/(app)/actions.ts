"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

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

export async function completeOccurrence(occurrenceId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_occurrence", {
    p_occurrence_id: occurrenceId,
    p_photo_path: undefined,
  });
  if (error) return fail(error.message);

  revalidatePath("/aujourdhui");
  revalidatePath("/admin");
  return { ok: "Tâche déclarée faite." };
}

export async function claimOccurrence(occurrenceId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_occurrence", { p_occurrence_id: occurrenceId });
  if (error) return fail(error.message);

  revalidatePath("/aujourdhui");
  return { ok: "Tâche prise." };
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

  revalidatePath("/admin");
  revalidatePath("/aujourdhui");
  return { ok: "Renvoyée à refaire." };
}

export async function purchaseReward(rewardId: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("purchase_reward", { p_reward_id: rewardId });
  if (error) return fail(error.message);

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

  revalidatePath("/admin");
  revalidatePath("/boutique");
  return { ok: approve ? "Accordée." : "Refusée, points remboursés." };
}

export async function contributeToPot(potId: string, points: number): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("contribute_to_pot", {
    p_pot_id: potId,
    p_points: points,
  });
  if (error) return fail(error.message);

  revalidatePath("/boutique");
  revalidatePath("/moi");
  return { ok: "Versé à la cagnotte." };
}
