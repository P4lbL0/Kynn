"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberEmail, memberPassword } from "@/lib/domain/member-pin";
import { getSession } from "@/lib/session";
import { pousserEnAttente } from "@/lib/push/envoi";
import type { ActionState } from "@/app/(auth)/actions";

/**
 * Vide la file de notifications du foyer après une écriture réussie. Même rôle
 * que dans les actions de l'espace membre : les RPC écrivent, personne
 * n'envoie. L'envoi ne peut pas faire échouer l'action qui vient de réussir.
 */
async function pousser(): Promise<void> {
  const session = await getSession();
  if (session) await pousserEnAttente(session.family.id);
}

/* ------------------------------------------------------------- Membres */

const MemberSchema = z.object({
  firstName: z.string().trim().min(1, "Le prénom est obligatoire.").max(40),
  role: z.enum(["child", "parent"]),
  birthDate: z.string().trim().optional(),
  pin: z.string().regex(/^\d{6}$/, "Le code doit faire exactement six chiffres."),
});

/**
 * Création d'un membre.
 *
 * Deux étages, volontairement : la clé service_role crée le compte auth (elle
 * seule peut créer un utilisateur sans e-mail réel), puis l'insertion du profil
 * passe par add_member avec la session du parent. L'autorisation reste donc en
 * base, et non dans ce fichier. Si l'insertion échoue, le compte auth orphelin
 * est supprimé.
 */
export async function createMember(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = MemberSchema.safeParse({
    firstName: formData.get("firstName"),
    role: formData.get("role"),
    birthDate: formData.get("birthDate"),
    pin: formData.get("pin"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { firstName, role, birthDate, pin } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée." };

  const admin = createAdminClient();

  // Supabase attribue lui-même l'identifiant : on crée d'abord avec une adresse
  // provisoire, puis on la réécrit à partir de l'identifiant réel. L'adresse
  // technique devient ainsi déductible du profil, ce qui simplifie tout le
  // support ultérieur — et supprime une source de confusion entre deux UUID.
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: memberEmail(randomUUID()),
    password: memberPassword(pin),
    email_confirm: true,
    user_metadata: { first_name: firstName, kynn_member: true },
  });

  if (authError || !created?.user) {
    return { error: authError?.message ?? "Impossible de créer le compte." };
  }

  const { error: renameError } = await admin.auth.admin.updateUserById(created.user.id, {
    email: memberEmail(created.user.id),
    email_confirm: true,
  });
  if (renameError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: renameError.message };
  }

  const { error: rpcError } = await supabase.rpc("add_member", {
    p_profile_id: created.user.id,
    p_first_name: firstName,
    p_role: role,
    p_birth_date: birthDate && birthDate.length === 10 ? birthDate : undefined,
    p_color_index: 0,
  });

  if (rpcError) {
    // Pas de compte auth orphelin : on nettoie avant de rendre la main.
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: rpcError.message };
  }

  revalidatePath("/admin/membres");
  return { ok: `${firstName} peut maintenant se connecter avec son code.` };
}

const PinSchema = z.object({
  profileId: z.string().uuid(),
  pin: z.string().regex(/^\d{6}$/, "Le code doit faire exactement six chiffres."),
});

export async function resetMemberPin(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = PinSchema.safeParse({
    profileId: formData.get("profileId"),
    pin: formData.get("pin"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  // Contrôle d'appartenance côté base : un parent ne peut lire que son foyer,
  // donc un profil d'un autre foyer renvoie ici « introuvable ».
  const { data: target } = await supabase
    .from("profiles")
    .select("id, first_name, role")
    .eq("id", parsed.data.profileId)
    .maybeSingle();

  if (!target) return { error: "Membre introuvable." };
  if (target.role === "parent") {
    return { error: "Un parent change son mot de passe depuis son espace, pas par code." };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(parsed.data.profileId, {
    password: memberPassword(parsed.data.pin),
  });
  if (error) return { error: error.message };

  await admin.rpc("pin_succeeded", { p_profile: parsed.data.profileId });

  revalidatePath("/admin/membres");
  return { ok: `Nouveau code enregistré pour ${target.first_name}.` };
}

/* -------------------------------------------------------------- Tâches */

const TaskSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire.").max(120),
  points: z.coerce.number().int().min(0).max(1000),
  mode: z.enum(["rotation", "fixed", "open", "all_members"]),
  freq: z.enum(["none", "daily", "weekly", "monthly"]),
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).optional(),
  dueTime: z.string().optional(),
  assignees: z.array(z.string().uuid()).min(0),
});

export async function createTask(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = TaskSchema.safeParse({
    title: formData.get("title"),
    points: formData.get("points"),
    mode: formData.get("mode"),
    freq: formData.get("freq"),
    weekdays: formData.getAll("weekdays"),
    dueTime: formData.get("dueTime"),
    assignees: formData.getAll("assignees"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { title, points, mode, freq, weekdays, dueTime, assignees } = parsed.data;

  if (mode !== "open" && assignees.length === 0) {
    return { error: "Choisissez au moins un membre." };
  }
  if (mode === "rotation" && assignees.length < 2) {
    return { error: "Une rotation demande au moins deux membres." };
  }
  if (freq === "weekly" && (!weekdays || weekdays.length === 0)) {
    return { error: "Choisissez au moins un jour de la semaine." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("family_id")
    .eq("id", user.id)
    .single();
  if (!profile) return { error: "Profil introuvable." };

  const today = new Date().toISOString().slice(0, 10);

  const { data: task, error } = await supabase
    .from("tasks")
    .insert({
      family_id: profile.family_id,
      created_by: user.id,
      title,
      points,
      type: freq === "none" ? "one_off" : mode === "rotation" ? "rotating" : "recurring",
      assignment_mode: mode,
      freq: freq === "none" ? null : freq,
      interval_n: 1,
      byweekday: freq === "weekly" ? (weekdays ?? []) : null,
      bymonthday: freq === "monthly" ? [new Date().getDate()] : null,
      dtstart: today,
      due_time: dueTime && dueTime.length >= 4 ? dueTime : null,
    })
    .select("id")
    .single();

  if (error || !task) return { error: error?.message ?? "Création impossible." };

  if (assignees.length > 0) {
    const { error: rotError } = await supabase.rpc("set_task_rotation", {
      p_task_id: task.id,
      p_profiles: assignees,
    });
    if (rotError) return { error: rotError.message };
  }

  // Les occurrences sont générées tout de suite : sans cela la tâche
  // n'apparaîtrait qu'après le passage nocturne de pg_cron.
  const { error: genError } = await supabase.rpc("generate_task_occurrences", {
    p_task_id: task.id,
    p_horizon_days: 21,
  });
  if (genError) return { error: genError.message };

  revalidatePath("/admin/taches");
  revalidatePath("/aujourdhui");
  revalidatePath("/calendrier");
  return { ok: `« ${title} » est créée et planifiée.` };
}

export async function regenerate(taskId: string) {
  const supabase = await createClient();
  await supabase.rpc("generate_task_occurrences", { p_task_id: taskId, p_horizon_days: 21 });
  revalidatePath("/aujourdhui");
  revalidatePath("/calendrier");
}

/* ------------------------------------------------------------ Boutique */

/**
 * Récompenses et cagnottes s'écrivent directement : leurs policies réservent
 * déjà l'écriture aux parents du foyer, comme pour les tâches. Seules les
 * opérations qui touchent au grand livre — clôture et annulation d'une
 * cagnotte, ajustement de points — passent par une RPC, parce que
 * point_transactions est en écriture révoquée pour tout le monde.
 */

const RewardSchema = z.object({
  title: z.string().trim().min(1, "L'intitulé est obligatoire.").max(120),
  description: z.string().trim().max(1000).optional(),
  type: z.enum(["privilege", "material", "in_app_effect"]),
  cost: z.coerce.number().int().min(1, "Le coût doit être d'au moins 1 point.").max(100000),
  effect: z
    .enum([
      "chore_pass",
      "double_points",
      "streak_shield",
      "defer",
      "swap_token",
      "inspection_immunity",
    ])
    .optional(),
  uses: z.coerce.number().int().min(1).max(50).optional(),
  requiresApproval: z.coerce.boolean().optional(),
  cooldownDays: z.coerce.number().int().min(0).max(365).optional(),
  minAge: z.coerce.number().int().min(0).max(25).optional(),
});

export async function createReward(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = RewardSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    type: formData.get("type"),
    cost: formData.get("cost"),
    effect: formData.get("effect") || undefined,
    uses: formData.get("uses") || undefined,
    requiresApproval: formData.get("requiresApproval") === "on",
    cooldownDays: formData.get("cooldownDays") || undefined,
    minAge: formData.get("minAge") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const d = parsed.data;
  if (d.type === "in_app_effect" && !d.effect) {
    return { error: "Choisissez l'effet accordé par cette récompense." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("family_id")
    .eq("id", user.id)
    .single();
  if (!profile) return { error: "Profil introuvable." };

  // Le pass corvée déplace une charge : il exige toujours l'accord d'un parent,
  // quel que soit le réglage du formulaire.
  const approval = d.effect === "chore_pass" ? true : (d.requiresApproval ?? false);

  const { error } = await supabase.from("rewards").insert({
    family_id: profile.family_id,
    created_by: user.id,
    title: d.title,
    description: d.description ?? null,
    type: d.type,
    cost_points: d.cost,
    effect: d.type === "in_app_effect" ? d.effect : null,
    effect_config: d.type === "in_app_effect" ? { uses: d.uses ?? 1 } : {},
    requires_approval: approval,
    cooldown_days: d.cooldownDays ?? null,
    min_age: d.minAge ?? null,
    sort_order: Math.min(999, d.cost),
  });

  if (error) return { error: error.message };

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  return { ok: `« ${d.title} » est en boutique.` };
}

export async function setRewardActive(rewardId: string, active: boolean): Promise<ActionState> {
  const supabase = await createClient();
  // Retirer plutôt que supprimer : reward_purchases référence la récompense en
  // on delete restrict, et l'historique d'un enfant ne doit pas s'effacer.
  const { error } = await supabase
    .from("rewards")
    .update({ is_active: active })
    .eq("id", rewardId);
  if (error) return { error: error.message };

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  return { ok: active ? "Remise en boutique." : "Retirée de la boutique." };
}

const PotSchema = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(60),
  goal: z.coerce.number().int().min(1, "L'objectif doit être d'au moins 1 point.").max(1000000),
  rewardText: z.string().trim().max(300).optional(),
});

export async function createPot(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = PotSchema.safeParse({
    name: formData.get("name"),
    goal: formData.get("goal"),
    rewardText: formData.get("rewardText") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("family_id")
    .eq("id", user.id)
    .single();
  if (!profile) return { error: "Profil introuvable." };

  const { error } = await supabase.from("family_pots").insert({
    family_id: profile.family_id,
    created_by: user.id,
    name: parsed.data.name,
    goal_points: parsed.data.goal,
    reward_text: parsed.data.rewardText ?? null,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  return { ok: `Cagnotte « ${parsed.data.name} » ouverte.` };
}

export async function fulfilPot(potId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("fulfil_pot", { p_pot_id: potId });
  if (error) return { error: error.message };

  await pousser();

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  return { ok: "Cagnotte honorée, toute la famille est prévenue." };
}

export async function cancelPot(potId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_pot", { p_pot_id: potId });
  if (error) return { error: error.message };

  await pousser();

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  revalidatePath("/moi");
  return { ok: "Cagnotte annulée, chaque contributeur a été remboursé." };
}

/* ------------------------------------------------------------ Enchères */

const AuctionSchema = z.object({
  rewardId: z.string().uuid("Choisissez une récompense."),
  startPoints: z.coerce.number().int().min(1).max(100000),
  days: z.coerce.number().int().min(1, "Au moins un jour.").max(60),
});

export async function createAuction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = AuctionSchema.safeParse({
    rewardId: formData.get("rewardId"),
    startPoints: formData.get("startPoints"),
    days: formData.get("days"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("family_id")
    .eq("id", user.id)
    .single();
  if (!profile) return { error: "Profil introuvable." };

  const closes = new Date(Date.now() + parsed.data.days * 86400_000).toISOString();

  const { error } = await supabase.from("auctions").insert({
    family_id: profile.family_id,
    created_by: user.id,
    reward_id: parsed.data.rewardId,
    start_points: parsed.data.startPoints,
    closes_at: closes,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  return { ok: "Enchère ouverte." };
}

export async function closeAuction(auctionId: string): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_auction", { p_auction_id: auctionId });
  if (error) return { error: error.message };

  await pousser();

  revalidatePath("/admin/boutique");
  revalidatePath("/boutique");
  revalidatePath("/moi");
  return { ok: "Enchère close." };
}

/* ------------------------------------------------------ Effacement RGPD */

/**
 * Suppression définitive du foyer (RGPD art. 17).
 *
 * Deux étages, comme la création d'un membre mais en sens inverse : la RPC
 * supprime les données et rend la liste des comptes, la clé de service supprime
 * les comptes auth — profiles référence auth.users en cascade, pas l'inverse.
 *
 * Un compte auth qui survivrait à son profil serait un compte fantôme :
 * connectable, sans foyer, invisible de l'application. On les supprime donc un
 * par un et on signale ceux qui résistent, plutôt que de faire silence.
 */
export async function deleteFamily(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  if (!confirmation) return { error: "Saisissez le nom du foyer pour confirmer." };

  const supabase = await createClient();
  const { data: membres, error } = await supabase.rpc("delete_family", {
    p_confirmation: confirmation,
  });
  if (error) return { error: error.message };

  const admin = createAdminClient();
  const restants: string[] = [];
  for (const id of membres ?? []) {
    const { error: authError } = await admin.auth.admin.deleteUser(id);
    if (authError) restants.push(id);
  }

  await supabase.auth.signOut();

  if (restants.length > 0) {
    return {
      error:
        `Le foyer est supprimé, mais ${restants.length} compte(s) de connexion ` +
        "n'ont pas pu être effacés. Écrivez-nous, nous terminerons à la main.",
    };
  }

  redirect("/");
}

/* ------------------------------------------------------- Points offerts */

const AdjustSchema = z.object({
  profileId: z.string().uuid(),
  points: z.coerce.number().int().min(1, "Indiquez au moins 1 point.").max(500),
  note: z.string().trim().min(1, "Le motif est obligatoire.").max(300),
});

/**
 * Coup de pouce ponctuel. Volontairement limité au **crédit** : la RPC sait
 * aussi retirer des points, mais un retrait sans explication acceptée par
 * l'enfant crée plus de conflits qu'il n'en résout (ARCHITECTURE.md §15.4).
 * Le motif est obligatoire et s'affiche dans son grand livre.
 */
export async function grantPoints(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = AdjustSchema.safeParse({
    profileId: formData.get("profileId"),
    points: formData.get("points"),
    note: formData.get("note"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_points", {
    p_profile_id: parsed.data.profileId,
    p_delta: parsed.data.points,
    p_note: parsed.data.note,
  });
  if (error) return { error: error.message };

  await pousser();

  revalidatePath("/admin/membres");
  revalidatePath("/moi");
  return { ok: `${parsed.data.points} points offerts.` };
}

/* ------------------------------------------------------ Réglages du foyer */

const SettingsSchema = z.object({
  familyName: z.string().trim().min(1, "Le nom du foyer est obligatoire.").max(60),
  accentHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "La couleur doit être un code hexadécimal, par exemple #0B9A88."),
  monthlyBudget: z.coerce.number().int().min(0).max(100000),
  substitutionPct: z.coerce.number().int().min(0).max(200),
  photoRetentionDays: z.coerce.number().int().min(1).max(365),
});

/**
 * Réglages du foyer. Deux tables, deux écritures : le nom vit sur `families`,
 * le reste sur `family_settings`. Aucune RPC ici — les deux tables portent une
 * policy d'écriture réservée aux parents du foyer, et rien dans ces champs ne
 * déplace de points.
 *
 * On ne stocke que la teinte brute choisie : les variantes claires, sombres et
 * le texte posé dessus sont dérivés à l'affichage (lib/domain/accent.ts).
 */
export async function updateFamilySettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = SettingsSchema.safeParse({
    familyName: formData.get("familyName"),
    accentHex: formData.get("accentHex"),
    monthlyBudget: formData.get("monthlyBudget"),
    substitutionPct: formData.get("substitutionPct"),
    photoRetentionDays: formData.get("photoRetentionDays"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Session expirée." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("family_id")
    .eq("id", user.id)
    .single();
  if (!profile) return { error: "Foyer introuvable." };

  const { error: erreurFoyer } = await supabase
    .from("families")
    .update({ name: parsed.data.familyName })
    .eq("id", profile.family_id);
  if (erreurFoyer) return { error: erreurFoyer.message };

  const { error: erreurReglages } = await supabase
    .from("family_settings")
    .update({
      accent_hex: parsed.data.accentHex.toUpperCase(),
      monthly_point_budget: parsed.data.monthlyBudget,
      substitution_bonus_pct: parsed.data.substitutionPct,
      photo_retention_days: parsed.data.photoRetentionDays,
    })
    .eq("family_id", profile.family_id);
  if (erreurReglages) return { error: erreurReglages.message };

  // L'accent est injecté par la mise en page de l'application : tout l'espace
  // connecté change de couleur, pas seulement cette page.
  revalidatePath("/", "layout");
  return { ok: "Réglages enregistrés." };
}
