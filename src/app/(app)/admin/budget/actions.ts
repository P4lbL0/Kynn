"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { lireMontantEnCentimes } from "@/lib/domain/argent";
import { pousserEnAttente } from "@/lib/push/envoi";
import type { ActionState } from "@/app/(auth)/actions";

/**
 * Écritures du budget : toutes passent par une RPC.
 *
 * `budget_transactions` est en écriture révoquée pour `authenticated`, comme
 * `point_transactions` : une ligne posée depuis le client pourrait viser le
 * compte courant du foyer avec une session d'enfant. La RPC vérifie le rôle et
 * l'appartenance du compte en première ligne.
 */

async function pousser(): Promise<void> {
  const session = await getSession();
  if (session) await pousserEnAttente(session.family.id);
}

function rafraichir(): void {
  revalidatePath("/admin/budget");
  revalidatePath("/moi");
}

/** Montant saisi en euros par un humain, converti en centimes entiers. */
const Montant = z.string().transform((valeur, ctx) => {
  const centimes = lireMontantEnCentimes(valeur);
  if (centimes === null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Montant invalide. Exemple : 12,34" });
    return z.NEVER;
  }
  return centimes;
});

/* ------------------------------------------------------------------ Comptes */

const CompteSchema = z.object({
  name: z.string().trim().min(1, "Le nom du compte est obligatoire.").max(60),
  type: z.enum(["checking", "savings", "cash"]),
  opening: Montant,
});

export async function createAccount(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CompteSchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    opening: formData.get("opening") || "0",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const session = await getSession();
  if (!session) return { error: "Session expirée." };

  const supabase = await createClient();
  const { error } = await supabase.from("budget_accounts").insert({
    family_id: session.family.id,
    name: parsed.data.name,
    type: parsed.data.type,
    opening_balance_cents: parsed.data.opening,
  });
  if (error) return { error: error.message };

  rafraichir();
  return { ok: `Compte « ${parsed.data.name} » ouvert.` };
}

export async function closeAccount(accountId: string): Promise<ActionState> {
  const supabase = await createClient();
  // Archivé, jamais supprimé : effacer un compte effacerait son historique, et
  // un budget dont l'historique bouge ne sert plus à rien.
  const { error } = await supabase
    .from("budget_accounts")
    .update({ is_active: false })
    .eq("id", accountId);
  if (error) return { error: error.message };

  rafraichir();
  return { ok: "Compte archivé." };
}

export async function openEnvelope(profileId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("open_child_envelope", { p_profile_id: profileId });
  if (error) return { error: error.message };

  rafraichir();
  return { ok: "Tirelire ouverte." };
}

/* --------------------------------------------------------------- Catégories */

const CategorieSchema = z.object({
  name: z.string().trim().min(1, "Le nom de la catégorie est obligatoire.").max(60),
  kind: z.enum(["income", "fixed_expense", "variable_expense", "saving"]),
});

export async function createCategory(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = CategorieSchema.safeParse({
    name: formData.get("name"),
    kind: formData.get("kind"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const session = await getSession();
  if (!session) return { error: "Session expirée." };

  const supabase = await createClient();
  const { error } = await supabase.from("budget_categories").insert({
    family_id: session.family.id,
    name: parsed.data.name,
    kind: parsed.data.kind,
  });
  if (error) {
    return {
      error: error.code === "23505" ? "Cette catégorie existe déjà." : error.message,
    };
  }

  rafraichir();
  return { ok: `Catégorie « ${parsed.data.name} » créée.` };
}

/* ----------------------------------------------------------------- Écritures */

const EcritureSchema = z.object({
  accountId: z.string().uuid("Choisissez un compte."),
  sens: z.enum(["out", "in"]),
  montant: Montant,
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  label: z.string().trim().min(1, "Le libellé est obligatoire.").max(120),
  categoryId: z.string().uuid().optional().or(z.literal("")),
});

export async function recordTransaction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = EcritureSchema.safeParse({
    accountId: formData.get("accountId"),
    sens: formData.get("sens"),
    montant: formData.get("montant"),
    occurredOn: formData.get("occurredOn"),
    label: formData.get("label"),
    categoryId: formData.get("categoryId") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { accountId, sens, montant, occurredOn, label, categoryId } = parsed.data;
  if (montant <= 0) return { error: "Saisissez un montant positif : le sens se choisit à côté." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("record_budget_transaction", {
    p_account_id: accountId,
    p_amount_cents: sens === "out" ? -montant : montant,
    p_occurred_on: occurredOn,
    p_label: label,
    p_category_id: categoryId ? categoryId : undefined,
  });
  if (error) return { error: error.message };

  await pousser();
  rafraichir();
  return { ok: "Écriture enregistrée." };
}

export async function deleteTransaction(transactionId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_budget_transaction", { p_id: transactionId });
  if (error) return { error: error.message };

  rafraichir();
  return { ok: "Écriture supprimée." };
}

/* ------------------------------------------------------------------ Virement */

const VirementSchema = z.object({
  from: z.string().uuid("Choisissez le compte de départ."),
  to: z.string().uuid("Choisissez le compte d'arrivée."),
  montant: Montant,
  label: z.string().trim().min(1).max(120),
});

export async function transfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = VirementSchema.safeParse({
    from: formData.get("from"),
    to: formData.get("to"),
    montant: formData.get("montant"),
    label: formData.get("label") || "Virement",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.from === parsed.data.to) {
    return { error: "Un virement va d'un compte à un autre." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_between_accounts", {
    p_from_account: parsed.data.from,
    p_to_account: parsed.data.to,
    p_amount_cents: parsed.data.montant,
    p_occurred_on: undefined,
    p_label: parsed.data.label,
  });
  if (error) return { error: error.message };

  await pousser();
  rafraichir();
  return { ok: "Virement effectué." };
}

/* ---------------------------------------------------------------- Récurrents */

const RecurrentSchema = z.object({
  label: z.string().trim().min(1, "Le libellé est obligatoire.").max(120),
  accountId: z.string().uuid("Choisissez un compte."),
  sens: z.enum(["out", "in"]),
  montant: Montant,
  freq: z.enum(["daily", "weekly", "monthly"]),
  intervalN: z.coerce.number().int().min(1).max(12),
  nextDueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide."),
  autoPost: z.string().optional(),
  categoryId: z.string().uuid().optional().or(z.literal("")),
});

export async function createRecurring(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = RecurrentSchema.safeParse({
    label: formData.get("label"),
    accountId: formData.get("accountId"),
    sens: formData.get("sens"),
    montant: formData.get("montant"),
    freq: formData.get("freq"),
    intervalN: formData.get("intervalN") || 1,
    nextDueOn: formData.get("nextDueOn"),
    autoPost: formData.get("autoPost") ?? undefined,
    categoryId: formData.get("categoryId") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.montant <= 0) {
    return { error: "Saisissez un montant positif : le sens se choisit à côté." };
  }

  const session = await getSession();
  if (!session) return { error: "Session expirée." };

  const supabase = await createClient();
  const { error } = await supabase.from("budget_recurrings").insert({
    family_id: session.family.id,
    label: parsed.data.label,
    account_id: parsed.data.accountId,
    category_id: parsed.data.categoryId ? parsed.data.categoryId : null,
    amount_cents: parsed.data.sens === "out" ? -parsed.data.montant : parsed.data.montant,
    freq: parsed.data.freq,
    interval_n: parsed.data.intervalN,
    next_due_on: parsed.data.nextDueOn,
    auto_post: parsed.data.autoPost === "on",
  });
  if (error) return { error: error.message };

  rafraichir();
  return { ok: `« ${parsed.data.label} » ajouté aux récurrents.` };
}

export async function stopRecurring(recurringId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("budget_recurrings")
    .update({ is_active: false })
    .eq("id", recurringId);
  if (error) return { error: error.message };

  rafraichir();
  return { ok: "Récurrent arrêté." };
}

/**
 * Pose l'écriture d'un récurrent échu qui n'est pas en report automatique.
 * C'est la confirmation humaine que `auto_post = false` demande.
 */
export async function confirmRecurring(recurringId: string): Promise<ActionState> {
  const supabase = await createClient();

  const { data: recurrent, error: erreurLecture } = await supabase
    .from("budget_recurrings")
    .select("id, label, amount_cents, account_id, category_id, next_due_on, freq, interval_n")
    .eq("id", recurringId)
    .maybeSingle();
  if (erreurLecture) return { error: erreurLecture.message };
  if (!recurrent) return { error: "Récurrent introuvable." };

  const { error } = await supabase.rpc("record_budget_transaction", {
    p_account_id: recurrent.account_id,
    p_amount_cents: recurrent.amount_cents,
    p_occurred_on: recurrent.next_due_on,
    p_label: recurrent.label,
    p_category_id: recurrent.category_id ?? undefined,
  });
  if (error) return { error: error.message };

  // Échéance suivante, calculée sur la précédente et non sur aujourd'hui : un
  // loyer confirmé en retard reste dû le 5 du mois, pas le 12.
  const suite = new Date(`${recurrent.next_due_on}T12:00:00Z`);
  if (recurrent.freq === "daily") suite.setUTCDate(suite.getUTCDate() + recurrent.interval_n);
  else if (recurrent.freq === "weekly") suite.setUTCDate(suite.getUTCDate() + 7 * recurrent.interval_n);
  else suite.setUTCMonth(suite.getUTCMonth() + recurrent.interval_n);

  await supabase
    .from("budget_recurrings")
    .update({ next_due_on: suite.toISOString().slice(0, 10) })
    .eq("id", recurringId);

  await pousser();
  rafraichir();
  return { ok: `« ${recurrent.label} » enregistré.` };
}

/* ----------------------------------------------------- Réglages de conversion */

const ConversionSchema = z.object({
  active: z.string().optional(),
  taux: z.coerce.number().int().min(1, "Le taux vaut au moins 1 point.").max(10000),
  plafond: z.coerce.number().int().min(0).max(100000),
});

/**
 * Réglages de la conversion points → euros. Le plafond mensuel par enfant est
 * le vrai garde-fou : à zéro, rien ne se convertit même si la case est cochée.
 * C'est volontaire — activer la conversion et fixer combien sont deux décisions
 * distinctes, et la seconde est celle qui coûte de l'argent.
 */
export async function updateConversionSettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = ConversionSchema.safeParse({
    active: formData.get("active") ?? undefined,
    taux: formData.get("taux"),
    plafond: formData.get("plafond"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const session = await getSession();
  if (!session) return { error: "Session expirée." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("family_settings")
    .update({
      allow_points_to_currency: parsed.data.active === "on",
      points_per_currency_unit: parsed.data.taux,
      monthly_conversion_cap_points: parsed.data.plafond,
    })
    .eq("family_id", session.family.id);
  if (error) return { error: error.message };

  rafraichir();
  revalidatePath("/boutique");
  return { ok: "Réglages de conversion enregistrés." };
}

/** Conversion déclenchée par un parent pour un enfant. */
export async function convertForChild(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profileId = String(formData.get("profileId") ?? "");
  const points = Number(formData.get("points") ?? 0);
  if (!/^[0-9a-f-]{36}$/i.test(profileId)) return { error: "Membre inconnu." };
  if (!Number.isInteger(points) || points <= 0) return { error: "Indiquez un nombre de points." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("convert_points_to_currency", {
    p_profile_id: profileId,
    p_points: points,
  });
  if (error) return { error: error.message };

  await pousser();
  rafraichir();
  return { ok: "Points convertis." };
}
