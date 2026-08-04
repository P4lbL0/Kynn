"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberEmail, memberPassword } from "@/lib/domain/member-pin";
import type { ActionState } from "@/app/(auth)/actions";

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
